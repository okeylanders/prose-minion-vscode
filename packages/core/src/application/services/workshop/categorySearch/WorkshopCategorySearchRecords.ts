import { readWorkshopCategorySections } from '@shared/constants/workshopResultSections';
import {
  CATEGORY_RELEVANCE_OPTIONS, CATEGORY_WORD_LIMIT_OPTIONS, NGRAM_MODE_OPTIONS,
  WORKSHOP_CATEGORY_SEARCH_ENDINGS, type WorkshopTurn, type WorkshopCategorySearchRequest, type WorkshopCategorySearchDelivery
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { boundedArrayAt, boundedStringAt, enumAt, exactObject, shapeError } from '@/application/services/workshop/persistedValidation';
import { assertWorkshopSearchScope, cloneWorkshopPassageSearchScope } from '@/application/services/workshop/passageSearch/WorkshopPassageSearchRecords';

export interface WorkshopCategorySearchReplyCommit {
  request?: WorkshopCategorySearchRequest;
  delivery?: WorkshopCategorySearchDelivery;
}

function countAt(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    shapeError(path, 'a non-negative whole number');
  }
  return value;
}

export function assertWorkshopCategorySearchShapes(turn: Record<string, unknown>, path: string): void {
  const persona = turn.role === 'assistant' && (turn.participant === 'host' || turn.participant === 'guest')
    && (turn.artifact === 'persona_message' || turn.artifact === 'persona_synthesis') && !turn.capability;
  if (turn.categorySearchRequest !== undefined) {
    const at = path + '.categorySearchRequest';
    if (!persona || turn.passageSearchRequest !== undefined) {
      shapeError(at, 'one paid search request on a persona reply');
    }
    const request = exactObject(turn.categorySearchRequest, at, ['category', 'scopes', 'relevance', 'ngramMode', 'wordLimit'], ['answer', 'sections']);
    boundedStringAt(request.category, at + '.category', PROMPT_BUDGETS.workshopPassageSearch.questionCharacters, false);
    if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(request.category as string)) {
      shapeError(at + '.category', 'one line');
    }
    enumAt(request.relevance, at + '.relevance', CATEGORY_RELEVANCE_OPTIONS);
    enumAt(request.ngramMode, at + '.ngramMode', NGRAM_MODE_OPTIONS);
    if (!CATEGORY_WORD_LIMIT_OPTIONS.some(limit => limit === request.wordLimit)) {
      shapeError(at + '.wordLimit', 'an available word limit');
    }
    boundedArrayAt(request.scopes, at + '.scopes', 1, PROMPT_BUDGETS.workshopPassageSearch.scopes, 'places');
    request.scopes.forEach((scope, i) => assertWorkshopSearchScope(scope, at + '.scopes[' + i + ']'));
    if (request.sections !== undefined) {
      const values = request.sections;
      boundedArrayAt(values, at + '.sections', 1, 3, 'sections');
      const ordered = readWorkshopCategorySections(values);
      if (!ordered || ordered.some((section, i) => values[i] !== section)) {
        shapeError(at + '.sections', 'distinct Category Search sections in delivery order');
      }
    }
    if (request.answer !== undefined) {
      enumAt(request.answer, at + '.answer', ['cancelled']);
    }
  }
  if (turn.categorySearchResults !== undefined) {
    const at = path + '.categorySearchResults';
    if (turn.role !== 'user' || turn.participant !== 'writer' || turn.artifact !== 'persona_message' || turn.passageSearchResults !== undefined) {
      shapeError(at, 'one results request on a writer message');
    }
    const results = exactObject(turn.categorySearchResults, at, ['cardTurnId']);
    boundedStringAt(results.cardTurnId, at + '.cardTurnId', 256, false);
  }
  if (turn.categorySearchDelivery !== undefined) {
    const at = path + '.categorySearchDelivery';
    if (!persona || turn.passageSearchDelivery !== undefined) {
      shapeError(at, 'one delivery receipt on a persona reply');
    }
    const row = exactObject(turn.categorySearchDelivery, at, ['cardTurnId', 'words', 'occurrences', 'files', 'calls', 'ended', 'shown'], ['filesPlanned', 'filesLeftOut']);
    boundedStringAt(row.cardTurnId, at + '.cardTurnId', 256, false);
    for (const field of ['words', 'occurrences', 'files', 'shown'] as const) {
      countAt(row[field], at + '.' + field);
    }
    for (const field of ['filesPlanned', 'filesLeftOut'] as const) {
      if (row[field] !== undefined) {
        countAt(row[field], at + '.' + field);
      }
    }
    if (Number(row.shown) > Number(row.words)) {
      shapeError(at + '.shown', 'at most the number of matched terms');
    }
    const calls = exactObject(row.calls, at + '.calls', ['planned', 'answered', 'failed', 'cancelled', 'unsent'], ['cut']);
    let total = calls.cut === undefined ? 0 : countAt(calls.cut, at + '.calls.cut');
    for (const field of ['answered', 'failed', 'cancelled', 'unsent']) {
      total += countAt(calls[field], at + '.calls.' + field);
    }
    if (countAt(calls.planned, at + '.calls.planned') !== total) {
      shapeError(at + '.calls', 'counts adding up to planned');
    }
    enumAt(row.ended, at + '.ended', WORKSHOP_CATEGORY_SEARCH_ENDINGS);
  }
}

export function stampWorkshopCategorySearchOnReply(turn: WorkshopTurn, persona: boolean, commit?: WorkshopCategorySearchReplyCommit): void {
  if (!persona || !commit) {
    return;
  }
  if (commit.request) {
    const { category, relevance, ngramMode, wordLimit, scopes, sections } = commit.request;
    turn.categorySearchRequest = { category, relevance, ngramMode, wordLimit, scopes: scopes.map(cloneWorkshopPassageSearchScope),
      ...(sections && { sections: [...sections] }) };
  }
  if (commit.delivery) {
    turn.categorySearchDelivery = { ...commit.delivery, calls: { ...commit.delivery.calls } };
  }
}

export function cancelWorkshopCategorySearchOnTurn(turn: WorkshopTurn): void {
  if (turn.categorySearchRequest && !turn.categorySearchRequest.answer) {
    turn.categorySearchRequest = { ...turn.categorySearchRequest, answer: 'cancelled' };
  }
}

export function markWorkshopCategorySearchResultsTurn(turn: WorkshopTurn, cardTurnId: string): void {
  if (turn.role === 'user' && turn.participant === 'writer' && turn.artifact === 'persona_message') {
    turn.categorySearchResults = { cardTurnId };
  }
}

/** Category receipts are facts about an earlier card and its directed results request in this ledger. */
export function assertWorkshopCategorySearchLinks(turns: readonly WorkshopTurn[]): void {
  const cards = new Map<string, WorkshopTurn>();
  const pending = new Set<string>();
  const delivered = new Set<string>();
  for (const turn of turns) {
    const results = turn.categorySearchResults;
    if (results) {
      if (!cards.has(results.cardTurnId)) {
        throw new Error('categorySearchResults.cardTurnId must name an earlier Category Search card');
      }
      pending.add(results.cardTurnId);
    }
    const receipt = turn.categorySearchDelivery;
    if (receipt) {
      const card = cards.get(receipt.cardTurnId);
      if (!card || card.participant !== turn.participant || card.personaId !== turn.personaId || !pending.has(receipt.cardTurnId) || delivered.has(receipt.cardTurnId)) {
        throw new Error('categorySearchDelivery must answer the earlier results request once, on the requesting persona’s reply');
      }
      delivered.add(receipt.cardTurnId);
    }
    const passageTarget = turn.passageSearchResults?.cardTurnId ?? turn.passageSearchDelivery?.cardTurnId;
    if (passageTarget && cards.has(passageTarget)) {
      throw new Error('A Passage Search result or receipt cannot name a Category Search card');
    }
    if (turn.categorySearchRequest) {
      cards.set(turn.id, turn);
    }
  }
}
