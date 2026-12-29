import { ReadAloudAudioStore, type StoredAudioDetails } from '@/infrastructure/storage/ReadAloudAudioStore';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { memoryFolder } from '../../mocks/speech';

const details: StoredAudioDetails = {
  textSha256: 'abc', model: 'elevenlabs/eleven-v4-turbo', modelName: 'Eleven v4 Turbo', voice: 'george', words: 58, seconds: 18, expectedSeconds: 18.3
};
const sound = new Uint8Array([1, 2, 3]);
function setup() {
  let time = 1_000;
  const now = () => time;
  const { folder, files } = memoryFolder(now);
  const lines: string[] = [];
  const log = { appendLine: (line: string) => { lines.push(line); }, show: jest.fn(), clear: jest.fn() };
  return { store: new ReadAloudAudioStore(folder, log, now), folder, files, lines, tick: (ms = 1) => { time += ms; } };
}

it('keeps the sound beside a record that never holds the text, and finds it again', async () => {
  const { store, files } = setup();
  const kept = await store.save(sound, 'mp3', details);
  expect([...files.keys()].sort()).toEqual([`${kept.id}.json`, `${kept.id}.mp3`]);
  expect(JSON.parse(new TextDecoder().decode(files.get(`${kept.id}.json`)!.bytes))).toEqual({ ...details, id: kept.id, format: 'mp3', createdAt: 1_000 });
  expect((await store.made('abc'))[0]).toEqual(kept);
  expect((await store.made('other'))[0]).toBeUndefined();
  expect(await store.has(kept.id)).toBe(true);
});

it('gives the newest of two made from one text', async () => {
  const { store, tick } = setup();
  await store.save(sound, 'mp3', details);
  tick();
  const second = await store.save(sound, 'wav', { ...details, voice: 'alice' });
  expect((await store.made('abc'))[0]).toEqual(second);
});

it('keeps the newest files within the count', async () => {
  const { store, files, tick } = setup();
  const ids: string[] = [];
  for (let i = 0; i < PROMPT_BUDGETS.readAloud.keptReadings + 2; i++) { ids.push((await store.save(sound, 'mp3', details)).id); tick(); }
  expect(files.size).toBe(PROMPT_BUDGETS.readAloud.keptReadings * 2);
  expect(await store.has(ids[1])).toBe(false);
  expect(await store.has(ids[2])).toBe(true);
});

it('counts samples of a voice apart, so trying voices never pushes out a reading', async () => {
  const { store, tick } = setup();
  const reading = await store.save(sound, 'mp3', details);
  const samples: string[] = [];
  for (let i = 0; i < PROMPT_BUDGETS.readAloud.keptSamples + 1; i++) {
    tick();
    samples.push((await store.save(sound, 'mp3', { ...details, voice: `voice${i}`, sample: true })).id);
  }
  expect(await store.has(reading.id)).toBe(true);
  expect(await store.has(samples[0])).toBe(false);
  expect(await store.made('abc')).toEqual([reading]);
  expect(await store.made('abc', true)).toHaveLength(PROMPT_BUDGETS.readAloud.keptSamples);
});

it('keeps within the size too, and never drops the one just made', async () => {
  const { store, tick } = setup();
  const large = { length: PROMPT_BUDGETS.readAloud.keptBytes * 0.6 } as Uint8Array;
  const first = await store.save(large, 'wav', details);
  tick();
  const second = await store.save(large, 'wav', details);
  expect(await store.has(first.id)).toBe(false);
  expect(await store.has(second.id)).toBe(true);
});

it('never lists a half-written file, and clears an old one later', async () => {
  const { store, folder, files, tick } = setup();
  folder.write.mockImplementationOnce(async (name, bytes) => { files.set(name, { bytes, modifiedAt: 1_000 }); })
    .mockRejectedValueOnce(new Error('disk full'));
  await expect(store.save(sound, 'mp3', details)).rejects.toThrow('disk full');
  expect(files.size).toBe(0);
  files.set('0f0e0d0c-0000-4000-8000-000000000000.mp3.tmp-1', { bytes: sound, modifiedAt: 1_000 });
  files.set('0f0e0d0c-0000-4000-8000-000000000001.mp3', { bytes: sound, modifiedAt: 1_000 });
  expect((await store.made('abc'))[0]).toBeUndefined();
  await store.save(sound, 'mp3', details);
  expect(files.size).toBe(4);
  tick(2 * 60 * 60 * 1000);
  await store.save(sound, 'mp3', details);
  expect(files.size).toBe(4);
  expect([...files.keys()].some(name => name.startsWith('0f0e'))).toBe(false);
});

it('leaves a damaged record alone and reads past it', async () => {
  const { store, files } = setup();
  const kept = await store.save(sound, 'mp3', details);
  files.set('0f0e0d0c-0000-4000-8000-000000000000.json', { bytes: new TextEncoder().encode('{'), modifiedAt: 1_000 });
  files.set('0f0e0d0c-0000-4000-8000-000000000000.mp3', { bytes: sound, modifiedAt: 1_000 });
  expect((await store.made('abc'))[0]).toEqual(kept);
});

it('adds the late cost to a kept sound, and never brings a deleted one back', async () => {
  const { store, files } = setup();
  const kept = await store.save(sound, 'mp3', details);
  const charges = { calls: 1, openRouter: { usd: 0.0237, unknownCalls: 0 } };
  await store.recordCost(kept.id, charges);
  expect((await store.made('abc'))[0]).toEqual({ ...kept, charges });
  await store.delete(kept.id);
  await store.recordCost(kept.id, charges);
  expect(files.size).toBe(0);
});

it('deletes both files, by a whole id only', async () => {
  const { store, files } = setup();
  const { id } = await store.save(sound, 'mp3', details);
  for (const odd of ['', id.slice(0, 8), '../x']) { await store.delete(odd); }
  expect(files.size).toBe(2);
  await store.delete(id);
  expect(files.size).toBe(0);
  expect(ReadAloudAudioStore.fileName({ id: '../../secret', format: 'mp3' })).toBeUndefined();
});

it('waits on shutdown for the file being written', async () => {
  const { store, files } = setup();
  void store.save(sound, 'mp3', details);
  await store.shutDown();
  expect(files.size).toBe(2);
});
