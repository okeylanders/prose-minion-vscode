/**
 * The drawing policy (ADR 2026-12-09 D2), pure: what a sanitized drawing may
 * keep, how it is sized, and how it becomes an image. The webview applies it
 * over the browser's parse after DOMPurify; the HTML export applies it over
 * `saxes`. Both call these functions, so the bubble and the export draw alike.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  WORKSHOP_DRAWING_SVG_ATTRIBUTES,
  WORKSHOP_DRAWING_SVG_ELEMENTS
} from '@shared/constants/workshopDrawings';

/** Why a block shows as the code it was (D2). Closed: each has one host line. */
export type WorkshopDrawingRefusal = 'too-large' | 'unreadable' | 'too-long-diagram' | 'unsupported-diagram' | 'not-rendered';

export type WorkshopDrawingOutcome = 'drawn' | WorkshopDrawingRefusal;

/** The host line under a block that was not drawn. */
export function workshopDrawingNotDrawnLine(reason: WorkshopDrawingRefusal): string {
  switch (reason) {
    case 'too-large':
      return `Not drawn: this drawing is larger than the ${Math.round(PROMPT_BUDGETS.workshopDrawings.svgBytes / 1024)} KB Prose Minion draws.`;
    case 'unreadable':
      return "Not drawn: this drawing couldn't be read as SVG.";
    case 'too-long-diagram':
      return `Not drawn: this diagram is longer than the ${PROMPT_BUDGETS.workshopDrawings.mermaidCharacters.toLocaleString('en-US')} characters Prose Minion draws.`;
    case 'unsupported-diagram':
      return "Not drawn: Prose Minion draws flowcharts and sequence, state, timeline, mind map, quadrant and journey diagrams.";
    case 'not-rendered':
      return "Not drawn: this diagram couldn't be drawn.";
    default: {
      const unknown: never = reason;
      return unknown;
    }
  }
}

/** UTF-8 bytes, counted without `TextEncoder` so both hosts agree. */
export function workshopDrawingBytes(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export function workshopDrawingTooLarge(text: string, maxBytes: number = PROMPT_BUDGETS.workshopDrawings.svgBytes): boolean {
  return workshopDrawingBytes(text) > maxBytes;
}

/** A ` ```mermaid ` block over its character bound (D7). */
export function workshopMermaidTooLarge(source: string): boolean {
  return source.length > PROMPT_BUDGETS.workshopDrawings.mermaidCharacters;
}

export function isWorkshopDrawingElement(name: string): boolean {
  return WORKSHOP_DRAWING_SVG_ELEMENTS.has(name.toLowerCase());
}

const FRAGMENT_REF = /^#[A-Za-z_][\w.:-]*$/;
const URL_FUNCTION = /url\s*\(/gi;
const FRAGMENT_URL_ARGUMENT = /^\s*(['"]?)#[A-Za-z_][\w.:-]*\1\s*\)/;

/** Every `url(` in the text names a same-document `#fragment`, and nothing else. */
export function workshopDrawingUrlsAreFragments(text: string): boolean {
  for (const match of text.matchAll(URL_FUNCTION)) {
    const after = text.slice((match.index ?? 0) + match[0].length);
    if (!FRAGMENT_URL_ARGUMENT.test(after)) {
      return false;
    }
  }
  return true;
}

/**
 * CSS that loads nothing: no `url(` but `url(#…)`, no `@import`,
 * `@font-face`, `image-set(`, `src(`, `expression(` or binding, and no
 * backslash, so an escape cannot spell any of them in disguise.
 */
export function workshopDrawingCssLoadsNothing(css: string): boolean {
  const lower = css.toLowerCase();
  if (lower.includes('\\')) {
    return false;
  }
  if (['@import', '@font-face', 'image-set(', 'src(', 'expression(', '-moz-binding', 'behavior:'].some((word) => lower.includes(word))) {
    return false;
  }
  return workshopDrawingUrlsAreFragments(lower);
}

/** Whether an attribute (name lowercased by the caller's parser or here) may stay, with this value. */
export function workshopDrawingAttributeAllowed(name: string, value: string): boolean {
  const lower = name.toLowerCase();
  if (!WORKSHOP_DRAWING_SVG_ATTRIBUTES.has(lower)) {
    return false;
  }
  if (lower === 'href' || lower === 'xlink:href') {
    return FRAGMENT_REF.test(value.trim());
  }
  if (lower === 'style') {
    return workshopDrawingCssLoadsNothing(value);
  }
  return workshopDrawingUrlsAreFragments(value);
}

/**
 * A root with a `viewBox` and no fixed `width` (none, or a percentage, as
 * Mermaid writes) takes the `viewBox`'s size, so the image has an intrinsic
 * size the bubble can scale down (D2.4). Returns the attributes to set, or
 * undefined when the root needs none.
 */
export function workshopDrawingIntrinsicSize(
  width: string | null | undefined,
  viewBox: string | null | undefined
): { width: string; height: string } | undefined {
  const fixed = (width ?? '').trim();
  if ((fixed !== '' && !fixed.endsWith('%')) || !viewBox) {
    return undefined;
  }
  const parts = viewBox.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part)) || parts[2] <= 0 || parts[3] <= 0) {
    return undefined;
  }
  return { width: String(parts[2]), height: String(parts[3]) };
}

/** Alt text from the root's `<title>`: one line, bounded, else "Drawing". */
export function workshopDrawingAlt(title: string | null | undefined): string {
  const line = (title ?? '').replace(/\s+/g, ' ').trim();
  if (!line) {
    return 'Drawing';
  }
  const limit = PROMPT_BUDGETS.workshopDrawings.altCharacters;
  return line.length <= limit ? line : `${line.slice(0, limit - 1).trimEnd()}…`;
}

/** The image a sanitized drawing becomes: never live markup (D2.4). */
export function workshopDrawingDataUri(sanitizedSvg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitizedSvg)}`;
}
