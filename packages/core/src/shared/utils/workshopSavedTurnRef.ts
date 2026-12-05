import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/u;
const TURN_ID_CHARACTERS = 256;

/**
 * A saved session's address on a go-to link (ADR 2026-12-04 D12): a message,
 * `{sessionId}/{turnId}` (the turn's durable id), or the session alone,
 * `{sessionId}`. Both are copied from a recall result; this only reads their
 * form. A `current@` ref never parses here: `@` is no id character.
 */
export function parseWorkshopSavedTurnRef(ref: string): { sessionId: string; turnId?: string } | undefined {
  const sessionLimit = PROMPT_BUDGETS.workshopTranscriptRecall.sessionIdCharacters;
  if (ref.length > sessionLimit + 1 + TURN_ID_CHARACTERS) {
    return undefined;
  }
  const slash = ref.indexOf('/');
  const sessionId = slash < 0 ? ref : ref.slice(0, slash);
  const turnId = slash < 0 ? undefined : ref.slice(slash + 1);
  if (sessionId.length > sessionLimit || !ID.test(sessionId)) {
    return undefined;
  }
  if (turnId !== undefined && (turnId.length > TURN_ID_CHARACTERS || !ID.test(turnId))) {
    return undefined;
  }
  return turnId === undefined ? { sessionId } : { sessionId, turnId };
}

/** The message ref recall prints and a go-to link copies: one form, written in one place. */
export function workshopSavedMessageRef(sessionId: string, turnId: string): string {
  return `${sessionId}/${turnId}`;
}
