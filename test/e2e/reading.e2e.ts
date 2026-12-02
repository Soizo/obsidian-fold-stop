// Reading mode: a fold arrow on a heading stops at the rule or the end marker, as in the editor.
import { browser, expect } from '@wdio/globals';
import { obsidianPage } from 'wdio-obsidian-service';
import { pluginId } from './load';

interface ReadingState {
	hidden: number;
	body: boolean;
	tail: boolean;
	ruleVisible: boolean;
	indicatorCollapsed: boolean;
}

/** Opens the note in reading mode and waits for the fold arrow of its first heading. */
async function openReading(path: string, text: string): Promise<void> {
	await obsidianPage.write(path, text);
	await obsidianPage.openFile(path);
	await browser.executeObsidian(async ({ app }, file) => {
		await app.workspace.getMostRecentLeaf()!.setViewState({ type: 'markdown', state: { file, mode: 'preview' } });
	}, path);
	await browser.waitUntil(async () => browser.executeObsidian(({ app }, file) => {
		// Older leaves keep their own preview in the DOM, so read only the active one.
		const sizer = app.workspace.activeLeaf?.view.containerEl.querySelector<HTMLElement>('.markdown-preview-sizer');
		return app.workspace.getActiveFile()?.path === file && !!sizer?.querySelector('.heading-collapse-indicator') && sizer.getAttribute('data-fold-stop-path') === file;
	}, path), { timeout: 15000 });
}

/** Clicks the fold arrow of the first heading in the active reading view. */
async function fold(): Promise<void> {
	await browser.executeObsidian(({ app }) => {
		const sizer = app.workspace.activeLeaf?.view.containerEl.querySelector<HTMLElement>('.markdown-preview-sizer');
		sizer?.querySelector<HTMLElement>('.heading-collapse-indicator')?.click();
	});
}

async function state(): Promise<ReadingState> {
	return browser.executeObsidian(({ app }) => {
		const sizer = app.workspace.activeLeaf?.view.containerEl.querySelector<HTMLElement>('.markdown-preview-sizer');
		if (!sizer) throw new Error('No reading view');
		// innerText skips the sections hidden by the fold; textContent would still count them.
		const text = (sizer as HTMLElement).innerText;
		const rule = sizer.querySelector('hr');
		return {
			hidden: sizer.querySelectorAll('.fold-stop-hidden').length,
			body: text.includes('Body line'),
			tail: text.includes('Tail line'),
			ruleVisible: !!rule && !rule.closest('.fold-stop-hidden'),
			indicatorCollapsed: !!sizer.querySelector('.heading-collapse-indicator.is-collapsed'),
		};
	});
}

async function setEnabled(enabled: boolean): Promise<void> {
	await browser.executeObsidian(async ({ app }, id, on) => {
		interface TestPlugin { settings: { enabled: boolean }; saveSettings(): Promise<void> }
		const plugin = (app as unknown as { plugins: { plugins: Record<string, TestPlugin> } }).plugins.plugins[id]!;
		plugin.settings.enabled = on;
		await plugin.saveSettings();
	}, pluginId, enabled);
}

const MARKER = '## Plan\nBody line\n\n%% fold-stop %%\nTail line\n';
const RULE = '# Head\nBody line\n\n---\nTail line\n# Next\nNext body\n';

describe(`${pluginId} reading mode`, function () {
	after(async () => setEnabled(true));

	it('stops a heading fold at an end marker and keeps the tail visible', async () => {
		await openReading('Reading marker.md', MARKER);
		await fold();
		const folded = await state();
		expect(folded.hidden).toBe(1);
		expect(folded.body).toBe(false);
		expect(folded.tail).toBe(true);
		expect(folded.indicatorCollapsed).toBe(true);
		const markerVisible = await browser.executeObsidian(({ app }) => {
			const sizer = app.workspace.activeLeaf?.view.containerEl.querySelector('.markdown-preview-sizer');
			return sizer?.textContent?.includes('fold-stop') ?? false;
		});
		expect(markerVisible).toBe(false);
	});

	it('unfolds the same heading on a second click', async () => {
		await openReading('Reading marker undo.md', MARKER);
		await fold();
		await fold();
		const open = await state();
		expect(open.hidden).toBe(0);
		expect(open.body).toBe(true);
		expect(open.tail).toBe(true);
	});

	it('keeps the built-in fold when the marker is glued to text on both sides', async () => {
		await openReading('Reading glued.md', '## Plan\nBody line\n%% fold-stop %%\nTail line\n');
		await fold();
		expect((await state()).hidden).toBe(0);
		// The built-in fold renders on its own queue, so wait for the paragraph to hide.
		await browser.waitUntil(async () => !(await state()).tail, { timeout: 5000 });
	});

	it('keeps the text after a marker that stands in its own block', async () => {
		// The documented shape: a blank line after the marker, so the text after it is its own block.
		await openReading('Reading blank line.md', '## Plan\nBody line\n%% fold-stop %%\n\nTail line\n');
		await fold();
		const folded = await state();
		expect(folded.hidden).toBe(1);
		expect(folded.body).toBe(false);
		expect(folded.tail).toBe(true);
	});

	it('stops a heading fold at a rule and keeps the rule and the next heading', async () => {
		await openReading('Reading rule.md', RULE);
		await fold();
		const folded = await state();
		expect(folded.body).toBe(false);
		expect(folded.tail).toBe(true);
		expect(folded.ruleVisible).toBe(true);
		expect(folded.indicatorCollapsed).toBe(true);
	});

	it('leaves a heading without a boundary to the built-in fold', async () => {
		// A deeper child is not a boundary, so Obsidian folds the child itself.
		await openReading('Reading plain.md', '# Plain\nBody line\n### Child\nChild body\n');
		await fold();
		const folded = await state();
		expect(folded.hidden).toBe(0);
		// The built-in fold renders on its own queue, so wait for it.
		await browser.waitUntil(async () => browser.executeObsidian(({ app }) => {
			const sizer = app.workspace.activeLeaf?.view.containerEl.querySelector('.markdown-preview-sizer');
			return !(sizer as HTMLElement | null)?.innerText.includes('Child body');
		}), { timeout: 5000 });
		expect((await state()).hidden).toBe(0);
	});

	it('applies the reading fold only while the vault rule is on', async () => {
		await setEnabled(false);
		await openReading('Reading off.md', MARKER);
		await fold();
		expect((await state()).hidden).toBe(0);
		await setEnabled(true);
		await openReading('Reading on.md', MARKER);
		await fold();
		expect((await state()).hidden).toBe(1);
	});
});
