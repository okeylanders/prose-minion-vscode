/**
 * What a voice model's reply is (ADR 2026-12-29 D2, D4): the format its first
 * bytes prove, and its length read from the file itself. An MP3 often states
 * no length, so its frames are counted.
 */
export type SpeechAudioFormat = 'mp3' | 'wav';

export interface SpeechAudioFacts {
  readonly format: SpeechAudioFormat;
  readonly seconds: number;
}

const ascii = (bytes: Uint8Array, at: number, length: number): string => String.fromCharCode(...bytes.subarray(at, at + length));

/** The format and length, or undefined when the bytes are not playable MP3 or WAV sound. */
export function readSpeechAudio(bytes: Uint8Array): SpeechAudioFacts | undefined {
  const seconds = ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE' ? wavSeconds(bytes) : undefined;
  if (seconds) { return { format: 'wav', seconds }; }
  const mp3 = mp3Seconds(bytes);
  return mp3 ? { format: 'mp3', seconds: mp3 } : undefined;
}

function wavSeconds(bytes: Uint8Array): number | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let byteRate = 0;
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = ascii(bytes, at, 4);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === 'fmt ' && body + 12 <= bytes.length) { byteRate = view.getUint32(body + 8, true); }
    if (id === 'data') {
      // A streamed WAV can state a length of zero or 0xffffffff; what arrived is the length.
      const held = bytes.length - body;
      const length = size > 0 && size <= held ? size : held;
      return byteRate > 0 && length > 0 ? length / byteRate : undefined;
    }
    at = body + size + (size % 2);
  }
  return undefined;
}

const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES = [44_100, 48_000, 32_000];

interface Mp3Frame { readonly length: number; readonly seconds: number }

/** One MPEG layer III frame's header at `at`. */
function mp3Frame(bytes: Uint8Array, at: number): Mp3Frame | undefined {
  if (at + 4 > bytes.length || bytes[at] !== 0xff || (bytes[at + 1] & 0xe0) !== 0xe0) { return undefined; }
  const version = (bytes[at + 1] >> 3) & 3; // 3 is MPEG 1, 2 is MPEG 2, 0 is MPEG 2.5.
  const layer = (bytes[at + 1] >> 1) & 3;
  const kbps = (version === 3 ? BITRATES_V1_L3 : BITRATES_V2_L3)[bytes[at + 2] >> 4];
  const base = SAMPLE_RATES[(bytes[at + 2] >> 2) & 3];
  if (version === 1 || layer !== 1 || !kbps || !base) { return undefined; }
  const sampleRate = version === 3 ? base : version === 2 ? base / 2 : base / 4;
  const samples = version === 3 ? 1152 : 576;
  const padding = (bytes[at + 2] >> 1) & 1;
  return { length: Math.floor((samples / 8) * kbps * 1000 / sampleRate) + padding, seconds: samples / sampleRate };
}

/** The end of an ID3v2 tag at `at`, or `at` when there is none. */
function pastId3(bytes: Uint8Array, at: number): number {
  if (at + 10 > bytes.length || ascii(bytes, at, 3) !== 'ID3') { return at; }
  const size = (bytes[at + 6] & 0x7f) << 21 | (bytes[at + 7] & 0x7f) << 14 | (bytes[at + 8] & 0x7f) << 7 | (bytes[at + 9] & 0x7f);
  return at + 10 + size;
}

/** Counts whole frames. The file must open on one that another follows, so stray bytes never read as sound. */
function mp3Seconds(bytes: Uint8Array): number | undefined {
  let at = pastId3(bytes, 0);
  const first = mp3Frame(bytes, at);
  if (!first || at + first.length > bytes.length || (at + first.length < bytes.length && !mp3Frame(bytes, at + first.length))) { return undefined; }
  let seconds = 0;
  while (at < bytes.length) {
    const frame = mp3Frame(bytes, at);
    if (frame && at + frame.length > bytes.length) { break; }
    if (frame) {
      seconds += frame.seconds;
      at += frame.length;
      continue;
    }
    // A reply joined from pieces can hold a tag between them.
    const tagged = pastId3(bytes, at);
    at = tagged > at ? tagged : at + 1;
  }
  return seconds;
}
