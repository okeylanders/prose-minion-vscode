/**
 * A passage search's three fields on a persisted turn (ADR 2026-11-20 D17,
 * D18, D19a): each optional, additive and exact, with no `schemaVersion`
 * bump (ADR 2026-07-30). Forward only: an older build's strict reader
 * refuses a session that holds one.
 *
 * - **`passageSearchRequest`** on a host or guest reply: the question, 1 to
 *   `scopes` places and, once the writer cancelled, `answer`. The host's
 *   derived `view` is never stored, so a saved one is refused. A group's
 *   `match` (S45) is optional and exact: 1 to `matchPatterns` patterns, each
 *   trimmed and held to the context-path rules; a card saved before Slice 5
 *   holds none and reads as it always did.
 * - **`passageSearchResults`** on the writer-role turn a delivery records.
 * - **`passageSearchDelivery`** on a host or guest reply: the receipt, ids
 *   and counts only.
 *
 * Every closed word is checked against the list its type is made from, so
 * a new one does not compile until this codec reads it. The bounds are the
 * frame's own (`PROMPT_BUDGETS.workshopPassageSearch`) and the engine's.
 *
 * The session's writes live here too, so the session service calls one
 * function for each: the reply's stamp in its commit, the request turn's
 * mark, and the writer's Cancel.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { CONTEXT_PATH_GROUPS } from '@shared/types';
import {
  PASSAGE_SEARCH_UNSEARCHED_REASONS,
  type PassageSearchUnsearchedReasons,
  WORKSHOP_PASSAGE_SEARCH_ENDINGS,
  type WorkshopPassageSearchDelivery,
  type WorkshopPassageSearchRequest,
  type WorkshopPassageSearchScope,
  type WorkshopTurn
} from '@messages';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import { contextGroupMatchRefused } from '@/application/services/ContextGroupNarrowing';
import {
  boundedArrayAt,
  boundedStringAt,
  booleanAt,
  enumAt,
  exactObject,
  numberAt,
  shapeError
} from '@/application/services/workshop/persistedValidation';

const BOUNDS = PROMPT_BUDGETS.workshopPassageSearch;
/** The longest turn id a field names; the ledger mints short ones. */
const TURN_ID_CHARACTERS = 256;
/** A line break or any other control character: a question is one line. */
const NOT_ONE_LINE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;

/** What a reply's commit stamps on it: the card it carried, and the receipt of a delivery it answered. */
export interface WorkshopPassageSearchReplyCommit {
  readonly request?: WorkshopPassageSearchRequest;
  readonly delivery?: WorkshopPassageSearchDelivery;
}

function countAt(value: unknown, path: string): number {
  numberAt(value, path);
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    shapeError(path, 'a whole number');
  }
  return value as number;
}

function assertUnsearchedReasons(value: unknown, path: string): void {
  if (value === undefined) {
    return;
  }
  const reasons = exactObject(value, path, [], PASSAGE_SEARCH_UNSEARCHED_REASONS);
  for (const [reason, count] of Object.entries(reasons)) {
    if (countAt(count, `${path}.${reason}`) === 0) {
      shapeError(`${path}.${reason}`, 'a positive count');
    }
  }
}

function turnIdAt(value: unknown, path: string): void {
  boundedStringAt(value, path, TURN_ID_CHARACTERS, false);
}

const isPersonaReply = (turn: Record<string, unknown>): boolean =>
  turn.role === 'assistant' && (turn.participant === 'host' || turn.participant === 'guest');

/** Strict structure of a turn's passage-search fields, and that its turn may carry them. */
export function assertWorkshopPassageSearchShapes(turn: Record<string, unknown>, path: string): void {
  if (turn.passageSearchRequest !== undefined) {
    const at = `${path}.passageSearchRequest`;
    if (!isPersonaReply(turn)) {
      shapeError(at, 'a card on a persona reply');
    }
    const request = exactObject(turn.passageSearchRequest, at, ['question', 'scopes'], ['answer']);
    boundedStringAt(request.question, `${at}.question`, BOUNDS.questionCharacters, false);
    if (NOT_ONE_LINE.test(request.question as string)) {
      shapeError(`${at}.question`, 'one line');
    }
    boundedArrayAt(request.scopes, `${at}.scopes`, 1, BOUNDS.scopes, 'places');
    request.scopes.forEach((item, index) => assertWorkshopSearchScope(item, `${at}.scopes[${index}]`));
    if (request.answer !== undefined) {
      enumAt(request.answer, `${at}.answer`, ['cancelled']);
    }
  }
  if (turn.passageSearchResults !== undefined) {
    const at = `${path}.passageSearchResults`;
    if (turn.role !== 'user' || turn.participant !== 'writer') {
      shapeError(at, 'a writer turn');
    }
    const mark = exactObject(turn.passageSearchResults, at, ['cardTurnId'], ['unsearchedReasons']);
    turnIdAt(mark.cardTurnId, `${at}.cardTurnId`);
    assertUnsearchedReasons(mark.unsearchedReasons, `${at}.unsearchedReasons`);
  }
  if (turn.passageSearchDelivery !== undefined) {
    const at = `${path}.passageSearchDelivery`;
    if (!isPersonaReply(turn)) {
      shapeError(at, 'a receipt on a persona reply');
    }
    // `searched` is additive: a receipt from before files searched were kept apart from files with an instance holds none.
    const delivery = exactObject(turn.passageSearchDelivery, at,
      ['cardTurnId', 'instances', 'files', 'labels', 'dropped', 'calls', 'ended', 'organized', 'shown'], ['searched', 'filesPlanned', 'requests', 'unsearchedReasons']);
    assertUnsearchedReasons(delivery.unsearchedReasons, `${at}.unsearchedReasons`);
    turnIdAt(delivery.cardTurnId, `${at}.cardTurnId`);
    const instances = countAt(delivery.instances, `${at}.instances`);
    for (const key of ['files', 'labels', 'dropped'] as const) {
      countAt(delivery[key], `${at}.${key}`);
    }
    // `filesPlanned` and `requests` are additive too (#295's coverage and request count).
    for (const key of ['searched', 'filesPlanned', 'requests'] as const) {
      if (delivery[key] !== undefined) {
        countAt(delivery[key], `${at}.${key}`);
      }
    }
    // `cancelled`, `tooLarge` and `dispatched` are additive: a receipt from before they were kept holds none.
    const calls = exactObject(delivery.calls, `${at}.calls`, ['planned', 'answered', 'failed', 'cut', 'unsent'], ['cancelled', 'tooLarge', 'dispatched']);
    for (const key of ['planned', 'answered', 'failed', 'cut', 'unsent'] as const) {
      countAt(calls[key], `${at}.calls.${key}`);
    }
    for (const key of ['cancelled', 'tooLarge', 'dispatched'] as const) {
      if (calls[key] !== undefined) {
        countAt(calls[key], `${at}.calls.${key}`);
      }
    }
    enumAt(delivery.ended, `${at}.ended`, WORKSHOP_PASSAGE_SEARCH_ENDINGS);
    booleanAt(delivery.organized, `${at}.organized`);
    if (countAt(delivery.shown, `${at}.shown`) > instances) {
      shapeError(`${at}.shown`, 'at most the instances found');
    }
  }
}

export function assertWorkshopSearchScope(value: unknown, path: string): asserts value is WorkshopPassageSearchScope {
  const kind = (value as { kind?: unknown } | null)?.kind;
  enumAt(kind, `${path}.kind`, ['group', 'file', 'excerpt']);
  if (kind === 'excerpt') {
    exactObject(value, path, ['kind']);
    return;
  }
  const scope = kind === 'file'
    ? exactObject(value, path, ['kind', 'group', 'path'])
    : exactObject(value, path, ['kind', 'group'], ['match']);
  enumAt(scope.group, `${path}.group`, CONTEXT_PATH_GROUPS);
  if (scope.match !== undefined) {
    assertMatch(scope.match, `${path}.match`);
  }
  if (kind === 'file') {
    boundedStringAt(scope.path, `${path}.path`, PROMPT_BUDGETS.workshopResource.pathCharacters, false);
    // A catalog key, never a free path: the rule a persona's own `<path>` is read by.
    if (!isSafeConfiguredResourcePath(scope.path as string)) {
      shapeError(`${path}.path`, 'a configured file path');
    }
  }
}

/** A group's narrowing, as settlement stores it: the patterns as split, each trimmed and safe. */
function assertMatch(value: unknown, path: string): void {
  boundedArrayAt(value, path, 1, PROMPT_BUDGETS.contextPaths.matchPatterns, 'patterns');
  value.forEach((pattern, index) => {
    boundedStringAt(pattern, `${path}[${index}]`, PROMPT_BUDGETS.contextPaths.patternCharacters, false);
    if ((pattern as string).trim() !== pattern || contextGroupMatchRefused([pattern as string])) {
      shapeError(`${path}[${index}]`, 'a safe context-path pattern');
    }
  });
}

/** One place, copied: a narrowing's patterns are its own list. */
export function cloneWorkshopPassageSearchScope(scope: WorkshopPassageSearchScope): WorkshopPassageSearchScope {
  return scope.kind === 'group' && scope.match ? { ...scope, match: [...scope.match] } : { ...scope };
}

export function cloneWorkshopPassageSearchRequest(request: WorkshopPassageSearchRequest): WorkshopPassageSearchRequest {
  // The host's view is derived each time a turn is sent; it never enters the ledger.
  return {
    question: request.question,
    scopes: request.scopes.map(cloneWorkshopPassageSearchScope),
    ...(request.answer ? { answer: request.answer } : {})
  };
}

export function cloneWorkshopPassageSearchDelivery(delivery: WorkshopPassageSearchDelivery): WorkshopPassageSearchDelivery {
  return { ...delivery, calls: { ...delivery.calls }, ...(delivery.unsearchedReasons && { unsearchedReasons: { ...delivery.unsearchedReasons } }) };
}

/** In the reply's own commit (D17, D19a): the card it carried, and the receipt when it answers a delivery. Persona replies only. */
export function stampWorkshopPassageSearchOnReply(turn: WorkshopTurn, persona: boolean, commit: WorkshopPassageSearchReplyCommit | undefined): void {
  if (!persona || !commit) {
    return;
  }
  if (commit.request) {
    turn.passageSearchRequest = cloneWorkshopPassageSearchRequest(commit.request);
  }
  if (commit.delivery) {
    turn.passageSearchDelivery = cloneWorkshopPassageSearchDelivery(commit.delivery);
  }
}

/** Mark the writer-role turn a results delivery recorded (D18). */
export function markWorkshopPassageSearchResultsTurn(turn: WorkshopTurn, cardTurnId: string, reasons?: PassageSearchUnsearchedReasons): void {
  if (turn.role === 'user' && turn.participant === 'writer') {
    turn.passageSearchResults = { cardTurnId, ...(reasons && { unsearchedReasons: { ...reasons } }) };
  }
}

/** The writer's Cancel (D20): stored on the card, once, and only while it holds no answer. */
export function cancelWorkshopPassageSearchOnTurn(turn: WorkshopTurn): void {
  if (turn.passageSearchRequest && !turn.passageSearchRequest.answer) {
    turn.passageSearchRequest = { ...cloneWorkshopPassageSearchRequest(turn.passageSearchRequest), answer: 'cancelled' };
  }
}
