import { ReadAloudService, mayHaveEndedEarly } from '@/application/services/readAloud/ReadAloudService';
import { OpenRouterSpeechClient } from '@/infrastructure/api/speech/OpenRouterSpeechClient';
import { SpeechCatalog } from '@/infrastructure/api/speech/SpeechCatalog';
import { ReadAloudAudioStore } from '@/infrastructure/storage/ReadAloudAudioStore';
import { READ_ALOUD_START } from '@shared/constants/readAloud';
import { json, listsOnly, memoryFolder, mp3, speechLists } from '../../../mocks/speech';

const passage = 'Alice was beginning to get _very_ tired of sitting by her sister on the bank.';
const SPEECH = 'https://openrouter.ai/api/v1/audio/speech';
const live = () => new AbortController().signal;

function setup() {
  const lists = JSON.parse(JSON.stringify(speechLists)) as typeof speechLists;
  const speak = jest.fn(async (_init: RequestInit): Promise<Response> => new Response(mp3(200), { headers: { 'X-Generation-Id': 'gen-1' } }));
  const cost = jest.fn(async (): Promise<Response> => new Response(null, { status: 404 }));
  const charged = jest.fn();
  const fetched = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) =>
    String(input).includes('/generation?id=gen-1') ? cost() : String(input) === SPEECH ? speak(init!) : listsOnly(String(input), lists) ?? new Response(null, { status: 404 }));
  let key: string | undefined = 'key-one';
  let changed = () => {};
  const keys = { getApiKey: async () => key, onDidChange: (listener: () => void) => { changed = listener; return { dispose: () => { changed = () => {}; } }; } };
  const lines: string[] = [];
  const log = { appendLine: (line: string) => { lines.push(line); }, show: jest.fn(), clear: jest.fn() };
  const { folder, files } = memoryFolder();
  const service = new ReadAloudService({ catalog: new SpeechCatalog(log), client: new OpenRouterSpeechClient(), keys,
    store: new ReadAloudAudioStore(folder, log), log, charged }, async () => {});
  const request = { passage, ...READ_ALOUD_START };
  const priced = async (over: Partial<typeof request> = {}) => {
    const estimate = await service.plan({ ...request, ...over });
    if (estimate.status !== 'ready') { throw new Error(estimate.refusal.reason); }
    return estimate.plan;
  };
  return { cost, charged, service, speak, fetched, lists, files, folder, lines, request, priced, setKey: (next?: string) => { key = next; changed(); }, setKeyUnannounced: (next: string) => { key = next; } };
}
afterEach(() => { jest.restoreAllMocks(); });

it('prices exactly the text it will send, and sends nothing for it', async () => {
  const { priced, speak } = setup();
  const plan = await priced();
  expect(plan.text).toBe(passage.replace(/_/g, ''));
  expect(plan.usd).toBeCloseTo(plan.text.length * 0.00004, 10);
  expect(plan).toMatchObject({ words: 15, seconds: expect.closeTo(15 / 190 * 60, 6), route: { only: ['elevenlabs'], zeroRetention: true } });
  expect(speak).not.toHaveBeenCalled();
});

it('makes one call on a press, keeps the sound, and finds it again for the same words', async () => {
  const { service, speak, priced, files, lines } = setup();
  const plan = await priced();
  const outcome = await service.run(plan, live());
  expect(speak).toHaveBeenCalledTimes(1);
  expect(JSON.parse(speak.mock.calls[0][0].body as string)).toMatchObject({ model: plan.model.id, voice: 'george', input: plan.text });
  if (outcome.status !== 'ready') { throw new Error(outcome.status); }
  expect(outcome.audio).toMatchObject({ voice: 'george', modelName: 'Eleven v4 Turbo', words: 15, seconds: expect.closeTo(200 * 1152 / 44_100, 6) });
  expect(await service.find(passage)).toEqual(outcome.audio);
  expect(await service.find(passage.replace('tired', 'cross'))).toBeUndefined();
  // Neither the kept record nor a log line holds the words.
  const kept = [...files.values()].map(({ bytes }) => new TextDecoder().decode(bytes)).join('') + lines.join('\n');
  expect(kept).not.toMatch(/Alice|sister/);
  expect(lines.join('\n')).not.toContain(outcome.audio.id);
});

it('sends nothing on an old price, whether the provider’s or the text’s', async () => {
  const { service, speak, lists, priced } = setup();
  const plan = await priced();
  lists.endpoints['elevenlabs/eleven-v4-turbo'].data.endpoints[0].pricing.prompt = '0.00008';
  expect(await service.run(plan, live())).toEqual({ status: 'priceChanged' });
  expect(speak).not.toHaveBeenCalled();
});

it.each([
  ['noKey', { }, (kit: ReturnType<typeof setup>) => kit.setKey(undefined)],
  ['noList', { }, (kit: ReturnType<typeof setup>) => kit.fetched.mockResolvedValue(new Response(null, { status: 500 }))],
  ['modelGone', { model: 'gone/model' }, undefined],
  ['voiceGone', { voice: 'nobody' }, undefined],
  ['nothingToRead', { passage: '```\ncode\n```' }, undefined],
  ['tooLong', { passage: 'tea '.repeat(1501) }, undefined]
])('refuses with %s and sends nothing', async (reason, over, before) => {
  const kit = setup();
  before?.(kit);
  expect(await kit.service.plan({ ...kit.request, ...over })).toMatchObject({ status: 'refused', refusal: { reason } });
  expect(kit.speak).not.toHaveBeenCalled();
});

it('says a route’s own limit when it is the lower one', async () => {
  const { service, request } = setup();
  const long = 'extraordinary '.repeat(800);
  expect(await service.plan({ ...request, model: 'hexgrad/kokoro-82m', voice: 'af_alloy', passage: long }))
    .toEqual({ status: 'refused', refusal: { reason: 'modelLimit', characters: long.trimEnd().length, limit: 10_000 } });
});

it('stops the one call when the key changes under it', async () => {
  const kit = setup();
  const plan = await kit.priced();
  kit.speak.mockImplementation(init => new Promise((_done, fail) => {
    init.signal!.addEventListener('abort', () => fail(new DOMException('x', 'AbortError')));
    setTimeout(() => kit.setKey('key-two'), 1);
  }));
  expect(await kit.service.run(plan, live())).toEqual({ status: 'failed', reason: 'keyChanged' });
  expect(kit.speak).toHaveBeenCalledTimes(1);
});

it('sends nothing when Stop came first, and keeps nothing when it came during', async () => {
  const { service, speak, priced, files } = setup();
  const first = new AbortController();
  first.abort();
  expect(await service.run(await priced(), first.signal)).toEqual({ status: 'stopped' });
  expect(speak).not.toHaveBeenCalled();
  const during = new AbortController();
  speak.mockImplementation(init => new Promise((_done, fail) => {
    init.signal!.addEventListener('abort', () => fail(new DOMException('x', 'AbortError')));
    during.abort();
  }));
  expect(await service.run(await priced(), during.signal)).toEqual({ status: 'stopped' });
  expect(files.size).toBe(0);
});

it('puts the real charge in place of the unknown one, once, for audio it kept', async () => {
  const { service, cost, charged, priced } = setup();
  cost.mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValue(json({ data: { total_cost: 0.0237, is_byok: false } }));
  const outcome = await service.run(await priced(), live());
  // The player never waits: the sound is back before anyone asks what it cost.
  expect(outcome.status).toBe('ready');
  expect(await outcome.cost).toEqual({ calls: 1, openRouter: { usd: 0.0237, unknownCalls: 0 } });
  expect(cost).toHaveBeenCalledTimes(2);
  expect(charged).toHaveBeenCalledTimes(1);
  expect((await service.find(passage))?.charges).toEqual({ calls: 1, openRouter: { usd: 0.0237, unknownCalls: 0 } });
});

it('asks about a stopped call too, and gives up after four looks without calling it free', async () => {
  const { service, speak, cost, charged, priced } = setup();
  const stop = new AbortController();
  speak.mockImplementation(async init => {
    setTimeout(() => stop.abort(), 1);
    return new Response(new ReadableStream({ start: c => { init.signal!.addEventListener('abort', () => c.error(new DOMException('x', 'AbortError'))); } }),
      { headers: { 'X-Generation-Id': 'gen-1' } });
  });
  const outcome = await service.run(await priced(), stop.signal);
  expect(outcome.status).toBe('stopped');
  expect(await outcome.cost).toBeUndefined();
  expect(cost).toHaveBeenCalledTimes(4);
  expect(charged).not.toHaveBeenCalled();
});

it('says when the sound came back but couldn’t be kept', async () => {
  const { service, folder, priced } = setup();
  folder.write.mockRejectedValue(new Error('disk full'));
  expect(await service.run(await priced(), live())).toMatchObject({ status: 'failed', reason: 'notSaved' });
});

it('calls audio under six tenths of the expected length possibly cut short', () => {
  expect(mayHaveEndedEarly({ seconds: 59, expectedSeconds: 100 })).toBe(true);
  expect(mayHaveEndedEarly({ seconds: 60, expectedSeconds: 100 })).toBe(false);
});

describe('a key changed after the press', () => {
  const held = (kit: ReturnType<typeof setup>) => {
    let release!: () => void;
    const gate = new Promise<void>(done => { release = done; });
    const answer = kit.fetched.getMockImplementation()!;
    kit.fetched.mockImplementation(async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).endsWith('/endpoints')) { await gate; }
      return answer(input, init);
    });
    return release;
  };
  it.each([['another', ['key-two']], ['another and back', ['key-two', 'key-one']], ['none', [undefined]]])('sends nothing: to %s while the price is read again', async (_name, keys) => {
    const kit = setup();
    const plan = await kit.priced();
    const release = held(kit);
    const run = kit.service.run(plan, live());
    for (const key of keys) { kit.setKey(key); }
    release();
    expect(await run).toEqual({ status: 'priceChanged' });
    expect(kit.speak).not.toHaveBeenCalled();
  });

  it('sends nothing on a key that was read before its change was announced', async () => {
    const kit = setup();
    const plan = await kit.priced();
    const release = held(kit);
    const run = kit.service.run(plan, live());
    // The price is read again on the first key. The next read finds another, and no event has come.
    await new Promise(done => setTimeout(done, 5));
    kit.setKeyUnannounced('key-two');
    release();
    expect(await run).toEqual({ status: 'priceChanged' });
    expect(kit.speak).not.toHaveBeenCalled();
  });

  it('sends nothing when the price was for another account', async () => {
    const kit = setup();
    const plan = await kit.priced();
    kit.setKey('key-two');
    expect(await kit.service.run(plan, live())).toEqual({ status: 'priceChanged' });
    expect(kit.speak).not.toHaveBeenCalled();
  });
});
