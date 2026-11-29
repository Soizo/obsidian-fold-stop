import { afterEach, describe, expect, it, vi } from 'vitest';
import { Setting } from 'obsidian';
import { App } from 'obsidian-test-mocks/obsidian';
import { PRO_VALUE_HEADLINE } from '../src/license/github-obsidian';
import HrFoldStopPlugin from '../src/main';
import { HrFoldStopSettingTab } from '../src/settings';
import { bindPro, proGoUrl, resetPro } from '../src/pro';
import manifest from '../manifest.json';

afterEach(() => resetPro());

function fakePro(active: boolean) {
	return {
		isPro: () => active,
		hasToken: () => active,
		isChecking: () => false,
		getState: () => ({ status: active ? 'pro' : 'signed-out', lastAttemptAt: 0 }),
		onChange: () => () => undefined,
	};
}

describe('ProValueCard and Rank 13 Pro upgrades', () => {
	it('renders the Pro value card in settings when free and hides it when Pro', () => {
		const app = App.createConfigured__({ files: { 'a.md': '' } });
		const plugin = new HrFoldStopPlugin(app as never, manifest as never);
		const tab = new HrFoldStopSettingTab(app as never, plugin);
		const row = tab.getSettingDefinitions().find((item) => 'name' in item && item.name === 'Pro catalog value');
		expect(row).toBeDefined();
		if (!row || !('render' in row) || !row.render || !('visible' in row) || !row.visible) throw new Error('Missing Pro value card row');
		expect(row.visible()).toBe(true);
		const setting = new Setting(document.createElement('div'));
		row.render(setting, {} as never);
		expect(setting.settingEl.textContent).toContain(PRO_VALUE_HEADLINE);
		const link = setting.settingEl.querySelector<HTMLAnchorElement>('a.pf-pro-value-card-cta');
		expect(link?.getAttribute('href')).toBe('https://notemods.com/pro/go?p=hr-fold-stop&s=settings');

		plugin.pro = fakePro(true) as never;
		expect(row.visible()).toBe(false);
	});

	it('gates toggleFolderRule and toggleNoteOverride when free and updates them when Pro', async () => {
		const app = App.createConfigured__({ files: { 'Archive/Note.md': '# Note' } });
		const plugin = new HrFoldStopPlugin(app as never, manifest as never);
		const file = app.vault.getFileByPath('Archive/Note.md')!;

		expect(proGoUrl('folder-rules')).toBe('https://notemods.com/pro/go?p=hr-fold-stop&s=folder-rules');
		expect(await plugin.toggleFolderRule('Archive')).toBeNull();
		expect(await plugin.toggleNoteOverride(file as never)).toBeNull();

		bindPro(fakePro(true) as never);
		expect(await plugin.toggleFolderRule('Archive')).toBe(false);
		expect(plugin.settings.folders).toEqual([{ folder: 'Archive', enabled: false }]);
		expect(await plugin.toggleFolderRule('Archive')).toBe(true);
		expect(plugin.settings.folders).toEqual([{ folder: 'Archive', enabled: true }]);

		const written: Record<string, unknown> = {};
		vi.spyOn(app.fileManager, 'processFrontMatter').mockImplementation(async (_f, fn) => {
			fn(written);
		});
		expect(await plugin.toggleNoteOverride(file as never)).toBe(false);
		expect(written['fold-stop']).toBe(false);
	});
});
