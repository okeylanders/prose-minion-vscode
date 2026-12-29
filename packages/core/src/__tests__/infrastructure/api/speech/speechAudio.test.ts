import { readSpeechAudio } from '@/infrastructure/api/speech/speechAudio';
import { mp3, wav } from '../../../mocks/speech';

const join = (...parts: Uint8Array[]) => new Uint8Array(parts.flatMap(part => [...part]));

it('counts an MP3’s frames, past a tag before or between them', () => {
  expect(readSpeechAudio(mp3(100))).toEqual({ format: 'mp3', seconds: expect.closeTo(100 * 1152 / 44_100, 6) });
  const tag = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 3, 1, 2, 3]);
  expect(readSpeechAudio(join(tag, mp3(50), tag, mp3(50)))?.seconds).toBeCloseTo(100 * 1152 / 44_100, 6);
});

it('leaves out a last frame that didn’t arrive whole', () => {
  expect(readSpeechAudio(mp3(10).slice(0, 9 * 417 + 200))?.seconds).toBeCloseTo(9 * 1152 / 44_100, 6);
  expect(readSpeechAudio(mp3(1))?.seconds).toBeCloseTo(1152 / 44_100, 6);
});

it.each([[undefined], [0], [0xffffffff]])('reads a WAV’s length when it states %p', stated => {
  expect(readSpeechAudio(wav(2, stated))).toEqual({ format: 'wav', seconds: 2 });
});

it.each([
  ['nothing', new Uint8Array()], ['an error in JSON', new TextEncoder().encode('{"error":{"message":"busy"}}')],
  ['Ogg', new TextEncoder().encode('OggS'.padEnd(600, 'x'))], ['one stray frame mark', join(mp3(1).slice(0, 400), new Uint8Array(400))],
  ['a WAV with no sound', wav(0)], ['a frame’s header alone', mp3(1).slice(0, 4)], ['part of one frame', mp3(1).slice(0, 416)]
])('takes %s for no sound', (_name, bytes) => {
  expect(readSpeechAudio(bytes)).toBeUndefined();
});
