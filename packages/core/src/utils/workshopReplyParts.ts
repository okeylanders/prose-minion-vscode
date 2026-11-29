import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_REPLY_SPLIT_SHAPE } from '@shared/constants/workshopReplyParts';
import { closesFence, parseFenceOpener, type FenceDelimiter } from '@/utils/markdownFences';

export const WORKSHOP_REPLY_SPLIT_MARKER = '<prose-minion-split/>';
const PART_SEPARATOR = '\n\n';
const { maxParts, minPartCharacters } = PROMPT_BUDGETS.workshopReplySplit;

export interface WorkshopReplyParts {
  content: string;
  replyPartStarts?: number[];
}

/** Consume standalone reply markers outside Markdown code fences. */
export function parseWorkshopReplyParts(text: string, streaming = false): WorkshopReplyParts {
  if (!text.includes('<')) {
    return { content: text };
  }

  const chunks: string[] = [];
  const lines = text.split(/\r\n|\n|\r/);
  let pending: string[] = [];
  let fence: FenceDelimiter | undefined;
  let consumed = false;
  for (const [index, line] of lines.entries()) {
    const candidate = /^ {0,3}(<.*)$/.exec(line)?.[1].trimEnd();
    if (!fence && candidate === WORKSHOP_REPLY_SPLIT_MARKER) {
      chunks.push(pending.join('\n'));
      pending = [];
      consumed = true;
      continue;
    }
    if (!fence && streaming && index === lines.length - 1 && candidate && WORKSHOP_REPLY_SPLIT_MARKER.startsWith(candidate)) {
      consumed = true;
      break;
    }
    fence = fence ? (closesFence(line, fence) ? undefined : fence) : parseFenceOpener(line);
    pending.push(line);
  }

  if (!consumed) {
    return { content: text };
  }
  chunks.push(pending.join('\n'));

  const parts: string[] = [];
  let part = '';
  for (const [index, raw] of chunks.entries()) {
    // Only blank lines adjacent to a consumed marker are structural. Keep
    // indentation and trailing spaces on every content line (Markdown can
    // assign meaning to both), as well as the outer edges of the reply.
    const chunk = stripMarkerAdjacentBlanks(raw, index > 0, index < chunks.length - 1);
    if (!chunk.trim()) {
      continue;
    }
    part = part ? part + PART_SEPARATOR + chunk : chunk;
    if (part.trim().length >= minPartCharacters && parts.length < maxParts - 1) {
      parts.push(part);
      part = '';
    }
  }
  if (part) {
    if (part.trim().length < minPartCharacters && parts.length) {
      parts[parts.length - 1] += PART_SEPARATOR + part;
    } else {
      parts.push(part);
    }
  }

  let content = parts[0] ?? '';
  const replyPartStarts: number[] = [];
  for (const next of parts.slice(1)) {
    content += PART_SEPARATOR;
    replyPartStarts.push(content.length);
    content += next;
  }
  return { content, ...(replyPartStarts.length && { replyPartStarts }) };
}

function stripMarkerAdjacentBlanks(text: string, atStart: boolean, atEnd: boolean): string {
  const lines = text.split('\n');
  if (atStart) {
    while (lines.length && /^[ \t]*$/.test(lines[0])) {
      lines.shift();
    }
  }
  if (atEnd) {
    while (lines.length && /^[ \t]*$/.test(lines[lines.length - 1])) {
      lines.pop();
    }
  }
  return lines.join('\n');
}

/** Persisted boundaries are additive and can only slice canonical Markdown parts. */
export function isWorkshopReplyPartStarts(content: string, value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length === 0 || value.length >= WORKSHOP_REPLY_SPLIT_SHAPE.maxParts) {
    return false;
  }
  let prior = 0;
  for (const offset of value) {
    if (!Number.isSafeInteger(offset) || offset <= prior || offset >= content.length
      || content.slice(offset - PART_SEPARATOR.length, offset) !== PART_SEPARATOR
      || !isReplyPart(content.slice(prior, offset - PART_SEPARATOR.length))) {
      return false;
    }
    prior = offset;
  }
  return isReplyPart(content.slice(prior));
}

function isReplyPart(text: string): boolean {
  return text.trim().length >= WORKSHOP_REPLY_SPLIT_SHAPE.minPartCharacters;
}

export function workshopReplyParts(content: string, starts?: readonly number[]): string[] {
  if (!isWorkshopReplyPartStarts(content, starts)) {
    return [content];
  }
  const parts: string[] = [];
  let prior = 0;
  for (const offset of starts) {
    parts.push(content.slice(prior, offset - PART_SEPARATOR.length));
    prior = offset;
  }
  parts.push(content.slice(prior));
  return parts;
}
