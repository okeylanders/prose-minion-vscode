import { estimateSpeechUsd, speechPriceUnit } from '@shared/utils/speechPrice';
import { speechLists } from '../mocks/speech';

const TOKEN = [
  'qwen/qwen-audio-3.1-tts-next', 'qwen/qwen-audio-3.1-tts-flash', 'google/gemini-2.5-pro-tts', 'google/gemini-2.5-flash-tts',
  'google/gemini-3.8-flash-lite-tts', 'google/gemini-3.8-flash-tts', 'google/gemini-3.1-flash-tts-preview'
];
const SECOND = ['bytedance-seed/seed-audio-1-5', 'bytedance-seed/seed-audio-1-0'];
const FREE = ['fish-audio/s3-pro:free', 'heygen/heygen-voice-1-turbo:free', 'fish-audio/s2.1-pro-free:free'];
const CHARACTER = [
  'resembleai/chatterbox-multilingual', 'resembleai/chatterbox-turbo', 'inworld/inworld-tts-2-flash', 'inworld/inworld-tts-2',
  'mistralai/voxtral-mini-tts-3-1', 'stepfun/stepaudio-3-tts', 'assemblyai/assemblyai-tts-1-1', 'qwen/qwen-audio-3.1-tts-plus',
  'fish-audio/s3-pro', 'bytedance-seed/seed-tts-3-0', 'qwen/qwen3-tts-1.7b', 'speechify/simba-3.5', 'assemblyai/assemblyai-tts-1',
  'heygen/heygen-voice-1-turbo', 'mistralai/voxtral-mini-tts-3-0', 'heygen/heygen-voice-1', 'fish-audio/drama-3',
  'elevenlabs/eleven-v4', 'elevenlabs/eleven-v4-turbo', 'elevenlabs/eleven-v3', 'elevenlabs/eleven-v3-conversational',
  'elevenlabs/eleven-flash-v2.5', 'elevenlabs/eleven-turbo-v2', 'elevenlabs/eleven-multilingual-v2', 'elevenlabs/eleven-turbo-v2.5',
  'elevenlabs/eleven-flash-v2', 'microsoft/mai-voice-2.1-flash', 'microsoft/mai-voice-2.1', 'deepgram/flux-tts', 'fish-audio/s1',
  'fish-audio/s2-pro', 'fish-audio/s2.1-pro', 'microsoft/mai-voice-2-flash', 'qwen/qwen-audio-3.0-tts-flash', 'qwen/qwen-audio-3.0-tts-plus',
  'deepgram/aura-2', 'minimax/speech-2.8-hd', 'minimax/speech-2.8-turbo', 'microsoft/mai-voice-2', 'x-ai/grok-voice-tts-1.0',
  'canopylabs/orpheus-3b-0.1-ft', 'sesame/csm-1b', 'hexgrad/kokoro-82m', 'mistralai/voxtral-mini-tts-2603'
];

describe('what a voice model charges for', () => {
  it('reads the unit of every speech model OpenRouter listed on 2026-12-28', () => {
    const units = Object.fromEntries(speechLists.models.data.map(({ id, pricing }) =>
      [id, speechPriceUnit({ prompt: Number(pricing.prompt), completion: Number(pricing.completion) })]));
    expect(units).toEqual(Object.fromEntries([
      ...CHARACTER.map(id => [id, 'character']), ...TOKEN.map(id => [id, 'token']), ...SECOND.map(id => [id, 'second']), ...FREE.map(id => [id, 'free'])
    ]));
    expect(Object.keys(units)).toHaveLength(56);
  });

  it.each([[NaN, 0], [0.1, NaN], [-1, 0], [Infinity, 0]])('gives no price for the shape %p, %p', (prompt, completion) => {
    expect(speechPriceUnit({ prompt, completion })).toBe('unknown');
    expect(estimateSpeechUsd({ modelId: 'a/b', text: 'Alice', seconds: 1, rates: { prompt, completion } })).toBeUndefined();
  });

  it('prices by the character, by the byte on Fish, and by the length of the audio where the rate is known', () => {
    const text = '“Curiouser”';
    expect(estimateSpeechUsd({ modelId: 'elevenlabs/eleven-v4-turbo', text, seconds: 1, rates: { prompt: 0.00004, completion: 0 } })).toBeCloseTo(11 * 0.00004, 10);
    expect(estimateSpeechUsd({ modelId: 'fish-audio/s3-pro', text, seconds: 1, rates: { prompt: 0.000015, completion: 0 } })).toBeCloseTo(15 * 0.000015, 10);
    const rates = { prompt: 0.0000005, completion: 0.000009 };
    expect(estimateSpeechUsd({ modelId: 'google/gemini-3.8-flash-tts', text: 'a'.repeat(400), seconds: 60, rates })).toBeCloseTo(100 * 0.0000005 + 1500 * 0.000009, 10);
    expect(estimateSpeechUsd({ modelId: 'qwen/qwen-audio-3.1-tts-flash', text, seconds: 60, rates })).toBeUndefined();
    expect(estimateSpeechUsd({ modelId: 'x/free', text, seconds: 60, rates: { prompt: 0, completion: 0 } })).toBe(0);
  });
});
