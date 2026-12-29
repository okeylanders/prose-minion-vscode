/**
 * The voice Read aloud starts on (Okey, 2026-12-29). If OpenRouter ever drops
 * it, the panel says so and never picks another by itself.
 */
export const READ_ALOUD_START = { model: 'elevenlabs/eleven-v4-turbo', voice: 'george' } as const;

export const READ_ALOUD_MODEL_SETTING = { section: 'proseMinion', key: 'readAloud.model' } as const;
export const READ_ALOUD_RHYTHM_SETTING = { section: 'proseMinion', key: 'readAloud.rhythm' } as const;
