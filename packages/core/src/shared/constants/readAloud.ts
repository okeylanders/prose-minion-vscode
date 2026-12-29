/**
 * The voice Read aloud starts on (Okey, 2026-12-29). If OpenRouter ever drops
 * it, the panel says so and never picks another by itself.
 */
export const READ_ALOUD_START = { model: 'elevenlabs/eleven-v4-turbo', voice: 'george' } as const;

/** What to say beside a price when a provider may keep some of the text. */
export const READ_ALOUD_KEEPS = {
  may: 'The provider may keep the text it is sent.',
  flagged: 'The provider may keep text its safety checks flag.'
} as const;
export type ReadAloudKeeps = keyof typeof READ_ALOUD_KEEPS;

export const READ_ALOUD_MODEL_SETTING = { section: 'proseMinion', key: 'readAloud.model' } as const;
/** Italic lines read as thoughts (D5b), on until the writer says otherwise. */
export const READ_ALOUD_THOUGHTS_SETTING = { section: 'proseMinion', key: 'readAloud.thoughts' } as const;
/** The rhythm a reading follows (D5a). The first is where it starts. */
export const READ_ALOUD_RHYTHMS = ['off', 'measured', 'measured-and-report'] as const;
export type ReadAloudRhythmChoice = typeof READ_ALOUD_RHYTHMS[number];
export const isReadAloudRhythm = (value: unknown): value is ReadAloudRhythmChoice => (READ_ALOUD_RHYTHMS as readonly unknown[]).includes(value);
export const READ_ALOUD_RHYTHM_SETTING = { section: 'proseMinion', key: 'readAloud.rhythm' } as const;
