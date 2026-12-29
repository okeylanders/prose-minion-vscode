/**
 * The voice Read aloud starts on (Okey, 2026-12-29). If OpenRouter ever drops
 * it, the panel says so and never picks another by itself.
 */
export const READ_ALOUD_START = { model: 'elevenlabs/eleven-v4-turbo', voice: 'george' } as const;

/** "george" reads "George"; an id with structure of its own is shown as it is. */
export function readAloudVoiceName(voice: string): string {
  return /^[a-z]+$/.test(voice) ? voice[0].toUpperCase() + voice.slice(1) : voice;
}
