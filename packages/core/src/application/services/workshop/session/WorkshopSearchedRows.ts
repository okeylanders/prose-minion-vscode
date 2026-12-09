/**
 * The Searched well's rows (ADR 2026-11-03 D11; feature #57, S1–S4): one
 * pure projection over the whole ledger, beside the bookmarks' summaries.
 *
 * - **Only searches that ran (S3).** A Passage or Category Search card is a
 *   row once a later reply holds its delivery receipt: the ledger's one
 *   durable proof it ran (ADR 2026-11-20 D19a). A cancelled card, an un-run
 *   one, and one run but never sent have none. A session search is a row
 *   when its card says it searched; a refused or unavailable one is not.
 * - **Never a file or catalog search** (`resource.search`, `resource.catalog`):
 *   only the three kinds below are read.
 * - **Time order (S2),** by when it ran: the receipt reply's time for a paid
 *   search, the card's for a session search. The newest
 *   `WORKSHOP_SEARCHED_LIMITS.rows` are kept and the rest counted.
 * - **One line (S4),** cut here with an ellipsis; the card keeps the whole.
 * - **A room search's later pages are not searches of their own:** each
 *   continuation is its own card (`metadata.page` above 1), so only page 1
 *   is a row. Its scope says where it looked; `sessions` counts saved
 *   sessions only, so a search of this conversation names no session count.
 *
 * Nothing is stored and nothing is logged.
 */

import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import {
  WORKSHOP_SEARCHED_LIMITS,
  type WorkshopPersonaId,
  type WorkshopSearchedFound,
  type WorkshopSearchedRow,
  type WorkshopSearchedSessionScope,
  type WorkshopSearchedSummary,
  type WorkshopTurn
} from '@messages';

type Turn = Readonly<WorkshopTurn>;

/** One line, at most `askCharacters` code points, the cut marked with "…". */
export function workshopSearchedAsk(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  const points = Array.from(line);
  const limit = WORKSHOP_SEARCHED_LIMITS.askCharacters;
  return points.length <= limit ? line : `${points.slice(0, limit - 1).join('').trimEnd()}…`;
}

const count = (value: unknown): number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;

const sessionScopeOf = (value: unknown): WorkshopSearchedSessionScope =>
  value === 'current' || value === 'all' ? value : 'saved';

const labelOf = (turn: Turn, personaId: WorkshopPersonaId): string =>
  turn.personaLabel ?? workshopPersonaLabel(personaId);

interface Ran {
  card: Turn;
  at: number;
  ask: string;
  personaId: WorkshopPersonaId;
  byLabel: string;
  found: WorkshopSearchedFound;
}

/** A paid search's row, from its receipt and the card it names. */
function paidSearch(turn: Turn, cards: ReadonlyMap<string, Turn>): Ran | undefined {
  if (turn.passageSearchDelivery) {
    const card = cards.get(turn.passageSearchDelivery.cardTurnId);
    const request = card?.passageSearchRequest;
    if (!card || !request || card.personaId === undefined) {
      return undefined;
    }
    const { instances, files } = turn.passageSearchDelivery;
    return {
      card, at: turn.timestamp, ask: request.question, personaId: card.personaId, byLabel: labelOf(card, card.personaId),
      found: { kind: 'passage-search', instances, files }
    };
  }
  if (turn.categorySearchDelivery) {
    const card = cards.get(turn.categorySearchDelivery.cardTurnId);
    const request = card?.categorySearchRequest;
    if (!card || !request || card.personaId === undefined) {
      return undefined;
    }
    const { words, occurrences, files } = turn.categorySearchDelivery;
    return {
      card, at: turn.timestamp, ask: request.category, personaId: card.personaId, byLabel: labelOf(card, card.personaId),
      found: { kind: 'category-search', words, occurrences, files }
    };
  }
  return undefined;
}

/** A session search's row, from its own card. */
function sessionSearch(turn: Turn): Ran | undefined {
  const capability = turn.capability;
  if (capability?.operation !== 'transcript.search' || capability.status === 'failed'
    || capability.metadata?.outcome !== 'searched') {
    return undefined;
  }
  // A continuation (page 2 onward) repeats the search it continues.
  if (typeof capability.metadata.page === 'number' && capability.metadata.page > 1) {
    return undefined;
  }
  const personaId = capability.requestedByPersonaId;
  return {
    card: turn, at: turn.timestamp, ask: capability.requestSummary, personaId, byLabel: workshopPersonaLabel(personaId),
    found: {
      kind: 'session-search', scope: sessionScopeOf(capability.metadata.scope),
      hits: count(capability.metadata.matchedHits), sessions: count(capability.metadata.sessionCount)
    }
  };
}

/**
 * `turns` is the whole ledger in order; `windowTurnIds` is exactly the turns
 * the same snapshot sends, so `inWindow` agrees with what the thread holds.
 */
export function workshopSearchedRows(
  turns: readonly Turn[],
  windowTurnIds: ReadonlySet<string>
): WorkshopSearchedSummary {
  const cards = new Map<string, Turn>();
  const seenCards = new Set<string>();
  const ran: Ran[] = [];
  for (const turn of turns) {
    if (turn.passageSearchRequest || turn.categorySearchRequest) {
      cards.set(turn.id, turn);
    }
    const row = paidSearch(turn, cards) ?? sessionSearch(turn);
    // A card counts once, whatever a later receipt repeats.
    if (row && !seenCards.has(row.card.id)) {
      seenCards.add(row.card.id);
      ran.push(row);
    }
  }
  // Ledger order is already time order; the sort only keeps ties stable.
  const ordered = ran.map((row, index) => ({ row, index })).sort((a, b) => a.row.at - b.row.at || a.index - b.index);
  const kept = ordered.slice(Math.max(0, ordered.length - WORKSHOP_SEARCHED_LIMITS.rows));
  return {
    rows: kept.map(({ row }): WorkshopSearchedRow => ({
      ...row.found,
      turnId: row.card.id,
      ask: workshopSearchedAsk(row.ask),
      at: row.at,
      personaId: row.personaId,
      byLabel: row.byLabel,
      inWindow: windowTurnIds.has(row.card.id)
    })),
    omitted: ordered.length - kept.length
  };
}
