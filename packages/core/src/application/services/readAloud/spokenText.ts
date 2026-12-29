/**
 * What a voice should say of a passage (ADR 2026-12-29 D5): the writer's
 * words, without front matter, code blocks, comments, link addresses and
 * Markdown marks. Square brackets are unwrapped, since several voice models
 * act out what stands in them. Nothing is reworded.
 *
 * Every stretch kept remembers where it stood, so a place in the passage can
 * be found in the text that is sent.
 */
import { mergeRanges } from '@/utils/draftEdit/protectedRegions';
import { readMarkdownBlocks, type MarkdownInlineScope } from '@/utils/draftEdit/markdownBlockRegions';
import { findMarkdownInlineRegions } from '@/utils/draftEdit/markdownInlineRegions';

export interface SpokenStretch {
  /** Where it stands in the spoken text. */
  readonly at: number;
  /** Where it stood in the passage. */
  readonly source: number;
  readonly length: number;
}

export interface SpokenPlace { readonly start: number; readonly end: number }

export interface SpokenText {
  readonly text: string;
  readonly stretches: readonly SpokenStretch[];
  /** The words of each run set in italics, where they stand in `text`. */
  readonly italics: readonly SpokenPlace[];
}

/** Where a passage offset stands in the spoken text, if it is spoken at all. */
export function spokenAt({ text, stretches }: Pick<SpokenText, 'text' | 'stretches'>, source: number): number | undefined {
  let [low, high] = [0, stretches.length - 1];
  while (low <= high) {
    const middle = (low + high) >> 1;
    const { at, source: from, length } = stretches[middle];
    if (source < from) { high = middle - 1; }
    else if (source >= from + length) { low = middle + 1; }
    else { return at + source - from < text.length ? at + source - from : undefined; }
  }
  return undefined;
}

/** One run in single marks. Bold isn't italic, and neither is a star or a line within a word. */
const ITALICS: readonly RegExp[] = [
  /(?<![*\\])\*(?![*\s])([^*]+)(?<![\s\\])\*(?!\*)/g,
  /(?<![\p{L}\p{N}_\\])_(?![_\s])([^_]+)(?<![\s\\])_(?![\p{L}\p{N}_])/gu
];

interface Range { readonly start: number; readonly end: number }

/** Marks that are never said, in a scope's own offsets. */
const SILENT: readonly RegExp[] = [
  /^ {0,3}#{1,6}(?:[ \t]+|$)/g, // A heading's opening marks…
  /\n {0,3}(?:=+|-+)[ \t]*$/g, // …or its underline.
  /!\[[^\]\n]*\](?=[([])/g, // An image, whose words describe a picture.
  /\[\^[^\]\s]+\]/g, // A footnote's number.
  /\\(?=[!-/:-@[-`{-~\n])/g, // A backslash that escapes a mark.
  /[[\]]/g,
  /\*+(?=\S)|(?<=\S)\*+/g,
  /(?<![\p{L}\p{N}_])_+(?=\S)|(?<=\S)_+(?![\p{L}\p{N}_])/gu,
  /~~/g
];

function silentRanges(scope: string): Range[] {
  const ranges: Range[] = [];
  for (const region of findMarkdownInlineRegions(scope)) {
    if (scope[region.start] === '`') {
      // Words set as code inside a sentence are part of it. Only their marks go.
      const ticks = /^`+/.exec(scope.slice(region.start))![0].length;
      ranges.push({ start: region.start, end: region.start + ticks }, { start: region.end - ticks, end: region.end });
    } else {
      ranges.push(region);
    }
  }
  for (const pattern of SILENT) {
    for (const match of scope.matchAll(pattern)) {
      ranges.push({ start: match.index ?? 0, end: (match.index ?? 0) + match[0].length });
    }
  }
  // A heading may close with marks of its own.
  const closing = /^ {0,3}#/.test(scope) ? /[ \t]#+[ \t]*$/.exec(scope) : null;
  if (closing) { ranges.push({ start: closing.index, end: scope.length }); }
  return mergeRanges(ranges.filter(({ start, end }) => end > start));
}

/** A scope maps line by line, so a kept stretch is split at each line's end. */
function keptStretches(scope: MarkdownInlineScope): Range[] {
  const kept: Range[] = [];
  let from = 0;
  for (const { start, end } of [...silentRanges(scope.text), { start: scope.text.length, end: scope.text.length }]) {
    for (let at = from; at < start;) {
      const newline = scope.text.indexOf('\n', at);
      const stop = newline === -1 || newline >= start ? start : newline + 1;
      kept.push({ start: at, end: stop });
      at = stop;
    }
    from = Math.max(from, end);
  }
  return kept;
}

export function spokenText(passage: string): SpokenText {
  const blocks = readMarkdownBlocks(passage);
  // A link's definition can sit inside a paragraph. Its whole lines are syntax.
  const syntax = mergeRanges(blocks.regions);
  const spoken = (at: number): boolean => !syntax.some(region => at >= region.start && at <= region.end);
  const scopes = blocks.scopes
    .map(scope => ({ scope, start: scope.toSource(0) })).sort((a, b) => a.start - b.start);
  const stretches: SpokenStretch[] = [];
  const slanted: SpokenPlace[] = [];
  let text = '';
  let previousEnd = 0;
  for (const { scope, start } of scopes) {
    const kept = keptStretches(scope).filter(range => spoken(scope.toSource(range.start)));
    if (!kept.some(range => scope.text.slice(range.start, range.end).trim())) { continue; }
    // Blocks stand apart, as they do on the page. Cells of one table row share its line.
    if (text) { text += /[\r\n]/.test(passage.slice(previousEnd, start)) ? '\n\n' : ' '; }
    for (const range of kept) {
      const piece = scope.text.slice(range.start, range.end);
      stretches.push({ at: text.length, source: scope.toSource(range.start), length: piece.length });
      text += piece;
    }
    const inline = findMarkdownInlineRegions(scope.text);
    for (const pattern of ITALICS) {
      for (const match of scope.text.matchAll(pattern)) {
        // Marks inside code or an address are only characters.
        if (inline.some(region => match.index >= region.start && match.index < region.end)) { continue; }
        slanted.push({ start: scope.toSource(match.index + 1), end: scope.toSource(match.index + match[1].length) });
      }
    }
    previousEnd = scope.toSource(scope.text.length);
  }
  const spokenWhole = { text: text.trimEnd(), stretches };
  const italics = slanted.sort((a, b) => a.start - b.start).flatMap(({ start, end }) => {
    const [first, last] = [spokenAt(spokenWhole, start), spokenAt(spokenWhole, end)];
    return first === undefined || last === undefined ? [] : [{ start: first, end: last + 1 }];
  });
  return { ...spokenWhole, italics };
}
