# Fold Stop

Stop heading folds at horizontal rules so the next section stays visible.

Fold Stop keeps the section after a divider visible when you fold its heading. It works in Live Preview, Source mode and reading mode, and uses Obsidian's own fold controls, so folding changes the view and not the saved note text.

This is a fork of [the original Fold Stop](https://github.com/theluckystrike/hr-fold-stop) with every feature free: no account, no sponsorship and no network requests.

## Quick start

Paste this into a note:

```markdown
## Plan

This line hides.

---

This line stays visible.
```

It uses Obsidian's editor fold controls in Live Preview and Source mode. Select the fold arrow next to the heading, or put the cursor in the heading and run `Toggle fold on the current line` from the command palette. The body of the heading hides. The rule and the text after it stay visible.

## Features

### Fold stops at the first top-level horizontal rule

With a heading, body, blank line, `---`, and tail, folding the heading hides the body. The rule and tail stay visible.

<img src="docs/obsidian-fold-stop.gif" width="720" alt="A heading folds, the rule and the tail section stay visible, then the heading unfolds again.">
<img src="docs/fold-stop.png" width="720" alt="The heading body is hidden, and the tail section stays visible.">

### Child headings fold with their parent

Child headings fold with their parent down to the rule. For example, folding `# A` hides a later `## Child` and its body. The rule and the tail stay visible. A next heading of equal or higher level ends the fold first. A Setext heading can also end a fold by its level.

<img src="docs/fold-child.png" width="720" alt="A heading with a child folds both, and the fold stops at the asterisk rule.">

### Rule-like text inside code and frontmatter is ignored

Fold Stop reads the structure of the note first. Three kinds of rule-like text do not end a fold:

- A `---` line inside a fenced code block. The fence starts with three backticks or tildes and ends at a closing fence.
- A `---` line in indented code (four or more spaces after a blank line).
- The `---` delimiters of YAML frontmatter at the start of a note.

A Setext heading underline is part of that heading, not a rule. A later top-level rule can still end the parent fold. Rules inside list items, quotes, and callouts are outside the top-level scope.

<img src="docs/fold-code.png" width="720" alt="A note with a code fence and a rule. The fold stops at the real rule only.">

### Reading mode

Reading mode folds a heading by hiding every block until the next heading of the same or a higher level. Fold Stop moves that stop to the first top-level rule or `%% fold-stop %%` marker instead, so the rule, the marker and the text after it stay visible. Select the fold arrow next to the heading as usual, and select it again to unfold. The two settings below apply to reading mode as well, and `Restore normal folding in this note` also drops the reading-mode fold.

Only headings with a boundary change: a heading with no rule, marker or equal-level heading after it keeps the built-in reading-mode fold.

Reading mode hides whole paragraphs, and comments are invisible in it. Put a blank line above or below a `%% fold-stop %%` line, so the marker stands in a block of its own:

```markdown
### P~7~
body line
%% fold-stop %%

This line stays visible.
```

With no blank line above or below, the marker shares one paragraph with the text around it, and reading mode hides that whole paragraph, tail included. The editor has no such limit because it folds by line number, which is why the same note can stop at the marker in Live Preview and Source mode but not in reading mode. Add one blank line and both modes agree.

### End markers

To end a section without a divider line, add the comment line `%% fold-stop %%`. The heading fold stops before it, and the text after it stays visible. `%% fold-stop 4 %%` ends only the folds of level 4 headings and deeper, so a parent H3 folds past it. A marker counts only on its own top-level line, not in code, lists, quotes or an open comment.

In reading mode, keep a blank line after the marker, as described under [Reading mode](#reading-mode).

The word between the `%%` marks is a setting, so `%% fold-stop %%` never has to collide with a comment you already use. Change `Marker word` to `fold` and only `%% fold %%` ends a fold; `%% fold-stop %%` becomes an ordinary comment again. One word, any case, with the optional digit after it. Lines that hold other comments, such as `%% todo %%`, never end a fold.

<img src="docs/fold-marker.png" width="720" alt="A folded heading, the fold-stop marker line and the visible text after it.">

### Vault toggle and restore command

A single setting sets the default folding rule for the vault. Folder rules and note properties can override this default. With that default off and no override, Obsidian uses normal folding. Changes to rules expand stored folds so the next fold uses the new rule. The command `Restore normal folding in this note` unfolds the active note and lets Obsidian fold it the normal way from then on. This choice lasts until settings change or the plugin reloads. The command changes no note text.

<img src="docs/settings.png" width="720" alt="The settings tab of Fold Stop with the vault toggle.">

### Folder rules

<img src="docs/fold-rules.png" width="720" alt="The settings with folder rules and the effective rule panel.">
Fold Stop saves folder rules. Each rule names a folder and says whether Fold Stop is active there. When more than one rule matches, the longest folder path wins: a rule for `Archive` off and one for `Archive/Active` on means notes in `Archive/Active` use Fold Stop and the rest of `Archive` uses normal folding.

### Note override property

<img src="docs/fold-override.png" width="720" alt="A note with the override property set, and the effective rule panel that shows the override.">
One Boolean note property overrides the folder rule. The default property name is `fold-stop`; you can change it in settings. A note with `fold-stop: true` uses Fold Stop even when a folder rule turns it off; `fold-stop: false` gives normal folding. The settings panel shows the rule that the active note uses now, and where it comes from.


## Install

After Fold Stop is listed in the community directory, open Settings, then Community plugins, then Browse, and search for "Fold Stop". Select Install, then Enable.

After a release is available, download `main.js`, `manifest.json` and `styles.css` from the latest release. Put the three files in `<vault>/.obsidian/plugins/obsidian-fold-stop/`. Restart Obsidian or reload the list of community plugins, then turn on Fold Stop.

Fold Stop needs Obsidian 1.13.4 or later. The plugin saves folding settings in the vault configuration folder.

## Usage

1. Open a note with a heading and a `---` line later in the note.
2. Select the fold arrow next to the heading, or put the cursor in the heading and run `Toggle fold on the current line` from the command palette.
3. The body of the heading hides. The rule and the text after it stay visible.
4. Select the fold arrow again to unfold.

In reading mode, select the fold arrow next to the heading. The same boundary applies, so the rule and the text after it stay visible. Read [Reading mode](#reading-mode) for the details.

To go back to normal folding in one note, run `Restore normal folding in this note` from the command palette. Change the default vault rule in Settings, then Fold Stop.

## Settings

The settings tab ends with a GitHub row. Select `open in browser` to open this plugin's repository at [github.com/soizo/obsidian-fold-stop](https://github.com/soizo/obsidian-fold-stop). The plugin sends nothing.

| Setting | Default | What it does |
| --- | --- | --- |
| Fold Stop | On | The vault toggle. Off means normal folding here, while a folder rule can still turn Fold Stop on for one folder. |
| Stop folds at horizontal rules | On | A heading fold stops before the first top-level `---`, so the divider and the text after it stay visible. Off folds only at headings and end markers. |
| Stop folds at end markers | On | A heading fold stops at a line that holds only `%% fold-stop %%`. A digit, as in `%% fold-stop 4 %%`, makes level 3 headings pass it and stops level 4 and deeper. |
| Marker word | `fold-stop` | The word between the `%%` marks that ends a fold, for example `%% fold %%`. One word, any case, with an optional digit after it. |
| Folder rules | Empty | One row per folder: on keeps Fold Stop there, off folds normally. The longest matching path wins. |
| Override property | `fold-stop` | The note property that beats the folder rule: `fold-stop: true` keeps Fold Stop, `false` folds normally. |
| Effective rule panel | Shown | Shows the rule that the active note uses and its source. |
| GitHub | — | Opens the plugin repository in the browser. |

Every setting is available without an account. Select Add folder, enter a path relative to the vault root, then use the toggle for that row. Use Remove to delete the rule. Folder paths are case sensitive.

## FAQ

### Does Fold Stop change my notes?

No. The plugin reads the note text and controls folding in the editor. It writes nothing to your notes.

### Which rules end a fold?

Use three or more matching `-`, `*`, or `_` marks, with optional spaces between them. The parser must read the line as a top-level thematic rule. The code, frontmatter, Setext, list, and quote limits above apply.

### What happens with two rules in one section?

The fold stops at the first one. The text between the two rules stays visible.

### Can editing expand a fold?

Edits inside hidden text can expand a fold through the normal editor behavior. Fold again to use the current boundary.

## Free features and network

Every feature is free in this fork. There is no paid tier, no sign-in and no license check, so the plugin makes no network requests at all. It sends no note content, file names or other vault data, and it has no telemetry. Your notes stay readable and editable whether the plugin is on or off.

The original plugin is by Michael Lip, at [theluckystrike/hr-fold-stop](https://github.com/theluckystrike/hr-fold-stop).

## Support

Report a bug or ask for a feature in the issue tracker of this repository. The original plugin lives at [theluckystrike/hr-fold-stop](https://github.com/theluckystrike/hr-fold-stop).

## License

MIT. The bundled Lezer Markdown parser also uses MIT; see THIRD_PARTY_NOTICES.md.

## Community

Questions, bugs or plugin ideas? Talk to me and other Obsidian users in [Zovo Chat](https://t.me/+k2MM-BIc7SQ5OWM0) on Telegram. It has a topic for these plugins. You can also open an issue here.
