import { Component, MarkdownRenderer, Notice, Plugin, type TFile } from 'obsidian';
import type { EditorView } from '@codemirror/view';
import { DEFAULT_SETTINGS, HrFoldStopSettingTab, effectiveRuleOf, normalizeSettings, type HrFoldStopSettings } from './settings';
import { expandFolds, foldStopExtension, notePathOf } from './extension';
import { readingFoldStop } from './reading';

export default class HrFoldStopPlugin extends Plugin {
	settings: HrFoldStopSettings = { ...DEFAULT_SETTINGS };
	readonly editorViews = new Set<EditorView>();
	private readonly noteOverrides = new Map<string, boolean | undefined>();
	readonly restoredNotes = new Set<string>();
	private settingTab: HrFoldStopSettingTab | null = null;
	/** Lifecycle for the blocks that reading mode renders again. It unloads with the plugin. */
	private readonly reader = new Component();
	readonly reading = readingFoldStop(
		path => this.editorConfig(path),
		(markdown, el, path) => MarkdownRenderer.render(this.app, markdown, el, path, this.reader),
	);

	async onload(): Promise<void> {
		this.addChild(this.reader);
		await this.loadSettings();
		this.settingTab = new HrFoldStopSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		// The extension reads settings through this closure on every fold request.
		// The path comes from the editor state, not from the active file, so a
		// background pane still uses its own note for folder rules and overrides.
		this.registerEditorExtension(foldStopExtension((path) => this.editorConfig(path), this.editorViews));
		// Registered cleanup runs before the editor extension is removed.
		this.register(() => this.reconfigure());
		this.reading.register(this);

		this.addCommand({
			id: 'restore-normal-folding',
			name: 'Restore normal folding in this note',
			editorCallback: (editor, info) => {
				editor.exec('unfoldAll');
				if (info.file) {
					const path = info.file.path;
					this.restoredNotes.add(path);
					// Other panes of this note only. Folds in other notes stay.
					for (const view of this.editorViews) if (notePathOf(view.state) === path) expandFolds(view);
					this.reading.restore(path);
				}
				new Notice('Normal folding for this note until settings change or the plugin reloads.');
			},
		});

		this.addCommand({
			id: 'toggle-folder-rule',
			name: 'Toggle folding rule for the current folder',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				const folder = file?.parent?.path ?? '';
				if (!file || !folder || folder === '/') return false;
				if (!checking) void this.toggleFolderRule(folder);
				return true;
			},
		});

		this.addCommand({
			id: 'toggle-note-override',
			name: 'Toggle folding override property on this note',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== 'md') return false;
				if (!checking) void this.toggleNoteOverride(file);
				return true;
			},
		});

		this.registerEvent(this.app.metadataCache.on('changed', file => {
			const value = this.noteOverrideFor(file.path);
			if (this.noteOverrides.get(file.path) !== value) {
				for (const view of this.editorViews) if (notePathOf(view.state) === file.path) expandFolds(view);
			}
			this.noteOverrides.set(file.path, value);
			this.settingTab?.refreshEffectiveRule();
		}));
		this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
			if (this.restoredNotes.delete(oldPath)) this.restoredNotes.add(file.path);
			this.noteOverrides.delete(oldPath);
		}));
		this.registerEvent(this.app.workspace.on('file-open', () => this.settingTab?.refreshEffectiveRule()));
	}

	onunload(): void {
		for (const view of this.editorViews) expandFolds(view);
	}

	/** Read the current settings for this editor. */
	editorConfig(path: string) {
		const noteOverride = this.noteOverrideFor(path);
		if (!this.noteOverrides.has(path)) this.noteOverrides.set(path, noteOverride);
		return {
			enabled: !this.restoredNotes.has(path),
			rules: this.settings.rules,
			endMarkers: this.settings.endMarkers,
			marker: this.settings.marker,
			rule: effectiveRuleOf(this.settings),
			noteOverride,
		};
	}

	/** Note override: true, false, or undefined when the note has no valid value. */
	noteOverrideFor(path: string): boolean | undefined {
		if (!this.settings.overrideProperty) return undefined;
		const file = this.app.vault.getFileByPath(path);
		if (!file) return undefined;
		const cache = this.app.metadataCache.getFileCache(file);
		const frontmatter: Record<string, unknown> | undefined = cache?.frontmatter;
		const value: unknown = frontmatter?.[this.settings.overrideProperty];
		return typeof value === 'boolean' ? value : undefined;
	}

	/** Toggles or creates a folder rule for one vault folder. Returns the new enabled state, or null when blocked. */
	async toggleFolderRule(folderPath: string): Promise<boolean | null> {
		const folder = folderPath.trim().replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/|\/$/g, '');
		if (!folder) return null;
		const existing = this.settings.folders.find((rule) => rule.folder === folder);
		const next = existing ? !existing.enabled : !this.settings.enabled;
		if (existing) existing.enabled = next;
		else this.settings.folders.push({ folder, enabled: next });
		await this.saveSettings();
		this.settingTab?.update();
		new Notice(`Fold Stop ${next ? 'on' : 'off'} for folder ${folder}.`);
		return next;
	}

	/** Toggles the boolean override property on a note's frontmatter. Returns the new boolean value, or null when blocked. */
	async toggleNoteOverride(file: TFile): Promise<boolean | null> {
		const prop = this.settings.overrideProperty.trim() || 'fold-stop';
		const current = this.noteOverrideFor(file.path);
		const next = current === undefined ? !this.settings.enabled : !current;
		await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
			fm[prop] = next;
		});
		this.noteOverrides.set(file.path, next);
		this.reconfigure();
		this.settingTab?.refreshEffectiveRule();
		new Notice(`Set ${prop}: ${String(next)} on ${file.basename}.`);
		return next;
	}

	/** Expand stored ranges before the next fold uses the new rule. */
	reconfigure(): void {
		for (const view of this.editorViews) expandFolds(view);
		this.reading.reset();
	}

	async loadSettings(): Promise<void> {
		this.settings = normalizeSettings((await this.loadData()) as Partial<HrFoldStopSettings> | null);
	}

	async saveSettings(): Promise<void> {
		this.restoredNotes.clear();
		await this.saveData(this.settings);
		this.reconfigure();
		this.settingTab?.refreshEffectiveRule();
	}
}
