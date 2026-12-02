// Settings for Fold Stop. Every setting is free: the vault toggle, the folder rules and the note override.
import { PluginSettingTab, type Setting, type SettingDefinitionItem } from 'obsidian';
import { DEFAULT_MARKER } from './boundaries';
import { effectiveRuleForPath, normalizeFolders, type EffectiveRule, type FolderRuleEntry } from './rules';
import type HrFoldStopPlugin from './main';

/** The plugin repository, for the GitHub row of the settings tab. */
export const REPO_URL = 'https://github.com/soizo/obsidian-fold-stop';

export interface HrFoldStopSettings {
	/** Fold Stop on for the whole vault. */
	enabled: boolean;
	/** Stop folds at a top-level horizontal rule. */
	rules: boolean;
	/** Stop folds at `%% fold-stop %%` end markers. */
	endMarkers: boolean;
	/** The word of the end marker between the `%%` marks. One word. */
	marker: string;
	/** Folder rules, longest matching path wins. */
	folders: FolderRuleEntry[];
	/** Note property name that overrides a folder rule. Empty = no note override. */
	overrideProperty: string;
}

export const DEFAULT_SETTINGS: HrFoldStopSettings = {
	enabled: true,
	rules: true,
	endMarkers: true,
	marker: DEFAULT_MARKER,
	folders: [],
	overrideProperty: 'fold-stop',
};

/** Fills gaps and drops bad values from saved data, so old or hand-edited data.json never breaks the plugin. */
export function normalizeSettings(saved: Partial<HrFoldStopSettings> | null | undefined): HrFoldStopSettings {
	const s = saved ?? {};
	return {
		enabled: typeof s.enabled === 'boolean' ? s.enabled : DEFAULT_SETTINGS.enabled,
		rules: typeof s.rules === 'boolean' ? s.rules : DEFAULT_SETTINGS.rules,
		endMarkers: typeof s.endMarkers === 'boolean' ? s.endMarkers : DEFAULT_SETTINGS.endMarkers,
		marker: markerWord(s.marker),
		folders: normalizeFolders(s.folders),
		overrideProperty: typeof s.overrideProperty === 'string' ? s.overrideProperty.trim() : DEFAULT_SETTINGS.overrideProperty,
	};
}

/** One word, no percent signs: what the %% %% line may say to end a fold. */
export function markerWord(value: unknown): string {
	if (typeof value !== 'string') return DEFAULT_MARKER;
	const word = value.replace(/%/g, '').trim().split(/\s+/)[0] ?? '';
	return word === '' ? DEFAULT_MARKER : word;
}

/** The rule the editor extension reads. */
export function effectiveRuleOf(settings: HrFoldStopSettings): EffectiveRule {
	return {
		vaultEnabled: settings.enabled,
		folders: settings.folders,
		overrideProperty: settings.overrideProperty,
	};
}

/** The GitHub row: the repository title and a button, with no description. */
export function githubSettingItem(): SettingDefinitionItem {
	return {
		name: 'GitHub',
		render: setting => {
			setting.addButton(button => button.setButtonText('open in browser').onClick(() => {
				window.open(REPO_URL, '_blank');
			}));
		},
	};
}

/** One line of text for the effective-rule panel. */
export function describeRule(active: boolean, source: string, folder: string | null): string {
	const place = source === 'note' ? 'the note property' : source === 'folder' && folder ? `folder ${folder}` : 'the vault toggle';
	return `Fold Stop ${active ? 'on' : 'off'} for this note (${place}).`;
}

export class HrFoldStopSettingTab extends PluginSettingTab {
	plugin: HrFoldStopPlugin;
	private effectiveSetting: Setting | null = null;

	constructor(app: ConstructorParameters<typeof PluginSettingTab>[0], plugin: HrFoldStopPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		// The settings, then the link to this plugin's repository.
		return [...this.productSettingDefinitions(), githubSettingItem()];
	}

	productSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: 'Fold Stop',
				desc: 'When off, this vault folds the normal Obsidian way and a folder rule can still turn Fold Stop on for one folder.',
				control: { type: 'toggle', key: 'enabled', defaultValue: DEFAULT_SETTINGS.enabled },
			},
			{
				name: 'Stop folds at horizontal rules',
				desc: 'A heading fold stops before the first top-level divider, so the divider and the text after it stay visible. Turn off to fold only at headings and end markers.',
				control: { type: 'toggle', key: 'rules', defaultValue: DEFAULT_SETTINGS.rules },
			},
			{
				name: 'Stop folds at end markers',
				desc: 'A heading fold stops at a line that holds only %% fold-stop %%, so a note needs no divider. A digit, as in %% fold-stop 4 %%, makes level 3 headings fold past it and stops level 4 and deeper.',
				control: { type: 'toggle', key: 'endMarkers', defaultValue: DEFAULT_SETTINGS.endMarkers },
			},
			{
				name: 'Marker word',
				desc: 'The word between the two %% marks that ends a fold. Change it when your notes use %% fold-stop %% for something else. One word, any case; a digit after it, as in %% fold 4 %%, works the same way.',
				render: setting => { setting.addText(text => text.setPlaceholder(DEFAULT_MARKER).setValue(this.plugin.settings.marker).onChange(async value => {
					this.plugin.settings.marker = markerWord(value);
					await this.plugin.saveSettings();
				})); },
			},
			{
				name: 'Folder rules',
				desc: 'One row per folder: on keeps Fold Stop in that folder, off folds the normal Obsidian way there. When rows overlap, the longest path wins. Paths are case sensitive.',
				render: setting => {
					setting.addButton(button => button.setButtonText('Add folder').onClick(async () => {
						this.plugin.settings.folders.push({ folder: '', enabled: true });
						this.update();
					}));
				},
			},
			...this.plugin.settings.folders.map((rule, index): SettingDefinitionItem => ({
				name: `Folder ${index + 1}`,
				render: setting => {
					setting.addText(text => text.setPlaceholder('Folder path').setValue(rule.folder).onChange(async value => {
						rule.folder = value.trim().replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/|\/$/g, '');
						await this.plugin.saveSettings();
					}));
					setting.addToggle(toggle => toggle.setValue(rule.enabled).onChange(async value => {
						rule.enabled = value;
						await this.plugin.saveSettings();
						this.update();
					}));
					setting.addButton(button => button.setButtonText('Remove').onClick(async () => {
						this.plugin.settings.folders.splice(index, 1);
						await this.plugin.saveSettings();
						this.update();
					}));
				},
			})),
			{
				name: 'Override property',
				desc: 'Name of the note property, as in fold-stop: true, that beats the folder rule and the vault toggle for that note. Only true and false count; other values are ignored.',
				render: setting => { setting.addText(text => text.setValue(this.plugin.settings.overrideProperty).onChange(async value => {
					this.plugin.settings.overrideProperty = value.trim();
					await this.plugin.saveSettings();
				})); },
			},
			{
				name: 'Effective rule',
				desc: this.effectiveDescription(),
				render: setting => {
					this.effectiveSetting = setting;
					setting.setDesc(this.effectiveDescription());
					return () => { if (this.effectiveSetting === setting) this.effectiveSetting = null; };
				},
			},
		];
	}

	refreshEffectiveRule(): void {
		this.effectiveSetting?.setDesc(this.effectiveDescription());
	}

	effectiveDescription(): string {
		const path = this.app.workspace.getActiveFile()?.path;
		if (!path) return 'Open a note to see its rule.';
		if (this.plugin.restoredNotes.has(path)) return `${path}: normal folding from the restore command.`;
		const config = this.plugin.editorConfig(path);
		const decision = effectiveRuleForPath(config.rule, path, config.noteOverride);
		return `${path}: ${describeRule(decision.active, decision.source, decision.folder?.folder ?? null)}`;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		await super.setControlValue(key, value);
		await this.plugin.saveSettings();
		this.plugin.reconfigure();
	}
}
