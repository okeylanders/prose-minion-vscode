import { SpeechCatalog, readSpeechListing } from '@/infrastructure/api/speech/SpeechCatalog';
import { estimateSpeechUsd, type SpeechRates } from '@shared/utils/speechPrice';
import { json, listsOnly, speechLists } from '../../../mocks/speech';

const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
const listing = readSpeechListing(speechLists.speech, speechLists.models, speechLists.zdr)!;
const priceOf = (modelId: string) => (rates: SpeechRates) => estimateSpeechUsd({ modelId, text: 'a'.repeat(1000), seconds: 60, rates });
let fetched: jest.SpyInstance;
beforeEach(() => { fetched = jest.spyOn(globalThis, 'fetch'); });
afterEach(() => { fetched.mockRestore(); });

it('offers 41 of the 56 models, each with voices, MP3 or WAV, and a price it can name the unit of', () => {
  expect(listing.models).toHaveLength(41);
  expect(listing.models.every(({ voices, unit }) => voices.length > 0 && ['character', 'token'].includes(unit))).toBe(true);
  const ids = listing.models.map(({ id }) => id);
  for (const left of ['bytedance-seed/seed-audio-1-5', 'sesame/csm-1b', 'heygen/heygen-voice-1', 'fish-audio/s3-pro', 'qwen/qwen-audio-3.1-tts-next']) {
    expect(ids).not.toContain(left);
  }
  expect(listing.models.find(({ id }) => id === 'elevenlabs/eleven-v4-turbo')).toMatchObject({
    name: 'Eleven v4 Turbo', format: 'mp3', maxCharacters: 100_000, unit: 'character', retention: 'none', fullName: 'ElevenLabs: Eleven v4 Turbo', instructions: false
  });
  expect(listing.models.find(({ id }) => id === 'google/gemini-3.8-flash-tts')).toMatchObject({ format: 'wav', instructions: true });
  expect(listing.models.find(({ id }) => id === 'x-ai/grok-voice-tts-1.0')?.retention).toBe('may');
});

it('sends no key, keeps only a successful read, and shares one in flight', async () => {
  fetched.mockResolvedValueOnce(json({}, { status: 500 })).mockImplementation(async (url: string) => listsOnly(url));
  const catalog = new SpeechCatalog(log);
  expect(await catalog.models()).toBeUndefined();
  const [a, b] = await Promise.all([catalog.models(), catalog.models()]);
  expect(a).toHaveLength(41);
  expect(b).toBe(a);
  expect(await catalog.models()).toBe(a);
  expect(fetched).toHaveBeenCalledTimes(6);
  expect(fetched.mock.calls.every(([, init]) => init?.headers === undefined && init?.method === undefined)).toBe(true);
});

it('names only the cheapest routes at one price, so a fallback can’t cost more than was shown', async () => {
  fetched.mockImplementation(async (url: string) => listsOnly(url));
  const catalog = new SpeechCatalog(log);
  const kokoro = (await catalog.models())!.find(({ id }) => id === 'hexgrad/kokoro-82m')!;
  expect(await catalog.route(kokoro, priceOf(kokoro.id))).toEqual({
    only: ['deepinfra/us'], zeroRetention: true, rates: { prompt: 0.00000099, completion: 0 }, maxCharacters: 10_000
  });
});

it('uses only routes that keep nothing where OpenRouter lists one', async () => {
  fetched.mockImplementation(async (url: string) => listsOnly(url));
  const catalog = new SpeechCatalog(log);
  const gemini = (await catalog.models())!.find(({ id }) => id === 'google/gemini-3.8-flash-tts')!;
  // Google AI Studio serves it at the same price, but isn't on the zero-retention list.
  expect(await catalog.route(gemini, priceOf(gemini.id))).toMatchObject({ only: ['google-vertex/global'], zeroRetention: true });
});

it('has no route when none that keeps nothing is running, rather than falling back to one that may', async () => {
  const lists = JSON.parse(JSON.stringify(speechLists)) as typeof speechLists;
  lists.endpoints['google/gemini-3.8-flash-tts'].data.endpoints.find(({ tag }) => tag === 'google-vertex/global')!.status = -5;
  fetched.mockImplementation(async (url: string) => listsOnly(url, lists));
  const catalog = new SpeechCatalog(log);
  const gemini = (await catalog.models())!.find(({ id }) => id === 'google/gemini-3.8-flash-tts')!;
  expect(await catalog.route(gemini, priceOf(gemini.id))).toBeUndefined();
});

it.each([
  ['{}', {}], ['null data', { data: null }], ['an object for data', { data: {} }], ['a row naming no model', { data: [{ tag: 'elevenlabs' }] }], ['a row that is text', { data: ['elevenlabs'] }]
])('offers nothing while the zero-retention list reads %s, and asks again', async (_name, zdr) => {
  fetched.mockImplementation(async (url: string) => url.endsWith('/endpoints/zdr') ? json(zdr) : listsOnly(url));
  const catalog = new SpeechCatalog(log);
  expect(await catalog.models()).toBeUndefined();
  expect(await catalog.route(listing.models[0], () => 1)).toBeUndefined();
  fetched.mockImplementation(async (url: string) => listsOnly(url));
  expect(await catalog.models()).toHaveLength(41);
});

it('has no route for a model the list names without one', async () => {
  fetched.mockImplementation(async (url: string) => url.endsWith('/endpoints/zdr') ? json({ data: [{ model_id: 'elevenlabs/eleven-v4-turbo' }] }) : listsOnly(url));
  const catalog = new SpeechCatalog(log);
  const eleven = (await catalog.models())!.find(({ id }) => id === 'elevenlabs/eleven-v4-turbo')!;
  expect(await catalog.route(eleven, priceOf(eleven.id))).toBeUndefined();
});

it('takes an empty list at its word: no route keeps nothing', async () => {
  fetched.mockImplementation(async (url: string) => url.endsWith('/endpoints/zdr') ? json({ data: [] }) : listsOnly(url));
  const catalog = new SpeechCatalog(log);
  const eleven = (await catalog.models())!.find(({ id }) => id === 'elevenlabs/eleven-v4-turbo')!;
  expect(await catalog.route(eleven, priceOf(eleven.id))).toMatchObject({ only: ['elevenlabs'], zeroRetention: false });
});

it.each([['prompt'], ['completion']] as const)('names the one route whose %s rate is missing, and no other', async missing => {
  const lists = JSON.parse(JSON.stringify(speechLists)) as typeof speechLists;
  for (const endpoint of lists.endpoints['elevenlabs/eleven-v4-turbo'].data.endpoints) { delete (endpoint.pricing as Partial<typeof endpoint.pricing>)[missing]; }
  fetched.mockImplementation(async (url: string) => listsOnly(url, lists));
  const catalog = new SpeechCatalog(log);
  const eleven = (await catalog.models())!.find(({ id }) => id === 'elevenlabs/eleven-v4-turbo')!;
  expect((await catalog.route(eleven, priceOf(eleven.id)))?.only).toEqual(['elevenlabs']);
});

it('says the length every route it may use will take, not the most the model can', () => {
  const lists = JSON.parse(JSON.stringify(speechLists)) as typeof speechLists;
  type Row = { id: string; endpoints: Array<{ provider_slug: string; input_modalities: Array<Record<string, unknown>> }> };
  const eleven = (lists.speech as { data: Row[] }).data.find(({ id }) => id === 'elevenlabs/eleven-v4-turbo')!;
  const limitOf = () => readSpeechListing(lists.speech, lists.models, lists.zdr)!.models.find(({ id }) => id === eleven.id)!.maxCharacters;
  eleven.endpoints[0].input_modalities = [{ type: 'text', max_characters: 5_000 }];
  expect(limitOf()).toBe(5_000);
  // A route that isn't allowed doesn't count.
  eleven.endpoints.push({ ...eleven.endpoints[0], provider_slug: 'elsewhere', input_modalities: [{ type: 'text', max_characters: 1_200 }] });
  expect(limitOf()).toBe(5_000);
});
