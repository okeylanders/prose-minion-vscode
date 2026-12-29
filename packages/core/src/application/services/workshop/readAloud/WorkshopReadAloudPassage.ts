/**
 * The passage a card names, read again each time it's needed (ADR 2026-12-29
 * D9): once when the persona asks, then for every price and every press.
 * Only its place and fingerprint are kept, so nothing here is stored.
 */
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import type { WorkshopExcerpt, WorkshopReadAloudPlace, WorkshopReadAloudRequest } from '@messages';
import type { WorkshopReadAloudTrailerDropReason as Drop } from '@shared/types/workshopTrailerOutcomes';
import type { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { spokenText } from '@/application/services/readAloud/spokenText';
import { proseSentenceSpans } from '@/tools/measure/passageProseStats';
import { countWords } from '@/utils/textUtils';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

export interface WorkshopReadAloudSources {
  /** Absent where project files can't be read. */
  readonly files?: Pick<ProjectScopeFiles, 'resolve'>;
  readonly excerpt: () => WorkshopExcerpt | undefined;
}

export interface WorkshopReadAloudPassage {
  readonly text: string;
  /** "alice-ch3.md, lines 12–18". */
  readonly where: string;
  /** The file it stands in. Host only. */
  readonly uri?: string;
}

const limits = { scopes: 1, files: 1, fileBytes: PROMPT_BUDGETS.fileExcerpt.bytes };
const lineRange = (first: number, last: number): string => first === last ? `line ${first}` : `lines ${first}–${last}`;
const newlines = (text: string): number => text.split('\n').length - 1;

function readExcerpt({ start, end }: Extract<WorkshopReadAloudPlace, { kind: 'excerpt' }>, excerpt: WorkshopExcerpt | undefined): WorkshopReadAloudPassage | Drop {
  if (!excerpt?.text) { return 'no-excerpt'; }
  const { source } = excerpt;
  const whole = start === undefined || end === undefined;
  if (!whole && end > excerpt.text.length) { return 'quote-not-found'; }
  const text = whole ? excerpt.text : excerpt.text.slice(start, end);
  if (source.kind === 'manual') { return { text, where: 'the pasted excerpt' }; }
  const uri = source.sourceUri;
  // A file excerpt starts on the file's first line. A selection says where it starts, when the editor did.
  const first = source.kind === 'file' ? 1 : source.startLine;
  if (first === undefined || (whole && source.kind === 'file')) { return { text, uri, where: source.relativePath }; }
  const from = first + newlines(excerpt.text.slice(0, start ?? 0));
  return { text, uri, where: `${source.relativePath}, ${lineRange(from, from + newlines(text.replace(/\s+$/, '')))}` };
}

/** Whole lines, one-based and inclusive, without the last one's line ending. */
function sliceLines(text: string, first: number, last: number): { readonly text: string; readonly last: number } | undefined {
  const lines = text.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') { lines.pop(); }
  if (first > lines.length) { return undefined; }
  const to = Math.min(last, lines.length);
  return { text: lines.slice(first - 1, to).join('\n').replace(/\r$/, ''), last: to };
}

async function readFile({ group, path, startLine, endLine }: Extract<WorkshopReadAloudPlace, { kind: 'file' }>, files: WorkshopReadAloudSources['files']):
Promise<(WorkshopReadAloudPassage & { readonly endLine?: number }) | Drop> {
  if (!files) { return 'catalog-unreadable'; }
  const read = await files.resolve([{ kind: 'file', file: { group, path } }], { editor: undefined }, limits).catch(() => undefined);
  if (!read) { return 'catalog-unreadable'; }
  if (read.kind === 'refused') {
    switch (read.refusal.reason) {
      case 'unknown-group': case 'unknown-file': case 'ambiguous-file': case 'catalog-unreadable': return read.refusal.reason;
      default: return 'file-unreadable';
    }
  }
  const file = read.files[0];
  if (!file || read.leftOut.length) { return 'file-unreadable'; }
  const uri = file.absolutePath && pathToFileURL(file.absolutePath).href;
  const held = { where: file.displayPath, ...(uri && { uri }) };
  if (startLine === undefined || endLine === undefined) { return { text: file.text, ...held }; }
  const lines = sliceLines(file.text, startLine, endLine);
  return lines ? { ...held, text: lines.text, endLine: lines.last, where: `${file.displayPath}, ${lineRange(startLine, lines.last)}` } : 'lines-not-found';
}

/** The passage as it stands now, or why it isn't there. */
export async function readWorkshopReadAloudPlace(place: WorkshopReadAloudPlace, { files, excerpt }: WorkshopReadAloudSources):
Promise<(WorkshopReadAloudPassage & { readonly endLine?: number }) | Drop> {
  return place.kind === 'excerpt' ? readExcerpt(place, excerpt()) : readFile(place, files);
}

export const readAloudTextSha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

/**
 * The same passage the persona asked for, `changed` once it reads differently
 * or is gone, or `unreadable` when it couldn't be read just now, which says nothing about it.
 */
export async function unchangedReadAloudPassage(request: WorkshopReadAloudRequest, sources: WorkshopReadAloudSources): Promise<WorkshopReadAloudPassage | 'changed' | 'unreadable'> {
  const passage = await readWorkshopReadAloudPlace(request.place, sources);
  if (passage === 'catalog-unreadable' || passage === 'file-unreadable') { return 'unreadable'; }
  return typeof passage === 'string' || readAloudTextSha256(passage.text) !== request.textSha256 ? 'changed' : passage;
}

/** What would be said: its words and sentences, and enough of each end to recognize it by. */
export function describeReadAloudText(passage: string): { readonly words: number; readonly sentences: number; readonly opening: string; readonly closing?: string } {
  const { text } = spokenText(passage);
  const spans = proseSentenceSpans(text);
  const limit = PROMPT_BUDGETS.readAloud.previewCharacters;
  const at = (index: number) => { const span = spans[index]; return text.slice(span.start, span.end).replace(/\s+/g, ' ').trim(); };
  const short = (sentence: string) => sentence.length <= limit ? sentence : `${sentence.slice(0, limit).replace(/\s+\S*$/, '')}…`;
  const last = spans.length - 1;
  return { words: countWords(text), sentences: spans.length, opening: last < 0 ? '' : short(at(0)), ...(last > 0 && { closing: short(at(last)) }) };
}
