import { describe, expect, it, vi } from 'vitest';
import { Setting } from 'obsidian';
import { App } from 'obsidian-test-mocks/obsidian';
import HrFoldStopPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { effectiveRuleOf, HrFoldStopSettingTab } from '../src/settings';
import manifest from '../manifest.json';

describe('HrFoldStopPlugin', () => {
	it('loads with default settings against an in-memory vault', async () => {
		const app = App.createConfigured__({ files: { 'notes/a.md': '# Hello world' } });
		const plugin = new HrFoldStopPlugin(app as never, manifest as never);
		await plugin.loadSettings();
		expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
	});

	it('repairs bad saved settings', () => {
		expect(normalizeSettings({ enabled: 5 as never })).toEqual(DEFAULT_SETTINGS);
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
	});

	it('turns the horizontal rule stop on by default and keeps a saved off value', () => {
		expect(DEFAULT_SETTINGS.rules).toBe(true);
		expect(normalizeSettings({}).rules).toBe(true);
		expect(normalizeSettings({ rules: false }).rules).toBe(false);
		expect(normalizeSettings({ rules: 'no' as never }).rules).toBe(true);
	});

	it('keeps the marker to one word and drops percent signs', () => {
		expect(DEFAULT_SETTINGS.marker).toBe('fold-stop');
		expect(normalizeSettings({}).marker).toBe('fold-stop');
		expect(normalizeSettings({ marker: '  %% fold %%  ' }).marker).toBe('fold');
		expect(normalizeSettings({ marker: 'fold stop' }).marker).toBe('fold');
		expect(normalizeSettings({ marker: '' }).marker).toBe('fold-stop');
		expect(normalizeSettings({ marker: 5 as never }).marker).toBe('fold-stop');
	});

	it('turns end markers on by default and keeps a saved off value', () => {
		expect(DEFAULT_SETTINGS.endMarkers).toBe(true);
		expect(normalizeSettings({ enabled: true }).endMarkers).toBe(true);
		expect(normalizeSettings({ endMarkers: false }).endMarkers).toBe(false);
		expect(normalizeSettings({ endMarkers: 'no' as never }).endMarkers).toBe(true);
	});

	it('passes the end marker setting to the editor', () => {
		const app = App.createConfigured__({ files: { 'A.md': '# A' } });
		const plugin = new HrFoldStopPlugin(app as never, manifest as never);
		expect(plugin.editorConfig('A.md').endMarkers).toBe(true);
		plugin.settings.endMarkers = false;
		expect(plugin.editorConfig('A.md').endMarkers).toBe(false);
		expect(plugin.editorConfig('A.md').rules).toBe(true);
		plugin.settings.rules = false;
		expect(plugin.editorConfig('A.md').rules).toBe(false);
		expect(plugin.editorConfig('A.md').marker).toBe('fold-stop');
		plugin.settings.marker = 'fold';
		expect(plugin.editorConfig('A.md').marker).toBe('fold');
	});
});

it('saved folder rules and the note property reach the editor without an account', () => {
 const settings = { ...DEFAULT_SETTINGS, folders: [{ folder: 'Archive', enabled: false }] };
 expect(effectiveRuleOf(settings)).toEqual({ vaultEnabled: true, folders: settings.folders, overrideProperty: 'fold-stop' });
});

it('shows the free controls and the free folder rule controls in the settings definitions', () => {
 const app = App.createConfigured__({ files: { 'A.md': '# A' } });
 const plugin = new HrFoldStopPlugin(app as never, manifest as never);
 const tab = new HrFoldStopSettingTab(app as never, plugin);
 const names = tab.getSettingDefinitions().map(item => 'name' in item ? item.name : '');
 expect(names).toContain('Fold Stop');
 expect(names).toContain('Stop folds at horizontal rules');
 expect(names).toContain('Stop folds at end markers');
 expect(names).toContain('Marker word');
 expect(names.indexOf('Stop folds at end markers')).toBe(names.indexOf('Stop folds at horizontal rules') + 1);
 expect(names).toContain('Folder rules');
 expect(names).toContain('Override property');
 expect(names.some(name => name.includes('Pro'))).toBe(false);
});

it('links to the plugin repository from a GitHub row with no description', () => {
 const app = App.createConfigured__({ files: { 'A.md': '# A' } });
 const plugin = new HrFoldStopPlugin(app as never, manifest as never);
 const tab = new HrFoldStopSettingTab(app as never, plugin);
 const row = tab.getSettingDefinitions().find(item => 'name' in item && item.name === 'GitHub');
 if (!row || !('render' in row) || !row.render) throw new Error('Missing GitHub row');
 const setting = new Setting(document.createElement('div'));
 row.render(setting, {} as never);
 // Obsidian always draws the description element; it must stay empty.
 expect(setting.settingEl.querySelector('.setting-item-description')?.textContent ?? '').toBe('');
 const button = setting.settingEl.querySelector('button');
 expect(button?.textContent).toBe('open in browser');
 const open = vi.spyOn(window, 'open').mockReturnValue(null);
 button?.click();
 expect(open).toHaveBeenCalledWith('https://github.com/soizo/obsidian-fold-stop', '_blank');
 open.mockRestore();
});

it('updates the effective rule row after a folder path changes', () => {
 const app = App.createConfigured__({ files: { 'Archive/A.md': '# A' } });
 vi.spyOn(app.workspace, 'getActiveFile').mockReturnValue({ path: 'Archive/A.md' } as never);
 const plugin = new HrFoldStopPlugin(app as never, manifest as never);
 const tab = new HrFoldStopSettingTab(app as never, plugin);
 const definition = tab.getSettingDefinitions().find(item => 'name' in item && item.name === 'Effective rule');
 const setting = new Setting(document.createElement('div'));
 if (!definition || !('render' in definition) || !definition.render) throw new Error('Missing effective rule row');
 const cleanup = definition.render(setting, {} as never);
 expect(setting.descEl.textContent).toContain('the vault toggle');
 plugin.settings.folders = [{ folder: 'Archive', enabled: false }];
 tab.refreshEffectiveRule();
 expect(setting.descEl.textContent).toContain('off');
 expect(setting.descEl.textContent).toContain('folder Archive');
 cleanup?.();
 vi.restoreAllMocks();
});
