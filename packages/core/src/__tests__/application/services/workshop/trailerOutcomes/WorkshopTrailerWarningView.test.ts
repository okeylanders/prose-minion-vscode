/**
 * The warning's view (ADR 2026-12-04 D1): derived from `trailerOutcomes`,
 * codes and counts only, with Try again's state from the room; and the
 * webview projection that carries it and keeps the record host-only.
 */

import type { WorkshopTurn } from '@messages';
import type { WorkshopTrailerOutcomes } from '@shared/types/workshopTrailerOutcomes';
import { workshopTrailerWarningView } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView';
import { workshopTurnForWebview } from '@/application/services/workshop/fileEdits/WorkshopFileEditWebviewView';

const reply = (outcomes: WorkshopTrailerOutcomes | undefined, extra: Partial<WorkshopTurn> = {}): WorkshopTurn => ({
  id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', excerptVersion: 1, content: 'Replied without a message.', timestamp: 2,
  ...(outcomes ? { trailerOutcomes: outcomes } : {}),
  ...extra
});
const writer = (id: string): WorkshopTurn => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', excerptVersion: 1, content: 'Alice?', timestamp: 3
});
const divider = (id: string): WorkshopTurn => ({
  id, role: 'system', kind: 'divider', participant: 'session', artifact: 'session_resume', excerptVersion: 1, content: 'Saved.', timestamp: 3
});
const room = (ledger: WorkshopTurn[], authorPresent = true) => ({ ledger: () => ledger, authorPresent: () => authorPresent });

const PASSAGE_DROPPED: WorkshopTrailerOutcomes = { passageSearch: { cards: 0, dropped: [{ reason: 'unknown-group', count: 1 }] } };

describe('which outcomes warn (H8)', () => {
  it('a dropped passage search warns, with its reason and count', () => {
    expect(workshopTrailerWarningView(reply(PASSAGE_DROPPED))).toEqual({
      rows: [{ kind: 'passage-search', kept: 0, reasons: [{ reason: 'unknown-group', count: 1 }] }],
      retry: 'offered'
    });
  });

  it('lists every side with a drop, in the design\'s order, counting what landed beside it', () => {
    const view = workshopTrailerWarningView(reply({
      goTo: { kept: 0, dropped: [{ reason: 'not-delivered', count: 1 }] },
      fileEdits: { cards: 1, refused: 1, dropped: [{ reason: 'malformed', count: 1 }] },
      memory: { cards: 0, dropped: [{ reason: 'duplicate', count: 1 }] },
      todos: { changes: 2, dropped: [{ reason: 'todo-not-open', count: 1 }] },
      locations: { cards: 0, dropped: [{ reason: 'nothing-kept', count: 1 }], patterns: { kept: 0, unmatched: 1, incomplete: 0, refused: 0 } },
      categorySearch: { cards: 0, dropped: [{ reason: 'extra', count: 1 }] }
    }));
    expect(view?.rows.map((row) => [row.kind, row.kept])).toEqual([
      ['category-search', 0], ['file-edit', 2], ['memory', 0], ['locations', 0], ['todos', 2], ['go-to', 0]
    ]);
  });

  it('a side with nothing dropped does not warn: refused cards and refused patterns already draw', () => {
    expect(workshopTrailerWarningView(reply({
      fileEdits: { cards: 0, refused: 2, dropped: [] },
      locations: { cards: 1, dropped: [], patterns: { kept: 1, unmatched: 0, incomplete: 0, refused: 3 } }
    }))).toBeUndefined();
  });

  it('highlights warn on a rejected set, never on one the writer declined or on dropped places', () => {
    expect(workshopTrailerWarningView(reply({
      highlights: { placed: 2, closed: 0, dropped: [{ reason: 'unanchored', count: 1 }], rejected: [{ reason: 'skipped', count: 1 }] }
    }))).toBeUndefined();
    expect(workshopTrailerWarningView(reply({
      highlights: { placed: 0, closed: 0, dropped: [], rejected: [{ reason: 'file-not-found', count: 1 }] }
    }))?.rows).toEqual([{ kind: 'highlights', kept: 0, reasons: [{ reason: 'file-not-found', count: 1 }] }]);
  });

  it('only a persona reply with outcomes warns, and a dismissed one does not', () => {
    expect(workshopTrailerWarningView(reply(undefined))).toBeUndefined();
    expect(workshopTrailerWarningView(reply(PASSAGE_DROPPED, { participant: 'tool' }))).toBeUndefined();
    expect(workshopTrailerWarningView(reply(PASSAGE_DROPPED, { trailerWarningDismissed: true }))).toBeUndefined();
  });
});

describe('Try again\'s state', () => {
  it('is offered while the reply is the room\'s latest message; a divider after it changes nothing', () => {
    const turn = reply(PASSAGE_DROPPED);
    expect(workshopTrailerWarningView(turn, room([writer('turn-1'), turn, divider('turn-3')]))?.retry).toBe('offered');
  });

  it('is not-latest once the writer has sent something else (H9)', () => {
    const turn = reply(PASSAGE_DROPPED);
    expect(workshopTrailerWarningView(turn, room([writer('turn-1'), turn, writer('turn-3')]))?.retry).toBe('not-latest');
  });

  it('stays offered while its own Try again runs: the ask, recorded first, is not the room moving on (PR #417 P2-1)', () => {
    const turn = reply(PASSAGE_DROPPED);
    const ask = { ...writer('turn-3'), trailerRetryRequest: { sourceTurnId: turn.id } };
    expect(workshopTrailerWarningView(turn, room([writer('turn-1'), turn, ask]))?.retry).toBe('offered');
    // Another reply's ask is a message like any other.
    const other = { ...writer('turn-3'), trailerRetryRequest: { sourceTurnId: 'turn-0' } };
    expect(workshopTrailerWarningView(turn, room([writer('turn-1'), turn, other]))?.retry).toBe('not-latest');
  });

  it('stays offered beside a card its own rolled-back Try again left behind', () => {
    const turn = reply(PASSAGE_DROPPED);
    const card = { ...reply(undefined, { id: 'turn-4', participant: 'tool' }), kind: 'tool_run', capability: { operation: 'resource.catalog', status: 'success' } } as never;
    expect(workshopTrailerWarningView(turn, room([writer('turn-1'), turn, card]))?.retry).toBe('offered');
  });

  it('is not-latest once its Try again is answered, trailers alone or with prose: the answer moves the room on', () => {
    const turn = reply(PASSAGE_DROPPED);
    const ask = { ...writer('turn-3'), trailerRetryRequest: { sourceTurnId: turn.id } };
    for (const trailersOnly of [true, false]) {
      const answer = reply(undefined, { id: 'turn-4', trailerRetryAnswer: { sourceTurnId: turn.id, trailersOnly } });
      expect(workshopTrailerWarningView(turn, room([turn, ask, answer]))?.retry).toBe('not-latest');
    }
  });

  it('is author-left when the persona is no longer in the room, before anything else', () => {
    const turn = reply(PASSAGE_DROPPED);
    expect(workshopTrailerWarningView(turn, room([turn, writer('turn-3')], false))?.retry).toBe('author-left');
  });

  it('is turned-off when every row was dropped because its kind was off', () => {
    expect(workshopTrailerWarningView(reply({ fileEdits: { cards: 0, refused: 0, dropped: [{ reason: 'off', count: 2 }] } }))?.retry)
      .toBe('turned-off');
    expect(workshopTrailerWarningView(reply({
      fileEdits: { cards: 0, refused: 0, dropped: [{ reason: 'off', count: 1 }] },
      ...PASSAGE_DROPPED
    }))?.retry).toBe('offered');
  });
});

describe('the webview projection (D1, D2)', () => {
  it('carries the view and never the record or the dismissal', () => {
    const projected = workshopTurnForWebview(reply(PASSAGE_DROPPED));
    expect(projected.trailerWarning?.rows).toHaveLength(1);
    expect(projected.trailerOutcomes).toBeUndefined();
    const dismissed = workshopTurnForWebview(reply(PASSAGE_DROPPED, { trailerWarningDismissed: true }));
    expect(dismissed.trailerWarning).toBeUndefined();
    expect(dismissed.trailerWarningDismissed).toBeUndefined();
  });

  it('never passes on a view the turn held already: the host derives it again', () => {
    const stale = reply(undefined, { trailerWarning: { rows: [], retry: 'offered' }, trailerWarningDismissed: true });
    expect(workshopTurnForWebview(stale).trailerWarning).toBeUndefined();
  });

  it('holds no text: only kinds, reasons, counts and the retry state', () => {
    const projected = workshopTurnForWebview(reply(PASSAGE_DROPPED));
    expect(JSON.stringify(projected.trailerWarning)).toBe(
      '{"rows":[{"kind":"passage-search","kept":0,"reasons":[{"reason":"unknown-group","count":1}]}],"retry":"offered"}'
    );
  });
});
