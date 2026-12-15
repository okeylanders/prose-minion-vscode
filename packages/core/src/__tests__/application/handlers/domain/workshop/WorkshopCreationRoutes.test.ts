/** Real room, protocol, route, card claim, creation service and receipt. The OS and checkpoint answers are controlled here. */
import { createHash } from 'crypto';
import { MessageType } from '@messages';
import { workshopTurnForWebview } from '@/application/services/workshop/fileEdits/WorkshopFileEditWebviewView';
import type { ProjectFileHost } from '@/application/services/fileCreation/ProjectFileCreate';
import { ProjectFileCreateService } from '@/application/services/fileCreation/ProjectFileCreateService';
import { createFakeSettings } from '@/__tests__/mocks/platform';
import { fakeFileEditApply, fileEditFrame } from '@/__tests__/application/services/workshop/fileEdits/fileEditFixtures';
import { analysisResult, createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';

const path = 'characters/supporting/the-hatter.md';
const text = '# The Hatter\r\n\r\nHidden copy of Alice’s notes.\r\n';
const frame = '<prose-minion-file-edit><group>characters</group><path>' + path +
  '</path><why>Remember tea time.</why><create>' + text + '</create></prose-minion-file-edit>';
const settle = async () => {
  for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); }
};
async function setup(reply = frame) {
  const proof = new Map<string, string>();
  const host: ProjectFileHost = {
    providerLimited: jest.fn(() => false),
    available: jest.fn(() => true),
    inspect: jest.fn(() => ({ kind: 'ready' as const, parents: ['1:1:1', '1:2:2'], missing: ['characters/supporting'] })),
    publish: jest.fn((_file, id) => ({
      kind: 'created' as const, receipt: {
        id, parents: ['1:1:1', '1:2:2', '1:3:3'], identity: '1:4:4', digest: createHash('sha256').update(text).digest('hex'),
        byteLength: Buffer.byteLength(text), retained: 'unproved' as const
      }
    })),
    trash: jest.fn(async (_file, _receipt, attempt) => ({ kind: 'removed' as const, attempt, retained: 'unproved' as const })),
    checkRemoval: jest.fn(() => undefined),
    open: jest.fn(async () => true),
    reveal: jest.fn(async () => true)
  };
  const creation = new ProjectFileCreateService({
    resolver: { prospective: () => ({ kind: 'matched', root: '/secret-root' }) }, settings: createFakeSettings(), host, epoch: { current: () => 1 },
    memory: { get: key => proof.get(key), update: async (key, value) => { if (value) { proof.set(key, value); } else { proof.delete(key); } } }
  });
  const apply = fakeFileEditApply();
  const harness = createWorkshopRouteTestHarness({ creation, fileEditApply: apply });
  await harness.pin();
  const route = (type: MessageType, payload: unknown) => harness.router.route(message(type, payload) as never);
  harness.service.startWorkshopPersonaConversation.mockResolvedValueOnce(
    analysisResult('My suggestion.\n\n' + reply, { conversationId: 'host-conv' }) as never);
  await route(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Who joined Alice?' });
  await settle();
  const turn = () => [...harness.session.readRoomLedger()].reverse().find(entry => entry.role === 'assistant')!;
  const card = () => turn().fileEditProposals?.[0];
  const ids = { turnId: turn().id, index: 0, roomRevision: harness.session.readRoomRevision() };
  let serial = 0;
  const act = async (action: string, more = {}) => {
    await route(MessageType.WORKSHOP_FILE_EDIT_ACTION, { ...ids, requestId: 'r' + (++serial), action, ...more });
    await settle();
  };
  const preview = async () => {
    await route(MessageType.WORKSHOP_FILE_EDIT_PREVIEW, { ...ids, requestId: 'p' + (++serial) });
    await settle();
    return harness.posted(MessageType.WORKSHOP_FILE_EDIT_PREVIEW_RESULT).map(entry => entry.payload).pop();
  };
  const answers = () => harness.posted(MessageType.WORKSHOP_FILE_EDIT_RESULT).map(entry => entry.payload);
  return { proof, harness, host: jest.mocked(host), apply, turn, card, act, answers, preview, checkpoint: harness.persistence.checkpointProjectFile };
}

describe('New files through Workshop', () => {
  it('projects the provider refusal without changing a saved pending card or authorizing its delayed press', async () => {
    const { host, card, act, turn, answers, checkpoint } = await setup();
    host.providerLimited.mockReturnValue(true);
    const saved = JSON.parse(JSON.stringify(turn()));
    const projected = workshopTurnForWebview(saved, { creationLimited: true, fileEditsOpen: true,
      runActive: false, authorPresent: () => true, ledger: () => [saved] });
    expect(projected.fileEditProposals?.[0]).toMatchObject({ state: 'pending', reason: 'provider-limit' });
    expect(projected.fileEditProposals?.[0].creation).not.toHaveProperty('root');
    expect(saved.fileEditProposals[0].reason).toBeUndefined();
    await act('create');
    expect(answers().pop()).toMatchObject({ answer: 'refused', reason: 'provider-limit', message: expect.stringContaining('Windows') });
    expect(card()?.state).toBe('pending');
    await act('decline');
    expect(card()?.state).toBe('declined');
    expect(checkpoint).not.toHaveBeenCalled();
    expect(host.publish).not.toHaveBeenCalled();
    expect(host.trash).not.toHaveBeenCalled();
  });

  it('publishes exactly the stored proposal after a durable marker, saves the receipt before Open and removes once', async () => {
    const { host, card, turn, act, checkpoint, apply, harness, answers, preview } = await setup();
    expect(card()).toMatchObject({ state: 'pending', creation: { missing: ['characters/supporting'] } });
    expect(host.publish).not.toHaveBeenCalled();
    const outcomes = turn().trailerOutcomes;
    await act('apply');
    await act('review');
    await act('remove');
    await act('create', { roomRevision: -1 });
    expect(apply.applies).toHaveLength(0);
    expect(host.publish).not.toHaveBeenCalled();
    await act('create', { path: 'other.md', text: 'forged' });
    expect(host.publish).toHaveBeenCalledWith(expect.objectContaining({ path, text }), expect.any(String), expect.any(Function));
    expect(checkpoint.mock.calls.map(call => call[3].state)).toEqual(['creating', 'created']);
    expect(checkpoint.mock.calls[0][3].creation.attempt).toBe(card()?.creation?.receipt?.id);
    expect(host.open.mock.invocationCallOrder[0]).toBeGreaterThan(checkpoint.mock.invocationCallOrder[1]);
    await act('create');
    expect(answers().pop()).toMatchObject({ answer: 'replayed', state: 'created' });
    expect(host.publish).toHaveBeenCalledTimes(1);
    await act('open');
    expect(host.open).toHaveBeenCalledTimes(2);
    expect(await preview()).toMatchObject({ preview: { kind: 'creation' } });
    await act('remove');
    expect(checkpoint.mock.calls.slice(2).map(call => call[3].creation.removal)).toEqual(['removing', 'removed']);
    expect(card()?.creation).toMatchObject({ removal: 'removed', retained: 'unproved' });
    await act('remove');
    await act('open');
    expect(host.trash).toHaveBeenCalledTimes(1);
    expect(host.open).toHaveBeenCalledTimes(2);
    expect(await preview()).toMatchObject({ preview: { kind: 'creation', recovered: true } });
    expect(host.reveal.mock.calls[0][5]).toBe(true);
    await act('reveal');
    expect(host.reveal.mock.calls[1][5]).toBe(false);
    expect(turn().trailerOutcomes).toEqual(outcomes);
    const wire = JSON.stringify(harness.postMessage.mock.calls);
    for (const key of ['/secret-root', '1:1:1', '1:4:4', card()!.creation!.attempt!, card()!.creation!.receipt!.id]) {
      expect(wire).not.toContain(key);
    }
  });
  it.each(['create', 'remove'])('rejects a delayed %s on a replacement with identical ids', async action => {
    const { harness, card, act, host, answers } = await setup();
    if (action === 'remove') { await act('create'); }
    const roomRevision = harness.session.readRoomRevision();
    harness.session.invalidatePendingRoomReads();
    await act(action, { roomRevision });
    expect(answers().pop()).toMatchObject({ answer: 'room-changed' });
    expect(card()?.state).toBe(action === 'remove' ? 'created' : 'pending');
    expect(host.publish).toHaveBeenCalledTimes(action === 'remove' ? 1 : 0);
    expect(host.trash).not.toHaveBeenCalled();
  });
  it('never logs arbitrary route ids or card evidence', async () => {
    const { act, harness, card } = await setup();
    await act('create', { turnId: 'forged/Alice-secret.md' });
    await act('create');
    const logs = JSON.stringify(jest.mocked(harness.log.appendLine).mock.calls);
    for (const secret of [path, 'Alice-secret', 'Hidden copy', '/secret-root', card()!.creation!.receipt!.id]) {
      expect(logs).not.toContain(secret);
    }
  });
  it('Decline remains closed without a checkpoint or a disk action', async () => {
    const { card, host, act, checkpoint } = await setup();
    await act('decline');
    await act('create');
    expect(card()?.state).toBe('declined');
    expect(checkpoint).not.toHaveBeenCalled();
    expect(host.publish).not.toHaveBeenCalled();
    expect(host.open).not.toHaveBeenCalled();
  });
  it('joins duplicates before awaiting and holds conflicting actions', async () => {
    const { host, act, checkpoint, answers, card } = await setup();
    let release!: () => void;
    checkpoint.mockImplementationOnce(() => new Promise(resolve => { release = () => resolve({ ok: true }); }));
    const first = act('create');
    await settle();
    expect(card()?.state).toBe('creating');
    await act('create');
    await act('decline');
    expect(host.publish).not.toHaveBeenCalled();
    release();
    await first;
    await settle();
    expect(host.publish).toHaveBeenCalledTimes(1);
    expect(answers()).toEqual(expect.arrayContaining([expect.objectContaining({ answer: 'held' }), expect.objectContaining({ answer: 'joined' })]));
  });
  it('loses no work on missing checkpoints and records competition only on the card', async () => {
    const { host, act, checkpoint, turn, card } = await setup();
    checkpoint.mockResolvedValueOnce({ ok: false, reason: 'mirror-failed' });
    await act('create');
    expect(host.publish).not.toHaveBeenCalled();
    expect(card()?.state).toBe('pending');
    const outcomes = turn().trailerOutcomes;
    host.publish.mockReturnValueOnce({ kind: 'exists', retained: 'unproved' });
    await act('create');
    expect(card()).toMatchObject({ state: 'exists', creation: { retained: 'unproved' } });
    await act('create');
    expect(host.publish).toHaveBeenCalledTimes(1);
    expect(turn().trailerOutcomes).toEqual(outcomes);
  });
  it('never opens ahead of a saved result or publishes again on an Open failure', async () => {
    const { host, act, checkpoint, card, answers } = await setup();
    checkpoint.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: 'checkpoint-failed' });
    await act('create');
    expect(host.open).not.toHaveBeenCalled();
    expect(card()?.state).toBe('created');
    expect(answers().pop()).toMatchObject({ reason: 'creation-save-failed' });
    await act('create');
    expect(host.publish).toHaveBeenCalledTimes(1);
  });
  it('rechecks after a late disk change and allows a new confirmed Remove after restoring the bytes', async () => {
    const { host, act, card, preview, checkpoint } = await setup();
    await act('create');
    expect(await preview()).toMatchObject({ preview: { kind: 'creation', reason: undefined } });
    host.trash.mockResolvedValueOnce({ kind: 'refused', reason: 'changed' });
    await act('remove');
    expect(checkpoint.mock.calls[3][3]).toMatchObject({ state: 'created', reason: 'changed' });
    host.checkRemoval!.mockReturnValueOnce('changed');
    expect(await preview()).toMatchObject({ preview: { kind: 'creation', reason: 'changed' } });
    expect(await preview()).toMatchObject({ preview: { kind: 'creation', reason: undefined } });
    expect(host.trash).toHaveBeenCalledTimes(1);
    await act('remove');
    expect(host.trash).toHaveBeenCalledTimes(2);
    expect(card()?.creation?.removal).toBe('removed');
  });
  it('a lost trash answer cannot be replayed and a refused checkpoint cannot dispatch', async () => {
    const { host, act, checkpoint, card, answers } = await setup();
    await act('create');
    checkpoint.mockResolvedValueOnce({ ok: false, reason: 'checkpoint-failed' });
    await act('remove');
    expect(host.trash).not.toHaveBeenCalled();
    expect(card()?.creation?.removal).toBeUndefined();
    expect(answers().pop()).toMatchObject({ reason: 'checkpoint-failed', message: expect.stringContaining('could not be saved') });
    host.trash.mockRejectedValueOnce(new Error('lost'));
    await act('remove');
    expect(card()?.creation?.removal).toBe('unknown');
    await act('remove');
    expect(host.trash).toHaveBeenCalledTimes(1);
  });
  it('counts a mixed reply once per frame, dropping aliases and malformed creates', async () => {
    const { turn } = await setup([frame, frame.replace('>characters<', '>general<'), fileEditFrame(), frame.replace('.md<', '.rtf<')].join('\n'));
    expect(turn().fileEditProposals).toHaveLength(2);
    // #465. In a mixed reply keep only independently invalid frames. Never replay a valid sibling.
    expect(turn().droppedTrailerFrames?.map(item => item.text)).toEqual([frame.replace('.md<', '.rtf<')]);
    expect(turn().trailerOutcomes?.fileEdits).toMatchObject({
      cards: 2, refused: 0, dropped: expect.arrayContaining([
        { reason: 'duplicate', count: 1 }, { reason: 'wrong-type', count: 1 }
      ])
    });
  });
});
