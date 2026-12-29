/**
 * Opening a persona's saved-session link (ADR 2026-12-04 D13): the press is
 * ids only; the link is read from this room's own ledger; the destination,
 * in order, is this room, a tab that holds the session (no read first), or,
 * once the read says it can open, the panel's tab port. A session that is
 * gone, busy, left mid-save or claimed by two files opens no tab.
 */

import { MessageType, type WorkshopOpenSavedSessionMessage, type WorkshopTurn } from '@messages';
import { savedSessionOpenVerdict } from '@handlers/domain/workshop/WorkshopSavedSessionDestination';
import {
  WorkshopSavedSessionOpenHandler,
  type WorkshopSavedSessionOpenPorts
} from '@handlers/domain/workshop/WorkshopSavedSessionOpenHandler';
import { MessageRouter } from '@handlers/MessageRouter';

const SESSION = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';
const reply = (fields: Partial<WorkshopTurn> = {}): WorkshopTurn => ({
  id: 'turn-4-assistant-1', role: 'assistant', participant: 'host', content: 'Wren\'s reply is the one to reread.', timestamp: 1,
  goToSavedSession: { sessionId: SESSION, turnId: 'turn-7' }, ...fields
} as WorkshopTurn);

function setup(options: {
  turns?: WorkshopTurn[];
  identity?: { sessionId: string; namedSessionId?: string };
  owner?: string;
  read?: WorkshopSavedSessionOpenPorts['read']['savedSession'];
  openTab?: WorkshopSavedSessionOpenPorts['openTab'] | null;
  pending?: number;
} = {}) {
  const turns = options.turns ?? [reply()];
  let pending = options.pending ?? 0;
  const posted: unknown[] = [];
  const log: string[] = [];
  const read = jest.fn(options.read ?? (async () => ({ kind: 'found' as const, sessionId: SESSION, turn: 'found' as const })));
  const openTab = options.openTab === null ? undefined : jest.fn(options.openTab ?? (async () => 'opened' as const));
  const ports: WorkshopSavedSessionOpenPorts = {
    session: {
      readRoomRevision: () => 3,
      readRoomTurn: (id) => turns.find((turn) => turn.id === id),
      readRoomLedger: () => turns
    },
    room: {
      isSessionOperationPending: () => pending > 0,
      waitForSessionOperations: jest.fn(async () => { pending -= 1; }),
      openRoomIdentity: () => options.identity ?? { sessionId: 'room-live' },
      otherNamedSessionOwner: () => options.owner
    },
    read: { savedSession: read },
    ...(openTab ? { openTab } : {})
  };
  const handler = new WorkshopSavedSessionOpenHandler(ports, async (message) => { posted.push(message); }, { appendLine: (line: string) => log.push(line) } as never);
  const press = (payload: Record<string, unknown> = {}) => handler.handleOpen({
    type: MessageType.WORKSHOP_OPEN_SAVED_SESSION, source: 'webview.workshop', timestamp: 1,
    payload: { requestId: 'press-1', roomRevision: 3, turnId: 'turn-4-assistant-1', ...payload }
  } as WorkshopOpenSavedSessionMessage);
  const answer = () => (posted[posted.length - 1] as { type: MessageType; payload: Record<string, unknown> });
  return { handler, press, answer, read, openTab, log, posted, ports };
}

describe('WorkshopSavedSessionOpenHandler', () => {
  it('registers one direct route', () => {
    const router = new MessageRouter();
    setup().handler.registerRoutes(router);
    expect(router.hasHandler(MessageType.WORKSHOP_OPEN_SAVED_SESSION)).toBe(true);
  });

  it('reads the link from its own ledger and opens a new tab at the message, answering by request id', async () => {
    const { press, answer, read, openTab, log } = setup();
    await press();
    expect(read).toHaveBeenCalledWith(SESSION, 'turn-7');
    expect(openTab).toHaveBeenCalledWith(SESSION, 'turn-7');
    expect(answer()).toMatchObject({
      type: MessageType.WORKSHOP_OPEN_SAVED_SESSION_RESULT,
      payload: { requestId: 'press-1', roomRevision: 3, turnId: 'turn-4-assistant-1', outcome: 'opened' }
    });
    expect(log.join(' ')).not.toContain(SESSION);
  });

  it.each(['revealed', 'turn-gone', 'failed'] as const)('passes the tab port\'s %s through', async (outcome) => {
    const { press, answer } = setup({ openTab: async () => outcome });
    await press();
    expect(answer().payload.outcome).toBe(outcome);
  });

  it('opens a session alone with no turn', async () => {
    const { press, read, openTab } = setup({ turns: [reply({ goToSavedSession: { sessionId: SESSION } })] });
    await press();
    expect(read).toHaveBeenCalledWith(SESSION, undefined);
    expect(openTab).toHaveBeenCalledWith(SESSION, undefined);
  });

  it('answers this-room for the tab\'s own session, opening and reading nothing', async () => {
    for (const identity of [{ sessionId: 'room-live', namedSessionId: SESSION }, { sessionId: SESSION }]) {
      const { press, answer, read, openTab } = setup({ identity });
      await press();
      expect(answer().payload.outcome).toBe('this-room');
      expect(read).not.toHaveBeenCalled();
      expect(openTab).not.toHaveBeenCalled();
    }
  });

  it('shows a tab that already holds the session with no read first (O3)', async () => {
    const { press, answer, read, openTab } = setup({ owner: 'room-2', openTab: async () => 'revealed' });
    await press();
    expect(read).not.toHaveBeenCalled();
    expect(openTab).toHaveBeenCalledWith(SESSION, 'turn-7');
    expect(answer().payload.outcome).toBe('revealed');
  });

  it.each([
    ['unknown-session', 'session-gone'],
    ['busy', 'session-busy'],
    ['recovery-required', 'recovery-required'],
    ['ambiguous-session', 'ambiguous-session'],
    ['newer-version', 'newer-version'],
    ['unreadable', 'failed']
  ] as const)('answers a read of %s as %s and opens no tab', async (kind, outcome) => {
    const { press, answer, openTab } = setup({ read: async () => ({ kind }) });
    await press();
    expect(answer().payload.outcome).toBe(outcome);
    expect(openTab).not.toHaveBeenCalled();
  });

  it('answers failed with no tab port, an unavailable store, or a read that throws', async () => {
    const noPort = setup({ openTab: null });
    await noPort.press();
    expect(noPort.answer().payload.outcome).toBe('failed');
    const unavailable = setup({ read: async () => ({ available: false, reason: 'multi-root' }) as never });
    await unavailable.press();
    expect(unavailable.answer().payload.outcome).toBe('failed');
    expect(unavailable.openTab).not.toHaveBeenCalled();
    const thrown = setup({ read: async () => { throw new Error('no'); } });
    await thrown.press();
    expect(thrown.answer().payload.outcome).toBe('failed');
  });

  it('refuses a malformed press, another room, or a reply with no link, reading nothing', async () => {
    const bad = setup();
    await bad.press({ roomRevision: -1 });
    expect(bad.answer().payload).toMatchObject({ outcome: 'refused', reason: 'invalid-request' });
    await bad.press({ turnId: '' });
    expect(bad.answer().payload).toMatchObject({ outcome: 'refused', reason: 'invalid-request' });
    await bad.press({ roomRevision: 4 });
    expect(bad.answer().payload).toMatchObject({ outcome: 'refused', reason: 'room-changed' });
    await bad.press({ turnId: 'turn-404' });
    expect(bad.answer().payload).toMatchObject({ outcome: 'refused', reason: 'no-link' });
    expect(bad.read).not.toHaveBeenCalled();
    // A request id it cannot echo gets no answer at all.
    const before = bad.posted.length;
    await bad.press({ requestId: '' });
    expect(bad.posted).toHaveLength(before);
  });

  it('never takes a session id from the press: the ledger\'s link wins', async () => {
    const { press, openTab } = setup();
    await press({ sessionId: 'b2c4e6a8-1d3f-4a5b-9c7d-0e2f4a6b8c1d' });
    expect(openTab).toHaveBeenCalledWith(SESSION, 'turn-7');
  });

  it('waits out a room replacement before it reads the room', async () => {
    const { press, answer, ports } = setup({ pending: 2 });
    await press();
    expect(ports.room.waitForSessionOperations).toHaveBeenCalledTimes(2);
    expect(answer().payload.outcome).toBe('opened');
  });

  it('re-checks the source room after the read: a room replaced or a replacement queued meanwhile opens nothing (PR #417 Astra P2)', async () => {
    for (const during of ['replaced', 'queued'] as const) {
      let revision = 3;
      let pending = false;
      const { press, answer, openTab, ports } = setup({
        read: async () => {
          // The writer opens another session while this one is read.
          if (during === 'replaced') { revision = 4; } else { pending = true; }
          return { kind: 'found' as const, sessionId: SESSION, turn: 'found' as const };
        }
      });
      ports.session.readRoomRevision = () => revision;
      ports.room.isSessionOperationPending = () => pending;
      await press();
      expect(answer().payload).toMatchObject({ outcome: 'refused', reason: 'room-changed' });
      expect(openTab).not.toHaveBeenCalled();
    }
  });

  it('finds a trailer-only retry answer\'s link from the bubble it draws in (D6)', async () => {
    const source = reply({ goToSavedSession: undefined });
    const ask = { id: 'turn-5-user-1', role: 'user', content: 'Asked Jill to send the link again.', timestamp: 2 } as WorkshopTurn;
    const first = reply({ id: 'turn-6-assistant-1', goToSavedSession: undefined, trailerRetryAnswer: { sourceTurnId: source.id, trailersOnly: true } });
    const second = reply({ id: 'turn-8-assistant-1', goToSavedSession: { sessionId: SESSION }, trailerRetryAnswer: { sourceTurnId: first.id, trailersOnly: true } });
    const { press, openTab } = setup({ turns: [source, ask, first, second] });
    await press({ turnId: source.id });
    expect(openTab).toHaveBeenCalledWith(SESSION, undefined);
  });
});

describe('savedSessionOpenVerdict', () => {
  it('opens only a session found', () => {
    expect(savedSessionOpenVerdict({ kind: 'found', sessionId: SESSION, turn: 'gone' })).toBe('open');
    expect(savedSessionOpenVerdict({ kind: 'live-session' })).toBe('this-room');
  });
});

describe('a link to an unsaved open tab (ADR 2026-10-05, amendment 2026-12-29 T6)', () => {
  const linked = reply({ goToSavedSession: undefined, goToOpenTab: { sessionId: SESSION, turnId: 'turn-7' } });
  const pressed = async (tab: { roomId: string; thisTab: boolean } | undefined, options: { gone?: boolean; shown?: boolean } = {}) => {
    const { ports, read, openTab, posted, log } = setup({ turns: [linked] });
    const showTab = jest.fn(() => options.shown ?? true);
    const handler = new WorkshopSavedSessionOpenHandler({
      ...ports, showTab,
      read: {
        ...ports.read,
        openTabDestination: () => tab,
        openTabLink: () => options.gone ? { kind: 'dropped', reason: 'turn-not-found' } : { kind: 'open' }
      }
    }, async (message) => { posted.push(message); }, { appendLine: (line: string) => log.push(line) } as never);
    await handler.handleOpen({
      type: MessageType.WORKSHOP_OPEN_SAVED_SESSION, source: 'webview.workshop', timestamp: 1,
      payload: { requestId: 'press-1', roomRevision: 3, turnId: linked.id }
    } as WorkshopOpenSavedSessionMessage);
    // An unsaved tab is in no file, so none is read, and no tab is ever opened for it.
    expect(read).not.toHaveBeenCalled();
    expect(openTab).not.toHaveBeenCalled();
    return { showTab, outcome: (posted.at(-1) as { payload: { outcome: string } }).payload.outcome };
  };

  it('shows the tab that answers to it, at the message', async () => {
    const { showTab, outcome } = await pressed({ roomId: 'room-2', thisTab: false });
    expect(showTab).toHaveBeenCalledWith('room-2', 'turn-7');
    expect(outcome).toBe('revealed');
  });

  it('says the message is gone, the tab is closed, or it is this tab', async () => {
    expect((await pressed({ roomId: 'room-2', thisTab: false }, { gone: true })).outcome).toBe('turn-gone');
    expect((await pressed({ roomId: 'room-2', thisTab: false }, { shown: false })).outcome).toBe('failed');
    for (const [tab, expected] of [[undefined, 'tab-closed'], [{ roomId: 'room-1', thisTab: true }, 'this-room']] as const) {
      const { showTab, outcome } = await pressed(tab);
      expect(outcome).toBe(expected);
      expect(showTab).not.toHaveBeenCalled();
    }
  });
});
