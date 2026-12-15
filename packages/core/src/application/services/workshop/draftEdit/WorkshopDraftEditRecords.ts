/** The only durable Draft Edit state is a request, an optional claim, and a closed report (D31). */
import type { WorkshopTurn } from '@messages';
import type { WorkshopDraftEditResult } from '@shared/types/messages/workshop/draftEditRun';
import { CONTEXT_PATH_GROUPS } from '@shared/types/context';
import { CRAFT_FLAG_CATEGORIES } from '@/domain/models/CraftFlag';
import { PROOFREAD_CATEGORIES, PROOFREAD_HOST_CATEGORIES } from '@/domain/models/ProofreadIssue';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import {
  boundedArrayAt, boundedStringAt, enumAt, exactObject, isNonNegativeInteger, isRecord, shapeError
} from '../persistedValidation';

export function validDraftEditLabel(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 4096 && value.trim().length > 0
    && !/[<>\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(value) && isSafeConfiguredResourcePath(value);
}

function count(value: unknown, at: string, min = 0): number {
  if (!isNonNegativeInteger(value) || value < min) {
    shapeError(at, `a whole number of at least ${min}`);
  }
  return value;
}

export function assertWorkshopDraftEditShape(turn: Record<string, unknown>, path: string): void {
  const at = path + '.draftEditRun';
  const outcomes = isRecord(turn.trailerOutcomes) && turn.trailerOutcomes.draftEditRun;
  const shown = isRecord(outcomes) && outcomes.cards === 1;
  if (shown !== (turn.draftEditRun !== undefined)) {
    shapeError(at, 'one card for each successful Draft Edit request');
  }
  if (!shown) {
    return;
  }
  if (turn.role !== 'assistant' || (turn.participant !== 'host' && turn.participant !== 'guest') || turn.capability
    || (turn.artifact !== 'persona_message' && turn.artifact !== 'persona_synthesis')) {
    shapeError(at, 'a request on a persona reply');
  }
  const card = exactObject(turn.draftEditRun, at, ['file', 'label', 'fileKey', 'pass'], ['categories', 'excerptVersion', 'lines', 'claim', 'cancelled']);
  if (typeof card.fileKey !== 'string' || !/^[a-f0-9]{64}$/.test(card.fileKey) || !validDraftEditLabel(card.label)) {
    shapeError(at, 'a file identity and relative path');
  }
  enumAt(card.pass, at + '.pass', ['proofread', 'craft-flags']);
  const file = exactObject(card.file, at + '.file', ['kind'], ['group', 'path']);
  enumAt(file.kind, at + '.file.kind', ['excerpt', 'configured']);
  if (file.kind === 'excerpt') {
    exactObject(file, at + '.file', ['kind']);
  } else {
    enumAt(file.group, at + '.file.group', CONTEXT_PATH_GROUPS);
    if (file.path !== card.label) {
      shapeError(at, 'the configured path as its label');
    }
  }
  if (file.kind === 'excerpt' || card.lines !== undefined) {
    if (count(card.excerptVersion, at + '.excerptVersion') !== turn.excerptVersion) {
      shapeError(at, 'the requesting excerpt version');
    }
  } else if (card.excerptVersion !== undefined) {
    shapeError(at, 'no excerpt reference for a standalone configured file');
  }
  if (card.lines !== undefined) {
    const lines = exactObject(card.lines, at + '.lines', ['start', 'end']);
    count(lines.end, at + '.lines.end', count(lines.start, at + '.lines.start', 1));
  }
  if (card.categories !== undefined) {
    boundedArrayAt(card.categories, at + '.categories', 1, CRAFT_FLAG_CATEGORIES.length, 'categories');
    if (card.pass !== 'craft-flags' || new Set(card.categories).size !== card.categories.length) {
      shapeError(at + '.categories', 'distinct Craft Flags categories');
    }
    card.categories.forEach(value => enumAt(value, at + '.categories', CRAFT_FLAG_CATEGORIES));
  }
  if (card.cancelled !== undefined && (card.cancelled !== true || card.claim !== undefined)) {
    shapeError(at + '.cancelled', 'a cancellation before any run');
  }
  if (card.claim !== undefined) {
    const claim = exactObject(card.claim, at + '.claim', ['scope', 'id'], ['result']);
    enumAt(claim.scope, at + '.claim.scope', card.lines ? ['document', 'selection'] : ['document']);
    boundedStringAt(claim.id, at + '.claim.id', 256, false);
    if (claim.result !== undefined) {
      assertResult(claim.result, at + '.claim.result', card.pass === 'craft-flags', card.categories as string[] | undefined);
    }
  }
}

function assertResult(value: unknown, at: string, craft: boolean, requested?: string[]): void {
  const completed = isRecord(value) && value.kind === 'completed';
  const counts = ['flagged', 'dropped', 'rejected', 'excluded', 'byCategory'];
  const result = exactObject(value, at, ['kind', ...(completed ? counts : [])], ['costUsd', 'deliveredWith', ...(completed ? ['interrupted'] : [])]);
  enumAt(result.kind, at + '.kind', ['completed', 'cancelled', 'closed', 'failed']);
  if (result.costUsd !== undefined && (typeof result.costUsd !== 'number' || !Number.isFinite(result.costUsd) || result.costUsd < 0)) {
    shapeError(at + '.costUsd', 'a nonnegative amount');
  }
  if (result.deliveredWith !== undefined) {
    boundedStringAt(result.deliveredWith, at + '.deliveredWith', 256, false);
  }
  if (!completed) {
    return;
  }
  if (result.interrupted !== undefined) {
    enumAt(result.interrupted, at + '.interrupted', ['key-changed', 'provider']);
  }
  count(result.dropped, at + '.dropped');
  count(result.rejected, at + '.rejected');
  const excluded = count(result.excluded, at + '.excluded');
  if (excluded && (!requested || excluded >= requested.length)) {
    shapeError(at, 'only requested categories excluded');
  }
  const allowed = craft ? requested ?? CRAFT_FLAG_CATEGORIES : [...PROOFREAD_CATEGORIES, ...PROOFREAD_HOST_CATEGORIES];
  const categories = exactObject(result.byCategory, at + '.byCategory', [], allowed);
  if (Object.keys(categories).length + excluded > allowed.length) {
    shapeError(at, 'only enabled categories contributing flags');
  }
  const total = Object.values(categories).reduce<number>((sum, n) => sum + count(n, at + '.byCategory'), 0);
  if (total !== count(result.flagged, at + '.flagged')) {
    shapeError(at, 'category counts matching the number of flags');
  }
}

/** Claims are single-use. Only the operation that took one may settle it or release it as unsent. */
export function claimDraftEdit(turn: WorkshopTurn, id: string, scope: 'selection' | 'document'): boolean {
  const card = turn.draftEditRun;
  if (!card || card.cancelled || card.claim || (scope === 'selection' && !card.lines)) {
    return false;
  }
  turn.draftEditRun = { ...card, claim: { id, scope } };
  return true;
}

export function settleDraftEdit(turn: WorkshopTurn, id: string, result: WorkshopDraftEditResult | 'unsent'): boolean {
  const card = turn.draftEditRun;
  if (!card?.claim || card.claim.id !== id || card.claim.result) {
    return false;
  }
  const { claim, ...request } = card;
  turn.draftEditRun = result === 'unsent' ? request : { ...request, claim: { ...claim, result } };
  return true;
}

export function stampDraftEditDelivery(turn: WorkshopTurn, writerId: string): void {
  const card = turn.draftEditRun;
  if (card?.claim?.result && !card.claim.result.deliveredWith) {
    const { claim } = card;
    turn.draftEditRun = { ...card, claim: { ...claim, result: { ...card.claim.result, deliveredWith: writerId } } };
  }
}

/** One writer message may carry several reports, each from a distinct earlier claim by its recipient. */
export function assertWorkshopDraftEditLinks(turns: readonly WorkshopTurn[]): void {
  const claims = new Set<string>();
  const pending = new Map<string, WorkshopTurn>();
  let reply: WorkshopTurn | undefined;
  for (let index = turns.length - 1; index >= 0; index--) {
    const turn = turns[index];
    if (turn.role === 'user') {
      if (reply && turn.artifact === 'persona_message' && turn.participant === 'writer' && !turn.widgetCommit
        && !turn.passageSearchResults && !turn.categorySearchResults && !turn.editOfferRequest && !turn.trailerRetryRequest
        && (reply.participant === 'host' ? !turn.personaId : turn.personaId === reply.personaId)) {
        pending.set(turn.id, reply);
      }
      reply = undefined;
    } else if (turn.role === 'assistant' && !turn.capability) {
      reply = turn.artifact === 'persona_message' ? turn : undefined;
    }
    const claim = turn.draftEditRun?.claim;
    if (!claim) {
      continue;
    }
    if (claims.has(claim.id)) {
      shapeError('draftEditRun.claim.id', 'a unique claim in the conversation');
    }
    claims.add(claim.id);
    const delivered = claim.result?.deliveredWith;
    if (delivered !== undefined) {
      const answer = pending.get(delivered);
      if (!answer || answer.personaId !== turn.personaId || answer.participant !== turn.participant) {
        shapeError('draftEditRun.claim.result.deliveredWith', 'a later writer message answered by the requesting persona');
      }
    }
  }
}

/** A cut can remove the message that carried the counts. It can never undo the paid run. */
export function draftEditDeliveryWithin(turn: WorkshopTurn, kept: ReadonlySet<string>): WorkshopTurn {
  const card = turn.draftEditRun;
  if (!card?.claim?.result?.deliveredWith || kept.has(card.claim.result.deliveredWith)) {
    return turn;
  }
  const { deliveredWith: _removed, ...result } = card.claim.result;
  return { ...turn, draftEditRun: { ...card, claim: { ...card.claim, result } } };
}
