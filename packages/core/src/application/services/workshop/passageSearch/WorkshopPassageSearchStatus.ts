/**
 * What state a persona's passage-search card is in, read from the thread
 * and from what this window is doing (ADR 2026-11-20 D19, D19a). Pure:
 * nothing about a card's state is stored, so a cut, a branch, a reopen or
 * an import needs no rule of its own.
 *
 * For the card on turn `turnId`:
 * - a turn in the ledger holds `passageSearchDelivery` naming it:
 *   **delivered**. The receipt is written in the persona's adopted reply's
 *   own commit, so this is the only proof a delivery landed. The
 *   writer-role request turn a delivery records proves nothing: one left
 *   behind with no receipt after it never reads as delivered;
 * - this window is searching it: **running**;
 * - this window holds its result, undelivered: **ready**;
 * - the writer cancelled it: **cancelled**;
 * - otherwise **pending**.
 *
 * `running` and `ready` are the window's, never persisted: after a reload
 * such a card is `pending` again and nothing reached the room.
 */

import type {
  PassageSearchUnsearchedFileView,
  WorkshopCategorySearchCounts,
  WorkshopCategorySearchRequest,
  WorkshopPassageSearchCardView,
  WorkshopPassageSearchCounts,
  WorkshopPassageSearchProgress,
  WorkshopPassageSearchRequest,
  WorkshopPassageSearchStatus,
  WorkshopTurn
} from '@messages';

type Turn = Pick<WorkshopTurn, 'id' | 'passageSearchRequest' | 'passageSearchDelivery' | 'categorySearchRequest' | 'categorySearchDelivery'>;
export type WorkshopPaidSearchRequest = WorkshopPassageSearchRequest | WorkshopCategorySearchRequest;
export const workshopPaidSearchRequest = (turn: Turn | undefined): WorkshopPaidSearchRequest | undefined =>
  turn?.passageSearchRequest ?? turn?.categorySearchRequest;

/** What this window is doing for one card. */
export interface WorkshopPassageSearchWindowFacts {
  readonly running: boolean;
  /** This window holds the card's result. */
  readonly held: boolean;
}

/** The same, with what a card draws from it. */
export interface WorkshopPassageSearchWindowCard {
  readonly running?: { readonly progress?: WorkshopPassageSearchProgress };
  /** The result this window holds: its counts, and whether it read less than it planned (`WorkshopPassageSearchCoverage`). */
  readonly held?: { readonly counts: WorkshopPassageSearchCounts | WorkshopCategorySearchCounts; readonly partial: boolean; readonly unsearched?: PassageSearchUnsearchedFileView[] };
  /** Its results are on their way to the persona now. */
  readonly sending?: boolean;
}

/** The card's status; undefined when the turn holds no card. */
export function workshopPassageSearchStatus(
  ledger: readonly Turn[],
  turnId: string,
  facts: WorkshopPassageSearchWindowFacts
): WorkshopPassageSearchStatus | undefined {
  const card = workshopPaidSearchRequest(ledger.find((turn) => turn.id === turnId));
  if (!card) {
    return undefined;
  }
  const receipt = workshopPaidSearchReceipt(ledger, turnId, 'category' in card ? 'category' : 'passage');
  return statusOfCard(card, facts, receipt !== undefined);
}

function statusOfCard(card: WorkshopPaidSearchRequest, facts: WorkshopPassageSearchWindowFacts, delivered: boolean): WorkshopPassageSearchStatus {
  if (delivered) {
    return 'delivered';
  }
  if (facts.running) {
    return 'running';
  }
  if (facts.held) {
    return 'ready';
  }
  return card.answer === 'cancelled' ? 'cancelled' : 'pending';
}

/** The latest receipt naming the card, if any reply in the ledger holds one. */
export function workshopPaidSearchReceipt(ledger: readonly Turn[], turnId: string, kind: 'passage' | 'category') {
  for (let index = ledger.length - 1; index >= 0; index -= 1) {
    const receipt = kind === 'passage' ? ledger[index].passageSearchDelivery : ledger[index].categorySearchDelivery;
    if (receipt?.cardTurnId === turnId) {
      return receipt;
    }
  }
  return undefined;
}

type Counts = WorkshopPassageSearchCounts | WorkshopCategorySearchCounts;
type CardView<C> = Exclude<WorkshopPassageSearchCardView, { status: 'ready' | 'delivered' }>
  | { status: 'ready'; counts: C; partial: boolean; sending?: true; authorLeft?: true; unsearched?: PassageSearchUnsearchedFileView[] }
  | { status: 'delivered'; counts: C; shown: number; reportHeld: boolean; authorLeft?: true; unsearched?: PassageSearchUnsearchedFileView[] };

interface CardRoom {
  readonly ledger: () => readonly Turn[];
  readonly window: (turnId: string) => WorkshopPassageSearchWindowCard | undefined;
  readonly authorPresent: boolean;
}

/** One status projection for both kinds. A delivery receipt is the only proof a send landed. */
function cardView<C extends Counts>(
  card: WorkshopPaidSearchRequest,
  turnId: string,
  room: CardRoom,
  receipt: WorkshopTurn['passageSearchDelivery' | 'categorySearchDelivery'],
  matches: (counts: Counts) => counts is C
): CardView<C> {
  const window = room.window(turnId);
  const unsearched = !('category' in card) && window?.held?.unsearched;
  let view: CardView<C>;
  const status = statusOfCard(card, { running: Boolean(window?.running), held: Boolean(window?.held) }, Boolean(receipt));
  if (status === 'delivered' && receipt) {
    const { cardTurnId: _id, shown, ...counts } = receipt;
    if (matches(counts)) {
      return {
        status: 'delivered', counts: { ...counts, calls: { ...counts.calls } }, shown,
        ...(unsearched && { unsearched }), reportHeld: window?.held !== undefined, ...(!room.authorPresent && { authorLeft: true })
      };
    }
  }
  if (status === 'running' && window?.running) {
    view = { status, ...(window.running.progress && { progress: { ...window.running.progress } }) };
  } else if (status === 'ready' && window?.held && matches(window.held.counts)) {
    view = { status, counts: window.held.counts, partial: window.held.partial, ...(unsearched && { unsearched }), ...(window.sending && { sending: true as const }) };
  } else {
    view = { status: status === 'cancelled' ? 'cancelled' : 'pending' };
  }
  return room.authorPresent ? view : { ...view, authorLeft: true };
}

export function workshopPassageSearchRequestForWebview(turn: Turn, room: CardRoom | undefined): WorkshopPassageSearchRequest | undefined {
  const card = turn.passageSearchRequest;
  if (!card) {
    return undefined;
  }
  return {
    question: card.question,
    scopes: card.scopes.map((scope) => ({ ...scope })),
    ...(card.answer && { answer: card.answer }),
    ...(room && { view: cardView(card, turn.id, room, workshopPaidSearchReceipt(room.ledger(), turn.id, 'passage'),
      (counts): counts is WorkshopPassageSearchCounts => 'instances' in counts) })
  };
}

export function workshopCategorySearchRequestForWebview(turn: Turn, room: CardRoom | undefined): WorkshopCategorySearchRequest | undefined {
  const card = turn.categorySearchRequest;
  if (!card) {
    return undefined;
  }
  return {
    category: card.category,
    scopes: card.scopes.map((scope) => ({ ...scope })),
    relevance: card.relevance,
    ngramMode: card.ngramMode,
    wordLimit: card.wordLimit,
    ...(card.sections && { sections: [...card.sections] }),
    ...(card.answer && { answer: card.answer }),
    ...(room && { view: cardView(card, turn.id, room, workshopPaidSearchReceipt(room.ledger(), turn.id, 'category'),
      (counts): counts is WorkshopCategorySearchCounts => 'words' in counts) })
  };
}
