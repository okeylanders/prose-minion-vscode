/**
 * One player sounds at a time (ADR 2026-12-29 D7). A player says it started,
 * the others in this view pause, and the view tells the host, which pauses
 * the rest of the window's. Nothing here says what was played.
 */
const PLAYING = 'pm-audio-playing';
const PAUSE = 'pm-audio-pause';

export function announcePlaying(source: HTMLMediaElement): void {
  window.dispatchEvent(new CustomEvent(PLAYING, { detail: source }));
}

/** Another view in the window started. */
export function pauseAudioHere(): void {
  window.dispatchEvent(new CustomEvent(PAUSE));
}

export function onPlayingHere(listener: () => void): () => void {
  window.addEventListener(PLAYING, listener);
  return () => window.removeEventListener(PLAYING, listener);
}

/** Pauses `source` whenever something else starts. */
export function yieldToOthers(source: HTMLMediaElement): () => void {
  const other = (event: Event) => { if (event.type === PAUSE || (event as CustomEvent<unknown>).detail !== source) { source.pause(); } };
  window.addEventListener(PLAYING, other);
  window.addEventListener(PAUSE, other);
  return () => {
    window.removeEventListener(PLAYING, other);
    window.removeEventListener(PAUSE, other);
  };
}
