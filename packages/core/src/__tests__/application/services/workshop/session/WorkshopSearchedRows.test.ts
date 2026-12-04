/**
 * The Searched well's rows (ADR 2026-11-03 D11; feature #57, S1–S4): one
 * projection over the whole ledger. Only searches that ran, in time order,
 * one line each; never a file or catalog search. Made-up text: Alice.
 */

import { workshopSearchedAsk, workshopSearchedRows } from '@/application/services/workshop/session/WorkshopSearchedRows';
import { WORKSHOP_SEARCHED_LIMITS, type WorkshopTurn } from '@messages';
import type { WorkshopCapabilityOperation } from '@shared/types/workshopCapabilities';

const base = (id: string, timestamp: number, extra: Partial<WorkshopTurn> = {}): WorkshopTurn => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content: 'Reply.', timestamp, excerptVersion: 0, ...extra
});

const psCard = (id: string, at: number, question = 'Where does Alice cry?', extra: Partial<WorkshopTurn> = {}) =>
  base(id, at, { passageSearchRequest: { question, scopes: [{ kind: 'excerpt' }] }, ...extra });
const psReceipt = (id: string, at: number, cardTurnId: string, instances = 3, files = 1) => base(id, at, {
  passageSearchDelivery: {
    cardTurnId, instances, files, labels: 0, dropped: 0, shown: instances,
    calls: { planned: 2, answered: 2, failed: 0, cut: 0, unsent: 0 }, ended: 'complete', organized: false
  }
});
const csCard = (id: string, at: number, category = 'words for falling') => base(id, at, {
  categorySearchRequest: { category, scopes: [{ kind: 'excerpt' }], relevance: 'focused', ngramMode: 'words', wordLimit: 50 }
});
const csReceipt = (id: string, at: number, cardTurnId: string) => base(id, at, {
  categorySearchDelivery: {
    cardTurnId, words: 5, occurrences: 12, files: 2, shown: 5,
    calls: { planned: 1, answered: 1, failed: 0, cancelled: 0, unsent: 0 }, ended: 'complete'
  }
});
const capability = (id: string, at: number, operation: WorkshopCapabilityOperation, metadata: Record<string, unknown>,
  status: 'success' | 'failed' = 'success', requestedByPersonaId: 'jill' | 'margot' = 'jill') => base(id, at, {
  participant: 'tool', kind: 'tool_run', personaId: undefined, personaLabel: undefined,
  capability: {
    operation, status, requestSummary: '"the pool of tears" in this conversation', requestedByPersonaId,
    invokedBy: { kind: 'host' }, metadata
  }
});

const ids = (turns: WorkshopTurn[]) => new Set(turns.map((turn) => turn.id));

describe('workshopSearchedRows', () => {
  it('lists each Passage Search, Category Search and session search that ran, in time order, with kind, ask, when, who and counts', () => {
    const turns = [
      psCard('t1', 10), psReceipt('t2', 20, 't1'),
      capability('t3', 30, 'transcript.search', { outcome: 'searched', matchedHits: 4, sessionCount: 2 }),
      csCard('t4', 40), csReceipt('t5', 50, 't4')
    ];
    expect(workshopSearchedRows(turns, ids(turns))).toEqual({
      omitted: 0,
      rows: [
        { kind: 'passage-search', instances: 3, files: 1, turnId: 't1', ask: 'Where does Alice cry?', at: 20, personaId: 'jill', byLabel: 'Jill', inWindow: true },
        { kind: 'session-search', hits: 4, sessions: 2, turnId: 't3', ask: '"the pool of tears" in this conversation', at: 30, personaId: 'jill', byLabel: 'Jill', inWindow: true },
        { kind: 'category-search', words: 5, occurrences: 12, files: 2, turnId: 't4', ask: 'words for falling', at: 50, personaId: 'jill', byLabel: 'Jill', inWindow: true }
      ]
    });
  });

  it('orders by when a search ran, not when it was asked', () => {
    const turns = [psCard('t1', 10), capability('t2', 20, 'transcript.search', { outcome: 'searched', matchedHits: 1, sessionCount: 1 }), psReceipt('t3', 30, 't1')];
    expect(workshopSearchedRows(turns, ids(turns)).rows.map((row) => row.turnId)).toEqual(['t2', 't1']);
  });

  it('leaves out a card left un-run, a cancelled one, and one whose results were never sent', () => {
    const turns = [
      psCard('t1', 10),
      psCard('t2', 20, 'Where is the key?', { passageSearchRequest: { question: 'Where is the key?', scopes: [{ kind: 'excerpt' }], answer: 'cancelled' } }),
      csCard('t3', 30),
      // A results turn with no adopted reply proves nothing (D19a).
      base('t4', 40, { role: 'user', participant: 'writer', passageSearchResults: { cardTurnId: 't1' } })
    ];
    expect(workshopSearchedRows(turns, ids(turns))).toEqual({ rows: [], omitted: 0 });
  });

  it('never lists a file or catalog search, nor a session search that did not search', () => {
    const turns = [
      capability('t1', 10, 'resource.search', { outcome: 'searched', matchedHits: 3 }),
      capability('t2', 20, 'resource.catalog', { outcome: 'searched' }),
      capability('t3', 30, 'transcript.search', { outcome: 'unavailable', unavailableReason: 'room-changing' }, 'failed'),
      capability('t4', 40, 'transcript.search', { outcome: 'unknown-session' }),
      capability('t5', 50, 'transcript.catalog', { outcome: 'searched' })
    ];
    expect(workshopSearchedRows(turns, ids(turns)).rows).toEqual([]);
  });

  it('names a guest by its own label, and a session search by the persona that asked', () => {
    const turns = [
      psCard('t1', 10, 'Where?', { personaId: 'margot', personaLabel: 'Margot' }), psReceipt('t2', 20, 't1'),
      capability('t3', 30, 'transcript.search', { outcome: 'searched', matchedHits: 0, sessionCount: 3 }, 'success', 'margot')
    ];
    expect(workshopSearchedRows(turns, ids(turns)).rows.map(({ byLabel, personaId }) => ({ byLabel, personaId })))
      .toEqual([{ byLabel: 'Margot', personaId: 'margot' }, { byLabel: 'Margot', personaId: 'margot' }]);
  });

  it('marks a card outside the snapshot window, and counts a card once', () => {
    const turns = [psCard('t1', 10), psReceipt('t2', 20, 't1'), psReceipt('t3', 30, 't1')];
    const [row] = workshopSearchedRows(turns, new Set(['t2', 't3'])).rows;
    expect(workshopSearchedRows(turns, new Set()).rows).toHaveLength(1);
    expect(row).toMatchObject({ turnId: 't1', at: 20, inWindow: false });
  });

  it('reads counts a card did not keep as zero, never as text', () => {
    const turns = [capability('t1', 10, 'transcript.search', { outcome: 'searched', matchedHits: 'many', sessionCount: -1 })];
    expect(workshopSearchedRows(turns, ids(turns)).rows[0]).toMatchObject({ hits: 0, sessions: 0 });
  });

  it('keeps the newest rows and counts the rest', () => {
    const limit = WORKSHOP_SEARCHED_LIMITS.rows;
    const turns = Array.from({ length: limit + 3 }, (_, index) =>
      capability(`t${index}`, index, 'transcript.search', { outcome: 'searched', matchedHits: 1, sessionCount: 1 }));
    const summary = workshopSearchedRows(turns, ids(turns));
    expect(summary.omitted).toBe(3);
    expect(summary.rows).toHaveLength(limit);
    expect(summary.rows[0].turnId).toBe('t3');
  });
});

describe('workshopSearchedAsk', () => {
  it('folds the ask onto one line', () => {
    expect(workshopSearchedAsk('  Where does\nAlice\t cry?  ')).toBe('Where does Alice cry?');
  });

  it('cuts a long ask with an ellipsis at the bound', () => {
    const ask = workshopSearchedAsk(`Alice ${'falls '.repeat(60)}`);
    expect(Array.from(ask)).toHaveLength(WORKSHOP_SEARCHED_LIMITS.askCharacters);
    expect(ask.endsWith('…')).toBe(true);
  });

  it('leaves an ask at the bound whole, and never splits a surrogate pair', () => {
    const exact = 'a'.repeat(WORKSHOP_SEARCHED_LIMITS.askCharacters);
    expect(workshopSearchedAsk(exact)).toBe(exact);
    const emoji = workshopSearchedAsk('🐇'.repeat(WORKSHOP_SEARCHED_LIMITS.askCharacters + 5));
    expect(Array.from(emoji).slice(0, -1).every((point) => point === '🐇')).toBe(true);
  });
});
