import type { ReadAloudOutcome, ReadAloudPlan } from '@/application/services/readAloud/ReadAloudService';
import { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
import { ReadAloudRoute, type ReadAloudPort } from '@/application/handlers/domain/ReadAloudRoute';
import { readAloudCost } from '@/application/services/readAloud/readAloudPricing';
import { createFakeGlobalState, createFakeSettings } from '../../../mocks/platform';
import { MessageRouter } from '@/application/handlers/MessageRouter';
import type { CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import type { StoredAudio } from '@/infrastructure/storage/ReadAloudAudioStore';
import { READ_ALOUD_START } from '@shared/constants/readAloud';
import { MessageType, type ExtensionToWebviewMessage, type WebviewToExtensionMessage } from '@messages';

const audio: StoredAudio = { id: '0f0e0d0c-0000-4000-8000-000000000000', format: 'mp3', createdAt: 1, textSha256: 'a', model: 'm', modelName: 'Eleven v4 Turbo',
  voice: 'george', words: 58, seconds: 18, expectedSeconds: 18 };
const plan = { planKey: 'plan-1', voice: 'george', request: { passage: 'Alice sat.', ...READ_ALOUD_START }, text: 'Alice sat.', words: 2, seconds: 1, characters: 10, calls: 1, usd: 0.01,
  route: { only: ['elevenlabs'], zeroRetention: true }, model: { name: 'Eleven v4 Turbo', unit: 'character' } } as unknown as ReadAloudPlan;

function setup(settings: Record<string, unknown> = {}) {
  let finish!: (outcome: ReadAloudOutcome) => void;
  const service = {
    plan: jest.fn(async () => ({ status: 'ready' as const, plan })),
    run: jest.fn((_plan: ReadAloudPlan, _signal: AbortSignal, _onPhase?: (phase: 'stresses' | 'audio') => void) => new Promise<ReadAloudOutcome>(done => { finish = done; })),
    find: jest.fn(async (): Promise<StoredAudio | undefined> => undefined),
    has: jest.fn(async (): Promise<boolean> => true),
    delete: jest.fn(async () => {}),
    models: jest.fn(async () => []), samples: jest.fn(async () => []), measure: jest.fn(() => ({ text: 'Alice sat.', words: 2, seconds: 1 }))
  } satisfies ReadAloudPort;
  const record = { text: 'Alice sat.', textIdentity: 'text-1', sentences: [{ id: 'F1:S1' }], source: { label: 'alice-ch3.md · lines 12–18 · 58 words selected' } } as unknown as CadenceSnapshotRecord;
  const sent: ExtensionToWebviewMessage[] = [];
  const unsubscribe = jest.fn();
  const reports = { newestOn: jest.fn(async (..._asked: unknown[]): Promise<string | undefined> => undefined), onChanged: jest.fn((_listener: () => void) => unsubscribe), unsubscribe };
  const router = new MessageRouter();
  let idle = true;
  const route = new ReadAloudRoute(service,
    new ReadAloudChoices(createFakeSettings(settings), createFakeGlobalState()),
    { lookup: id => id === 'snap' ? record : undefined, reportSource: () => ({ uri: 'file:///alice-ch3.md' }) as never }, reports,
    { audioUrl: name => `webview://${name}`, remote: false }, async message => { sent.push(message); }, () => idle);
  route.registerRoutes(router);
  route.setSnapshot('snap');
  const send = (type: MessageType, payload: object) => router.route({ type, payload, source: 'webview.metrics.cadence', timestamp: 1 } as WebviewToExtensionMessage);
  const price = () => send(MessageType.READ_ALOUD_PLAN, { requestId: 'p1', snapshotId: 'snap' });
  const press = (over: object = {}) => send(MessageType.READ_ALOUD_RUN, { requestId: 'r1', snapshotId: 'snap', planKey: 'plan-1', runId: 'run-1', ...over });
  return { values: settings, service, reports, route, sent, send, price, press, finish: (outcome: ReadAloudOutcome) => finish(outcome), busy: () => { idle = false; } };
}
const last = (sent: ExtensionToWebviewMessage[]) => sent.at(-1)?.payload;

it('prices the frozen passage on the starting voice, and says so without its text', async () => {
  const { service, sent, price } = setup();
  await price();
  expect(service.plan).toHaveBeenCalledWith({ passage: 'Alice sat.', model: 'elevenlabs/eleven-v4-turbo', voice: 'george', direction: { thoughts: true } });
  expect(sent).toHaveLength(1);
  expect(last(sent)).toEqual({ requestId: 'p1', snapshotId: 'snap', status: 'ready', planKey: 'plan-1', modelName: 'Eleven v4 Turbo', voice: 'george',
    seconds: 1, characters: 10, calls: 1, byLength: false, usd: 0.01, remote: false,
    choice: { modelId: 'elevenlabs/eleven-v4-turbo', modelName: 'elevenlabs/eleven-v4-turbo', voice: 'george' } });
  expect(service.run).not.toHaveBeenCalled();
});

it('says when no route keeps nothing', async () => {
  const { service, sent, price } = setup();
  service.plan.mockResolvedValue({ status: 'ready', plan: { ...plan, route: { ...plan.route, zeroRetention: false } } });
  await price();
  expect(last(sent)).toMatchObject({ mayKeepText: true });
});

it('finds a reading of the same passage before pricing another', async () => {
  const { service, sent, price } = setup();
  service.find.mockResolvedValue({ ...audio, seconds: 9 });
  await price();
  expect(sent.map(({ type }) => type)).toEqual([MessageType.READ_ALOUD_FOUND, MessageType.READ_ALOUD_ESTIMATE]);
  expect(sent[0].payload).toMatchObject({ audio: { audioId: audio.id, url: `webview://${audio.id}.mp3`, textIdentity: 'text-1', expectedSeconds: 18 } });
});

const eleven = [{ id: 'elevenlabs/eleven-v4-turbo', name: 'Eleven v4 Turbo', voices: ['george'], instructions: false }] as never;
const REPORT = '### 1. Quick Diagnostic\n\nS1 lands softly.\n\n### 8. Revision Priorities\n\nCut S1.';

it('hands over what the settings ask for, and says which call is out', async () => {
  const { service, sent, price, press, finish } = setup({ 'proseMinion.readAloud.rhythm': 'measured' });
  service.models.mockResolvedValue(eleven);
  await price();
  expect(service.plan).toHaveBeenCalledWith(expect.objectContaining({ direction: { thoughts: true, measure: [{ id: 'F1:S1' }] } }));
  expect(last(sent)).toMatchObject({ choice: { direction: { thoughts: true, rhythm: 'measured', report: false } } });
  const run = press();
  service.run.mock.calls[0][2]!('stresses');
  expect(sent.at(-1)).toMatchObject({ type: MessageType.READ_ALOUD_PROGRESS, payload: { runId: 'run-1', phase: 'stresses' } });
  finish({ status: 'ready', audio: { ...audio, rhythm: 'pauses' } });
  await run;
  expect(last(sent)).toMatchObject({ audio: { rhythm: 'pauses' } });
});

it('uses a saved report of exactly this text, and reads by the measure alone without one', async () => {
  const { service, reports, sent, price } = setup({ 'proseMinion.readAloud.rhythm': 'measured-and-report' });
  service.models.mockResolvedValue(eleven);
  await price();
  expect(service.plan).toHaveBeenLastCalledWith(expect.objectContaining({ direction: { thoughts: true, measure: [{ id: 'F1:S1' }] } }));
  expect(last(sent)).toMatchObject({ choice: { direction: { rhythm: 'measured', report: false } } });
  reports.newestOn.mockResolvedValue(REPORT);
  await price();
  expect(reports.newestOn).toHaveBeenLastCalledWith('file:///alice-ch3.md', 'scansion', 'Alice sat.');
  expect(service.plan).toHaveBeenLastCalledWith(expect.objectContaining({ direction: expect.objectContaining({ report: '### 1. Quick Diagnostic\n\nS1 lands softly.' }) }));
  expect(last(sent)).toMatchObject({ choice: { direction: { rhythm: 'measured-and-report', report: true } } });
});

it.each([
  ['the rhythm is turned off', (kit: ReturnType<typeof setup>) => { void kit.send(MessageType.READ_ALOUD_CHOOSE, { requestId: 'c', kind: 'rhythm', rhythm: 'off' }); }],
  ['a report is deleted', (kit: ReturnType<typeof setup>) => { kit.reports.onChanged.mock.calls[0][0](); }],
  ['Settings changes it', (kit: ReturnType<typeof setup>) => { kit.values['proseMinion.readAloud.rhythm'] = 'off'; kit.route.settingsChanged(); }]
])('buys nothing on the old price once %s', async (_name, change) => {
  const kit = setup({ 'proseMinion.readAloud.rhythm': 'measured' });
  await kit.price();
  change(kit);
  await kit.press();
  expect(kit.sent.filter(({ type }) => type === MessageType.READ_ALOUD_RESULT).at(-1)?.payload).toMatchObject({ status: 'priceChanged' });
  expect(kit.service.run).not.toHaveBeenCalled();
});

it('drops a price that was being worked out when the choice changed', async () => {
  const kit = setup();
  const pricing = kit.price();
  kit.reports.onChanged.mock.calls[0][0]();
  await pricing;
  expect(kit.sent.some(({ type }) => type === MessageType.READ_ALOUD_ESTIMATE)).toBe(false);
  await kit.press();
  expect(kit.service.run).not.toHaveBeenCalled();
});

it('sends no report that is gone by the press', async () => {
  const kit = setup({ 'proseMinion.readAloud.rhythm': 'measured-and-report' });
  kit.reports.newestOn.mockResolvedValueOnce(REPORT).mockResolvedValue(undefined);
  kit.service.plan.mockResolvedValue({ status: 'ready', plan: { ...plan, direction: { withReport: true } } as never });
  await kit.price();
  await kit.press();
  expect(last(kit.sent)).toMatchObject({ status: 'priceChanged' });
  expect(kit.service.run).not.toHaveBeenCalled();
  expect(kit.route.running).toBe(false);
});

it('prices again when a report is saved, and hears no more after it closes', () => {
  const { route, reports, sent } = setup();
  const [heard] = reports.onChanged.mock.calls[0];
  heard();
  expect(last(sent)).toEqual({ requestId: null, kind: 'rhythm', saved: true });
  route.dispose();
  expect(reports.unsubscribe).toHaveBeenCalledTimes(1);
});

it('prices again when Settings changes the direction, once', () => {
  const values: Record<string, unknown> = {};
  const { route, sent } = setup(values);
  values['proseMinion.readAloud.rhythm'] = 'measured';
  route.settingsChanged();
  route.settingsChanged();
  values['proseMinion.readAloud.thoughts'] = false;
  route.settingsChanged();
  expect(sent).toHaveLength(2);
});

it('buys one call with one press', async () => {
  const { service, route, sent, price, press, finish } = setup();
  await press();
  expect(last(sent)).toMatchObject({ status: 'priceChanged' });
  await price();
  const run = press();
  void press({ runId: 'run-2', requestId: 'r2' });
  expect(route.running).toBe(true);
  expect(service.run).toHaveBeenCalledTimes(1);
  finish({ status: 'ready', audio });
  await run;
  expect(route.running).toBe(false);
  expect(last(sent)).toMatchObject({ runId: 'run-1', status: 'ready', audio: { audioId: audio.id, sourceLabel: 'alice-ch3.md · lines 12–18 · 58 words selected' } });
  await press({ runId: 'run-3' });
  expect(last(sent)).toMatchObject({ runId: 'run-3', status: 'priceChanged' });
  expect(service.run).toHaveBeenCalledTimes(1);
});

it.each([[{ planKey: 'old' }], [{ snapshotId: 'other' }]])('refuses a press naming %p', async over => {
  const { service, sent, price, press } = setup();
  await price();
  await press(over);
  expect(last(sent)).toMatchObject({ status: 'priceChanged' });
  expect(service.run).not.toHaveBeenCalled();
});

it('refuses a press while the other paid call is out', async () => {
  const { service, price, press, busy } = setup();
  await price();
  busy();
  await press();
  expect(service.run).not.toHaveBeenCalled();
});

it('sends the late cost after the audio, and after a stop', async () => {
  const { sent, price, press, finish } = setup();
  await price();
  const run = press();
  finish({ status: 'ready', audio, cost: Promise.resolve({ calls: 1, openRouter: { usd: 0.0129, unknownCalls: 0 } }) });
  await run;
  await Promise.resolve();
  expect(sent.at(-2)?.payload).toMatchObject({ status: 'ready', audio: { cost: { status: 'awaited' } } });
  expect(last(sent)).toEqual({ runId: 'run-1', cost: { status: 'known', text: 'cost $0.0129' } });
});

it.each([
  [undefined, { status: 'unreported' }],
  [{ calls: 1, openRouter: { usd: 0, unknownCalls: 0 }, byok: { keys: [{ provider: 'ElevenLabs', reportedUsd: 0.0237, reportedCalls: 1, unpriced: [], unknownCalls: 0 }] } },
    { status: 'known', text: 'cost $0.0237, billed to your ElevenLabs key' }],
  // On the writer's own key a missing figure is unavailable, never $0.00.
  [{ calls: 1, openRouter: { usd: 0, unknownCalls: 0 }, byok: { keys: [{ provider: 'ElevenLabs', reportedUsd: 0, reportedCalls: 0, unpriced: [], unknownCalls: 1 }] } },
    { status: 'known', text: 'cost unavailable, billed to your ElevenLabs key' }]
])('says who was billed: %#', (charges, cost) => {
  expect(readAloudCost(charges)).toEqual(cost);
});

it('answers Stop when the call ends, so sound that had already arrived is still kept', async () => {
  const { service, sent, send, price, press, finish } = setup();
  await price();
  const run = press();
  await send(MessageType.READ_ALOUD_STOP, { requestId: 's', snapshotId: 'snap', runId: 'run-1' });
  expect(service.run.mock.calls[0][1].aborted).toBe(true);
  expect(sent).toHaveLength(1);
  finish({ status: 'stopped' });
  await run;
  expect(last(sent)).toMatchObject({ status: 'stopped' });
});

it('lets a paid call finish when its view closes, and says nothing to it', async () => {
  const { service, route, sent, price, press, finish } = setup();
  await price();
  const run = press();
  route.dispose();
  expect(service.run.mock.calls[0][1].aborted).toBe(false);
  finish({ status: 'ready', audio });
  await run;
  expect(sent).toHaveLength(1);
});

it('checks and deletes a kept file by its id', async () => {
  const { service, sent, send } = setup();
  const ask = (action: string) => send(MessageType.READ_ALOUD_AUDIO_REQUEST, { requestId: action, audioId: audio.id, action });
  await ask('check');
  expect(last(sent)).toEqual({ requestId: 'check', audioId: audio.id, state: 'present' });
  service.has.mockResolvedValue(false);
  await ask('check');
  expect(last(sent)).toMatchObject({ state: 'missing' });
  await ask('delete');
  expect(last(sent)).toMatchObject({ state: 'deleted' });
  service.delete.mockRejectedValue(new Error('locked'));
  await ask('delete');
  expect(last(sent)).toMatchObject({ state: 'notDeleted' });
  const count = sent.length;
  await ask('play');
  expect(sent).toHaveLength(count);
});

it('asks for a new price when an abandoned measure gives the last one back', () => {
  const { route, sent } = setup();
  route.setSnapshot(undefined);
  expect(sent).toEqual([]);
  route.restoreSnapshot('snap');
  expect(sent.map(({ type }) => type)).toEqual([MessageType.READ_ALOUD_CHOSEN]);
  route.restoreSnapshot(undefined);
  expect(sent).toHaveLength(1);
});
