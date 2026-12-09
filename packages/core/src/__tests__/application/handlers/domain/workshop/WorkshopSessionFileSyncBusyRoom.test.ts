/**
 * A session-file change waits for a busy room (ADR 2026-12-09 D6; PR #445
 * release review P2-1), through the real routes, room handler and passage-search
 * handler, over the route harness's coordinator double:
 *
 * - **The Context wizard** is a run: a change noted while it reads is not
 *   checked (nothing can replace the room under it), and is checked once the
 *   wizard settles.
 * - **A persona's paid search** counts as running, and so does its result
 *   while it waits to be sent, so a git pull never costs the writer a paid
 *   search. The change is checked once the result is sent or discarded.
 * - **A send while the room is busy** skips its file check: a reload then
 *   would replace the room under the run. The change is checked once the room
 *   settles.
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

  it('waits for a running paid search and for its result until it is discarded, then is checked', async () => {
    const watch = watchDouble();
    const driver = await passageSearchRouteDriver({ sessionFiles: watch.sessionFiles });
    const { harness, search } = driver;
    search.hold = true;
    const run = await driver.act(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { planKey: 'key-1' });
    await driver.settle();
    expect(driver.answersOf(run.requestId).map((answer) => answer.outcome)).toEqual(['started']);
    harness.persistence.syncFollowedSessionFile.mockClear();

    watch.fileChanged();
    await settle();
    expect(harness.persistence.syncFollowedSessionFile).not.toHaveBeenCalled();

    // Stopped: the result is held for the writer's Send, and the reload still waits.
    expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_STOP))[0].outcome).toBe('done');
    await run.running;
    await driver.settle();
    expect(driver.answersOf(run.requestId).at(-1)).toEqual(expect.objectContaining({ outcome: 'finished' }));
    expect(harness.persistence.syncFollowedSessionFile).not.toHaveBeenCalled();

    // A writer's send meanwhile skips its file check: a reload would drop the held result.
    harness.service.continueConversation.mockResolvedValueOnce({ content: 'Alice answers.', conversationId: 'host-conv' } as never);
    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'What did Alice find?' }) as never);
    await driver.settle();
    expect(harness.persistence.syncFollowedSessionFile).not.toHaveBeenCalled();

    expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_DISCARD))[0].outcome).toBe('done');
    await driver.settle();
    expect(harness.persistence.syncFollowedSessionFile).toHaveBeenCalledTimes(1);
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
