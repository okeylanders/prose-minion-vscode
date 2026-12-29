import { MessageRouter } from '@/application/handlers/MessageRouter';
import { ReadAloudVoiceRoute, sampleSentence, speechRateWords } from '@/application/handlers/domain/ReadAloudVoiceRoute';
import { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
import { ReadAloudService } from '@/application/services/readAloud/ReadAloudService';
import type { CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import { OpenRouterSpeechClient } from '@/infrastructure/api/speech/OpenRouterSpeechClient';
import { SpeechCatalog } from '@/infrastructure/api/speech/SpeechCatalog';
import { ReadAloudAudioStore } from '@/infrastructure/storage/ReadAloudAudioStore';
import { MessageType, type ReadAloudExtensionToWebviewMessage, type WebviewToExtensionMessage } from '@messages';
import { createFakeGlobalState, createFakeSettings } from '../../../mocks/platform';
import { json, listsOnly, memoryFolder, mp3, speechLists } from '../../../mocks/speech';

const START = 'elevenlabs/eleven-v4-turbo';
const text = 'Alice was beginning to get very tired. She had nothing to do.';

function setup() {
  let down = false;
  const lists = JSON.parse(JSON.stringify(speechLists)) as typeof speechLists;
  const speak = jest.fn(async (_init: RequestInit) => new Response(mp3(100)));
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => String(input).endsWith('/audio/speech') ? speak(init!)
    : (!down && listsOnly(String(input), lists)) || new Response(null, { status: 404 }));
  const lines: string[] = [];
  const log = { appendLine: (line: string) => { lines.push(line); }, show: jest.fn(), clear: jest.fn() };
  let key = 'key';
  const keys = { getApiKey: async () => key, onDidChange: () => ({ dispose: () => {} }) };
  const service = new ReadAloudService({ helper: { run: jest.fn(), estimate: jest.fn() }, catalog: new SpeechCatalog(log), client: new OpenRouterSpeechClient(), keys,
    store: new ReadAloudAudioStore(memoryFolder().folder, log), log, charged: jest.fn() }, async () => {});
  const settings = createFakeSettings();
  let model: string | undefined;
  const update = jest.fn(async (_section: string, _key: string, value: unknown) => { model = value as string; });
  const choices = new ReadAloudChoices({ get: (() => model) as typeof settings.get, update }, createFakeGlobalState());
  const record = { text, sentences: text.match(/[^.]+\./g)!.map(sentence => ({ text: sentence.trim(), words: [1] })) } as unknown as CadenceSnapshotRecord;
  const sent: ReadAloudExtensionToWebviewMessage[] = [];
  let idle = true;
  const onChoosing = jest.fn();
  const route = new ReadAloudVoiceRoute(service, choices, { lookup: id => id === 'snap' ? record : undefined }, name => `webview://${name}`,
    message => { sent.push(message); }, () => idle, onChoosing);
  const router = new MessageRouter();
  route.registerRoutes(router);
  const send = async (type: MessageType, payload: object) => {
    await router.route({ type, payload: { requestId: 'r', snapshotId: 'snap', ...payload }, source: 'webview.metrics.cadence', timestamp: 1 } as WebviewToExtensionMessage);
    return sent.at(-1)?.payload as unknown as Record<string, unknown>;
  };
  let offerId = 'none';
  const list = async () => { const answer = await send(MessageType.READ_ALOUD_VOICES_REQUEST, {}); offerId = answer.offerId as string; return answer; };
  const sample = (over: object = {}) => send(MessageType.READ_ALOUD_SAMPLE, { offerId, modelId: START, voice: 'adam', ...over });
  return { list, onChoosing, setKey: (next: string) => { key = next; }, route, choices, update, speak, sent, send, sample, lists, lines, down: () => { down = true; }, busy: () => { idle = false; } };
}
afterEach(() => { jest.restoreAllMocks(); });

it('lists every voice model with this passage’s price, and only rates before a measure', async () => {
  const { send, speak } = setup();
  const priced = await send(MessageType.READ_ALOUD_MODELS_REQUEST, {});
  expect(priced).toMatchObject({ status: 'ready', selected: START, selectedName: 'Eleven v4 Turbo', passage: { words: 12, characters: text.length } });
  const models = priced.models as Array<Record<string, unknown>>;
  expect(models).toHaveLength(41);
  expect(models.find(({ id }) => id === START)).toMatchObject({ name: 'ElevenLabs: Eleven v4 Turbo', retention: 'none', fits: true, usd: expect.any(Number) });
  const plain = await send(MessageType.READ_ALOUD_MODELS_REQUEST, { snapshotId: undefined });
  expect((plain.models as Array<Record<string, unknown>>).every(({ usd, fits }) => usd === undefined && fits)).toBe(true);
  expect(speak).not.toHaveBeenCalled();
});

it('names the chosen model by its id when the list can’t be read', async () => {
  const { send, down } = setup();
  down();
  expect(await send(MessageType.READ_ALOUD_MODELS_REQUEST, {})).toEqual({ requestId: 'r', status: 'unavailable', selected: START, selectedName: START });
});

it('prices one sample, makes it with one call, then finds it without another', async () => {
  const { list, send, sample, speak } = setup();
  expect(await list()).toMatchObject({ status: 'ready', selected: 'george', samples: [], sampleUsd: expect.any(Number) });
  expect(speak).not.toHaveBeenCalled();
  expect(await sample()).toMatchObject({ status: 'ready', sample: { voice: 'adam', url: expect.stringMatching(/^webview:/) } });
  expect(JSON.parse(speak.mock.calls[0][0].body as string)).toMatchObject({ input: 'Alice was beginning to get very tired.', voice: 'adam' });
  await sample();
  expect(speak).toHaveBeenCalledTimes(1);
  expect(await list()).toMatchObject({ samples: [{ voice: 'adam' }] });
});

it('makes no sample that wasn’t priced, for another model or while a paid call is out', async () => {
  const { list, send, sample, speak, busy } = setup();
  expect(await sample()).toMatchObject({ status: 'failed', reason: 'unavailable' });
  await list();
  expect(await sample({ modelId: 'x/other' })).toMatchObject({ status: 'failed', reason: 'unavailable' });
  expect(await sample({ voice: 'nobody' })).toMatchObject({ status: 'failed', reason: 'unavailable' });
  busy();
  expect(await sample()).toMatchObject({ status: 'failed', reason: 'unavailable' });
  expect(speak).not.toHaveBeenCalled();
});

it('buys one sample from two quick presses', async () => {
  const { list, send, sample, speak } = setup();
  await list();
  await Promise.all([sample({ requestId: 'a' }), sample({ requestId: 'b', voice: 'bella' })]);
  expect(speak).toHaveBeenCalledTimes(1);
});

it('says why a sample failed and doesn’t try again', async () => {
  const { list, send, sample, speak } = setup();
  await list();
  speak.mockResolvedValue(json({ error: { message: 'credit' } }, { status: 402 }));
  expect(await sample()).toMatchObject({ status: 'failed', reason: 'credit' });
  expect(speak).toHaveBeenCalledTimes(1);
});

it('keeps only a listed model or voice, and says when a choice couldn’t be saved', async () => {
  const { send, choices, update } = setup();
  const choose = (payload: object) => send(MessageType.READ_ALOUD_CHOOSE, { modelId: START, ...payload });
  expect(await choose({ kind: 'model', modelId: 'x/made-up' })).toEqual({ requestId: 'r', kind: 'model', saved: false });
  expect(await choose({ kind: 'voice', voice: 'nobody' })).toMatchObject({ saved: false });
  expect(await choose({ kind: 'voice', voice: 'adam' })).toMatchObject({ saved: true });
  expect(await choose({ kind: 'favourite', voice: 'bella', on: true })).toMatchObject({ saved: true });
  expect(choices.voices(START)).toEqual({ last: 'adam', favourites: ['bella'], recent: ['adam'] });
  update.mockRejectedValueOnce(new Error('read-only'));
  expect(await choose({ kind: 'model' })).toMatchObject({ saved: false });
});

it('puts no text or voice in the log', async () => {
  const { list, sample, lines } = setup();
  await list();
  await sample();
  expect(lines.join('\n')).not.toMatch(/Alice|adam/);
});

it('reads the first sentence that is said, cut at a word when it runs long', () => {
  const of = (passage: string) => sampleSentence({ text: passage });
  expect(of('***\n\nTea. More.')).toBe('Tea.');
  const long = of(`${'rabbit '.repeat(60)}ran.`);
  expect(long.length).toBeLessThanOrEqual(200);
  expect(long.endsWith('rabbit')).toBe(true);
  expect(of(`---\ntitle: Dr. Alice\nnotes: ${'tea and '.repeat(40)}\n---\n\nAlice sat *very* still. She ran.`)).toBe('Alice sat very still.');
});

it('says a rate in plain words', () => {
  expect(speechRateWords({ unit: 'character', rates: { prompt: 0.00004, completion: 0 } }, true)).toBe('$40 per million characters.');
  expect(speechRateWords({ unit: 'token', rates: { prompt: 0.0000005, completion: 0.00001 } }, false)).toBe('No price is listed for this model.');
});

it('makes no sample on another account at the same price until it is shown again', async () => {
  const { list, sample, speak, setKey } = setup();
  const { offerId } = await list();
  setKey('key-two');
  const answer = await sample();
  expect(answer).toMatchObject({ status: 'priceChanged', newOfferId: expect.any(String) });
  expect(answer.newOfferId).not.toBe(offerId);
  expect(speak).not.toHaveBeenCalled();
  expect(await sample({ offerId: answer.newOfferId })).toMatchObject({ status: 'ready' });
});

it('makes no sample by another provider at the same price until it is shown again', async () => {
  const { send, list, sample, speak, lists } = setup();
  const kokoro = 'hexgrad/kokoro-82m';
  (lists.zdr as { data: object[] }).data = ['deepinfra/us', 'together'].map(tag => ({ model_id: kokoro, tag, safety_retention: false }));
  const [first, second] = lists.endpoints[kokoro].data.endpoints;
  second.pricing = first.pricing;
  second.status = -1;
  await send(MessageType.READ_ALOUD_CHOOSE, { kind: 'model', modelId: kokoro });
  const { sampleUsd, voices } = await list() as { sampleUsd: number; voices: string[] };
  [first.status, second.status] = [-1, 0];
  const answer = await sample({ modelId: kokoro, voice: voices[1] });
  expect(answer).toMatchObject({ status: 'priceChanged', sampleUsd });
  expect(speak).not.toHaveBeenCalled();
  expect(await sample({ modelId: kokoro, voice: voices[1], offerId: answer.newOfferId })).toMatchObject({ status: 'ready' });
  expect(JSON.parse(speak.mock.calls[0][0].body as string).provider).toEqual({ only: ['together'], zdr: true });
});

it('refuses a press on an older list’s price, whichever list answered last', async () => {
  const { send, sent, sample, speak } = setup();
  await Promise.all(['one', 'two'].map(requestId => send(MessageType.READ_ALOUD_VOICES_REQUEST, { requestId })));
  const [first, second] = sent.map(({ payload }) => payload as { offerId: string });
  expect(first.offerId).not.toBe(second.offerId);
  expect(await sample({ offerId: first.offerId })).toMatchObject({ status: 'priceChanged', newOfferId: second.offerId });
  expect(speak).not.toHaveBeenCalled();
  expect(await sample({ offerId: second.offerId })).toMatchObject({ status: 'ready' });
});

it('withdraws the older price before a choice is saved', () => {
  const { send, onChoosing, update } = setup();
  update.mockImplementation(() => new Promise(() => {}));
  void send(MessageType.READ_ALOUD_CHOOSE, { kind: 'rhythm', rhythm: 'off' });
  expect(onChoosing).toHaveBeenCalledTimes(1);
  void send(MessageType.READ_ALOUD_CHOOSE, { kind: 'favourite', modelId: START, voice: 'adam', on: true });
  expect(onChoosing).toHaveBeenCalledTimes(1);
});

it('hears a voice chosen in another view, answers its own choice once, and nothing once closed', async () => {
  const { choices, route, sent, send, onChoosing } = setup();
  await choices.chooseVoice(START, 'adam');
  expect(sent.map(({ payload }) => payload)).toEqual([{ requestId: null, kind: 'model', saved: true }]);
  expect(onChoosing).toHaveBeenCalledTimes(1);
  await choices.chooseVoice(START, 'adam');
  expect(sent).toHaveLength(1);
  await send(MessageType.READ_ALOUD_CHOOSE, { kind: 'voice', modelId: START, voice: 'george' });
  expect(sent).toHaveLength(2);
  route.dispose();
  await choices.chooseVoice(START, 'adam');
  expect(sent).toHaveLength(2);
});
