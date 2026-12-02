# obsidian-fold-stop

## 1.7.0

### Minor Changes

- A `%% fold-stop %%` line now counts only when a blank line is above or below it. Markers glued to text on both sides are ignored in Live Preview and Source mode, exactly as in reading mode, so a note folds the same way in every mode.
- The README states the rule with an example in both the reading mode and end marker sections.

## 1.6.0

### Minor Changes

- The end marker word is a setting. `Marker word` defaults to `fold-stop`; set it to `fold` and only `%% fold %%` ends a fold, so `%% fold-stop %%` can stay an ordinary comment. One word, any case, with the optional digit after it.
- Other `%% ... %%` comments never end a fold, whichever word the setting has.

## 1.5.0

### Minor Changes

- The horizontal rule stop is now its own setting. `Stop folds at horizontal rules` can be turned off while end markers keep working, and `Fold Stop` is the vault toggle that turns everything off.
- Clearer descriptions for every setting row.

## 1.4.1

### Patch Changes

- The plugin author is soizo, with a link to the fork.
- Remove the What's new tab, its command and its setting. Enabling the plugin opens no extra page.
- Replace the NoteMods card with a GitHub row that opens this plugin's repository in the browser.

## 1.4.0

### Minor Changes

- Fold Stop works in reading mode. The fold arrow on a heading hides the blocks up to the first top-level rule or `%% fold-stop %%` marker, so the rule, the marker and the text after it stay visible. A heading without a boundary keeps the built-in reading-mode fold.
- The two settings and the `Restore normal folding in this note` command apply to reading mode as well.

## 1.3.1

### Patch Changes

- The plugin id and the install folder are now `obsidian-fold-stop`; rename `.obsidian/plugins/hr-fold-stop` to keep saved settings.
- Ship a readable, unminified `main.js`.

## 1.3.0

### Minor Changes

- Every feature is free: folder rules, the override property and the effective rule panel no longer need a sponsorship.
- Remove the Pro UI, the GitHub account sign-in and the sponsorship check. The plugin makes no network requests.

## 1.2.4

### Patch Changes

- The Sponsor button now opens the NoteMods one-time tier.

## 1.2.3

### Patch Changes

- The Pro notice of Fold Stop now says that one payment turns on Pro in every NoteMods plugin.

## 1.2.2

### Patch Changes

- The Sponsor on GitHub button of Fold Stop now opens the one-time payment tab of GitHub Sponsors.

## 1.2.1

### Patch Changes

- 78ecea4: Add folder, the folder rule controls and the override property field are no longer grey for a free user. Each one shows how to get Pro, with a Sponsor on GitHub button, and changes no setting.

## 1.2.0

### Minor Changes

- Add end markers: a `%% fold-stop %%` comment line ends a heading fold without a divider line, and `%% fold-stop 4 %%` ends only the folds of level 4 headings and deeper.

## 1.1.0

### Minor Changes

- After a minor or major update, Fold Stop opens one What's new tab in the background. The tab and settings card suggest other NoteMods plugins and Zovo Chat and link to notemods.com for feedback ([privacy](https://notemods.com/privacy/)). The tab sends no data. Turn the tab off in Settings. Add the Send feedback command. The plugin makes no new network requests.

## 1.0.2

### Patch Changes

- 85e6f8b: Treat a GitHub sponsorship reply without an amount as a failed check, not a refusal, and stop the GitHub sign in when the settings close or the plugin unloads.

## 1.0.1

### Patch Changes

- 9160eae: Keep the folds of open notes when a sponsorship check does not change Pro, make the restore command expand only its own note, and keep the restore choice when a note is renamed.
