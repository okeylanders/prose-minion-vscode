/**
 * The trailer-repair fields on a persisted turn (ADR 2026-12-04 D4, D5):
 * `droppedTrailerFrames` and `trailerRetryAnswer` on a persona reply, and
 * `trailerRetryRequest` on the writer-role turn a Try again records. Each is
 * optional, additive and exact, with no `schemaVersion` bump and no
 * normalization (ADR 2026-07-30); an older build's strict reader refuses a
 * session that holds one. Called from the session shape file.
 */

import { WORKSHOP_TRAILER_WARNING_KINDS } from '@shared/types/messages/workshop/trailerWarning';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { arrayOf, exactObject, shapeError } from '@/application/services/workshop/persistedValidation';

type TurnFacts = { readonly role?: unknown; readonly participant?: unknown; readonly trailerOutcomes?: unknown };

const isPersonaReply = (turn: TurnFacts): boolean =>
  turn.role === 'assistant' && (turn.participant === 'host' || turn.participant === 'guest');

const turnId = (value: unknown, at: string): void => {
  if (typeof value !== 'string' || value.length === 0) {
    shapeError(at, 'a turn id');
  }
};

/** Strict structure of `droppedTrailerFrames`: on a persona reply with outcomes, 1 to `framesPerReply` bounded frames. */
export function assertWorkshopDroppedTrailerFramesShape(value: unknown, path: string, turn: TurnFacts): void {
  const { framesPerReply, frameCharacters } = PROMPT_BUDGETS.workshopTrailerRepair;
  if (!isPersonaReply(turn) || turn.trailerOutcomes === undefined || !Array.isArray(value) || value.length === 0 || value.length > framesPerReply) {
    shapeError(path, `1 to ${framesPerReply} dropped frames, on a persona reply that holds trailer outcomes`);
  }
  arrayOf(value, path, (frame, at) => {
    const entry = exactObject(frame, at, ['kind', 'text'], ['cut']);
    if (typeof entry.kind !== 'string' || !(WORKSHOP_TRAILER_WARNING_KINDS as readonly string[]).includes(entry.kind) || entry.kind === 'highlights') {
      shapeError(`${at}.kind`, 'a trailer kind a retry can ask for');
    }
    if (typeof entry.text !== 'string' || entry.text.length === 0 || entry.text.length > frameCharacters) {
      shapeError(`${at}.text`, `1 to ${frameCharacters} characters`);
    }
    if (entry.cut !== undefined && entry.cut !== true) {
      shapeError(`${at}.cut`, 'true');
    }
  });
}

/** Strict structure of `trailerRetryRequest`: on a writer-role turn, the reply pressed. */
export function assertWorkshopTrailerRetryRequestShape(value: unknown, path: string, turn: TurnFacts): void {
  if (turn.role !== 'user') {
    shapeError(path, 'a retry request on a writer-role turn');
  }
  const request = exactObject(value, path, ['sourceTurnId']);
  turnId(request.sourceTurnId, `${path}.sourceTurnId`);
}

/** Strict structure of `trailerRetryAnswer`: on a persona reply, the reply pressed and whether it held no prose. */
export function assertWorkshopTrailerRetryAnswerShape(value: unknown, path: string, turn: TurnFacts): void {
  if (!isPersonaReply(turn)) {
    shapeError(path, 'a retry answer on a persona reply');
  }
  const answer = exactObject(value, path, ['sourceTurnId', 'trailersOnly']);
  turnId(answer.sourceTurnId, `${path}.sourceTurnId`);
  if (typeof answer.trailersOnly !== 'boolean') {
    shapeError(`${path}.trailersOnly`, 'a boolean');
  }
}
