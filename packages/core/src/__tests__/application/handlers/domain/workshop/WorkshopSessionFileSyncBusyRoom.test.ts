/**
 * A session-file change waits for a busy room (ADR 2026-12-09 D6; PR #445
 * release review P2-1), through the real routes, room handler and passage-search
 * handler, over the route harness's coordinator double:
 *
 * - **The Context wizard** is a run: a change noted while it reads is not
 *   checked (nothing can replace the room under it), and is checked once the
 *   wizard settles.
 * - **A persona's paid search** defers the check while it runs. Its result,
 *   held until the writer sends it, holds a clean reload in the coordinator:
 *   the check reads `held`, the tab shows the `waiting` line, and the reload
 *   runs once the result is discarded. A git pull never costs a paid search.
 * - **A send while a result waits** goes; its check is held too. A banner's
 *   Reload waits like the check does; Save mine as a copy goes.
 * Made-up *Alice* text.
 */

import { MessageType } from '@messages';
import type { WorkshopSessionFileWatchRoom } from '@/application/services/workshop/sessionSync/WorkshopSessionFileWatch';
import { createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';
import { passageSearchRouteDriver } from './passageSearchRouteDriver';

const settle = async (): Promise<void> => {
  for (let round = 0; round < 10; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

/** The window watch's double: the room the sync registered, so a test can tell it its file changed. */
function watchDouble() {
  const rooms: WorkshopSessionFileWatchRoom[] = [];
  return {
    sessionFiles: { register: (room: WorkshopSessionFileWatchRoom) => { rooms.push(room); return () => undefined; } },
    fileChanged: () => rooms.forEach((room) => room.fileChanged('changed'))
  };
}

describe('a session-file change while the room is busy (ADR 2026-12-09 D6)', () => {
  it('waits for the Context wizard, then is checked once it settles', async () => {
    const watch = watchDouble();
    const harness = createWorkshopRouteTestHarness({ sessionFiles: watch.sessionFiles });
    await harness.pin();
    let finish!: (value: unknown) => void;
    harness.contextAssistant.generateContext.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const wizard = harness.router.route(message(MessageType.WORKSHOP_RUN_CONTEXT_WIZARD, {}) as never);
    await settle();
    expect(harness.posted(MessageType.STREAM_STARTED).at(-1)?.payload).toMatchObject({ domain: 'workshop-context' });
    harness.persistence.syncFollowedSessionFile.mockClear();

    watch.fileChanged();
    await settle();
    expect(harness.persistence.syncFollowedSessionFile).not.toHaveBeenCalled();

    finish({ content: 'Alice follows the White Rabbit.', requestedResources: [] });
    await wizard;
    await settle();
    expect(harness.persistence.syncFollowedSessionFile).toHaveBeenCalledTimes(1);
  });

  it('waits for a running paid search; with its result held, a clean reload waits and says so until it is discarded (D6)', async () => {
    const watch = watchDouble();
    const driver = await passageSearchRouteDriver({ sessionFiles: watch.sessionFiles });
    const { harness, search } = driver;
    // The coordinator's hold, as the real one keeps it: a held check reloads nothing and leaves the room waiting.
    const [hold] = harness.persistence.addReloadHold.mock.calls.map(([registered]) => registered);
    expect(hold).toBeDefined();
    let waiting = false;
    harness.persistence.sessionFileWaiting.mockImplementation(() => waiting);
    harness.persistence.syncFollowedSessionFile.mockImplementation(async (beforeReload?: () => void) => {
      waiting = hold();
      if (waiting) { return 'held'; }
      beforeReload?.();
      return 'reloaded';
    });
    const states = () => harness.posted(MessageType.WORKSHOP_SESSION_FILE_SYNC).map((entry) => entry.payload.state);

    search.hold = true;
    const run = await driver.act(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { planKey: 'key-1' });
    await driver.settle();
    expect(hold()).toBe(true);
    harness.persistence.syncFollowedSessionFile.mockClear();

    // Running: the check waits for it, and nothing shows.
    watch.fileChanged();
    await settle();
    expect(harness.persistence.syncFollowedSessionFile).not.toHaveBeenCalled();

    // Stopped: the result is held for the writer's Send. The deferred check runs, is held, and the tab says so.
    expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_STOP))[0].outcome).toBe('done');
    await run.running;
    await driver.settle();
    expect(driver.answersOf(run.requestId).at(-1)).toEqual(expect.objectContaining({ outcome: 'finished' }));
    expect(harness.persistence.syncFollowedSessionFile).toHaveBeenCalled();
    expect(states().at(-1)).toBe('waiting');
    expect(states()).not.toContain('reloaded');

    // A writer's send meanwhile goes: its check is held too, so nothing reloads under the held result.
    harness.service.continueConversation.mockResolvedValueOnce({ content: 'Alice answers.', conversationId: 'host-conv' } as never);
    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'What did Alice find?' }) as never);
    await driver.settle();
    expect(harness.service.continueConversation).toHaveBeenCalled();
    expect(states()).not.toContain('reloaded');

    // Discarded: nothing holds the reload any more, so the file loads and the waiting line goes.
    expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_DISCARD))[0].outcome).toBe('done');
    await driver.settle();
    expect(hold()).toBe(false);
    expect(states().slice(-2)).toEqual(['reloading', 'reloaded']);
  });

  it('refuses a banner\'s Reload while a search result waits to be sent, and lets the other choices go (D6)', async () => {
    const watch = watchDouble();
    const driver = await passageSearchRouteDriver({ sessionFiles: watch.sessionFiles });
    const { harness, search } = driver;
    search.hold = true;
    const run = await driver.act(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { planKey: 'key-1' });
    await driver.settle();
    expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_STOP))[0].outcome).toBe('done');
    await run.running;
    await driver.settle();
    // A dirty tab's banner, raised by a check while the result is held.
    harness.persistence.syncFollowedSessionFile.mockResolvedValue('dirty');
    harness.persistence.sessionFileBanner.mockReturnValue({ state: 'changed', recoveryTitle: 'Alice (local recovery)', evidence: 'rev-b' });
    watch.fileChanged();
    await settle();
    const banner = harness.posted(MessageType.WORKSHOP_SESSION_FILE_SYNC).at(-1)!.payload;
    expect(banner.state).toBe('changed');
    const choose = async (choice: string, requestId: string) => {
      await harness.router.route(message(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE, {
        requestId, syncId: banner.syncId, roomRevision: banner.roomRevision, choice
      }) as never);
      return harness.posted(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE_RESULT).map((entry) => entry.payload)
        .find((payload) => payload.requestId === requestId)?.outcome;
    };
    expect(await choose('reload', 'choice-1')).toBe('run-active');
    expect(harness.persistence.resolveSessionFileBanner).not.toHaveBeenCalled();
    harness.persistence.resolveSessionFileBanner.mockResolvedValueOnce('done');
    expect(await choose('keep-mine', 'choice-2')).toBe('done');
  });

  it('checks a change at once when no search runs and no result waits', async () => {
    const watch = watchDouble();
    const driver = await passageSearchRouteDriver({ sessionFiles: watch.sessionFiles });
    driver.harness.persistence.syncFollowedSessionFile.mockClear();

    watch.fileChanged();
    await settle();
    expect(driver.harness.persistence.syncFollowedSessionFile).toHaveBeenCalledTimes(1);
  });
});
