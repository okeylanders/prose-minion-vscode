/**
 * Images across Rewind and Branch (ADR 2026-12-09 D1, D2, D6). The marker
 * and its artifact are cut and copied together by the one transform; a
 * restaged pill takes its meta from the ledger, is never staged beside the
 * same picture, and never takes a message past four images. The room is the
 * scripted room (the production session and completion boundary) saved as a
 * named session and opened by the real coordinator.
 */

import type { WorkshopImageAttachmentMeta } from '@messages';
import { workshopImageAttachmentInput } from '@/application/services/workshop/WorkshopImageAttachment';
import type { WorkshopRewindCut } from '@/application/services/workshop/session/WorkshopRewindPolicy';
import { ScriptedWorkshopRoom } from './ScriptedWorkshopRoom';
import { scriptedCheckpoint, setupCoordinator } from './WorkshopCoordinatorHarness';

const before = (turnId: string): WorkshopRewindCut => ({ kind: 'beforeTurn', turnId });
const MESSAGE = 'Do these pictures match the hall in chapter one?';
const image = (digit: string): WorkshopImageAttachmentMeta =>
  ({ asset: digit.repeat(64), format: 'jpeg', width: 1568, height: 1045, bytes: 300_000, scaledFrom: { width: 4032, height: 2688 } });

/** A room whose writer sent three images with one message. */
async function roomThatSentThreeImages() {
  const room = new ScriptedWorkshopRoom().start();
  room.session.addMessageAttachment(workshopImageAttachmentInput(image('1')));
  room.session.addMessageAttachment(workshopImageAttachmentInput(image('2')));
  const third = workshopImageAttachmentInput(image('3'));
  room.hostMessage(MESSAGE, { attachment: { label: third.label, content: '', input: third } });
  const harness = setupCoordinator();
  await harness.store.saveNamed(scriptedCheckpoint('images', room));
  await harness.coordinator.initialize();
  await harness.coordinator.openNamed('images');
  const writerTurn = harness.session.readRoomLedger().find((turn) => turn.participant === 'writer' && turn.content === MESSAGE)!;
  expect(writerTurn.messageAttachments?.map((ref) => ref.image?.asset[0])).toEqual(['1', '2', '3']);
  return { ...harness, writerTurn };
}

describe('images across Rewind (ADR 2026-12-09)', () => {
  it('cuts each image\'s artifact with its message and restages the pills from the ledger, meta and all', async () => {
    const { coordinator, session, writerTurn } = await roomThatSentThreeImages();
    const ids = writerTurn.messageAttachments!.map((ref) => ref.id);

    const outcome = await coordinator.rewindTo(before(writerTurn.id), { origin: 'writer' });

    expect(outcome.composerRestore).toEqual({ text: MESSAGE, attachmentIds: ids, unrestoredAttachmentLabels: [] });
    expect(session.collectMessageAttachments()).toEqual(['1', '2', '3'].map((digit, index) => ({
      id: ids[index], label: 'Image', words: 0, content: '', image: image(digit)
    })));
    expect(session.exportCommittedState().threadArtifacts ?? []).toEqual([]);
  });

  it('never stages the same picture twice, nor a message past four images', async () => {
    const { coordinator, session, writerTurn } = await roomThatSentThreeImages();
    // Waiting already: the second picture again, and two others.
    for (const digit of ['2', '4', '5']) {
      expect(session.addMessageAttachment(workshopImageAttachmentInput(image(digit))).ok).toBe(true);
    }
    const [one, , three] = writerTurn.messageAttachments!;

    const outcome = await coordinator.rewindTo(before(writerTurn.id), { origin: 'writer' });

    // Picture 2 already waits; picture 1 makes four images; picture 3 would make five. Restaged pills come first.
    expect(outcome.composerRestore).toEqual({ text: MESSAGE, attachmentIds: [one.id], unrestoredAttachmentLabels: [three.label] });
    expect(session.collectMessageAttachments().map((attachment) => attachment.image?.asset[0])).toEqual(['1', '2', '4', '5']);
  });
});

describe('images across Branch (ADR 2026-12-09 D5, D6)', () => {
  it('copies the references, never a file, and keeps the source\'s', async () => {
    const { coordinator, session, fs, writerTurn } = await roomThatSentThreeImages();
    const ledger = session.readRoomLedger();
    const reply = ledger[ledger.findIndex((turn) => turn.id === writerTurn.id) + 1];
    const filesBefore = [...fs.files.keys()].sort();

    const outcome = await coordinator.branchFrom({ kind: 'afterTurn', turnId: reply.id });

    expect(outcome.branch.workshop.threadArtifacts?.map((artifact) => artifact.image?.asset[0])).toEqual(['1', '2', '3']);
    expect(session.exportCommittedState().threadArtifacts?.map((artifact) => artifact.image?.asset[0])).toEqual(['1', '2', '3']);
    // The Branch wrote and copied no asset.
    expect([...fs.files.keys()].sort()).toEqual(filesBefore);
  });
});
