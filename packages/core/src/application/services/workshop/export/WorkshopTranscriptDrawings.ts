/**
 * Drawings in the styled-HTML transcript (ADR 2026-12-09 D6). The extension
 * host has no DOM for DOMPurify, so a ` ```svg ` block is sanitized here over
 * `saxes` against the same policy the bubble applies: allowlisted elements
 * and attributes only, each value checked, then re-serialized. It is drawn as
 * an image from a `data:` URI (the page's policy allows `img-src data:` and
 * nothing else), so a gap here still never becomes live markup in the file.
 *
 * Over the bound, or not well-formed, the block stays escaped code with the
 * bubble's host line. Top-level fences only, as in the bubble (D1).
 */

import { SaxesParser, type SaxesTagNS } from 'saxes';
import type { Marked, Token, TokensList, Tokens } from 'marked';
import { SVG_NAMESPACE, WORKSHOP_DRAWING_FENCE_LANGUAGES } from '@shared/constants/workshopDrawings';
import {
  isWorkshopDrawingElement,
  workshopDrawingAlt,
  workshopDrawingAttributeAllowed,
  workshopDrawingCssLoadsNothing,
  workshopDrawingDataUri,
  workshopDrawingIntrinsicSize,
  workshopDrawingNotDrawnLine,
  workshopDrawingTooLarge,
  type WorkshopDrawingRefusal
} from '@shared/utils/workshopDrawingPolicy';
import { startsMarkdownSection } from '@/utils/markdownFences';

export type WorkshopTranscriptDrawing =
  | { readonly kind: 'drawn'; readonly svg: string; readonly alt: string }
  | { readonly kind: 'not-drawn'; readonly reason: WorkshopDrawingRefusal };

const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink';

interface OpenElement {
  readonly kept: boolean;
  readonly local: string;
  /** Where a kept `<style>` began in the output, so one that loads anything can be cut whole. */
  readonly start: number;
}

/** Sanitize one block's text on the host: the bubble's policy, over `saxes`. */
export function sanitizeWorkshopTranscriptSvg(source: string): WorkshopTranscriptDrawing {
  if (workshopDrawingTooLarge(source)) {
    return { kind: 'not-drawn', reason: 'too-large' };
  }
  const out: string[] = [];
  const open: OpenElement[] = [];
  let rootNamespace: string | undefined;
  let title: string | undefined;
  let titleText: string[] | undefined;
  let styleText: string[] | undefined;
  let failed = false;
  const parser = new SaxesParser({ xmlns: true });
  parser.on('error', () => { failed = true; });
  parser.on('opentag', (tag: SaxesTagNS) => {
    const parent = open[open.length - 1];
    if (!parent) {
      if (tag.local !== 'svg' || (tag.uri !== SVG_NAMESPACE && tag.uri !== '')) {
        failed = true;
        return;
      }
      rootNamespace = tag.uri;
    }
    const kept = (parent?.kept ?? true) && tag.uri === rootNamespace && isWorkshopDrawingElement(tag.local)
      && !(parent?.local === 'style');
    open.push({ kept, local: tag.local.toLowerCase(), start: out.length });
    if (!kept) {
      return;
    }
    out.push(`<${tag.local}${parent ? '' : ` xmlns="${SVG_NAMESPACE}"`}${keptAttributes(tag, !parent)}>`);
    if (tag.local.toLowerCase() === 'style') styleText = [];
    if (open.length === 2 && tag.local === 'title' && title === undefined) titleText = [];
  });
  const onText = (text: string): void => {
    const current = open[open.length - 1];
    if (!current?.kept) {
      return;
    }
    out.push(escapeXml(text));
    styleText?.push(text);
    titleText?.push(text);
  };
  parser.on('text', onText);
  parser.on('cdata', onText);
  parser.on('closetag', (tag: SaxesTagNS) => {
    const closing = open.pop();
    if (!closing?.kept) {
      return;
    }
    out.push(`</${tag.local}>`);
    if (closing.local === 'style') {
      if (!workshopDrawingCssLoadsNothing((styleText ?? []).join(''))) out.length = closing.start;
      styleText = undefined;
    }
    if (titleText && open.length === 1) {
      title = titleText.join('');
      titleText = undefined;
    }
  });
  try {
    parser.write(source).close();
  } catch {
    failed = true;
  }
  if (failed || rootNamespace === undefined || open.length > 0) {
    return { kind: 'not-drawn', reason: 'unreadable' };
  }
  return { kind: 'drawn', svg: out.join(''), alt: workshopDrawingAlt(title) };
}

function keptAttributes(tag: SaxesTagNS, root: boolean): string {
  const kept: Array<[string, string]> = [];
  for (const attribute of Object.values(tag.attributes)) {
    if (attribute.prefix === 'xmlns' || attribute.name === 'xmlns') continue;
    // `xlink:href` is written as SVG 2's `href`; any other prefixed name is dropped.
    const name = attribute.uri === XLINK_NAMESPACE && attribute.local === 'href'
      ? 'href'
      : attribute.prefix ? '' : attribute.name;
    if (name && workshopDrawingAttributeAllowed(name, attribute.value) && !kept.some(([seen]) => seen === name)) {
      kept.push([name, attribute.value]);
    }
  }
  if (root) {
    const value = (key: string): string | undefined => kept.find(([name]) => name === key)?.[1];
    const size = workshopDrawingIntrinsicSize(value('width'), value('viewBox'));
    if (size) kept.push(['width', size.width], ['height', size.height]);
  }
  return kept.map(([name, value]) => ` ${name}="${escapeXml(value)}"`).join('');
}

/** The block as the page shows it: the picture, or the code it was with the host line. */
export function renderWorkshopTranscriptDrawing(source: string): string {
  const drawing = sanitizeWorkshopTranscriptSvg(source);
  if (drawing.kind === 'drawn') {
    return `<figure class="pm-ws-drawing"><img src="${escapeXml(workshopDrawingDataUri(drawing.svg))}" alt="${
      escapeXml(drawing.alt)}"></figure>`;
  }
  return `<div class="pm-ws-drawing-fallback"><pre><code class="language-svg">${escapeXml(source)}</code></pre>` +
    `<p class="pm-ws-drawing-note">${escapeXml(workshopDrawingNotDrawnLine(drawing.reason))}</p></div>`;
}

/**
 * Markdown to HTML with top-level drawing fences drawn: the same splitting as
 * the bubble's `fencedBlocks` (a fence's body ends at its first section line,
 * and the rest is read again as Markdown).
 */
export function renderWorkshopTranscriptMarkdownWithDrawings(markdown: Marked, content: string): string {
  const tokens = markdown.lexer(content);
  if (!tokens.some(isDrawingFence)) {
    return markdown.parser(tokens);
  }
  const pending: Token[] = [...tokens];
  const html: string[] = [];
  let run: Token[] = [];
  const flush = (): void => {
    if (run.length > 0) html.push(markdown.parser(Object.assign(run, { links: tokens.links }) as TokensList));
    run = [];
  };
  for (let token = pending.shift(); token; token = pending.shift()) {
    if (!isDrawingFence(token)) {
      run.push(token);
      continue;
    }
    flush();
    const lines = token.text.split('\n');
    const boundary = lines.findIndex(startsMarkdownSection);
    html.push(renderWorkshopTranscriptDrawing(boundary < 0 ? token.text : lines.slice(0, boundary).join('\n')));
    if (boundary >= 0) {
      const remainder = markdown.lexer(lines.slice(boundary).join('\n'));
      Object.assign(tokens.links, remainder.links);
      pending.unshift(...remainder);
    }
  }
  flush();
  return html.join('');
}

function isDrawingFence(token: Token): token is Tokens.Code {
  if (token.type !== 'code' || (token as Tokens.Code).codeBlockStyle === 'indented') {
    return false;
  }
  const language = ((token as Tokens.Code).lang ?? '').trim().split(/\s+/)[0];
  return (WORKSHOP_DRAWING_FENCE_LANGUAGES as readonly string[]).includes(language);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
