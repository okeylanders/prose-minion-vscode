import { gzipSync } from 'node:zlib';
import { CadencePronunciationWriter } from '@/application/services/cadence/CadencePronunciationWriter';
import { CadenceService } from '@services/measurement/CadenceService';
import { createFakeSettings, createFakeWorkspace } from '../../../mocks/platform';

it('uses saved workspace pronunciations in the next scan, including both possessives, after adding, changing and removing an entry', async () => {
  const key = 'proseMinion.cadence.pronunciations';
  const entries: Record<string, string> = { dinah: 'D AY1 N AH0' };
  // Start one short of capacity so changing and deleting a listed name exercise a full workspace.
  for (let i = 0; i < 126; i++) {
    const suffix = String.fromCharCode(97 + Math.floor(i / 26), 97 + i % 26);
    entries[`Alias${suffix}`] = 'AH0';
  }
  const user = { [key]: { quillaby: 'UW2' } };
  const settings = createFakeSettings(user, { [key]: entries });
  const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'Draft', path: '/draft' }, { name: 'Notes', path: '/notes' }] });
  const writer = new CadencePronunciationWriter(settings, workspace);
  const readTable = jest.fn(async () => gzipSync('PM-CADENCE\t2\t1\ndinah\t1:1:0:AH1\n'));
  const cadence = new CadenceService(readTable, () => writer.readRaw());
  const text = "Dinah Quillaby Quillaby's Quillaby’s.";
  const scan = async () => {
    const [[sentence]] = await cadence.scan([{ text }]);
    return sentence.words.map(word => [text.slice(word.start, word.end), word.origin, word.stress]);
  };

  const original = await scan();
  expect(original[0]).toEqual(['Dinah', 'project', '10']);
  expect(original.slice(1).map(([spelling, origin]) => [spelling, origin])).toEqual([
    ['Quillaby', 'fallback'], ["Quillaby's", 'fallback'], ['Quillaby’s', 'fallback']
  ]);

  await expect(writer.save(writer.inspect('Quillaby'), '1 0 0')).resolves.toMatchObject({ kind: 'saved' });
  expect(await scan()).toEqual([
    ['Dinah', 'project', '10'], ['Quillaby', 'project', '100'], ["Quillaby's", 'project', '100'], ['Quillaby’s', 'project', '100']
  ]);
  await expect(writer.save(writer.inspect('Zella'), '1')).resolves.toMatchObject({
    kind: 'refused', message: "This project's list is full (128 words). Remove one to add another."
  });
  await expect(writer.save(writer.inspect('Quillaby'), '0 2 1')).resolves.toMatchObject({ kind: 'saved' });
  expect(await scan()).toEqual([
    ['Dinah', 'project', '10'], ['Quillaby', 'project', '021'], ["Quillaby's", 'project', '021'], ['Quillaby’s', 'project', '021']
  ]);
  await expect(writer.remove(writer.inspect('Quillaby'))).resolves.toMatchObject({ kind: 'removed' });
  expect(await scan()).toEqual(original);
  expect(writer.readRaw()).toEqual(entries);
  expect(user[key]).toEqual({ quillaby: 'UW2' });
  expect(readTable).toHaveBeenCalledTimes(1);
});

it('retains the original phonemes and possessive stress when the displayed stress is saved unchanged', async () => {
  const key = 'proseMinion.cadence.pronunciations';
  const raw = { Quillaby: 'K W IH1 L AH0 B IY0 S' };
  const settings = createFakeSettings({}, { [key]: raw });
  const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'Draft', path: '/draft' }] });
  const writer = new CadencePronunciationWriter(settings, workspace);
  const cadence = new CadenceService(async () => gzipSync('PM-CADENCE\t2\t1\ncat\t1:1:1:T\n'), () => writer.readRaw());
  const measure = () => cadence.scan([{ text: 'Quillaby’s.' }]);
  const before = await measure();
  expect(before[0][0].words[0]).toMatchObject({ origin: 'project', stress: '1000' });

  const edit = writer.inspect('Quillaby');
  expect(edit.stress).toBe('100');
  await expect(writer.save(edit, '1 0 0')).resolves.toEqual({ kind: 'saved' });
  expect(writer.readRaw()).toEqual(raw);
  expect(await measure()).toEqual(before);
});
