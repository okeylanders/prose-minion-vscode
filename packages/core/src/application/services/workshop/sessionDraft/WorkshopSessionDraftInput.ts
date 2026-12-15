/**
 * What the `session-draft` helper reads (ADR 2026-11-05 amendment D7.2;
 * design Q12): a few messages, never the room.
 *
 * - **Through the one projection.** Every sampled turn passes
 *   `projectWorkshopTranscriptTurn`, so attachment text, widget payloads,
 *   context bodies and capability evidence never enter. Direct runs and
 *   public reports contribute labels only. Skip private asides entirely.
 * - **The sample:** the first two writer messages and the first reply, then
 *   the latest writer message and its reply. On a room longer than that,
 *   the latest three writer messages too, cut shorter, so the middle isn't
 *   lost. In ledger order, each message once.
 * - **Bounded:** each message by `turnCharacters` (the extra three by
 *   `recentWriterCharacters`), the whole request by `inputCharacters`, by
 *   sending fewer messages: the extra three go first, then the opening
 *   ones; the latest exchange stays.
 *
 * Pure; the excerpt's text and context files are never read here.
 */

import type { WorkshopTurn } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { workshopDraftTurn } from '@shared/utils/workshopSessionDraft';
import { projectWorkshopTranscriptTurn } from '@/application/services/workshop/transcript/WorkshopTranscript';
import {
  buildSessionDraftInput,
  type SessionDraftInput,
  type SessionDraftMessage
} from '@services/helper/tasks/SessionDraftTask';

const BUDGET = PROMPT_BUDGETS.helper['session-draft'];

interface Candidate {
  readonly index: number;
  readonly message: SessionDraftMessage;
}

function candidates(turns: readonly WorkshopTurn[]): Candidate[] {
  const found: Candidate[] = [];
  turns.forEach((turn, index) => {
    const kind = workshopDraftTurn(turn);
    if (!kind || kind === 'private') {
      return;
    }
    const entry = projectWorkshopTranscriptTurn(turn);
    if (!entry || (entry.kind !== 'event' && entry.privateWith)) {
      return;
    }
    if (kind === 'run' && entry.kind === 'event') {
      found.push({ index, message: { from: 'writer', text: entry.text } });
    } else if (kind === 'writer' && entry.kind === 'writer') {
      found.push({ index, message: { from: 'writer', text: entry.content.trim() } });
    } else if (kind === 'persona' && entry.kind === 'reply') {
      found.push({ index, message: { from: 'persona', persona: entry.speaker, text: entry.content.trim() } });
    } else if (kind === 'report' && entry.kind === 'reply') {
      found.push({ index, message: { from: 'tool', text: `${entry.speaker} returned a report.` } });
    }
  });
  return found;
}

const cut = (message: SessionDraftMessage, limit: number): SessionDraftMessage =>
  ({ ...message, text: message.text.length > limit ? `${message.text.slice(0, limit - 1).trimEnd()}…` : message.text });

/** The helper's input for this room: Q12's sample, bounded, with the host's changes lines. */
export function workshopSessionDraftInput(turns: readonly WorkshopTurn[], changes: readonly string[]): SessionDraftInput {
  const found = candidates(turns);
  const writers = found.filter((entry) => entry.message.from === 'writer');
  // A report often precedes the synthesis. Prefer the persona's words to a label.
  const replyAfter = (index: number) =>
    found.find((entry) => entry.index > index && entry.message.from === 'persona')
    ?? found.find((entry) => entry.index > index && entry.message.from === 'tool');
  const firstReply = replyAfter(-1);
  const latestWriter = writers.at(-1);
  const latestReply = latestWriter ? replyAfter(latestWriter.index) : undefined;

  // Priority: what is dropped last comes first here.
  const core: Candidate[] = [
    ...(latestWriter ? [latestWriter] : []),
    ...(latestReply ? [latestReply] : []),
    ...writers.slice(0, 2),
    ...(firstReply ? [firstReply] : [])
  ];
  const chosen = new Map<number, Candidate>();
  for (const entry of core) {
    chosen.set(entry.index, { ...entry, message: cut(entry.message, BUDGET.turnCharacters) });
  }
  const extras = writers.slice(-3).filter((entry) => !chosen.has(entry.index))
    .map((entry) => ({ ...entry, message: cut(entry.message, BUDGET.recentWriterCharacters) }));
  for (const entry of extras) {
    chosen.set(entry.index, entry);
  }

  // Dropped first: the extra writer messages (oldest first), then the opening ones, latest exchange last.
  const dropOrder = [...extras, ...[...core].reverse()];
  const build = (): SessionDraftInput => ({
    messages: [...chosen.values()].sort((left, right) => left.index - right.index).map((entry) => entry.message),
    changes
  });
  let input = build();
  for (const entry of dropOrder) {
    if (JSON.stringify(buildSessionDraftInput(input)).length <= BUDGET.inputCharacters || chosen.size <= 1) {
      break;
    }
    chosen.delete(entry.index);
    input = build();
  }
  return input;
}
