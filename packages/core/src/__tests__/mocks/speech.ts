import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { FolderStorage } from '@/platform';

const file = JSON.parse(readFileSync(path.resolve(__dirname, '../fixtures/openrouter-speech-2026-12-28.json'), 'utf8')) as {
  speech: unknown; models: { data: Array<{ id: string; pricing: { prompt: string; completion: string } }> }; zdr: unknown;
  endpoints: Record<string, { data: { endpoints: Array<{ tag: string; status: number; pricing: { prompt: string; completion: string } }> } }>;
};
/** OpenRouter's three public lists as read on 2026-12-28, voices cut short except on the starting model. */
export const speechLists = file;

export const json = (body: unknown, init?: ResponseInit) => new Response(JSON.stringify(body), init);

/** Answers the public lists. Anything else is the test's to answer. */
export function listsOnly(url: string, lists = speechLists): Response | undefined {
  const at = url.replace('https://openrouter.ai/api/v1', '');
  if (at === '/audio/speech/models') { return json(lists.speech); }
  if (at === '/models?output_modalities=speech') { return json(lists.models); }
  if (at === '/endpoints/zdr') { return json(lists.zdr); }
  const model = /^\/models\/(.+)\/endpoints$/.exec(at)?.[1];
  return model && lists.endpoints[model] ? json(lists.endpoints[model]) : undefined;
}

/** MPEG 1 layer III frames, 128 kbps at 44.1 kHz: 417 bytes and 26.12 ms each. */
export function mp3(frames: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(frames * 417);
  for (let i = 0; i < frames; i++) { bytes.set([0xff, 0xfb, 0x90, 0x00], i * 417); }
  return bytes;
}

export function wav(seconds: number, statedSize?: number): Uint8Array<ArrayBuffer> {
  const data = seconds * 48_000;
  const bytes = new Uint8Array(44 + data);
  const view = new DataView(bytes.buffer);
  const word = (at: number, text: string) => { for (let i = 0; i < 4; i++) { bytes[at + i] = text.charCodeAt(i); } };
  word(0, 'RIFF'); word(8, 'WAVE'); word(12, 'fmt '); word(36, 'data');
  view.setUint32(16, 16, true); view.setUint32(28, 48_000, true); view.setUint32(40, statedSize ?? data, true);
  return bytes;
}

export function memoryFolder(now: () => number = () => 0) {
  const files = new Map<string, { bytes: Uint8Array; modifiedAt: number }>();
  const folder: jest.Mocked<FolderStorage> = {
    list: jest.fn(async () => [...files].map(([name, { bytes, modifiedAt }]) => ({ name, bytes: bytes.length, modifiedAt }))),
    read: jest.fn(async name => { const held = files.get(name); if (!held) { throw new Error('gone'); } return held.bytes; }),
    write: jest.fn(async (name, bytes) => { files.set(name, { bytes, modifiedAt: now() }); }),
    rename: jest.fn(async (from, to) => { const held = files.get(from); if (!held) { throw new Error('gone'); } files.delete(from); files.set(to, held); }),
    delete: jest.fn(async name => { files.delete(name); })
  };
  return { folder, files };
}
