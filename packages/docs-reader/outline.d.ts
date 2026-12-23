import type { Heading } from "./render.js";

/**
 * Index of the last heading at or above the reading line, or 0 while all of
 * them are still below it. -1 when there are none.
 */
export function activeHeading(tops: number[], line: number): number;

/**
 * Follow the scroll of `root` and report the index of the section being read.
 * `line` is how far down the reader is assumed to be looking, 0 to 1.
 * Returns a function that stops it.
 */
export function trackHeadings(root: HTMLElement, headings: Heading[], onChange: (index: number) => void, line?: number): () => void;

/** Scroll to a heading, smoothly unless the reader asked for less motion. */
export function scrollToHeading(id: string): void;

/** The section to name: -1 above the first heading, the last one at the end of the page. */
export function sectionAt(tops: number[], line: number, atEnd: boolean): number;
