import { readFileSync } from 'fs';
import { join } from 'path';
import {
  decodeWorkshopPersistedSessionCheckpoint, parseWorkshopPersistedSession
} from '@/application/services/workshop/WorkshopPersistedSession';
import { ScriptedWorkshopRoom } from './ScriptedWorkshopRoom';
import { HARNESS_ROOT, scriptedCheckpoint, setupCoordinator } from './WorkshopCoordinatorHarness';

// Captured from 0c28ae70f6bd with the real coordinator and store: setExcerpt,
// recordSessionMarker, saveNamed('Under the bridge'), flushForClose, read both files.
const fixture = (suffix = '') => readFileSync(join(__dirname,
  '../../../../fixtures/workshop-session-v2-before-model-pin' + suffix + '.json'));
const modelId = 'google/gemini-4-neon';
const idle = () => false;

describe('Workshop session model pin', () => {
  it('opens and re-saves both authentic pre-pin files through the same schema', async () => {
    const { coordinator, session, store, fs } = setupCoordinator();
    const named = parseWorkshopPersistedSession(JSON.parse(fixture().toString()));
    const path = HARNESS_ROOT + '/prose-minion/sessions/';
    const saved = await store.saveNamed(named);
    await fs.writeFile(path + saved.fileName, fixture());
    await fs.writeFile(path + 'current.json', fixture('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    expect(session.getSnapshot().pinnedModel).toBeUndefined();
    await coordinator.openNamed(named.sessionId);
    await coordinator.saveNamed(named.title, named.sessionId);
    for (const checkpoint of [await store.readCurrent(), await store.readNamed(named.sessionId)]) {
      expect(checkpoint?.schemaVersion).toBe(2);
      expect(checkpoint?.workshop).not.toHaveProperty('pinnedModel');
      expect(checkpoint?.workshop.turns).toEqual(named.workshop.turns);
    }
  });

  it.each([null, modelId, {}, { modelId: '' }, { modelId: '   ' }, { modelId: ' padded ' },
    { modelId, surprise: true }])('rejects malformed pins on save and restore', (pinnedModel) => {
    const raw = JSON.parse(fixture().toString());
    raw.workshop.pinnedModel = pinnedModel;
    expect(() => parseWorkshopPersistedSession(raw)).toThrow(/pinnedModel/);
    expect(() => decodeWorkshopPersistedSessionCheckpoint(raw)).toThrow(/pinnedModel/);
  });

  it('keeps the pin across a reload, a branch and a rewind, then clears it on New', async () => {
    const room = new ScriptedWorkshopRoom().start();
    const first = room.hostMessage('First?');
    room.hostMessage('Second?');
    const { coordinator, session, store, fs } = setupCoordinator();
    await store.saveNamed(scriptedCheckpoint('source', room));
    await coordinator.initialize();
    await coordinator.openNamed('source');
    const request = { modelId, pinned: true, settingModelId: modelId, roomRevision: session.readRoomRevision() };
    expect(await coordinator.setModelPin(request, () => modelId, idle)).toBe('updated');
    await coordinator.flush();
    const restored = setupCoordinator({ fileSystem: fs });
    expect((await restored.coordinator.initialize()).restored).toBe(true);
    expect(restored.session.getPinnedModel()).toEqual({ modelId });
    const cut = { kind: 'afterTurn' as const, turnId: first.id };
    const branch = await coordinator.branchFrom(cut);
    expect((await store.readNamed(branch.branch.sessionId))?.workshop.pinnedModel).toEqual({ modelId });
    await coordinator.rewindTo(cut, { origin: 'writer' });
    expect(session.getSnapshot().pinnedModel).toEqual({ modelId });
    await coordinator.resetSession({ start: 'carry' });
    expect(session.getSnapshot()).not.toHaveProperty('pinnedModel');
    expect(await coordinator.setModelPin(request, () => modelId, idle)).toBe('room-changed');
  });

  it('checks the run and both displayed choices inside the operation and removes the field on Unpin', async () => {
    const { session, coordinator, store } = setupCoordinator();
    await coordinator.initialize();
    const request = { modelId, settingModelId: modelId, pinned: true, roomRevision: session.readRoomRevision() };
    expect(await coordinator.setModelPin(request, () => modelId, () => true)).toBe('run-active');
    expect(await coordinator.setModelPin(request, () => 'other', idle)).toBe('model-changed');
    expect(await coordinator.setModelPin({ ...request, modelId: 'forged' }, () => modelId, idle)).toBe('model-changed');
    expect(session.getPinnedModel()).toBeUndefined();
    await coordinator.setModelPin(request, () => modelId, idle);
    expect(await coordinator.setModelPin(request, () => modelId, idle)).toBe('unchanged');
    const unpin = { ...request, pinned: false };
    expect(await coordinator.setModelPin(unpin, () => 'other', idle)).toBe('model-changed');
    expect(session.getPinnedModel()).toEqual({ modelId });
    expect(await coordinator.setModelPin({ ...unpin, settingModelId: 'other', unpinMode: 'confirmed' }, () => 'other', idle)).toBe('updated');
    await coordinator.flush();
    expect((await store.readCurrent())?.workshop).not.toHaveProperty('pinnedModel');
  });

  it.each([true, undefined, false])('rechecks recovery Unpin when the latest catalog availability is %s', async available => {
    const { session, coordinator } = setupCoordinator();
    await coordinator.initialize();
    session.setPinnedModel({ modelId });
    const request = { modelId, settingModelId: 'other', pinned: false, roomRevision: session.readRoomRevision(),
      unpinMode: 'unavailable' as const };
    expect(await coordinator.setModelPin(request, () => 'other', idle, () => available))
      .toBe(available === false ? 'updated' : 'unpin-confirmation-required');
    expect(session.getPinnedModel()).toEqual(available === false ? undefined : { modelId });
  });
});
