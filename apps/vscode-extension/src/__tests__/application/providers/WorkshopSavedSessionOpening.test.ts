/**
 * Opening a persona's saved-session link from the app (ADR 2026-12-04 D13;
 * O3): the provider's reveal-or-open, then the landing for the tab that
 * holds the session. A new tab is `opened`, a tab that held it already is
 * `revealed`, a room without the turn lands at the end (`turn-gone`), and
 * anything that leaves no tab is `failed`, with no landing.
 */

import {
  openSavedWorkshopSession,
  type WorkshopSavedSessionOpener,
  type WorkshopSavedSessionTab
} from '@app/application/providers/WorkshopSavedSessionOpening';

const SESSION = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';

function tab(turns: readonly string[] = ['turn-7']): WorkshopSavedSessionTab & { landOnTurn: jest.Mock } {
  return { holdsTurn: (turnId) => turns.includes(turnId), landOnTurn: jest.fn() };
}

function opener(options: {
  before?: WorkshopSavedSessionTab;
  after?: WorkshopSavedSessionTab;
  open?: (sessionId: string, currentWorkspace: () => boolean) => Promise<string | undefined>;
}): WorkshopSavedSessionOpener & { openRecentSession: jest.Mock } {
  let opened = false;
  return {
    openRecentSession: jest.fn(async (sessionId: string, currentWorkspace: () => boolean) => {
      const failure = options.open ? await options.open(sessionId, currentWorkspace) : undefined;
      opened = true;
      return failure;
    }),
    namedSessionTab: () => (opened ? options.after : options.before)
  };
}

const workspace = () => '["file:///alice"]';

describe('openSavedWorkshopSession', () => {
  it('opens a new tab and lands on the turn', async () => {
    const destination = tab();
    const ports = opener({ after: destination });
    await expect(openSavedWorkshopSession(ports, SESSION, 'turn-7', workspace)).resolves.toBe('opened');
    expect(ports.openRecentSession).toHaveBeenCalledWith(SESSION, expect.any(Function));
    expect(destination.landOnTurn).toHaveBeenCalledWith({ sessionId: SESSION, landing: { kind: 'turn', turnId: 'turn-7' } });
  });

  it('lands on a split reply’s part when the Reactions tab names one (#74)', async () => {
    const destination = tab();
    await expect(openSavedWorkshopSession(opener({ after: destination }), SESSION, 'turn-7', workspace, 2)).resolves.toBe('opened');
    expect(destination.landOnTurn).toHaveBeenCalledWith({ sessionId: SESSION, landing: { kind: 'turn', turnId: 'turn-7', part: 2 } });
  });

  it('reveals a tab that held the session before the press, and lands there', async () => {
    const owner = tab();
    await expect(openSavedWorkshopSession(opener({ before: owner, after: owner }), SESSION, 'turn-7', workspace)).resolves.toBe('revealed');
    expect(owner.landOnTurn).toHaveBeenCalledWith({ sessionId: SESSION, landing: { kind: 'turn', turnId: 'turn-7' } });
  });

  it('lands at the end, and says so, when the room no longer holds the turn', async () => {
    const destination = tab(['turn-1']);
    await expect(openSavedWorkshopSession(opener({ after: destination }), SESSION, 'turn-7', workspace)).resolves.toBe('turn-gone');
    expect(destination.landOnTurn).toHaveBeenCalledWith({ sessionId: SESSION, landing: { kind: 'turn-gone' } });
    const owner = tab([]);
    await expect(openSavedWorkshopSession(opener({ before: owner, after: owner }), SESSION, 'turn-7', workspace)).resolves.toBe('turn-gone');
  });

  it('sends no landing for a session alone', async () => {
    const destination = tab();
    await expect(openSavedWorkshopSession(opener({ after: destination }), SESSION, undefined, workspace)).resolves.toBe('opened');
    expect(destination.landOnTurn).not.toHaveBeenCalled();
  });

  it('fails, with no landing, when the open refuses, throws, or leaves no tab holding the session', async () => {
    const refused = tab();
    await expect(openSavedWorkshopSession(opener({ after: refused, open: async () => 'The saved session could not be opened.' }), SESSION, 'turn-7', workspace))
      .resolves.toBe('failed');
    expect(refused.landOnTurn).not.toHaveBeenCalled();
    const thrown = tab();
    await expect(openSavedWorkshopSession(opener({ after: thrown, open: async () => { throw new Error('closed'); } }), SESSION, 'turn-7', workspace))
      .resolves.toBe('failed');
    expect(thrown.landOnTurn).not.toHaveBeenCalled();
    await expect(openSavedWorkshopSession(opener({}), SESSION, 'turn-7', workspace)).resolves.toBe('failed');
  });

  it('holds the open to the workspace of the press', async () => {
    let current = '["file:///alice"]';
    let check!: () => boolean;
    const ports = opener({ after: tab(), open: async (_id, currentWorkspace) => { check = currentWorkspace; return undefined; } });
    await openSavedWorkshopSession(ports, SESSION, 'turn-7', () => current);
    expect(check()).toBe(true);
    current = '["file:///hatter"]';
    expect(check()).toBe(false);
  });
});
