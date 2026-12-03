import { MessageType } from '@messages';
import { WORKSHOP_SNAPSHOT_TURN_WINDOW } from '@/application/services/workshop/WorkshopSessionService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';

const setup = () => {
  const h = createWorkshopRouteTestHarness();
  const roomRevision = h.session.readRoomRevision();
  const request = (payload: Record<string, unknown>) => h.router.route(
    message(MessageType.WORKSHOP_FIND_IN_CHAT, { requestId: 'find-1', roomRevision, ...payload }) as never
  );
  const results = () => h.posted(MessageType.WORKSHOP_FIND_IN_CHAT_RESULT).map(entry => entry.payload);
  return { ...h, roomRevision, request, results };
};

describe('Workshop Find in Chat read route', () => {
  it('finds older turns and returns IDs and counts without sending or logging the query or text', async () => {
    const h = setup();
    await h.pin();
    const send = (text: string) => h.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text }) as never);
    await send('Secret café, secret café.');
    const first = h.session.readRoomLedger().find(turn => turn.participant === 'writer')!;
    for (let i = 0; i < WORKSHOP_SNAPSHOT_TURN_WINDOW; i++) {
      h.session.recordSessionMarker('resume', 'On another day.');
    }
    await send('Secret café again.');
    const second = h.session.readRoomLedger().find(turn => turn.content === 'Secret café again.')!;
    expect(h.session.getSnapshot().turns.some(turn => turn.id === first.id)).toBe(false);
    jest.mocked(h.log.appendLine).mockClear();
    h.persistence.markDirty.mockClear();

    await h.request({ query: 'SECRET CAFE', roomRevision: h.session.readRoomRevision() });

    expect(h.results()).toEqual([{
      requestId: 'find-1', roomRevision: h.session.readRoomRevision(), outcome: 'found', truncated: false,
      hits: [{ turnId: first.id, matchCount: 2 }, { turnId: second.id, matchCount: 1 }]
    }]);
    expect(JSON.stringify(jest.mocked(h.log.appendLine).mock.calls)).not.toMatch(/secret|café|cafe/i);
    expect(h.persistence.markDirty).not.toHaveBeenCalled();
  });

  it('waits through every queued replacement, then refuses before reading a different room', async () => {
    const h = setup();
    const ledger = jest.spyOn(h.session, 'readRoomLedger');
    const revision = jest.spyOn(h.session, 'readRoomRevision');
    let finishFirst!: () => void;
    h.persistence.isSessionOperationPending.mockReturnValueOnce(true).mockReturnValueOnce(true);
    h.persistence.waitForSessionOperations
      .mockImplementationOnce(() => new Promise<void>(resolve => { finishFirst = resolve; }))
      .mockImplementationOnce(async () => { revision.mockReturnValue(h.roomRevision + 1); });

    const pending = h.request({ query: 'private' });
    expect(h.results()).toEqual([]);
    expect(ledger).not.toHaveBeenCalled();
    finishFirst();
    await pending;

    expect(h.persistence.waitForSessionOperations).toHaveBeenCalledTimes(2);
    expect(ledger).not.toHaveBeenCalled();
    expect(h.results()).toEqual([{
      requestId: 'find-1', roomRevision: h.roomRevision, outcome: 'refused', reason: 'room-changed'
    }]);
  });

  it.each([undefined, null, [], '  ', '🌙'.repeat(PROMPT_BUDGETS.workshopFindInChat.queryCharacters + 1)])(
    'refuses a malformed or overlong query without waiting or reading',
    async query => {
      const h = setup();
      const ledger = jest.spyOn(h.session, 'readRoomLedger');
      await h.request({ query });

      expect(h.results()).toEqual([{
        requestId: 'find-1', roomRevision: h.roomRevision, outcome: 'refused', reason: 'malformed'
      }]);
      expect(h.persistence.isSessionOperationPending).not.toHaveBeenCalled();
      expect(ledger).not.toHaveBeenCalled();
    }
  );

  it('accepts the full query bound in Unicode code points and correlates an empty answer', async () => {
    const h = setup();
    await h.request({ requestId: 'find-2', query: '🌙'.repeat(PROMPT_BUDGETS.workshopFindInChat.queryCharacters) });
    expect(h.results()).toEqual([{
      requestId: 'find-2', roomRevision: h.roomRevision, outcome: 'found', hits: [], truncated: false
    }]);
  });

  it('drops an uncorrelated request and refuses a malformed revision', async () => {
    const h = setup();
    await h.request({ query: 'tea', requestId: ' ' });
    expect(h.results()).toEqual([]);
    await h.request({ query: 'tea', roomRevision: 'bad' });
    expect(h.results()).toEqual([{
      requestId: 'find-1', roomRevision: -1, outcome: 'refused', reason: 'malformed'
    }]);
  });

  it('reports a read failure without logging its detail', async () => {
    const h = setup();
    h.persistence.isSessionOperationPending.mockReturnValue(true);
    h.persistence.waitForSessionOperations.mockRejectedValue(new Error('private file path'));
    await h.request({ query: 'private' });
    expect(h.results()).toEqual([{
      requestId: 'find-1', roomRevision: h.roomRevision, outcome: 'refused', reason: 'unavailable'
    }]);
    expect(JSON.stringify(jest.mocked(h.log.appendLine).mock.calls)).not.toContain('private');
  });
});
