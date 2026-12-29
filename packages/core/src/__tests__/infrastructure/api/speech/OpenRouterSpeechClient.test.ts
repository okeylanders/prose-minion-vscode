import { OpenRouterSpeechClient, type SpeechRequest } from '@/infrastructure/api/speech/OpenRouterSpeechClient';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { json, mp3 } from '../../../mocks/speech';

const request: SpeechRequest = {
  model: 'elevenlabs/eleven-v4-turbo', voice: 'george', text: 'Alice was beginning to get very tired.', format: 'mp3',
  route: { only: ['elevenlabs'], zeroRetention: true }
};
const headers = { 'X-Generation-Id': 'gen-1' };
const client = new OpenRouterSpeechClient();
const live = () => new AbortController().signal;
let fetched: jest.SpyInstance;
beforeEach(() => { fetched = jest.spyOn(globalThis, 'fetch'); });
afterEach(() => { fetched.mockRestore(); jest.useRealTimers(); });

it('asks once, in the plain form, held to the priced routes', async () => {
  fetched.mockResolvedValue(new Response(mp3(40), { headers }));
  const reply = await client.speak(request, 'key', live());
  expect(reply).toMatchObject({ status: 'audio', generationId: 'gen-1', seconds: expect.closeTo(40 * 1152 / 44_100, 6) });
  expect(fetched).toHaveBeenCalledTimes(1);
  const [url, init] = fetched.mock.calls[0];
  expect(url).toBe('https://openrouter.ai/api/v1/audio/speech');
  // Exactly these fields: a stored link or a job would leave the audio at OpenRouter for a day.
  expect(JSON.parse(init.body)).toEqual({
    model: request.model, input: request.text, voice: 'george', response_format: 'mp3', provider: { only: ['elevenlabs'], zdr: true }
  });
});

it('leaves the retention rule out where no route keeps nothing', async () => {
  fetched.mockResolvedValue(new Response(mp3(4)));
  await client.speak({ ...request, route: { only: ['xai'], zeroRetention: false } }, 'key', live());
  expect(JSON.parse(fetched.mock.calls[0][1].body).provider).toEqual({ only: ['xai'] });
});

it.each([[401, 'noKey'], [402, 'credit'], [403, 'budget'], [429, 'rateLimited'], [400, 'provider'], [404, 'provider'], [502, 'provider'], [529, 'provider']])(
  'answers %p with %s and never asks again', async (status, reason) => {
    fetched.mockResolvedValue(json({ error: {} }, { status, headers }));
    expect(await client.speak(request, 'key', live())).toEqual({ status: 'failed', reason, generationId: 'gen-1' });
    expect(fetched).toHaveBeenCalledTimes(1);
  });

it('never takes an error body, or another format, for sound', async () => {
  fetched.mockResolvedValueOnce(json({ error: { message: 'busy' } })).mockResolvedValueOnce(new Response(mp3(4)));
  expect(await client.speak(request, 'key', live())).toEqual({ status: 'failed', reason: 'notAudio' });
  expect(await client.speak({ ...request, format: 'wav' }, 'key', live())).toEqual({ status: 'failed', reason: 'notAudio' });
});

it('sends nothing when no route is named, so OpenRouter never chooses one', async () => {
  expect(await client.speak({ ...request, route: { only: [], zeroRetention: true } }, 'key', live())).toEqual({ status: 'failed', reason: 'provider' });
  expect(fetched).not.toHaveBeenCalled();
});

it('sends on the key it was handed before anything is awaited', () => {
  fetched.mockResolvedValue(new Response(mp3(4)));
  void client.speak(request, 'key-one', live());
  expect(fetched.mock.calls[0][1].headers.Authorization).toBe('Bearer key-one');
});

function streaming(signal: AbortSignal, piece?: Uint8Array) {
  return new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      if (piece) { controller.enqueue(piece); }
      signal.addEventListener('abort', () => controller.error(new DOMException('stopped', 'AbortError')));
    }
  }), { headers });
}

it('stops on the writer’s word, keeping the call’s name so its cost can be asked for', async () => {
  const stop = new AbortController();
  fetched.mockImplementation(async (_url, init) => { setTimeout(() => stop.abort(), 5); return streaming(init.signal, mp3(4)); });
  expect(await client.speak(request, 'key', stop.signal)).toEqual({ status: 'stopped', generationId: 'gen-1' });
});

it('gives up after a long silence, and past the largest reply it takes', async () => {
  jest.useFakeTimers();
  fetched.mockImplementation(async (_url, init) => streaming(init.signal, mp3(4)));
  const quiet = client.speak(request, 'key', live());
  await jest.advanceTimersByTimeAsync(PROMPT_BUDGETS.readAloud.silenceMs + 1);
  expect(await quiet).toEqual({ status: 'failed', reason: 'provider', generationId: 'gen-1' });
  jest.useRealTimers();
  const over = new Uint8Array(PROMPT_BUDGETS.readAloud.replyBytes + 1);
  fetched.mockImplementation(async (_url, init) => streaming(init.signal, over));
  expect(await client.speak(request, 'key', live())).toMatchObject({ status: 'failed', reason: 'notAudio' });
});

describe('what a call cost', () => {
  const record = (data: object) => fetched.mockResolvedValue(json({ data: { id: 'gen-1', model: 'elevenlabs/eleven-v4-turbo', provider_name: 'ElevenLabs', ...data } }));

  it('reads OpenRouter’s own charge', async () => {
    record({ total_cost: 0.0237, is_byok: false, upstream_inference_cost: 0.0237 });
    expect(await client.cost('gen-1', 'key')).toEqual({ purpose: 'reply', billedCostUsd: 0.0237, byok: false, servedModelId: 'elevenlabs/eleven-v4-turbo', servedProvider: 'ElevenLabs' });
    expect(fetched.mock.calls[0][0]).toBe('https://openrouter.ai/api/v1/generation?id=gen-1');
    expect(fetched.mock.calls[0][1].method).toBeUndefined();
  });

  it('keeps the provider’s charge on the writer’s own key, and takes 0 for no answer', async () => {
    record({ total_cost: 0.001, is_byok: true, upstream_inference_cost: 0.0237 });
    expect(await client.cost('gen-1', 'key')).toMatchObject({ byok: true, billedCostUsd: 0.001, upstreamCostUsd: 0.0237 });
    record({ total_cost: 0, is_byok: true, upstream_inference_cost: 0 });
    expect(await client.cost('gen-1', 'key')).not.toHaveProperty('upstreamCostUsd');
  });

  it('has no answer until the record is there', async () => {
    fetched.mockResolvedValueOnce(json({ error: {} }, { status: 404 })).mockResolvedValueOnce(json({ data: {} })).mockRejectedValueOnce(new Error('offline'));
    for (let i = 0; i < 3; i++) { expect(await client.cost('gen-1', 'key')).toBeUndefined(); }
  });
});
