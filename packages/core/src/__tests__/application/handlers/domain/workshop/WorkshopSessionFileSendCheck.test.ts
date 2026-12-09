/**
 * The send check (ADR 2026-12-09 D6) through the room handler's real routes,
 * over the route harness's coordinator double: before a writer's message or a
 * guest invite stages anything, the tab's session file is checked once.
 *
 * - A file that changed under kept work refuses the send and gives the draft
 *   back; nothing reaches a model and the room is unchanged. The banner is
 *   posted.
 * - A file that reloaded refuses too: the writer sees the new room first.
 * - An unchanged file sends as before; without the window's watch nothing is
 *   checked at all.
 * Made-up *Alice* drafts.
 */

import { MessageType } from '@messages';
import { createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';
import {
  WORKSHOP_SESSION_FILE_CHANGED_REFUSAL,
  WORKSHOP_SESSION_FILE_UNSETTLED_REFUSAL
} from '@/application/services/workshop/sessionSync/WorkshopSessionFileSyncOutcome';

const KEPT = 'Alice at the tea party (local recovery)';

function harnessWithWatch() {
  const harness = createWorkshopRouteTestHarness({ sessionFiles: { register: () => () => undefined } });
  harness.persistence.followedSessionFileName.mockReturnValue('20260930-120000-alice.json');
  return harness;
}

describe('the send check (ADR 2026-12-09 D6)', () => {
  it('refuses a send when the file changed under kept work, gives the draft back and shows the banner', async () => {
    const harness = harnessWithWatch();
    await harness.pin();
    harness.persistence.syncFollowedSessionFile.mockResolvedValue('dirty');
    harness.persistence.sessionFileBanner.mockReturnValue({ state: 'changed', recoveryTitle: KEPT, evidence: 'rev-b' });
    const turnsBefore = harness.session.readRoomLedger().length;

    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Where does Alice go?' }) as never);

    expect(harness.service.startWorkshopPersonaConversation).not.toHaveBeenCalled();
    expect(harness.session.readRoomLedger()).toHaveLength(turnsBefore);
    expect(harness.posted(MessageType.ERROR).at(-1).payload.message).toBe(WORKSHOP_SESSION_FILE_CHANGED_REFUSAL);
    expect(harness.posted(MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED).at(-1).payload).toMatchObject({ text: 'Where does Alice go?' });
    expect(harness.posted(MessageType.WORKSHOP_SESSION_FILE_SYNC).at(-1).payload).toMatchObject({ state: 'changed', recoveryTitle: KEPT });
  });

  it('answers a correlated send not accepted, so its own draft comes back', async () => {
    const harness = harnessWithWatch();
    await harness.pin();
    harness.persistence.syncFollowedSessionFile.mockResolvedValue('dirty');
    harness.persistence.sessionFileBanner.mockReturnValue({ state: 'changed', recoveryTitle: KEPT, evidence: 'rev-b' });
    const roomRevision = harness.session.readRoomRevision();

    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, {
      text: 'Keep these words.', submissionId: 'send-1', roomRevision
    }) as never);

    expect(harness.posted(MessageType.WORKSHOP_SEND_ACKNOWLEDGED).at(-1).payload).toEqual({ submissionId: 'send-1', roomRevision, accepted: false });
  });

  it('refuses a send the check reloaded for: the writer sees the new room before anything goes', async () => {
    const harness = harnessWithWatch();
    await harness.pin();
    harness.persistence.syncFollowedSessionFile.mockImplementation(async (beforeReload?: () => void) => { beforeReload?.(); return 'reloaded'; });

    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Where does Alice go?' }) as never);

    expect(harness.service.startWorkshopPersonaConversation).not.toHaveBeenCalled();
    expect(harness.posted(MessageType.WORKSHOP_SESSION_FILE_SYNC).map((entry) => entry.payload.state)).toEqual(['reloading', 'reloaded']);
    expect(harness.posted(MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED).at(-1).payload).toMatchObject({ text: 'Where does Alice go?' });
  });

  it('refuses a send whose check confirmed a change it could not settle, with no banner yet, and gives the draft back (PR #444 Astra P2-1)', async () => {
    const harness = harnessWithWatch();
    await harness.pin();
    harness.persistence.syncFollowedSessionFile.mockResolvedValue('failed');
    const turnsBefore = harness.session.readRoomLedger().length;

    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Where does Alice go?' }) as never);

    expect(harness.service.startWorkshopPersonaConversation).not.toHaveBeenCalled();
    expect(harness.session.readRoomLedger()).toHaveLength(turnsBefore);
    expect(harness.posted(MessageType.ERROR).at(-1).payload.message).toBe(WORKSHOP_SESSION_FILE_UNSETTLED_REFUSAL);
    expect(harness.posted(MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED).at(-1).payload).toMatchObject({ text: 'Where does Alice go?' });
  });

  it('refuses a guest invite while the banner shows', async () => {
    const harness = harnessWithWatch();
    await harness.pin();
    harness.persistence.syncFollowedSessionFile.mockResolvedValue('removed');
    harness.persistence.sessionFileBanner.mockReturnValue({ state: 'removed', evidence: 'absent' });

    await harness.router.route(message(MessageType.WORKSHOP_INVITE_GUEST, { personaId: 'margot', openingMessage: 'Join us, Alice.' }) as never);

    expect(harness.service.startWorkshopGuestConversation).not.toHaveBeenCalled();
    expect(harness.posted(MessageType.ERROR).at(-1).payload.message).toBe(WORKSHOP_SESSION_FILE_CHANGED_REFUSAL);
  });

  it('refuses a guest invite whose room moved while its file was checked, reading nothing of the old room (PR #445 P3-2)', async () => {
    const harness = harnessWithWatch();
    await harness.pin();
    harness.persistence.syncFollowedSessionFile.mockImplementation(async () => { harness.session.reset(); return 'unchanged'; });

    await harness.router.route(message(MessageType.WORKSHOP_INVITE_GUEST, { personaId: 'margot', openingMessage: 'Join us, Alice.' }) as never);

    expect(harness.service.startWorkshopGuestConversation).not.toHaveBeenCalled();
    expect(harness.posted(MessageType.ERROR).at(-1).payload.message).toBe('The Workshop room changed before the guest was invited.');
  });

  it('sends as before when the file reads unchanged', async () => {
    const harness = harnessWithWatch();
    await harness.pin();

    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Where does Alice go?' }) as never);

    expect(harness.persistence.syncFollowedSessionFile).toHaveBeenCalledTimes(1);
    expect(harness.service.startWorkshopPersonaConversation).toHaveBeenCalled();
    expect(harness.posted(MessageType.ERROR)).toEqual([]);
  });

  it('checks nothing without the window\'s watch', async () => {
    const harness = createWorkshopRouteTestHarness();
    await harness.pin();

    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Where does Alice go?' }) as never);

    expect(harness.persistence.syncFollowedSessionFile).not.toHaveBeenCalled();
    expect(harness.service.startWorkshopPersonaConversation).toHaveBeenCalled();
  });
});
