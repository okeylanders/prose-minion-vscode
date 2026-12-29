/**
 * One player sounds at a time (ADR 2026-12-29 D7). A player says it started,
 * and the others in this view pause. Nothing here says what was played.
 */
const PLAYING = 'pm-audio-playing';

export function announcePlaying(source: HTMLMediaElement): void {
  window.dispatchEvent(new CustomEvent(PLAYING, { detail: source }));
}

/** Pauses `source` whenever something else starts. */
export function yieldToOthers(source: HTMLMediaElement): () => void {
  const other = (event: Event) => { if ((event as CustomEvent<unknown>).detail !== source) { source.pause(); } };
  window.addEventListener(PLAYING, other);
  return () => window.removeEventListener(PLAYING, other);
}
