/**
 * What a go-to link may cite of saved sessions (ADR 2026-12-04 D12, O4):
 * the refs each recall result delivered, read from its own metadata.
 */

import { workshopDeliveredSavedRefs, workshopSavedRefDelivered } from '@/application/services/workshop/recall/WorkshopDeliveredSavedRefs';

const A = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';
const B = 'b2c4e6a8-1d3f-4a5b-9c7d-0e2f4a6b8c1d';
const ok = (metadata: Record<string, unknown>) => ({ status: 'success' as const, metadata });

describe('workshopDeliveredSavedRefs', () => {
  it('reads a search\'s saved hits: a turn as a message, a label hit as its session', () => {
    const refs = workshopDeliveredSavedRefs('transcript.search', ok({ savedHits: [{ sessionId: A, turnId: 'turn-7' }, { sessionId: B }] }));
    expect(refs).toEqual({ messages: [`${A}/turn-7`], sessions: [A, B] });
  });

  it('reads a bookmark list\'s saved rows and a saved bookmark read, never the open room\'s', () => {
    expect(workshopDeliveredSavedRefs('transcript.bookmarks', ok({
      outcome: 'bookmarks', shown: [{ ref: `${A}/bookmark-1`, turnId: 'turn-2', sessionId: A }, { ref: 'current@room/bookmark-2', turnId: 'turn-3' }]
    }))).toEqual({ messages: [`${A}/turn-2`], sessions: [A] });
    expect(workshopDeliveredSavedRefs('transcript.bookmarks', ok({ outcome: 'bookmark', source: 'saved', sessionId: B, turnId: 'turn-9' })))
      .toEqual({ messages: [`${B}/turn-9`], sessions: [B] });
    expect(workshopDeliveredSavedRefs('transcript.bookmarks', ok({ outcome: 'bookmark', source: 'current', turnId: 'turn-9' })))
      .toEqual({ messages: [], sessions: [] });
  });

  it('reads the sessions a catalog listed, a read delivered turns from, and a to-do list showed', () => {
    expect(workshopDeliveredSavedRefs('transcript.catalog', ok({ sessionIds: [A, B] }))).toEqual({ messages: [], sessions: [A, B] });
    expect(workshopDeliveredSavedRefs('transcript.read', ok({
      sessions: [{ sessionId: A, delivered: [{ from: 1, to: 3 }] }, { sessionId: B, delivered: [] }]
    }))).toEqual({ messages: [], sessions: [A] });
    expect(workshopDeliveredSavedRefs('transcript.todos', ok({ shown: [{ sessionId: B, todoId: 'todo-1' }] }))).toEqual({ messages: [], sessions: [B] });
  });

  it('reads a reaction list\'s saved rows by their refs, never this conversation\'s', () => {
    expect(workshopDeliveredSavedRefs('transcript.reactions', ok({
      outcome: 'reactions',
      shown: [{ ref: `${A}/turn-4`, part: 1 }, { ref: 'current@room/turn-5' }, { ref: `${B}/turn-6` }, { ref: 7 }, { ref: `${A}` }]
    }))).toEqual({ messages: [`${A}/turn-4`, `${B}/turn-6`], sessions: [A, B] });
  });

  it('delivers nothing from a failed or refused result, another family, or a malformed row', () => {
    expect(workshopDeliveredSavedRefs('transcript.catalog', { status: 'failed', metadata: { sessionIds: [A] } })).toEqual({ messages: [], sessions: [] });
    expect(workshopDeliveredSavedRefs('transcript.catalog', { status: 'rejected', metadata: { sessionIds: [A] } } as never)).toEqual({ messages: [], sessions: [] });
    expect(workshopDeliveredSavedRefs('resource.read', ok({ sessionIds: [A] }))).toEqual({ messages: [], sessions: [] });
    expect(workshopDeliveredSavedRefs('transcript.search', ok({ savedHits: [{ sessionId: 'a/b', turnId: 'turn-1' }, 'text', null, { sessionId: A, turnId: 'a b' }] })))
      .toEqual({ messages: [], sessions: [A] });
  });
});

describe('workshopSavedRefDelivered', () => {
  const delivered = { messages: [`${A}/turn-7`], sessions: [A, B] };
  it('matches a message by its exact ref and a session alone by its id', () => {
    expect(workshopSavedRefDelivered(`${A}/turn-7`, delivered)).toBe(true);
    expect(workshopSavedRefDelivered(A, delivered)).toBe(true);
    expect(workshopSavedRefDelivered(B, delivered)).toBe(true);
    // A session named is not every message in it.
    expect(workshopSavedRefDelivered(`${B}/turn-1`, delivered)).toBe(false);
    expect(workshopSavedRefDelivered(`${A}/turn-8`, delivered)).toBe(false);
    expect(workshopSavedRefDelivered('current@room/turn-7', delivered)).toBe(false);
  });
});
