import * as capabilities from '@providers/ModelRunCapabilities';
import { resolveWorkshopEffectiveModel, workshopPickedModel } from '@/application/services/workshop/WorkshopEffectiveModel';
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
const projected = (session: ScriptedWorkshopRoom['session'], id = modelId) =>
  () => resolveWorkshopEffectiveModel(session.getPinnedModel(), id);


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

  it('opens and re-saves authentic model-only pins from named and rolling files', async () => {
    // Produced by ee9f981f's coordinator: open named, setModelPin, saveNamed, flushForClose.
    const bytes = (suffix = '') => readFileSync(join(__dirname,
      '../../../../fixtures/workshop-session-v2-before-pin-preferences' + suffix + '.json'));
    const { coordinator, session, store, fs } = setupCoordinator();
    const original = parseWorkshopPersistedSession(JSON.parse(bytes().toString()));
    const named = await store.saveNamed(original);
    const folder = HARNESS_ROOT + '/prose-minion/sessions/';
    await fs.writeFile(folder + named.fileName, bytes());
    await fs.writeFile(folder + 'current.json', bytes('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    expect(session.getPinnedModel()).toEqual({ modelId });
    await coordinator.openNamed(original.sessionId);
    expect(projected(session, 'test/other')()).toMatchObject({ modelId, serviceTier: 'standard' });
    await coordinator.saveNamed(original.title, original.sessionId);
    for (const checkpoint of [await store.readCurrent(), await store.readNamed(original.sessionId)]) {
      expect(checkpoint?.schemaVersion).toBe(2);
      expect(checkpoint?.workshop.pinnedModel).toEqual({ modelId });
    }
  });

  it('captures host choices and rejects a stale gesture when only a tier or level changed', async () => {
    const { coordinator, session, store } = setupCoordinator();
    await coordinator.initialize();
    const shown = {
      ...projected(session)(), serviceTier: 'economy', reasoningEffort: 'low',
      settingServiceTier: 'economy', settingReasoningEffort: 'low'
    } as const;
    const gesture = {
      pinned: true, roomRevision: session.readRoomRevision(), modelId, settingModelId: modelId,
      serviceTier: shown.serviceTier, reasoningEffort: shown.reasoningEffort,
      settingServiceTier: shown.settingServiceTier, settingReasoningEffort: shown.settingReasoningEffort
    };
    expect(await coordinator.setModelPin(gesture, () => ({ ...shown, settingServiceTier: 'fast' }), idle))
      .toBe('model-changed');
    expect(await coordinator.setModelPin(gesture, () => ({ ...shown, reasoningEffort: 'high' }), idle))
      .toBe('model-changed');
    expect(session.getPinnedModel()).toBeUndefined();
    expect(await coordinator.setModelPin(gesture, () => shown, idle)).toBe('updated');
    await coordinator.flush();
    expect((await store.readCurrent())?.workshop.pinnedModel).toEqual({
      modelId, serviceTier: 'economy', reasoningEffort: 'low'
    });
  });

  it.each(['pin', 'unpin'] as const)('rereads the displayed tuple after async preparation for %s', async (action) => {
    const { coordinator, session } = setupCoordinator();
    await coordinator.initialize();
    if (action === 'unpin') session.setPinnedModel({ modelId, serviceTier: 'fast', reasoningEffort: 'high' });
    let setting: { serviceTier: 'economy' | 'standard'; reasoningEffort: 'low' | 'medium' } = {
      serviceTier: 'economy', reasoningEffort: 'low'
    };
    const read = jest.fn(() => {
      const pin = session.getPinnedModel();
      return {
        ...projected(session)(),
        serviceTier: pin?.serviceTier ?? setting.serviceTier,
        reasoningEffort: pin?.reasoningEffort ?? setting.reasoningEffort,
        settingServiceTier: setting.serviceTier,
        settingReasoningEffort: setting.reasoningEffort
      };
    });
    const shown = read();
    read.mockClear();
    let enter!: () => void;
    let release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const released = new Promise<void>(resolve => { release = resolve; });
    const gesture = { ...shown, pinned: action === 'pin', roomRevision: session.readRoomRevision() };
    const pending = coordinator.setModelPin(gesture, read, idle, async () => {
      enter();
      await released;
    });
    await entered;
    expect(read).not.toHaveBeenCalled();
    setting = { serviceTier: 'standard', reasoningEffort: 'medium' };
    release();
    expect(await pending).toBe('model-changed');
    expect(read).toHaveBeenCalledTimes(1);
    expect(session.getPinnedModel()?.serviceTier).toBe(action === 'pin' ? undefined : 'fast');
    expect(session.readRoomRevision()).toBe(gesture.roomRevision);
  });

  it('stores the selected model’s Workshop preferences or defaults and edits just one pinned row', async () => {
    const { coordinator, session, store } = setupCoordinator();
    await coordinator.initialize();
    session.setPinnedModel({ modelId, serviceTier: 'standard' });
    const saved = { serviceTier: 'fast', reasoningEffort: 'high' } as const;
    const readSaved = jest.fn((id: string) => id === 'test/pick' ? saved : {});
    const metadata = jest.spyOn(capabilities, 'getCachedModelRunCapabilities').mockReturnValue({
      tiers: ['standard', 'economy', 'fast'], reasoningEfforts: ['low', 'high'], mandatoryReasoning: true,
      percentChange: {}, reducedPrecisionEconomy: false
    });
    try {
      const read = projected(session);
      const prepare = jest.fn(async () => undefined);
      const pick = (model: string, preferences?: Parameters<typeof workshopPickedModel>[0]['preferences']) =>
        coordinator.setModelPin({
          ...read(), pinned: true, roomRevision: session.readRoomRevision(),
          pick: { modelId: model, preferences }
        }, read, idle, prepare, (action, pin) => workshopPickedModel(action, pin, readSaved));
      expect(await pick('test/pick')).toBe('updated');
      expect(prepare).toHaveBeenCalledWith('test/pick');
      expect(session.getPinnedModel()).toEqual({ modelId: 'test/pick', ...saved });
      expect(await pick('test/pick', { serviceTier: 'economy' })).toBe('updated');
      expect(session.getPinnedModel()).toEqual({ modelId: 'test/pick', serviceTier: 'economy', reasoningEffort: 'high' });
      expect(await pick('test/pick', { reasoningEffort: 'low' })).toBe('updated');
      expect(session.getPinnedModel()).toEqual({ modelId: 'test/pick', serviceTier: 'economy', reasoningEffort: 'low' });
      expect(await pick('test/pick')).toBe('unchanged');
      expect(session.getPinnedModel()).toEqual({ modelId: 'test/pick', serviceTier: 'economy', reasoningEffort: 'low' });
      expect(await pick('test/pick', { reasoningEffort: 'medium' })).toBe('model-changed');
      expect(await pick('test/pick', { serviceTier: 'fast', reasoningEffort: 'high' })).toBe('model-changed');
      expect(await pick('test/different', { serviceTier: 'fast' })).toBe('model-changed');
      expect(readSaved.mock.calls).toEqual([['test/pick']]);
      expect(saved).toEqual({ serviceTier: 'fast', reasoningEffort: 'high' });
      expect(await pick('test/new')).toBe('updated');
      await coordinator.flush();
      expect((await store.readCurrent())?.workshop.pinnedModel)
        .toEqual({ modelId: 'test/new', serviceTier: 'standard', reasoningEffort: 'low' });
    } finally {
      metadata.mockRestore();
    }
  });

  it('applies consecutive picker row edits from one displayed pin in click order', async () => {
    const { coordinator, session, store } = setupCoordinator();
    await coordinator.initialize();
    session.setPinnedModel({ modelId, serviceTier: 'standard', reasoningEffort: 'low' });
    const metadata = jest.spyOn(capabilities, 'getCachedModelRunCapabilities').mockReturnValue({
      tiers: ['standard', 'economy', 'fast'], reasoningEfforts: ['low', 'high'], mandatoryReasoning: true,
      percentChange: {}, reducedPrecisionEconomy: false
    });
    try {
      const read = projected(session);
      const shown = { ...read(), roomRevision: session.readRoomRevision() };
      let release!: () => void;
      const preparing = new Promise<void>(resolve => { release = resolve; });
      const readSaved = jest.fn();
      const edit = (preferences: NonNullable<Parameters<typeof workshopPickedModel>[0]['preferences']>) =>
        coordinator.setModelPin({ ...shown, pick: { modelId, preferences } }, read, idle, () => preparing,
          (pick, current) => workshopPickedModel(pick, current, readSaved));
      const pending = [edit({ serviceTier: 'economy' }), edit({ reasoningEffort: 'high' }), edit({ serviceTier: 'fast' })];
      release();
      expect(await Promise.all(pending)).toEqual(['updated', 'updated', 'updated']);
      await coordinator.flush();
      expect((await store.readCurrent())?.workshop.pinnedModel)
        .toEqual({ modelId, serviceTier: 'fast', reasoningEffort: 'high' });
      expect(readSaved).not.toHaveBeenCalled();
    } finally {
      metadata.mockRestore();
    }
  });

  it.each(['model', 'setting'] as const)('drops a row edit when its %s changes during preparation', async change => {
    const { coordinator, session } = setupCoordinator();
    await coordinator.initialize();
    session.setPinnedModel({ modelId });
    let setting = modelId;
    const read = () => resolveWorkshopEffectiveModel(session.getPinnedModel(), setting);
    const shown = { ...read(), roomRevision: session.readRoomRevision() };
    const readPick = jest.fn();
    const outcome = await coordinator.setModelPin({ ...shown, pick: { modelId, preferences: { serviceTier: 'fast' } } },
      read, idle, async () => {
        if (change === 'model') session.setPinnedModel({ modelId: 'test/new' });
        else setting = 'test/other';
      }, readPick);
    expect(outcome).toBe('model-changed');
    expect(readPick).not.toHaveBeenCalled();
    expect(session.getPinnedModel()).toEqual({ modelId: change === 'model' ? 'test/new' : modelId });
  });

  it.each(['room', 'busy', 'unpin'] as const)('drops a pending pick after a %s change during metadata lookup', async change => {
    const { coordinator, session } = setupCoordinator();
    await coordinator.initialize();
    session.setPinnedModel({ modelId });
    const read = projected(session);
    const gesture = { ...read(), roomRevision: session.readRoomRevision(), pick: { modelId: 'test/other' } };
    let busy = false;
    const readPick = jest.fn();
    const outcome = await coordinator.setModelPin(gesture, read, () => busy, async () => {
      if (change === 'room') {
        session.reset();
      }
      if (change === 'busy') {
        busy = true;
      }
      if (change === 'unpin') {
        session.setPinnedModel(undefined);
      }
    }, readPick);
    expect(outcome).toBe(change === 'room' ? 'room-changed' : change === 'busy' ? 'run-active' : 'model-changed');
    expect(readPick).not.toHaveBeenCalled();
    expect(session.getPinnedModel()).toEqual(change === 'busy' ? { modelId } : undefined);
  });

  it.each([null, modelId, {}, { modelId: '' }, { modelId: '   ' }, { modelId: ' padded ' },
    { modelId, serviceTier: 'flex' }, { modelId, reasoningEffort: 'extra' },
    { modelId, serviceTier: null }, { modelId, reasoningEffort: [] }, { modelId, surprise: true }])('rejects malformed pins on save and restore', (pinnedModel) => {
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
    expect(await coordinator.setModelPin(request, projected(session), idle)).toBe('updated');
    await coordinator.flush();
    const restored = setupCoordinator({ fileSystem: fs });
    expect((await restored.coordinator.initialize()).restored).toBe(true);
    expect(restored.session.getPinnedModel()).toEqual({ modelId, serviceTier: 'standard' });
    const cut = { kind: 'afterTurn' as const, turnId: first.id };
    const branch = await coordinator.branchFrom(cut);
    expect(branch.branch.workshop.pinnedModel).toEqual({ modelId, serviceTier: 'standard' });
    await coordinator.rewindTo(cut, { origin: 'writer' });
    expect(session.getSnapshot().pinnedModel).toEqual({ modelId, serviceTier: 'standard' });
    await coordinator.resetSession({ start: 'carry' });
    expect(session.getSnapshot()).not.toHaveProperty('pinnedModel');
    expect(await coordinator.setModelPin(request, projected(session), idle)).toBe('room-changed');
  });

  it('checks the run and both displayed choices inside the operation and removes the field on Unpin', async () => {
    const { session, coordinator, store } = setupCoordinator();
    await coordinator.initialize();
    const request = { modelId, settingModelId: modelId, pinned: true, roomRevision: session.readRoomRevision() };
    expect(await coordinator.setModelPin(request, projected(session), () => true)).toBe('run-active');
    expect(await coordinator.setModelPin(request, projected(session, 'other'), idle)).toBe('model-changed');
    expect(await coordinator.setModelPin({ ...request, modelId: 'forged' }, projected(session), idle)).toBe('model-changed');
    expect(session.getPinnedModel()).toBeUndefined();
    await coordinator.setModelPin(request, projected(session), idle);
    expect(await coordinator.setModelPin(request, projected(session), idle)).toBe('unchanged');
    const unpin = { ...request, pinned: false };
    expect(await coordinator.setModelPin(unpin, projected(session, 'other'), idle)).toBe('model-changed');
    expect(session.getPinnedModel()).toEqual({ modelId, serviceTier: 'standard' });
    expect(await coordinator.setModelPin({ ...unpin, settingModelId: 'other', unpinMode: 'confirmed' }, projected(session, 'other'), idle)).toBe('updated');
    await coordinator.flush();
    expect((await store.readCurrent())?.workshop).not.toHaveProperty('pinnedModel');
  });

  it.each([{ settingServiceTier: 'fast' }, { settingReasoningEffort: 'low' }] as const)(
    'requires confirmation to unpin to changed options for the same model (%j)', async changedOptions => {
      const { session, coordinator } = setupCoordinator();
      await coordinator.initialize();
      session.setPinnedModel({ modelId });
      const shown = { ...projected(session)(), ...changedOptions };
      const gesture = { ...shown, pinned: false, roomRevision: session.readRoomRevision() };
      expect(await coordinator.setModelPin(gesture, () => shown, idle)).toBe('unpin-confirmation-required');
      expect(session.getPinnedModel()).toEqual({ modelId });
      expect(await coordinator.setModelPin({ ...gesture, unpinMode: 'confirmed' }, () => shown, idle)).toBe('updated');
      expect(session.getPinnedModel()).toBeUndefined();
    }
  );

  it.each([true, undefined, false])('rechecks recovery Unpin when the latest catalog availability is %s', async available => {
    const { session, coordinator } = setupCoordinator();
    await coordinator.initialize();
    session.setPinnedModel({ modelId });
    const request = { modelId, settingModelId: 'other', pinned: false, roomRevision: session.readRoomRevision(),
      unpinMode: 'unavailable' as const };
    expect(await coordinator.setModelPin(request, () => ({ ...projected(session, 'other')(), available }), idle))
      .toBe(available === false ? 'updated' : 'unpin-confirmation-required');
    expect(session.getPinnedModel()).toEqual(available === false ? undefined : { modelId });
  });
});
