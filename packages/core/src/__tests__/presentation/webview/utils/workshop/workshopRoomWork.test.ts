/**
 * What an Open must keep (#74 U4) and whether an in-tab Open may replace the
 * room (U2): New's rule, with a session marker alone counting as nothing.
 */

import {
  isWorkshopSessionMarkerTurn,
  workshopOpenReplacesRoom,
  workshopRoomWork,
  type WorkshopRoomWorkFacts
} from '@utils/workshop/workshopRoomWork';

const empty: WorkshopRoomWorkFacts = {
  hasHostConversation: false, turnCount: 0, sessionMarkerCount: 0, todoCount: 0, liveGuestCount: 0,
  hasExcerpt: false, hasShelvedExcerpt: false, contextAttachmentCount: 0, seededContextAttachmentCount: 0, stagedAttachmentCount: 0
};

describe('workshopRoomWork', () => {
  it.each([
    ['a conversation', { hasHostConversation: true, turnCount: 3 }],
    ['a turn beyond the session marker', { turnCount: 2, sessionMarkerCount: 1 }],
    ['to-dos', { todoCount: 1 }],
    ['a live guest', { liveGuestCount: 1 }],
    ['only an excerpt', { hasExcerpt: true }],
    ['only a shelved excerpt', { hasShelvedExcerpt: true }],
    ['only context files', { contextAttachmentCount: 2 }],
    ['only an excerpt and context files', { hasExcerpt: true, contextAttachmentCount: 1 }],
    ['a context file the writer added beside seeded ones', { contextAttachmentCount: 3, seededContextAttachmentCount: 2 }],
    ['only a staged message attachment', { stagedAttachmentCount: 1 }]
  ] as const)('counts %s as work', (_name, facts) => {
    expect(workshopRoomWork({ ...empty, ...facts }).holdsWork).toBe(true);
  });

  it('holds no work in an empty room, or one with only its session marker', () => {
    expect(workshopRoomWork(empty).holdsWork).toBe(false);
    expect(workshopRoomWork({ ...empty, turnCount: 1, sessionMarkerCount: 1 }).holdsWork).toBe(false);
  });

  it('holds no work in a room with only the pinned files the seed installed (ADR 2026-11-25 D6d)', () => {
    const seeded = { ...empty, turnCount: 1, sessionMarkerCount: 1, contextAttachmentCount: 2, seededContextAttachmentCount: 2 };
    expect(workshopRoomWork(seeded).holdsWork).toBe(false);
    // New and the full reset still ask first, unchanged.
    expect(workshopRoomWork(seeded)).toMatchObject({ hasReplaceableSessionState: true, hasWorkingSet: true });
  });

  it('leaves New’s own confirmation exactly as it was: any turn, the marker included, still asks', () => {
    expect(workshopRoomWork({ ...empty, turnCount: 1, sessionMarkerCount: 1 })).toMatchObject({ hasReplaceableSessionState: true, hasWorkingSet: false });
    expect(workshopRoomWork({ ...empty, hasExcerpt: true })).toMatchObject({ hasReplaceableSessionState: false, hasWorkingSet: true });
  });
});

describe('workshopOpenReplacesRoom', () => {
  const saved = (sessionId: string) => ({ sessionId, status: 'saved' as const });

  it('replaces the room only when there is nothing to lose', () => {
    expect(workshopOpenReplacesRoom({ holdsWork: false }, {})).toBe(true);
    expect(workshopOpenReplacesRoom({ holdsWork: true }, {})).toBe(false);
    expect(workshopOpenReplacesRoom({ holdsWork: true }, { saveStatus: saved('alice-room') })).toBe(false);
  });

  it('treats a named session whose own status reads Saved as nothing to lose, and anything else as work', () => {
    expect(workshopOpenReplacesRoom({ holdsWork: true }, { namedSessionId: 'alice', saveStatus: saved('alice') })).toBe(true);
    for (const status of ['unsaved', 'saving', 'error'] as const) {
      expect(workshopOpenReplacesRoom({ holdsWork: true }, { namedSessionId: 'alice', saveStatus: { sessionId: 'alice', status } })).toBe(false);
    }
  });

  it('reads a Saved status for another session as not saved (PR #420 P3-3)', () => {
    expect(workshopOpenReplacesRoom({ holdsWork: true }, { namedSessionId: 'alice', saveStatus: saved('rabbit') })).toBe(false);
  });

  it('reads a named session with no status yet as not saved, so the Open goes to another tab (PR #420 P3-3)', () => {
    expect(workshopOpenReplacesRoom({ holdsWork: true }, { namedSessionId: 'alice' })).toBe(false);
  });
});

describe('isWorkshopSessionMarkerTurn', () => {
  it('knows the host’s start and resume dividers, and nothing else', () => {
    expect(isWorkshopSessionMarkerTurn({ kind: 'divider', participant: 'session', artifact: 'session_start' })).toBe(true);
    expect(isWorkshopSessionMarkerTurn({ kind: 'divider', participant: 'session', artifact: 'session_resume' })).toBe(true);
    expect(isWorkshopSessionMarkerTurn({ kind: 'divider', participant: 'session', artifact: 'branch' })).toBe(false);
    expect(isWorkshopSessionMarkerTurn({ kind: 'message', participant: 'writer', artifact: 'session_start' })).toBe(false);
  });
});
