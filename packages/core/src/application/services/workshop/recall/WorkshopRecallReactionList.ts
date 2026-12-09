/**
 * `transcript.reactions`' text (ADR 2026-12-04 D11): reacted messages from
 * a position, as a quoted record. Pure.
 *
 * - **Grouped by source,** the open room first, then each saved session.
 * - **Each row:** the turn's ref (copyable into a read), its position, the
 *   part of a split reply, who said it, each reaction by its registry id and
 *   who made it, the newest reaction's time, and a one-line snippet. Never a
 *   glyph: ids come from the store, names from the persona catalog.
 * - **Rows are whole or left out.** Rows that do not fit `characters` are
 *   counted, never cut, with room kept for that line and the next call.
 * - **The next call** starts at the first message not shown, so nothing is
 *   skipped or repeated (PR #411 review P2-2). It is written whole exactly
 *   when a message follows, and decodes as written.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import type { WorkshopRecallReactorFilter } from '@shared/types/workshopCapabilities';
import { recallBody, recallCount, recallQuoted, WORKSHOP_TRANSCRIPT_RECALL_EVIDENCE_FRAMING } from '@/application/services/workshop/recall/WorkshopRecallCopy';
import { recallLabel } from '@/application/services/workshop/recall/WorkshopRecallText';
import { WorkshopRecallClock } from '@/application/services/workshop/recall/WorkshopRecallTime';
import type { WorkshopRecallReaction } from '@/application/services/workshop/recall/WorkshopRecallReactions';
import type {
  WorkshopRecallReactionRow,
  WorkshopRecallReactionsListed
} from '@/application/services/workshop/recall/WorkshopRecallReactionQuery';

/** The least a list call needs: its header, one row and its footer. */
export const WORKSHOP_RECALL_MINIMUM_REACTION_CHARACTERS = 1_600;

export interface WorkshopRecallReactionListRender {
  readonly content: string;
  /** The rows shown, by ref and part. */
  readonly shown: ReadonlyArray<{ readonly ref: string; readonly part?: number }>;
  /** Rows of this list left out for space; the next call starts with them. */
  readonly notShownForSpace: number;
  /** Where the next call starts, exactly when a message follows the last shown. */
  readonly next?: number;
}

/** The call from position `start` with the same filters; it decodes through the codec as written. */
export function workshopRecallReactionsCall(
  request: Pick<WorkshopRecallReactionsListed, 'scope' | 'reactions' | 'by'>,
  start: number
): string {
  return '<prose-minion-tool-call name="transcript.reactions">' +
    `<scope>${request.scope}</scope>` +
    (request.reactions ?? []).map((id) => `<reaction>${id}</reaction>`).join('') +
    (request.by ? `<by>${request.by}</by>` : '') +
    `<start>${start}</start></prose-minion-tool-call>`;
}

export function renderWorkshopRecallReactions(
  result: WorkshopRecallReactionsListed,
  options: { readonly now: number; readonly characters?: number }
): WorkshopRecallReactionListRender {
  const limit = options.characters ?? PROMPT_BUDGETS.workshopTranscriptRecall.reactionCharacters;
  const head = recallBody([headLine(result), ...filterLines(result), ...coverageLines(result)]);
  // Room for the widest tail: the space line and a next call naming the last position, never measured short.
  const widest = [...spaceLines(result.rows.length), ...footerLines(result, result.total)];
  const reserved = head.length + widest.join('\n').length + 4;
  const blocks: string[] = [];
  const shown: Array<{ ref: string; part?: number }> = [];
  let used = reserved;
  let group: string | undefined;
  for (const row of result.rows) {
    const title = groupTitle(row);
    const lines = [...(title !== group ? ['', title] : []), ...rowLines(row, options.now)];
    const size = lines.join('\n').length + 1;
    if (used + size > limit) {
      break;
    }
    blocks.push(...lines);
    used += size;
    group = title;
    shown.push({ ref: row.ref, ...(row.message.part !== undefined ? { part: row.message.part } : {}) });
  }
  const notShownForSpace = result.rows.length - shown.length;
  const after = result.start - 1 + shown.length;
  // A list that showed nothing names no next call: it would repeat this position (PR #411 re-review).
  const next = shown.length > 0 && !result.pastEnd && after < result.total ? after + 1 : undefined;
  const content = [head, ...blocks, '', ...spaceLines(notShownForSpace), ...footerLines(result, next)]
    .join('\n').replace(/\n{3,}/g, '\n\n');
  return { content, shown, notShownForSpace, ...(next !== undefined ? { next } : {}) };
}

function spaceLines(notShown: number): string[] {
  return notShown > 0
    ? [`${recallCount(notShown, 'more message')} did not fit in your context window; the next call starts with ${notShown === 1 ? 'it' : 'them'}.`]
    : [];
}

function headLine(result: WorkshopRecallReactionsListed): string {
  const where = result.scope === 'current' ? 'in this conversation' : result.scope === 'saved' ? 'in saved sessions' : 'in this conversation and saved sessions';
  if (result.pastEnd) {
    return `Reacted messages ${where}: there are ${recallCount(result.total, 'message')}, so none starts at ${result.start}.`;
  }
  return result.total === 0
    ? `No reacted messages ${where} match.`
    : `Reacted messages ${where}: ${recallCount(result.total, 'message')}, from message ${result.start}.`;
}

function filterLines(result: WorkshopRecallReactionsListed): string[] {
  const parts = [
    ...(result.reactions ? [`reactions: ${result.reactions.join(', ')} (a message with any of them)`] : []),
    ...(result.by ? [`by ${byWords(result.by)}`] : [])
  ];
  return parts.length > 0 ? [`Filters: ${parts.join('; ')}. Both act on one reaction.`] : [];
}

function coverageLines(result: WorkshopRecallReactionsListed): string[] {
  const { bounds } = result;
  const lines: string[] = [];
  if (bounds.openRoom === 'unavailable') {
    lines.push('This conversation’s reactions could not be read here.');
  }
  if (result.scope !== 'current') {
    const notRead = bounds.notScannedBySessionLimit + bounds.notScannedByByteBudget;
    lines.push(`Saved sessions read: ${bounds.sessionsScanned} of ${bounds.corpusSessions}, newest first.` +
      (notRead > 0 ? ` ${recallCount(notRead, 'older session')} not read, so older reactions may exist.` : ''));
    if (bounds.listingTruncated) {
      lines.push('The list of saved sessions was cut short, so more may exist.');
    }
  }
  return lines;
}

function footerLines(result: WorkshopRecallReactionsListed, next: number | undefined): string[] {
  return [
    ...(next !== undefined ? [`Next: ${workshopRecallReactionsCall(result, next)}`] : []),
    'Read a saved message whole with transcript.read, naming its session and turn. A this-conversation ref is a message you can go back to here.',
    WORKSHOP_TRANSCRIPT_RECALL_EVIDENCE_FRAMING
  ];
}

function groupTitle(row: WorkshopRecallReactionRow): string {
  return row.source.kind === 'current'
    ? 'This conversation'
    : `Saved session ${recallQuoted(row.source.header.title)} (${recallLabel(row.source.header.sessionId)})`;
}

function rowLines(row: WorkshopRecallReactionRow, now: number): string[] {
  const { message } = row;
  const timezone = row.source.kind === 'current' ? row.source.timezone : row.source.header.timezone;
  const clock = new WorkshopRecallClock(timezone);
  const part = message.wholeReply
    ? ' · whole reply'
    : message.part !== undefined && message.partCount !== undefined ? ` · part ${message.part + 1} of ${message.partCount}` : '';
  const when = now >= message.newestAt ? `${clock.date(message.newestAt)} ${clock.time(message.newestAt)}` : '';
  return [
    `- ${row.ref} · turn ${message.position}${part} · ${recallLabel(message.speaker.label)}` +
      ` · reactions: ${message.reactions.map(reactionWords).join(', ')}${when ? ` · newest ${when}` : ''}`,
    `  “${recallLabel(message.text, PROMPT_BUDGETS.workshopTranscriptRecall.reactionSnippetCharacters)}”`
  ];
}

function reactionWords(reaction: WorkshopRecallReaction): string {
  return `${reaction.reaction} (${reaction.by.kind === 'writer' ? 'writer' : workshopPersonaLabel(reaction.by.personaId)})`;
}

function byWords(by: WorkshopRecallReactorFilter): string {
  return by === 'writer' ? 'the writer' : 'personas';
}
