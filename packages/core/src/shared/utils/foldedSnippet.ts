/**
 * A short snippet around a folded-search hit (ADR 2026-10-14's search
 * amendment; ADR 2026-12-15 addendum R8): some text before, the hit, some
 * after, whitespace collapsed, an ellipsis where the body was cut, and never
 * half a surrogate pair. Shared by the Dictionary history's definitions
 * search and the Reports tab's text search, so the two cut alike.
 *
 * Pure.
 */

import type { TextRange } from './foldedTextSearch';

export interface FoldedSnippet {
  before: string;
  hit: string;
  after: string;
}

export interface FoldedSnippetBounds {
  /** Characters of body before the hit. */
  before: number;
  /** Characters of the hit as written, which can run longer than the query. */
  hit: number;
  /** Characters of body after the hit. */
  after: number;
}

const ELLIPSIS = '…';

const collapse = (text: string): string => text.replace(/\s+/g, ' ');
const isLowSurrogate = (unit: number): boolean => unit >= 0xdc00 && unit <= 0xdfff;
const isHighSurrogate = (unit: number): boolean => unit >= 0xd800 && unit <= 0xdbff;

/** A cut never leaves half of a surrogate pair behind. */
function sliceWhole(text: string, start: number, end: number): string {
  let from = Math.max(0, start);
  let to = Math.min(text.length, end);
  if (from < to && from > 0 && isLowSurrogate(text.charCodeAt(from))) {
    from += 1;
  }
  if (to > from && to < text.length && isHighSurrogate(text.charCodeAt(to - 1))) {
    to -= 1;
  }
  return text.slice(from, to);
}

export function foldedSnippet(body: string, hit: TextRange, bounds: FoldedSnippetBounds): FoldedSnippet {
  const beforeStart = hit.start - bounds.before;
  const afterEnd = hit.end + bounds.after;
  const before = collapse(sliceWhole(body, beforeStart, hit.start)).trimStart();
  const after = collapse(sliceWhole(body, hit.end, afterEnd)).trimEnd();
  return {
    before: beforeStart > 0 ? `${ELLIPSIS}${before}` : before,
    hit: collapse(sliceWhole(body, hit.start, Math.min(hit.end, hit.start + bounds.hit))),
    after: afterEnd < body.length ? `${after}${ELLIPSIS}` : after
  };
}
