// Fold Stop in reading mode. Obsidian folds a heading in reading mode by hiding every following
// section until the next heading of the same or a higher level. That range is internal, so this
// module drives its own collapse on the rendered sections: a click on the heading's fold arrow
// hides the sections up to the first top-level rule or `%% fold-stop %%` marker instead.
//
// The rendered sections are plain divs in `.markdown-preview-sizer`. The post processor stamps the
// source line range of each section, so a click can be matched to the note text and folded with the
// same boundary code the editor uses.
import type { MarkdownPostProcessorContext, Plugin } from 'obsidian';
import { foldStopLine, scanTopLevel, type ScanLine } from './boundaries';
import type { FoldStopConfig } from './extension';
import { effectiveRuleForPath } from './rules';

/** Set on a section that the fold hides. */
export const HIDDEN_CLASS = 'fold-stop-hidden';
/** Source line range and file of a rendered section, stamped by the post processor. */
export const LINE_ATTR = 'data-fold-stop-line';
export const END_ATTR = 'data-fold-stop-end';
export const PATH_ATTR = 'data-fold-stop-path';

export interface ReadingSection {
	start: number;
	end: number;
}

/** Line index of the boundary after the heading, or null when there is none. */
export function readingStopLine(scan: ScanLine[], headingLine: number, endMarkers: boolean, rules = true, marker = 'fold-stop'): number | null {
	const line = scan[headingLine];
	if (!line || line.kind !== 'heading') return null;
	return foldStopLine(scan, headingLine, line.level, endMarkers, rules, marker);
}

/**
 * Indexes of the sections a collapsed heading hides: after the heading and before the boundary line,
 * the same text the editor fold hides. The rule, the marker and the next heading stay visible.
 */
export function hiddenSections(sections: readonly ReadingSection[], headingLine: number, stop: number): number[] {
	const out: number[] = [];
	sections.forEach((section, index) => {
		if (section.start > headingLine && section.start < stop) out.push(index);
	});
	return out;
}

/** The direct child of the preview sizer that holds this element, or null outside a rendered preview. */
export function sectionOf(el: HTMLElement): HTMLElement | null {
	const sizer = el.closest<HTMLElement>('.markdown-preview-sizer');
	if (!sizer) return null;
	let current: HTMLElement | null = el;
	while (current && current.parentElement !== sizer) current = current.parentElement;
	return current && current !== sizer ? current : null;
}

/** The heading of a section, or null when the section does not start with one. */
function headingOf(section: HTMLElement): HTMLElement | null {
	const first = section.firstElementChild;
	return first && first.instanceOf(HTMLElement) && /^H[1-6]$/.test(first.tagName) ? first : null;
}

function sizerSections(sizer: HTMLElement): HTMLElement[] {
	return Array.from(sizer.children).filter((child): child is HTMLElement => child.instanceOf(HTMLElement));
}

function lineOf(section: HTMLElement): number | null {
	if (!section.hasAttribute(LINE_ATTR)) return null;
	const value = Number(section.getAttribute(LINE_ATTR));
	return Number.isFinite(value) ? value : null;
}

interface NoteCache {
	text: string;
	scan: ScanLine[];
}

/** Owns the reading-mode collapse state of each note in this session. */
export class ReadingFoldStop {
	private readonly scans = new Map<string, NoteCache>();
	/** Collapsed headings per note, as zero-based source line indexes. */
	private readonly collapsed = new Map<string, Set<number>>();
	private readonly observed = new WeakSet<HTMLElement>();
	private observer: MutationObserver | null = null;

	constructor(private readonly getConfig: (path: string) => FoldStopConfig) {}

	/** Adds the reading-mode post processor and the fold-arrow click handler. */
	register(plugin: Plugin): void {
		plugin.registerMarkdownPostProcessor((el, ctx) => this.stamp(el, ctx));
		// Capture phase, so the click never reaches the built-in heading fold of Obsidian.
		plugin.registerDomEvent(activeDocument, 'click', event => this.onClick(event), { capture: true });
		plugin.register(() => this.destroy());
	}

	/** Drops every collapse after a settings change, so the next click uses the new rule. */
	reset(): void {
		this.collapsed.clear();
		for (const sizer of Array.from(activeDocument.querySelectorAll<HTMLElement>('.markdown-preview-sizer'))) this.apply(sizer);
	}

	/** Drops the collapses of one note, for the restore command. */
	restore(path: string): void {
		if (!this.collapsed.get(path)?.size) return;
		this.collapsed.get(path)!.clear();
		for (const sizer of Array.from(activeDocument.querySelectorAll<HTMLElement>('.markdown-preview-sizer'))) {
			if (sizer.getAttribute(PATH_ATTR) === path) this.apply(sizer);
		}
	}

	destroy(): void {
		this.observer?.disconnect();
		this.observer = null;
		for (const sizer of Array.from(activeDocument.querySelectorAll<HTMLElement>('.markdown-preview-sizer'))) {
			for (const section of sizerSections(sizer)) {
				section.classList.remove(HIDDEN_CLASS);
				headingOf(section)?.querySelector('.heading-collapse-indicator')?.classList.remove('is-collapsed');
			}
			sizer.removeAttribute(PATH_ATTR);
		}
		this.collapsed.clear();
		this.scans.clear();
	}

	private stamp(el: HTMLElement, ctx: MarkdownPostProcessorContext): void {
		// The post processor runs before Obsidian inserts the block into the preview, so the
		// section has no parent yet. Read the line range now and stamp the element next tick.
		const info = ctx.getSectionInfo(el);
		if (!info) return;
		const { sourcePath } = ctx;
		const { lineStart, lineEnd, text } = info;
		const changed = this.remember(sourcePath, text);
		window.setTimeout(() => this.attach(el, sourcePath, lineStart, lineEnd, changed), 0);
	}

	private attach(el: HTMLElement, path: string, start: number, end: number, changed: boolean): void {
		const section = sectionOf(el);
		const sizer = section?.parentElement;
		if (!section || !sizer) return;
		section.setAttribute(LINE_ATTR, String(start));
		section.setAttribute(END_ATTR, String(end));
		section.setAttribute(PATH_ATTR, path);
		sizer.setAttribute(PATH_ATTR, path);
		this.observe(sizer);
		// A rerender of one section must not leave a fold open over unseen text.
		if (changed || this.collapsed.get(path)?.size) this.apply(sizer);
	}

	/** Reads the note text again when it changed, and forgets the collapses of the old text. */
	private remember(path: string, text: string): boolean {
		const cached = this.scans.get(path);
		const changed = cached?.text !== text;
		if (changed) this.scans.set(path, { text, scan: scanTopLevel(text) });
		const lines = this.collapsed.get(path);
		if (!lines) this.collapsed.set(path, new Set());
		else if (changed) lines.clear();
		return changed;
	}

	private observe(sizer: HTMLElement): void {
		if (this.observed.has(sizer)) return;
		this.observed.add(sizer);
		this.observer ??= new MutationObserver(records => {
			const seen = new Set<HTMLElement>();
			for (const record of records) {
				const target = record.target;
				if (target.instanceOf(HTMLElement) && target.classList.contains('markdown-preview-sizer') && !seen.has(target)) {
					seen.add(target);
					this.apply(target);
				}
			}
		});
		this.observer.observe(sizer, { childList: true });
	}

	/** Shows the sections of a fold again and hides the ones the current rule says. */
	private apply(sizer: HTMLElement): void {
		const sections = sizerSections(sizer);
		for (const section of sections) section.classList.remove(HIDDEN_CLASS);
		const path = sizer.getAttribute(PATH_ATTR) ?? '';
		const note = this.scans.get(path);
		const lines = this.collapsed.get(path);
		const config = path ? this.getConfig(path) : null;
		const active = !!config && config.enabled && effectiveRuleForPath(config.rule, path, config.noteOverride).active;
		const stopFor = (line: number): number | null => (active && config && note ? readingStopLine(note.scan, line, config.endMarkers, config.rules, config.marker) : null);
		for (const section of sections) {
			const indicator = headingOf(section)?.querySelector('.heading-collapse-indicator');
			const start = lineOf(section);
			if (indicator && start !== null) indicator.classList.toggle('is-collapsed', lines?.has(start) === true);
		}
		if (!lines?.size || !note) return;
		const ranges: ReadingSection[] = sections.map(section => {
			const start = lineOf(section) ?? -1;
			const end = Number(section.getAttribute(END_ATTR) ?? NaN);
			return { start, end: Number.isFinite(end) ? end : start };
		});
		for (const line of lines) {
			const stop = stopFor(line);
			if (stop === null) continue;
			for (const index of hiddenSections(ranges, line, stop)) sections[index]?.classList.add(HIDDEN_CLASS);
		}
	}

	private onClick(event: MouseEvent): void {
		if (event.button !== 0 || event.defaultPrevented) return;
		const target = event.target as HTMLElement | null;
		const indicator = target?.closest?.('.heading-collapse-indicator');
		if (!indicator || !indicator.closest('.markdown-preview-view')) return;
		const heading = indicator.parentElement;
		if (!heading || !/^H[1-6]$/.test(heading.tagName)) return;
		const section = sectionOf(heading);
		const sizer = section?.parentElement;
		const path = sizer?.getAttribute(PATH_ATTR) ?? '';
		const start = section ? lineOf(section) : null;
		const note = this.scans.get(path);
		if (!section || !sizer || !path || start === null || !note) return;
		const config = this.getConfig(path);
		if (!config.enabled || !effectiveRuleForPath(config.rule, path, config.noteOverride).active) return;
		const stop = readingStopLine(note.scan, start, config.endMarkers, config.rules, config.marker);
		if (stop === null) return;
		// The built-in fold is open: its sections contain no marker of ours, so leave it alone.
		if (section.classList.contains('is-collapsed')) return;
		const lines = this.collapsed.get(path) ?? new Set<number>();
		this.collapsed.set(path, lines);
		if (lines.has(start)) lines.delete(start);
		else lines.add(start);
		event.preventDefault();
		event.stopPropagation();
		this.apply(sizer);
	}
}

/** Reading-mode Fold Stop for one plugin instance. */
export function readingFoldStop(getConfig: (path: string) => FoldStopConfig): ReadingFoldStop {
	return new ReadingFoldStop(getConfig);
}
