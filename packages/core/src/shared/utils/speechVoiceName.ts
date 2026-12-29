/**
 * What to call a voice (ADR 2026-12-29 D8). OpenRouter lists ids and nothing
 * else, so a name and a language show only where an id plainly holds them.
 * Anything else is shown as it is. Pure; shared by the host and the webview.
 */
export interface SpeechVoiceName {
  readonly name: string;
  /** A language code the id carries: "en", "en-US". */
  readonly language?: string;
}

const capital = (word: string): string => word[0].toUpperCase() + word.slice(1);

export function speechVoiceName(id: string): SpeechVoiceName {
  if (/^[a-z]+$/.test(id)) { return { name: capital(id) }; }
  // flux-aisha-en, aura-2-thalia-en
  const dashed = /^[a-z]+(?:-\d+)?-([a-z]+)-([a-z]{2})$/.exec(id);
  if (dashed) { return { name: capital(dashed[1]), language: dashed[2] }; }
  // en_paul_neutral
  const styled = /^([a-z]{2})_([a-z]+)_([a-z]+)$/.exec(id);
  if (styled) { return { name: `${capital(styled[2])}, ${styled[3]}`, language: styled[1] }; }
  // en-US-Harper:MAI-Voice-2
  const located = /^([a-z]{2}-[A-Z]{2})-(\p{Lu}\p{L}+)(?::.+)?$/u.exec(id);
  if (located) { return { name: located[2], language: located[1] }; }
  return { name: id };
}
