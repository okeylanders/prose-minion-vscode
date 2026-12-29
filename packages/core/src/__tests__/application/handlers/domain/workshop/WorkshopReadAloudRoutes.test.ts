import { MessageType, type WorkshopReadAloudAnswer } from '@messages';
import { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
import type { ReadAloudOutcome, ReadAloudPlan } from '@/application/services/readAloud/ReadAloudService';
import { validateWorkshopSessionStateV1 } from '@/application/services/workshop/WorkshopSessionStateV1Integrity';
import type { StoredAudio } from '@/infrastructure/storage/ReadAloudAudioStore';
import type { WorkshopPaidRunSlot } from '@handlers/domain/workshop/WorkshopPaidRunSlot';
import { createFakeGlobalState, createFakeSettings } from '@/__tests__/mocks/platform';
import { analysisResult, createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';

const CHAPTER = 'Alice sat.\nDown, down, down.\nWould the fall never end?\n"Curious," said Alice.\n';
const trailer = '<prose-minion-read-aloud><path group="chapters">alice/03.md</path><startLine>2</startLine><endLine>3</endLine></prose-minion-read-aloud>';
const PASSAGE = 'Down, down, down.\nWould the fall never end?';
const MODEL = 'elevenlabs/eleven-v4-turbo';
const stored: StoredAudio = { id: '0f0e0d0c-0000-4000-8000-000000000000', format: 'mp3', createdAt: 1, textSha256: 'private-hash', model: MODEL, modelName: 'Eleven v4 Turbo',
  voice: 'george', words: 8, seconds: 4, expectedSeconds: 4 };
const T = {
  estimate: MessageType.WORKSHOP_READ_ALOUD_ESTIMATE, run: MessageType.WORKSHOP_READ_ALOUD_RUN, stop: MessageType.WORKSHOP_READ_ALOUD_STOP,
  cancel: MessageType.WORKSHOP_READ_ALOUD_CANCEL, check: MessageType.WORKSHOP_READ_ALOUD_CHECK, remove: MessageType.WORKSHOP_READ_ALOUD_DELETE
};
const settle = () => new Promise<void>(done => setImmediate(done));

async function setup({ guest = false, reply = trailer, settings = {} as Record<string, unknown> } = {}) {
  const now = { text: CHAPTER, usd: 0.01 as number | undefined, unreadable: false };
  let keyChanged = () => {};
  let finish!: (outcome: ReadAloudOutcome) => void;
  const run = jest.fn((_plan: ReadAloudPlan, _signal: AbortSignal, _onPhase?: (phase: 'stresses' | 'audio') => void, _reread?: () => Promise<boolean>) => new Promise<ReadAloudOutcome>(done => { finish = done; }));
  const service = {
    plan: jest.fn(async (request: { passage: string; voice?: string; model: string; direction?: object }) => ({ status: 'ready' as const, plan: { planKey: JSON.stringify([request, now.usd]), voice: request.voice, request, approval: { voice: request.voice, words: request.passage, usd: now.usd },
      seconds: 4, characters: 43, calls: 1, account: 'a', ...(now.usd !== undefined && { usd: now.usd }), route: { zeroRetention: true }, model: { name: 'Eleven v4 Turbo', unit: 'character' } } as unknown as ReadAloudPlan })),
    onKeyChanged: (listener: () => void) => { keyChanged = listener; return { dispose: () => { keyChanged = () => {}; } }; },
    run, find: jest.fn(async () => undefined), has: jest.fn(async () => true), delete: jest.fn(async () => {}),
    models: jest.fn(async () => [{ id: MODEL, name: 'Eleven v4 Turbo', voices: ['george', 'adam'], instructions: false }] as never), samples: jest.fn(async () => []),
    measure: jest.fn(() => ({ text: PASSAGE, words: 8, seconds: 4 }))
  };
  const choices = new ReadAloudChoices(createFakeSettings(settings), createFakeGlobalState());
  const changed: Parameters<import('@handlers/domain/ReadAloudRoute').ReadAloudReports['onChanged']>[0][] = [];
  const measureText = jest.fn(async (text: string) => [{ text, words: [{ start: 0, end: 4 }] }] as never);
  const h = createWorkshopRouteTestHarness({ readAloud: {
    service: service as never, choices, reports: { newestOn: jest.fn(async () => undefined), onChanged: listener => { changed.push(listener); return () => {}; } },
    host: { audioUrl: name => `webview://${name}`, remote: false }, measures: { measureText },
    files: { resolve: jest.fn(async () => now.unreadable ? { kind: 'refused' as const, refusal: { reason: 'catalog-unreadable' as const } } : ({ kind: 'files' as const, leftOut: [], files: [{ identity: 'x', displayPath: 'alice/03.md', absolutePath: '/ws/alice/03.md', text: now.text, lineOffset: 0, lines: 'document' as const }] })) }
  } });
  const route = (type: MessageType, payload: object) => h.router.route(message(type, payload) as never);
  await h.pin();
  const said = analysisResult(`Listen to the fall.\n${reply}`, { conversationId: 'conv' }) as never;
  if (guest) {
    h.service.startWorkshopGuestConversation.mockResolvedValueOnce(said);
    await route(MessageType.WORKSHOP_INVITE_GUEST, { personaId: 'margot', openingMessage: 'Hello.' });
  } else {
    h.service.startWorkshopPersonaConversation.mockResolvedValueOnce(said);
    await route(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'How does it sound?' });
  }
  await settle();
  const turn = () => h.session.readRoomLedger().find(({ trailerOutcomes }) => trailerOutcomes?.readAloud)!;
  const answers = (): WorkshopReadAloudAnswer[] => h.posted(MessageType.WORKSHOP_READ_ALOUD_RESULT).map(entry => entry.payload);
  const last = () => answers().at(-1)!;
  const press = (type: MessageType, extra: object = {}) => route(type, { turnId: turn().id, requestId: `r-${type}`, roomRevision: h.session.readRoomRevision(), ...extra });
  const price = async () => {
    await press(T.estimate);
    const answer = last();
    return { planKey: answer.outcome === 'priced' && answer.estimate.status === 'ready' ? answer.estimate.planKey : undefined };
  };
  const card = () => h.posted(MessageType.WORKSHOP_SESSION_STATE).at(-1)!.payload.session.turns.find((t: { id: string }) => t.id === turn().id).readAloudCard;
  return { setKey: () => keyChanged(), h, route, now, service, run, choices, changed, measureText, turn, answers, last, press, price, card, finish: (outcome: ReadAloudOutcome) => finish(outcome) };
}

it.each([false, true])('shows a card, and one press buys one call (guest %s)', async guest => {
  const { h, service, run, turn, press, price, last, card, finish, answers } = await setup({ guest });
  expect(turn().content.trim()).toBe('Listen to the fall.');
  expect(turn().readAloudRequest).toMatchObject({ place: { kind: 'file', group: 'chapters', path: 'alice/03.md', startLine: 2, endLine: 3 }, words: 8, sentences: 2 });
  expect(service.plan).not.toHaveBeenCalled();
  const quote = await price();
  expect(last()).toMatchObject({ outcome: 'priced', estimate: { where: 'alice/03.md, lines 2–3', opening: 'Down, down, down.', closing: 'Would the fall never end?', usd: 0.01, remote: false,
    choice: { modelName: 'Eleven v4 Turbo', voice: 'george', voices: 2 } } });
  const running = press(T.run, quote);
  await settle();
  expect(card()).toMatchObject({ running: { requestId: `r-${T.run}`, phase: 'audio' } });
  await press(T.run, quote);
  expect(last()).toMatchObject({ outcome: 'refused' });
  finish({ status: 'ready', audio: stored });
  await running;
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0][0].request.passage).toBe(PASSAGE);
  expect(last()).toMatchObject({ action: 'run', outcome: 'ready' });
  expect(card()).toMatchObject({ audio: { url: `webview://${stored.id}.mp3`, voice: 'george', cost: { status: 'unreported' } } });
  expect(h.service.continueConversation).not.toHaveBeenCalled();
  const kept = h.session.exportCommittedState();
  expect(() => validateWorkshopSessionStateV1(kept)).not.toThrow();
  expect(JSON.stringify(kept)).not.toMatch(/webview:|\/ws\/|private-hash|Would the fall/);
  expect(JSON.stringify([answers(), (h.log.appendLine as jest.Mock).mock.calls])).not.toMatch(/\/ws\/|private-hash/);
  expect((h.log.appendLine as jest.Mock).mock.calls.flat().join('\n')).not.toMatch(/Down, down|alice\/03/);
});

it('never reads a passage that has changed since it was asked for', async () => {
  const { now, run, press, price, last } = await setup();
  const quote = await price();
  now.text = CHAPTER.replace('never', 'ever');
  await press(T.run, quote);
  expect(last()).toMatchObject({ action: 'run', outcome: 'changed' });
  await press(T.estimate);
  expect(last()).toMatchObject({ action: 'estimate', outcome: 'changed' });
  expect(run).not.toHaveBeenCalled();
});

it('gives the service a check of the passage to make right before it sends', async () => {
  const { now, run, press, price, last, finish } = await setup();
  const running = press(T.run, await price());
  await settle();
  const reread = run.mock.calls[0][3]!;
  expect(await reread()).toBe(true);
  now.text = CHAPTER.replace('never', 'ever');
  expect(await reread()).toBe(false);
  finish({ status: 'changed' });
  await running;
  expect(last()).toMatchObject({ action: 'run', outcome: 'changed' });
});

it('keeps a card that can be tried again when its file can’t be read just now', async () => {
  const { now, run, press, price, last, finish } = await setup();
  const quote = await price();
  now.unreadable = true;
  await press(T.estimate);
  expect(last()).toMatchObject({ action: 'estimate', outcome: 'refused', message: expect.stringMatching(/couldn’t be read just now/) });
  await press(T.run, quote);
  expect(last()).toMatchObject({ action: 'run', outcome: 'refused' });
  expect(run).not.toHaveBeenCalled();
  now.unreadable = false;
  const running = press(T.run, await price());
  await settle();
  now.unreadable = true;
  expect(await run.mock.calls[0][3]!()).toBe(false);
  finish({ status: 'changed' });
  await running;
  expect(last()).toMatchObject({ action: 'run', outcome: 'refused', message: expect.stringMatching(/couldn’t be read just now/) });
});

it.each([
  ['the key changes', async (s: Awaited<ReturnType<typeof setup>>) => { s.setKey(); }],
  ['a voice is chosen in another view', async (s: Awaited<ReturnType<typeof setup>>) => { await s.choices.chooseVoice(MODEL, 'adam'); }]
])('withdraws its price and says so when %s', async (_what, change) => {
  const s = await setup();
  const quote = await s.price();
  await change(s);
  expect(s.h.posted(MessageType.READ_ALOUD_CHOSEN).map(({ payload }) => payload)).toEqual([expect.objectContaining({ requestId: null, saved: true })]);
  await s.press(T.run, quote);
  expect(s.last()).toMatchObject({ outcome: 'price-changed' });
  expect(s.run).not.toHaveBeenCalled();
});

it.each([
  ['the price', async (s: Awaited<ReturnType<typeof setup>>) => { s.now.usd = 0.5; }],
  ['the voice', async (s: Awaited<ReturnType<typeof setup>>) => { await s.route(MessageType.READ_ALOUD_CHOOSE, { requestId: 'c', kind: 'voice', modelId: MODEL, voice: 'adam' }); }],
  ['how it is read', async (s: Awaited<ReturnType<typeof setup>>) => { await s.route(MessageType.READ_ALOUD_CHOOSE, { requestId: 'c', kind: 'thoughts', on: false }); }],
  ['its Scansion Report', async (s: Awaited<ReturnType<typeof setup>>) => { s.changed.forEach(tell => tell({} as never)); }]
])('sends nothing at a price from before %s changed, and shows the new one', async (_what, change) => {
  const s = await setup();
  const quote = await s.price();
  await change(s);
  await s.press(T.run, quote);
  expect(s.last()).toMatchObject({ outcome: 'price-changed', estimate: { status: 'ready' } });
  expect(s.run).not.toHaveBeenCalled();
  const renewed = s.last() as Extract<WorkshopReadAloudAnswer, { outcome: 'price-changed' }>;
  const running = s.press(T.run, { planKey: (renewed.estimate as { planKey: string }).planKey });
  await settle();
  expect(s.run).toHaveBeenCalledTimes(1);
  s.finish({ status: 'stopped' });
  await running;
});

it('never offers the price the service just turned down', async () => {
  const { now, run, press, price, last, finish } = await setup();
  const quote = await price();
  const running = press(T.run, quote);
  await settle();
  now.usd = 0.5;
  finish({ status: 'priceChanged' });
  await running;
  const renewed = last() as Extract<WorkshopReadAloudAnswer, { outcome: 'price-changed' }>;
  expect(renewed).toMatchObject({ outcome: 'price-changed', estimate: { usd: 0.5 } });
  void press(T.run, { planKey: (renewed.estimate as { planKey: string }).planKey });
  await settle();
  expect(run).toHaveBeenCalledTimes(2);
  finish({ status: 'stopped' });
});

it('refuses a press with no price shown, or for another room', async () => {
  const { run, press, last, answers } = await setup();
  await press(T.run, { planKey: 'guessed' });
  expect(last()).toMatchObject({ outcome: 'price-changed' });
  const told = answers().length;
  await press(T.estimate, { roomRevision: 999 });
  expect(answers()).toHaveLength(told);
  expect(run).not.toHaveBeenCalled();
});

it('stops only its own run, and tells the charge once it is known', async () => {
  const { run, turn, press, price, last, finish } = await setup();
  const running = press(T.run, await price());
  await settle();
  await press(T.stop, { runRequestId: 'another' });
  expect(run.mock.calls[0][1].aborted).toBe(false);
  await press(T.stop, { runRequestId: `r-${T.run}` });
  expect(run.mock.calls[0][1].aborted).toBe(true);
  finish({ status: 'stopped', cost: Promise.resolve({ calls: 1, openRouter: { usd: 0.0129, unknownCalls: 0 } }) });
  await running;
  await settle();
  expect(last()).toMatchObject({ requestId: `r-${T.run}`, outcome: 'cost', cost: { status: 'known', text: 'cost $0.0129' } });
  expect(turn().readAloudAudio).toBeUndefined();
});

it('keeps the late charge with the audio it paid for', async () => {
  const { turn, press, price, card, finish } = await setup();
  let bill!: (charges: { calls: number; openRouter: { usd: number; unknownCalls: number } }) => void;
  const running = press(T.run, await price());
  await settle();
  finish({ status: 'ready', audio: stored, cost: new Promise(done => { bill = done; }) });
  await running;
  expect(card().audio.cost).toEqual({ status: 'awaited' });
  bill({ calls: 1, openRouter: { usd: 0.0129, unknownCalls: 0 } });
  await settle();
  expect(turn().readAloudAudio?.charges).toEqual({ calls: 1, openRouter: { usd: 0.0129, unknownCalls: 0 } });
  expect(card().audio.cost).toEqual({ status: 'known', text: 'cost $0.0129' });
});

it('never puts a late charge on newer audio, nor in another room', async () => {
  const { h, route, turn, press, price, finish } = await setup();
  const bills: (() => void)[] = [];
  const read = async (id: string) => {
    const running = press(T.run, await price());
    await settle();
    finish({ status: 'ready', audio: { ...stored, id }, cost: new Promise(done => { bills.push(() => done({ calls: 1, openRouter: { usd: 0.0129, unknownCalls: 0 } })); }) });
    await running;
  };
  const newer = '1f0e0d0c-0000-4000-8000-000000000000';
  await read(stored.id);
  await read(newer);
  bills[0]();
  await settle();
  expect(turn().readAloudAudio).toMatchObject({ audioId: newer });
  expect(turn().readAloudAudio?.charges).toBeUndefined();
  await route(MessageType.WORKSHOP_RESET_SESSION, { start: 'empty' });
  const posted = h.posted(MessageType.WORKSHOP_SESSION_STATE).length;
  bills[1]();
  await settle();
  expect(h.posted(MessageType.WORKSHOP_SESSION_STATE)).toHaveLength(posted);
});

it('shows the view a card, and never the record it is drawn from', async () => {
  const { h, turn } = await withAudio();
  const shown = h.posted(MessageType.WORKSHOP_SESSION_STATE).at(-1)!.payload.session.turns.find((t: { id: string }) => t.id === turn().id);
  expect(shown).toHaveProperty('readAloudCard');
  expect(shown).not.toHaveProperty('readAloudAudio');
  expect(shown).not.toHaveProperty('readAloudRequest');
});

async function withAudio() {
  const s = await setup();
  const running = s.press(T.run, await s.price());
  await settle();
  s.finish({ status: 'ready', audio: stored });
  await running;
  return s;
}

it('says when the file is gone, and offers it again', async () => {
  const { service, press, price, last } = await withAudio();
  service.has.mockResolvedValue(false);
  await press(T.check, { audioId: stored.id });
  expect(last()).toMatchObject({ action: 'check', outcome: 'missing' });
  expect((await price()).planKey).toBeDefined();
});

it('deletes only the audio the card holds, and asks again after', async () => {
  const { service, turn, press, last } = await withAudio();
  await press(T.remove, { audioId: 'another' });
  expect(service.delete).not.toHaveBeenCalled();
  service.delete.mockRejectedValueOnce(new Error('/secret/path'));
  await press(T.remove, { audioId: stored.id });
  expect(last()).toMatchObject({ outcome: 'not-deleted' });
  expect(turn().readAloudAudio).toBeDefined();
  await press(T.remove, { audioId: stored.id });
  expect(last()).toMatchObject({ outcome: 'deleted' });
  expect(turn().readAloudAudio).toBeUndefined();
});

it('cancels without a call, for good', async () => {
  const { run, turn, press, price, last } = await setup();
  await price();
  await press(T.cancel);
  expect(last()).toMatchObject({ outcome: 'cancelled' });
  expect(turn().readAloudRequest?.cancelled).toBe(true);
  await press(T.run, { planKey: 'x' });
  expect(run).not.toHaveBeenCalled();
});

it('gives the voice list the passage’s own first sentence, and holds a sample off while audio is made', async () => {
  const { h, route, service, turn, press, price, finish } = await setup();
  const quote = await price();
  await route(MessageType.READ_ALOUD_VOICES_REQUEST, { requestId: 'v', snapshotId: turn().id });
  const list = h.posted(MessageType.READ_ALOUD_VOICES).at(-1)!.payload;
  expect(list).toMatchObject({ status: 'ready', voices: ['george', 'adam'], selected: 'george' });
  const running = press(T.run, quote);
  await settle();
  const calls = service.run.mock.calls.length;
  await route(MessageType.READ_ALOUD_SAMPLE, { requestId: 's', offerId: list.offerId, snapshotId: turn().id, modelId: MODEL, voice: 'adam' });
  expect(h.posted(MessageType.READ_ALOUD_SAMPLE_RESULT).at(-1)!.payload).toMatchObject({ status: 'failed', reason: 'unavailable' });
  expect(service.run).toHaveBeenCalledTimes(calls);
  finish({ status: 'stopped' });
  await running;
});

describe('a voice sample', () => {
  /** Priced and listed, with the look for a kept sample held open: the last wait before a sample is priced again. */
  async function sampling() {
    const s = await setup();
    const { route, h, service, turn } = s;
    await s.price();
    await route(MessageType.READ_ALOUD_VOICES_REQUEST, { requestId: 'v', snapshotId: turn().id });
    const { offerId } = h.posted(MessageType.READ_ALOUD_VOICES).at(-1)!.payload;
    let look!: () => void;
    service.samples.mockImplementation(() => new Promise(done => { look = () => done([]); }));
    const pressed = route(MessageType.READ_ALOUD_SAMPLE, { requestId: 's', offerId, snapshotId: turn().id, modelId: MODEL, voice: 'adam' });
    await settle();
    const told = () => h.posted(MessageType.READ_ALOUD_SAMPLE_RESULT).at(-1)?.payload;
    return { ...s, told, look: async () => { look(); await settle(); await settle(); }, pressed };
  }

  it('says the passage’s first sentence, for one call', async () => {
    const { run, look, told, finish, pressed } = await sampling();
    await look();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0].request).toMatchObject({ passage: 'Down, down, down.', voice: 'adam' });
    finish({ status: 'ready', audio: { ...stored, voice: 'adam' } });
    await pressed;
    expect(told()).toMatchObject({ status: 'ready' });
  });

  it.each([
    ['the card is cancelled', async (s: Awaited<ReturnType<typeof sampling>>) => { await s.press(T.cancel); }],
    ['the room is replaced', async (s: Awaited<ReturnType<typeof sampling>>) => { await s.route(MessageType.WORKSHOP_RESET_SESSION, { start: 'empty' }); }],
    ['the tab closes', async (s: Awaited<ReturnType<typeof sampling>>) => { s.h.handler.dispose(); }]
  ])('sends nothing once %s', async (_when, change) => {
    const s = await sampling();
    await change(s);
    await s.look();
    await s.pressed;
    expect(s.run).not.toHaveBeenCalled();
  });

  it('takes the room’s one paid place, so no other paid work or reload runs beside it, and gives it back', async () => {
    const s = await sampling();
    const paid = (s.h.handler as unknown as { sliceComposition: { paidRuns: WorkshopPaidRunSlot } }).sliceComposition.paidRuns;
    expect(paid.live()).toMatchObject({ kind: 'voice-sample' });
    expect(paid.take('saved-reports', 'other', 'request', jest.fn())).toBeUndefined();
    // Its own card can still be priced.
    await s.press(T.estimate);
    expect(s.last()).toMatchObject({ outcome: 'priced' });
    await s.look();
    s.finish({ status: 'stopped' });
    await s.pressed;
    expect(paid.live()).toBeUndefined();
  });

  it('gives the service the same check, for the whole passage', async () => {
    const { now, run, look, told, finish, pressed } = await sampling();
    await look();
    const reread = run.mock.calls[0][3]!;
    expect(await reread()).toBe(true);
    // The sentence the sample says is as it was. The passage it was offered for isn't.
    now.text = CHAPTER.replace('never', 'ever');
    expect(await reread()).toBe(false);
    finish({ status: 'changed' });
    await pressed;
    expect(told()).toMatchObject({ status: 'failed', reason: 'unavailable' });
  });

  it.each([
    ['the card is cancelled', async (s: Awaited<ReturnType<typeof sampling>>) => { await s.press(T.cancel); }],
    ['the tab closes', async (s: Awaited<ReturnType<typeof sampling>>) => { s.h.handler.dispose(); }]
  ])('is stopped on its way when %s', async (_when, change) => {
    const s = await sampling();
    await s.look();
    expect(s.run).toHaveBeenCalledTimes(1);
    await change(s);
    expect(s.run.mock.calls[0][1].aborted).toBe(true);
    s.finish({ status: 'stopped' });
    await s.pressed;
  });
});

it('ends a run with its tab, and says nothing after', async () => {
  const { h, run, press, price, answers, finish } = await setup();
  const running = press(T.run, await price());
  await settle();
  h.handler.dispose();
  expect(run.mock.calls[0][1].aborted).toBe(true);
  const told = answers().length;
  finish({ status: 'ready', audio: stored });
  await running;
  expect(answers()).toHaveLength(told);
});

it('drops what the persona may not ask for, and never says whether audio was made', async () => {
  const { turn } = await setup({ reply: '<prose-minion-read-aloud><excerpt/><voice>george</voice></prose-minion-read-aloud>' });
  expect(turn().readAloudRequest).toBeUndefined();
  expect(turn().trailerOutcomes?.readAloud).toEqual({ cards: 0, dropped: [{ reason: 'malformed', count: 1 }] });
  const { h, route } = await withAudio();
  h.service.continueConversation.mockResolvedValueOnce(analysisResult('Good.') as never);
  await route(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'I heard it.' });
  await settle();
  const sent = JSON.stringify(h.service.continueConversation.mock.calls);
  expect(sent).toContain('read aloud requests — shown as a card');
  expect(sent).not.toMatch(/george|18 seconds|Eleven v4/);
});
