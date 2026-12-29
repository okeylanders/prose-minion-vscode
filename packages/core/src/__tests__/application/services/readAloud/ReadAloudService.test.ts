import { ReadAloudService, mayHaveEndedEarly, type ReadAloudRequest } from '@/application/services/readAloud/ReadAloudService';
import { OpenRouterSpeechClient } from '@/infrastructure/api/speech/OpenRouterSpeechClient';
import { SpeechCatalog } from '@/infrastructure/api/speech/SpeechCatalog';
import { ReadAloudAudioStore } from '@/infrastructure/storage/ReadAloudAudioStore';
import { READ_ALOUD_START } from '@shared/constants/readAloud';
import { HelperAgentService } from '@services/helper/HelperAgentService';
import { HELPER_TASK_POLICIES } from '@services/helper/HelperTaskPolicies';
import { apiKeyFingerprint } from '@orchestration/apiKeyFingerprint';
import { json, listsOnly, memoryFolder, mp3, speechLists, wav } from '../../../mocks/speech';

const passage = 'Alice was beginning to get _very_ tired of sitting by her sister on the bank.';
const SPEECH = 'https://openrouter.ai/api/v1/audio/speech';
const live = () => new AbortController().signal;

const pickApproval = { model: 'small/model', account: apiKeyFingerprint('key-one'), systemMessage: 'Pick.', userMessage: 'Words.', ask: { maxTokens: 100 } };
const spent = { calls: 1, openRouter: { usd: 0.003, unknownCalls: 0 } };

function setup() {
  const lists = JSON.parse(JSON.stringify(speechLists)) as typeof speechLists;
  const speak = jest.fn(async (_init: RequestInit): Promise<Response> => new Response(mp3(200), { headers: { 'X-Generation-Id': 'gen-1' } }));
  const cost = jest.fn(async (): Promise<Response> => new Response(null, { status: 404 }));
  const charged = jest.fn();
  const fetched = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) =>
    String(input).includes('/generation?id=gen-1') ? cost() : String(input) === SPEECH ? speak(init!) : listsOnly(String(input), lists) ?? new Response(null, { status: 404 }));
  let key: string | undefined = 'key-one';
  let changed = () => {};
  let reads = 0;
  let slow: { at: number; wait: () => Promise<void> } | undefined;
  const keys = { getApiKey: async () => { if (slow && ++reads === slow.at) { await slow.wait(); } return key; }, onDidChange: (listener: () => void) => { changed = listener; return { dispose: () => { changed = () => {}; } }; } };
  const lines: string[] = [];
  const log = { appendLine: (line: string) => { lines.push(line); }, show: jest.fn(), clear: jest.fn() };
  const { folder, files } = memoryFolder();
  const helper = {
    estimate: jest.fn(async () => ({ model: 'small/model', usd: 0.002, approval: pickApproval } as { model: string; usd?: number; approval: unknown })),
    run: jest.fn(async (..._asked: unknown[]) => ({ kind: 'drafted', value: { words: [2] }, charges: spent } as unknown))
  };
  const service = new ReadAloudService({ helper: helper as never, catalog: new SpeechCatalog(log), client: new OpenRouterSpeechClient(), keys,
    store: new ReadAloudAudioStore(folder, log), log, charged }, async () => {});
  const request = { passage, ...READ_ALOUD_START };
  const priced = async (over: Partial<ReadAloudRequest> = {}) => {
    const estimate = await service.plan({ ...request, ...over });
    if (estimate.status !== 'ready') { throw new Error(estimate.refusal.reason); }
    return estimate.plan;
  };
  /** Holds the nth read of the key from now. */
  const holdKey = (at: number, wait: () => Promise<void>) => { reads = 0; slow = { at, wait }; };
  return { holdKey, helper, cost, charged, service, speak, fetched, lists, files, folder, lines, request, priced, setKey: (next?: string) => { key = next; changed(); }, setKeyUnannounced: (next: string) => { key = next; } };
}
afterEach(() => { jest.restoreAllMocks(); });

it('prices exactly the text it will send, and sends nothing for it', async () => {
  const { priced, speak } = setup();
  const plan = await priced();
  expect(plan.text).toBe(passage.replace(/_/g, ''));
  expect(plan.usd).toBeCloseTo(plan.text.length * 0.00004, 10);
  expect(plan).toMatchObject({ words: 15, seconds: expect.closeTo(15 / 200 * 60 + 0.65, 6), route: { only: ['elevenlabs'], zeroRetention: true } });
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
  ['noRoute', { }, (kit: ReturnType<typeof setup>) => { kit.lists.endpoints['elevenlabs/eleven-v4-turbo'].data.endpoints = []; }],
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

it('is a reading of these words said this way: the same words in italics are another', async () => {
  const { service, priced } = setup();
  const [plain, slanted] = ['Alice sat up. I shall be late! She ran.', 'Alice sat up. *I shall be late!* She ran.'];
  await service.run(await priced({ passage: plain }), live());
  expect(await service.find(plain)).toBeDefined();
  expect(await service.find(slanted)).toBeUndefined();
  const { service: other, priced: price } = setup();
  await other.run(await price({ passage: slanted, direction: { thoughts: true } }), live());
  expect(await other.find(slanted)).toBeDefined();
  expect(await other.find(plain)).toBeUndefined();
  // A stressed word is not a thought, so the sound still fits.
  expect(await other.find(slanted.replace('sat', '*sat*'))).toBeDefined();
});

const at = (word: string) => ({ start: passage.indexOf(word), end: passage.indexOf(word) + word.length });
// "very" stands inside emphasis in the passage, and is said without it.
const measure = [{
  words: [['Alice', '10'], ['very', '10'], ['tired', '10'], ['of', '0'], ['sitting', '10']].map(([word, stress]) => ({ ...at(word), stress })),
  breaths: [{ start: 0, end: at('tired').end, syllables: 12 }, { start: at('of').start, end: passage.length, syllables: 11 }], sags: [], pileups: []
}];

describe('with the measured rhythm', () => {
  const plain = passage.replace(/_/g, '');
  const marked = plain.replace('tired', 'tired [pause]');
  const body = (kit: ReturnType<typeof setup>) => JSON.parse(kit.speak.mock.calls.at(-1)![0].body as string) as Record<string, unknown>;

  it('sends exactly what it always sent when the rhythm is off, or the model can’t take one', async () => {
    const kit = setup();
    const off = await kit.priced();
    expect(off).toMatchObject({ calls: 1, characters: plain.length });
    await kit.service.run(off, live());
    const sent = kit.speak.mock.calls[0][0].body;
    expect(JSON.parse(sent as string)).toEqual({ model: 'elevenlabs/eleven-v4-turbo', input: plain, voice: 'george', response_format: 'mp3', provider: { only: ['elevenlabs'], zdr: true } });
    const kokoro = { model: 'hexgrad/kokoro-82m', voice: 'af_alloy' };
    const [without, asked] = [await kit.priced(kokoro), await kit.priced({ ...kokoro, direction: { measure, thoughts: true } })];
    expect(asked.planKey).toBe(without.planKey);
    expect(asked.direction).toBeUndefined();
    expect((await kit.priced({ direction: { thoughts: true } })).planKey).toBe(off.planKey);
    expect(kit.helper.estimate).not.toHaveBeenCalled();
  });

  it('prices both calls and the marks, and names two', async () => {
    const kit = setup();
    const plan = await kit.priced({ direction: { measure } });
    expect(plan).toMatchObject({ calls: 2, text: plain, characters: marked.length });
    expect(plan.usd).toBeCloseTo(marked.length * 0.00004 + 0.002, 10);
    expect(plan.planKey).not.toBe((await kit.priced()).planKey);
    kit.helper.estimate.mockResolvedValue({ model: 'small/model', approval: pickApproval });
    expect(await kit.priced({ direction: { measure } })).toMatchObject({ calls: 2, unpriced: 'helper' });
    kit.helper.estimate.mockResolvedValue(undefined as never);
    expect(await kit.priced({ direction: { measure } })).toMatchObject({ calls: 1, usd: expect.any(Number) });
  });

  it('picks the words, then reads, and counts both charges', async () => {
    const kit = setup();
    kit.cost.mockResolvedValue(json({ data: { total_cost: 0.02, is_byok: false } }));
    const phases: string[] = [];
    const outcome = await kit.service.run(await kit.priced({ direction: { measure } }), live(), phase => phases.push(phase));
    expect(phases).toEqual(['stresses', 'audio']);
    expect(body(kit).input).toBe(marked.replace('very', 'VERY'));
    expect(outcome).toMatchObject({ status: 'ready', audio: { rhythm: 'measured' } });
    expect(await outcome.cost).toEqual({ calls: 2, openRouter: { usd: 0.023, unknownCalls: 0 } });
    expect(kit.charged).toHaveBeenCalledTimes(1);
    // The same words are found again, and neither the marks nor the capitals are kept or logged.
    expect((await kit.service.find(passage))?.rhythm).toBe('measured');
    expect([...kit.files.values()].map(({ bytes }) => new TextDecoder().decode(bytes)).join('') + kit.lines.join('\n')).not.toMatch(/VERY|\[pause\]/);
  });

  it('doesn’t pay for the same words twice', async () => {
    const kit = setup();
    await kit.service.run(await kit.priced({ direction: { measure } }), live());
    const again = await kit.priced({ direction: { measure }, voice: 'adam' });
    expect(again).toMatchObject({ calls: 1, usd: expect.closeTo(marked.length * 0.00004, 10) });
    await kit.service.run(again, live());
    expect(kit.helper.run).toHaveBeenCalledTimes(1);
    expect(body(kit).input).toContain('VERY');
  });

  it.each([['rejected', { kind: 'rejected', fault: 'malformed-json', charges: spent }], ['failed', { kind: 'failed', reason: 'timeout' }]])('reads with the pauses alone when the pick is %s', async (_name, answer) => {
    const kit = setup();
    kit.helper.run.mockResolvedValue(answer);
    const outcome = await kit.service.run(await kit.priced({ direction: { measure } }), live());
    expect(body(kit).input).toBe(marked);
    expect(outcome).toMatchObject({ status: 'ready', audio: { rhythm: 'pauses' } });
    expect(await kit.priced({ direction: { measure } })).toMatchObject({ calls: 2 });
  });

  it('writes a note for a model that takes one, and prices a slower reading', async () => {
    const kit = setup();
    const gemini = { model: 'google/gemini-3.8-flash-tts', voice: 'Puck' };
    kit.speak.mockResolvedValue(new Response(wav(4)));
    const [plainly, plan] = [await kit.priced(gemini), await kit.priced({ ...gemini, direction: { measure } })];
    expect((plan.usd! - 0.002) / plainly.usd!).toBeGreaterThan(1.3);
    await kit.service.run(plan, live());
    expect(body(kit)).toMatchObject({ input: plain, instructions: 'Take a full breath after each of these words: "tired". Give extra weight to these words: "very".' });
  });

  it('sends nothing when the helper is no longer the one that was priced', async () => {
    const kit = setup();
    const plan = await kit.priced({ direction: { measure } });
    kit.helper.run.mockResolvedValue({ kind: 'failed', reason: 'not-approved' });
    expect(await kit.service.run(plan, live())).toEqual({ status: 'priceChanged' });
    expect(kit.helper.run.mock.calls[0][2]).toMatchObject({ approved: pickApproval });
    expect(kit.speak).not.toHaveBeenCalled();
  });

  it('doesn’t read a passage that changed while its words were picked, and says what the pick cost', async () => {
    const kit = setup();
    let standing = true;
    kit.helper.run.mockImplementation(async () => { standing = false; return { kind: 'drafted', value: { words: [2] }, charges: spent }; });
    const outcome = await kit.service.run(await kit.priced({ direction: { measure } }), live(), undefined, async () => standing);
    expect(outcome.status).toBe('changed');
    expect(await outcome.cost).toEqual(spent);
    expect(kit.speak).not.toHaveBeenCalled();
  });

  it('hands the check to the pick too, which is sent the passage’s words', async () => {
    const kit = setup();
    let standing = true;
    kit.helper.run.mockImplementation(async (...asked) => {
      standing = false;
      return await (asked[2] as { stands: () => Promise<boolean> }).stands() ? { kind: 'drafted', value: { words: [2] } } : { kind: 'failed', reason: 'not-approved' };
    });
    expect(await kit.service.run(await kit.priced({ direction: { measure } }), live(), undefined, async () => standing)).toEqual({ status: 'changed' });
    expect(kit.helper.run.mock.calls[0][2]).toMatchObject({ stands: expect.any(Function) });
    expect(kit.speak).not.toHaveBeenCalled();
  });

  it('has no price to press while the helper would be paid by another account', async () => {
    const kit = setup();
    const plan = await kit.priced({ direction: { measure } });
    kit.helper.estimate.mockResolvedValue({ model: 'small/model', usd: 0.002, approval: { ...pickApproval, account: apiKeyFingerprint('key-old') } });
    expect(await kit.service.plan({ ...kit.request, direction: { measure } })).toEqual({ status: 'refused', refusal: { reason: 'keyChanging' } });
    expect(await kit.service.run(plan, live())).toEqual({ status: 'priceChanged' });
    expect(kit.helper.run).not.toHaveBeenCalled();
    expect(kit.speak).not.toHaveBeenCalled();
    // One call on one account needs no helper.
    expect((await kit.service.plan(kit.request)).status).toBe('ready');
  });

  it('says so with the real helper, whose engine still holds the old key', async () => {
    const kit = setup();
    const runInitial = jest.fn();
    let adopted = 'key-old';
    const helper = new HelperAgentService({ ensureInitialized: async () => {}, getEngine: () => ({ getModel: () => 'small/model', runInitial }) as never, adoptedKeyFingerprint: () => apiKeyFingerprint(adopted) },
      { loadPrompts: async () => 'Pick words.' }, HELPER_TASK_POLICIES, { facts: async () => undefined, alwaysReasons: async () => false } as never, { appendLine: () => {} });
    kit.helper.estimate.mockImplementation(((...asked: Parameters<typeof helper.estimate>) => helper.estimate(...asked)) as never);
    kit.helper.run.mockImplementation(((...asked: Parameters<typeof helper.run>) => helper.run(...asked)) as never);
    const asked = { ...kit.request, direction: { measure } };
    expect(await kit.service.plan(asked)).toMatchObject({ refusal: { reason: 'keyChanging' } });
    adopted = 'key-one';
    const plan = await kit.priced({ direction: { measure } });
    expect(plan.approval.pick?.account).toBe(plan.approval.account);
    adopted = 'key-old';
    expect(await kit.service.run(plan, live())).toEqual({ status: 'priceChanged' });
    expect(runInitial).not.toHaveBeenCalled();
    expect(kit.speak).not.toHaveBeenCalled();
  });

  it('keeps the pick’s charge when the voice’s never comes', async () => {
    const kit = setup();
    const partly = { calls: 2, openRouter: { usd: 0.003, unknownCalls: 1 } };
    const late = await kit.service.run(await kit.priced({ direction: { measure } }), live());
    expect(await late.cost).toEqual(partly);
    expect((await kit.service.find(passage))?.charges).toEqual(partly);
    const other = setup();
    other.speak.mockResolvedValue(new Response(mp3(200)));
    const unnamed = await other.service.run(await other.priced({ direction: { measure } }), live());
    expect(await unnamed.cost).toEqual(partly);
    expect(other.cost).not.toHaveBeenCalled();
  });

  it('says a report was used when it was sent, whatever became of the pick', async () => {
    const kit = setup();
    kit.speak.mockResolvedValue(new Response(wav(4)));
    kit.helper.run.mockResolvedValue({ kind: 'failed', reason: 'timeout' });
    const report = '### 1. Quick Diagnostic';
    const outcome = await kit.service.run(await kit.priced({ model: 'google/gemini-3.8-flash-tts', voice: 'Puck', direction: { measure, report } }), live());
    expect(body(kit).instructions).toContain(report);
    expect(outcome).toMatchObject({ audio: { rhythm: 'report' } });
    kit.speak.mockResolvedValue(new Response(mp3(200)));
    // A model that takes marks hears of it only through the picks, and there were none.
    expect(await kit.service.run(await kit.priced({ direction: { measure, report } }), live())).toMatchObject({ audio: { rhythm: 'pauses' } });
  });

  it('never calls the voice after a Stop or another key during the pick', async () => {
    const kit = setup();
    const stop = new AbortController();
    kit.helper.run.mockImplementation(async (_task, _input, options) => {
      stop.abort();
      expect((options as { signal: AbortSignal }).signal.aborted).toBe(true);
      return { kind: 'failed', reason: 'cancelled', charges: spent };
    });
    const stopped = await kit.service.run(await kit.priced({ direction: { measure } }), stop.signal);
    expect(stopped.status).toBe('stopped');
    expect(await stopped.cost).toEqual(spent);
    kit.helper.run.mockImplementation(async () => { kit.setKey('key-two'); return { kind: 'drafted', value: { words: [2] }, charges: spent }; });
    expect(await kit.service.run(await kit.priced({ direction: { measure } }), live())).toMatchObject({ status: 'failed', reason: 'keyChanged' });
    expect(kit.speak).not.toHaveBeenCalled();
  });

  it('goes on after the pick though the voice’s price rose meanwhile: the pick is paid for, and the route stays the approved one', async () => {
    const kit = setup();
    const plan = await kit.priced({ direction: { measure } });
    kit.helper.run.mockImplementation(async () => {
      kit.lists.endpoints['elevenlabs/eleven-v4-turbo'].data.endpoints[0].pricing.prompt = '0.00008';
      return { kind: 'drafted', value: { words: [2] }, charges: spent };
    });
    expect((await kit.service.run(plan, live())).status).toBe('ready');
    expect(JSON.parse(kit.speak.mock.calls[0][0].body as string)).toMatchObject({ model: plan.approval.model, provider: { only: plan.approval.route.only, zdr: true } });
  });

  it('counts the marks against the model’s own limit', async () => {
    const { service, request, lists } = setup();
    const eleven = (lists.speech as { data: Array<{ id: string; input_modalities: Array<Record<string, unknown>>; endpoints: Array<{ input_modalities: Array<Record<string, unknown>> }> }> }).data.find(({ id }) => id === request.model)!;
    for (const { input_modalities: input } of [eleven, ...eleven.endpoints]) { input[0].max_characters = 1000; }
    const long = `${passage} ${'tea '.repeat(300)}`.slice(0, 1001);
    expect((await service.plan({ ...request, passage: long })).status).toBe('ready');
    expect(await service.plan({ ...request, passage: long, direction: { measure } })).toMatchObject({ status: 'refused', refusal: { reason: 'modelLimit', limit: 1000 } });
  });

  it('marks a thought with no second call and no rhythm, and keeps no trace of it', async () => {
    const kit = setup();
    const thought = 'Alice sat up. *I shall be late!* She ran.';
    const [plain, plan] = [await kit.priced({ passage: thought }), await kit.priced({ passage: thought, direction: { thoughts: true } })];
    expect(plan).toMatchObject({ calls: 1, text: plain.text, characters: plain.characters + 29 });
    const outcome = await kit.service.run(plan, live());
    expect(body(kit).input).toBe('Alice sat up. [quietly, a private thought] I shall be late! She ran.');
    expect(outcome).toMatchObject({ status: 'ready' });
    expect(outcome.status === 'ready' && outcome.audio.rhythm).toBeUndefined();
    expect(kit.helper.run).not.toHaveBeenCalled();
  });

  it('gives a report whole to a model that takes notes, priced, and to the picker for one that takes marks', async () => {
    const report = '### 1. Quick Diagnostic\n\nS1 lands on "tired".';
    const kit = setup();
    kit.speak.mockResolvedValue(new Response(wav(4)));
    const gemini = { model: 'google/gemini-3.8-flash-tts', voice: 'Puck' };
    const [without, plan] = [await kit.priced({ ...gemini, direction: { measure } }), await kit.priced({ ...gemini, direction: { measure, report } })];
    expect(plan.usd!).toBeGreaterThan(without.usd!);
    expect(await kit.service.run(plan, live())).toMatchObject({ audio: { rhythm: 'report' } });
    expect(body(kit).instructions).toMatch(/^Take a full breath .*\n\nThis is a rhythm report on this passage\. S-numbers name sentences\. Use it to direct your reading\. Do not read any of it aloud\.\n\n### 1\. Quick Diagnostic\n\nS1 lands on "tired"\.$/s);
    expect(kit.helper.run.mock.calls[0][1]).not.toHaveProperty('report');
    kit.speak.mockResolvedValue(new Response(mp3(200)));
    await kit.service.run(await kit.priced({ direction: { measure, report } }), live());
    expect(kit.helper.run.mock.calls[1][1]).toMatchObject({ report });
    expect(body(kit)).not.toHaveProperty('instructions');
  });
});

it.each([
  ['narration', 112, 2, 36], ['clipped dialogue', 273, 58, 119], ['a chapter', 1445, 55, 450]
])('reckons %s within a tenth of what was heard', (_name, words, sentences, heard) => {
  const each = Math.floor(words / sentences);
  const text = Array.from({ length: sentences }, (_, i) => `Tea${' tea'.repeat(each - 1 + (i < words - each * sentences ? 1 : 0))}.`).join(' ');
  const { seconds } = setup().service.measure(text);
  expect(Math.abs(seconds - heard) / heard).toBeLessThan(0.1);
});

it('says how many words of the passage won’t be read, and nothing when every one will', async () => {
  const { priced } = setup();
  expect((await priced()).leftOut).toBe(0);
  expect((await priced({ passage: '# The Hall\n\n- Alice&nbsp;sat &mdash; at *last*.\n\n***' })).leftOut).toBe(0);
  expect((await priced({ passage: '---\ntitle: The Hall\n---\n\nAlice sat.\n\n<!-- cut this -->' })).leftOut).toBe(5);
});

it('says who may keep the text, and what a safety check flags', async () => {
  const { priced } = setup();
  expect((await priced()).keeps).toBeUndefined();
  const gemini = await priced({ model: 'google/gemini-3.8-flash-tts', voice: undefined });
  expect([gemini.route.zeroRetention, gemini.keeps]).toEqual([true, 'flagged']);
});

describe('a passage that can change under the press', () => {
  /** Real service, real wait: the key's read is held open past the moment the passage was read again. */
  function held() {
    const kit = setup();
    let standing = true;
    const reread = jest.fn(async () => standing);
    return { ...kit, reread, change: () => { standing = false; } };
  }

  it('is read again right before the call, and sent while it stands', async () => {
    const { service, speak, priced, reread } = held();
    expect(await service.run(await priced(), live(), undefined, reread)).toMatchObject({ status: 'ready' });
    expect(reread).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('is never sent once it changed while the price was read again', async () => {
    const { service, speak, priced, reread, change, fetched } = held();
    const plan = await priced();
    const answer = fetched.getMockImplementation()!;
    fetched.mockImplementation(async (input, init) => { if (String(input).endsWith('/endpoints')) { change(); } return answer(input, init); });
    expect(await service.run(plan, live(), undefined, reread)).toEqual({ status: 'changed' });
    expect(speak).not.toHaveBeenCalled();
  });

  it('is never sent once it changed while the key was read, however quick that was', async () => {
    const { service, speak, priced, reread, change, holdKey } = held();
    const plan = await priced();
    holdKey(2, async () => { change(); });
    expect(await service.run(plan, live(), undefined, reread)).toEqual({ status: 'changed' });
    expect(speak).not.toHaveBeenCalled();
  });

  it('is never said once it changed while the key was read after the words were picked', async () => {
    const { service, speak, priced, reread, change, holdKey, helper } = held();
    const plan = await priced({ direction: { measure } });
    holdKey(3, async () => { change(); });
    expect(await service.run(plan, live(), undefined, reread)).toMatchObject({ status: 'changed', cost: expect.any(Promise) });
    expect(helper.run).toHaveBeenCalledTimes(1);
    expect(speak).not.toHaveBeenCalled();
  });

  it('is sent on a machine where the key is always slow to read', async () => {
    const kit = held();
    const plan = await kit.priced({ direction: { measure } });
    const clock = jest.spyOn(Date, 'now');
    let now = 0;
    clock.mockImplementation(() => now += 1_000);
    expect(await kit.service.run(plan, live(), undefined, kit.reread)).toMatchObject({ status: 'ready' });
    expect(kit.speak).toHaveBeenCalledTimes(1);
  });

  it('is not sent on a key that changed while it was read again, nor said after the pick', async () => {
    for (const direction of [undefined, { measure }]) {
      const { service, speak, priced, setKey } = setup();
      const plan = await priced({ direction });
      let reads = 0;
      const outcome = await service.run(plan, live(), undefined, async () => { if (++reads === (direction ? 2 : 1)) { setKey('key-two'); } return true; });
      expect(outcome).toMatchObject(direction ? { status: 'failed', reason: 'keyChanged' } : { status: 'priceChanged' });
      expect(speak).not.toHaveBeenCalled();
    }
  });

  it('can’t be read again: nothing is sent', async () => {
    const { service, speak, priced } = held();
    expect(await service.run(await priced(), live(), undefined, async () => { throw new Error('/secret/path'); })).toEqual({ status: 'changed' });
    expect(speak).not.toHaveBeenCalled();
  });
});
