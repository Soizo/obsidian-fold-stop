// Reading mode: the fold of a heading stops at the rule or the end marker, not at the next heading.
import { afterEach, describe, expect, it } from 'vitest';
import {
	END_ATTR,
	HIDDEN_CLASS,
	LINE_ATTR,
	PATH_ATTR,
	ReadingFoldStop,
	hiddenSections,
	readingStopLine,
} from '../src/reading';
import { scanTopLevel } from '../src/boundaries';
import type { FoldStopConfig } from '../src/extension';

const NOTE = '## Plan\nBody line\n\n%% fold-stop %%\nTail line\n';
const CONFIG: FoldStopConfig = { enabled: true, rules: true, endMarkers: true, marker: 'fold-stop', rule: { vaultEnabled: true, folders: [], overrideProperty: '' } };

describe('reading stop line', () => {
	const scan = scanTopLevel(NOTE);

	it('finds the end marker below the heading', () => {
		expect(readingStopLine(scan, 0, true)).toBe(3);
	});

	it('ignores end markers when the setting is off', () => {
		expect(readingStopLine(scan, 0, false)).toBeNull();
	});

	it('finds a top-level rule', () => {
		expect(readingStopLine(scanTopLevel('# A\nBody\n\n---\nTail\n'), 0, false)).toBe(3);
	});

	it('finds a marker with a custom word', () => {
		expect(readingStopLine(scanTopLevel('# A\nB\n\n%% fold %%\nTail\n'), 0, true, true, 'fold')).toBe(3);
		expect(readingStopLine(scanTopLevel('# A\nB\n\n%% fold %%\nTail\n'), 0, true)).toBeNull();
	});

	it('returns null for a line that is not a heading', () => {
		expect(readingStopLine(scan, 1, true)).toBeNull();
	});

	it('lets an H3 heading fold past a level 4 marker', () => {
		expect(readingStopLine(scanTopLevel('# A\nB\n\n%% fold-stop 4 %%\nTail\n'), 0, true)).toBeNull();
		expect(readingStopLine(scanTopLevel('#### A\nB\n\n%% fold-stop 4 %%\nTail\n'), 0, true)).toBe(3);
	});
});

describe('hidden sections', () => {
	const sections = [
		{ start: 0, end: 0 },
		{ start: 1, end: 1 },
		{ start: 3, end: 3 },
		{ start: 4, end: 5 },
	];

	it('hides the sections after the heading and before the boundary line', () => {
		expect(hiddenSections(sections, 0, 3)).toEqual([1]);
		expect(hiddenSections(sections, 0, 4)).toEqual([1, 2]);
	});

	it('keeps the rule, the marker and the next heading visible', () => {
		expect(hiddenSections(sections, 0, 1)).toEqual([]);
		expect(hiddenSections(sections, 3, 4)).toEqual([]);
	});
});

const instances: ReadingFoldStop[] = [];

afterEach(() => {
	for (const reading of instances.splice(0)) reading.destroy();
	document.body.innerHTML = '';
});

/** A rendered reading view: sizer sections with their source line stamps. */
function render(sections: { start: number; end: number; html: string }[]): HTMLElement {
	const view = document.createElement('div');
	view.className = 'markdown-preview-view';
	const sizer = document.createElement('div');
	sizer.className = 'markdown-preview-sizer markdown-preview-section';
	sizer.setAttribute(PATH_ATTR, 'A.md');
	view.appendChild(sizer);
	for (const section of sections) {
		const el = document.createElement('div');
		el.setAttribute(LINE_ATTR, String(section.start));
		el.setAttribute(END_ATTR, String(section.end));
		el.setAttribute(PATH_ATTR, 'A.md');
		el.innerHTML = section.html;
		sizer.appendChild(el);
	}
	document.body.appendChild(view);
	return sizer;
}

function indicator(sizer: HTMLElement, index: number): HTMLElement {
	const el = sizer.children[index]?.querySelector('.heading-collapse-indicator');
	if (!(el instanceof HTMLElement)) throw new Error('Missing fold arrow');
	return el;
}

function hidden(sizer: HTMLElement): number[] {
	return Array.from(sizer.children).flatMap((child, index) => (child.classList.contains(HIDDEN_CLASS) ? [index] : []));
}

type Post = (el: HTMLElement, ctx: never) => void;

const DEFAULT_SECTIONS = [
	{ start: 0, end: 0, html: '<h2>Plan<span class="heading-collapse-indicator collapse-icon"></span></h2>' },
	{ start: 1, end: 1, html: '<p>Body line</p>' },
	{ start: 4, end: 4, html: '<p>Tail line</p>' },
];

/** A reading view with one H2, a body paragraph and a tail paragraph, and the post processor. */
function setup(
	config: FoldStopConfig = CONFIG,
	sections = DEFAULT_SECTIONS,
): { reading: ReadingFoldStop; sizer: HTMLElement; arrow: HTMLElement; post: Post } {
	let post: Post | null = null;
	const reading = new ReadingFoldStop(() => config, async (markdown, el) => { el.textContent = markdown; });
	reading.register({
		registerMarkdownPostProcessor: (cb: Post) => { post = cb; },
		registerDomEvent: (target: EventTarget, type: string, cb: EventListener, options?: AddEventListenerOptions) => target.addEventListener(type, cb, options),
		register: () => {},
	} as never);
	instances.push(reading);
	const sizer = render(sections);
	return { reading, sizer, arrow: indicator(sizer, 0), post: (el, ctx) => post?.(el, ctx) };
}

/** The note text reaches the instance through the post processor, as it does in a real render. */
function scan(sizer: HTMLElement, post: Post, text = NOTE): void {
	post(sizer.firstElementChild as HTMLElement, { sourcePath: 'A.md', getSectionInfo: () => ({ text, lineStart: 0, lineEnd: 0 }) } as never);
}

function click(el: HTMLElement): MouseEvent {
	const event = new MouseEvent('click', { bubbles: true, cancelable: true });
	el.dispatchEvent(event);
	return event;
}

describe('reading mode fold arrow', () => {
	it('hides the body up to the end marker and keeps the tail', () => {
		const { reading, sizer, arrow, post } = setup();
		scan(sizer, post);
		const event = click(arrow);
		expect(event.defaultPrevented).toBe(true);
		expect(hidden(sizer)).toEqual([1]);
		expect(arrow.classList.contains('is-collapsed')).toBe(true);
		expect(click(arrow).defaultPrevented).toBe(true);
		expect(hidden(sizer)).toEqual([]);
	});

	it('uses the built-in fold when the heading has no boundary', () => {
		const { sizer, arrow, post } = setup({ ...CONFIG, endMarkers: false, rule: { ...CONFIG.rule, vaultEnabled: false } });
		scan(sizer, post);
		const event = click(arrow);
		expect(event.defaultPrevented).toBe(false);
		expect(hidden(sizer)).toEqual([]);
	});

	it('renders the text after a marker that shares a block with the marker', () => {
		// No blank lines: the marker is inside the same rendered paragraph as the text after it.
		const { reading, sizer, arrow, post } = setup(CONFIG, [
			{ start: 0, end: 0, html: '<h2>Plan<span class="heading-collapse-indicator collapse-icon"></span></h2>' },
			{ start: 1, end: 4, html: '<p>Body line<br>More line<br>Tail line</p>' },
		]);
		scan(sizer, post, '## Plan\nBody line\nMore line\n%% fold-stop %%\nTail line\n');
		click(arrow);
		expect(hidden(sizer)).toEqual([1]);
		const suffix = sizer.querySelector('.fold-stop-suffix');
		expect(suffix?.textContent).toBe('Tail line');
		expect(suffix?.previousElementSibling).toBe(sizer.children[1]);
		reading.restore('A.md');
		expect(sizer.querySelector('.fold-stop-suffix')).toBeNull();
	});

	it('drops the fold on restore', () => {
		const { reading, sizer, arrow, post } = setup();
		scan(sizer, post);
		click(arrow);
		expect(arrow.classList.contains('is-collapsed')).toBe(true);
		reading.restore('A.md');
		expect(hidden(sizer)).toEqual([]);
		expect(arrow.classList.contains('is-collapsed')).toBe(false);
	});
});
