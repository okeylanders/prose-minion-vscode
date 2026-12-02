/* eslint-disable @typescript-eslint/naming-convention -- these setting keys preserve the writer's exact spellings. */
import { createFakeSettings, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { CadencePronunciationWriter } from '@/application/services/cadence/CadencePronunciationWriter';
import { parseCadenceOverrides } from '@/tools/measure/cadence/cadencePronunciations';

const setting = 'cadence.pronunciations';
function project(raw?: unknown) {
  const values: Record<string, unknown> = { [setting]: raw };
  const user = { [setting]: { UnrelatedUserName: '1' } };
  const settings = createFakeSettings(user, values);
  const roots = [{ name: 'A', path: '/private/a' }, { name: 'B', path: '/private/b' }];
  const workspace = createFakeWorkspace({ workspaceFolders: () => roots });
  return { values, user, settings, roots, writer: new CadencePronunciationWriter(settings, workspace) };
}

describe('editing a single workspace pronunciation', () => {
  it('preserves raw siblings, replaces normalized aliases and removes all target spellings', async () => {
    const strangeSibling = { nested: ['retain'] };
    const raw = { "DiNaH's": 42, 'Dinah’s': 'D AY1 N AH0 Z', 'DINAH’S': '0', Hare: 'HH EH1 R', broken: strangeSibling };
    Object.defineProperty(raw, '__proto__', { enumerable: true, value: 'preserve as data' });
    const { writer, user } = project(raw);
    expect(writer.list()).toEqual({ available: true, storedCount: 6, entries: [{ word: 'Dinah’s', stress: '10' }, { word: 'Hare', stress: '1' }] });
    const sheet = writer.inspect("dinah's");
    expect(sheet).toMatchObject({ word: 'Dinah’s', stress: '10' });
    expect(await writer.save(sheet, ' 2  1\t0 ')).toEqual({ kind: 'saved' });
    expect(Object.entries(writer.readRaw() as object)).toEqual([
      ['Dinah’s', '2 1 0'], ['Hare', 'HH EH1 R'], ['broken', strangeSibling], ['__proto__', 'preserve as data']
    ]);
    expect(await writer.remove(writer.inspect('DINAH’S'))).toEqual({ kind: 'removed' });
    expect(writer.list()).toEqual({ available: true, storedCount: 3, entries: [{ word: 'Hare', stress: '1' }] });
    expect(user[setting]).toEqual({ UnrelatedUserName: '1' });
    const duplicate = project({ Dinah: '1 0', DINAH: '0 1' }).writer;
    expect(await duplicate.remove(duplicate.inspect('dinah'))).toEqual({ kind: 'removed' });
    expect(duplicate.readRaw()).toEqual({});
  });

  it('retains raw ARPABET when unchanged, updates only vowel stress at the same count and stores a changed count as stress only', async () => {
    const { writer, settings } = project({ BESS: 17, Bess: ' B  EH1\tS ', Dinah: 'D AY1 N AH0' });
    const write = jest.spyOn(settings, 'updateWorkspace');
    const edit = writer.inspect('bess');
    expect(edit).toMatchObject({ word: 'Bess', stress: '1', hasPhonemes: true });
    expect(await writer.save(edit, '1')).toEqual({ kind: 'saved' });
    expect(write).not.toHaveBeenCalled();
    expect(await writer.save(edit, '2')).toEqual({ kind: 'saved' });
    expect(writer.readRaw()).toEqual({ Bess: ' B  EH2\tS ', Dinah: 'D AY1 N AH0' });
    expect(await writer.save(writer.inspect('Dinah'), '0 2')).toEqual({ kind: 'saved' });
    expect(writer.readRaw()).toMatchObject({ Dinah: 'D AY0 N AH2' });
    expect(parseCadenceOverrides(writer.readRaw()).get('bess')).toMatchObject({ stress: '2', initial: 1, final: 1, lastPhoneme: 'S' });
    expect(await writer.save(writer.inspect('Bess'), '1 0')).toEqual({ kind: 'saved' });
    expect(writer.readRaw()).toMatchObject({ Bess: '1 0' });
    expect(writer.inspect('Bess').hasPhonemes).toBe(false);
  });

  it('counts every stored key and preserves the observable order at and beyond the parser limit', async () => {
    const fillers = Object.fromEntries(Array.from({ length: 127 }, (_, i) => [`unreadable-key-${i}`, i]));
    const { writer, values } = project({ ...fillers, Hare: '1' });
    expect(await writer.save(writer.inspect('Alice'), '1')).toMatchObject({ kind: 'refused', reason: 'full' });
    expect(await writer.save(writer.inspect('Hare'), '0')).toEqual({ kind: 'saved' });
    expect(parseCadenceOverrides(writer.readRaw()).get('hare')?.stress).toBe('0');
    values[setting] = { ...(writer.readRaw() as object), Dormouse: '1 0' };
    expect(await writer.save(writer.inspect('Dormouse'), '0 1')).toMatchObject({ kind: 'refused', reason: 'full' });
    expect(await writer.remove(writer.inspect('Hare'))).toEqual({ kind: 'removed' });
    expect(parseCadenceOverrides(writer.readRaw()).get('dormouse')?.stress).toBe('10');
  });

  it('isolates workspace maps and refuses an unhosted or stale sheet without writing', async () => {
    const first = project({ Hare: '1' });
    const second = project({ Hare: '0' });
    const sheet = first.writer.inspect('Hare');
    expect(await second.writer.save(sheet, '2')).toMatchObject({ kind: 'refused', reason: 'conflict' });
    expect(second.writer.readRaw()).toEqual({ Hare: '0' });
    first.roots.splice(0);
    expect(first.writer.list().available).toBe(false);
    expect(await first.writer.save(sheet, '2')).toMatchObject({ kind: 'refused', reason: 'noWorkspace', message: 'Open a folder to keep a pronunciation list.' });
    first.roots.push({ name: 'Other', path: '/private/other' });
    expect(await first.writer.remove(sheet)).toMatchObject({ kind: 'refused', reason: 'conflict' });
  });

  it.each([null, [], 'wrong form', 17])('preserves a malformed top-level value and refuses with host words', async raw => {
    const { writer } = project(raw);
    expect(await writer.save(writer.inspect('Hare'), '1')).toMatchObject({ kind: 'refused', reason: 'malformed', message: expect.stringContaining('Workspace Settings') });
    expect(writer.readRaw()).toBe(raw);
  });

  it('rejects an invalid name or sheet pattern before touching workspace settings', async () => {
    const { writer, settings } = project();
    const write = jest.spyOn(settings, 'updateWorkspace');
    expect(await writer.save(writer.inspect('two words'), '0')).toMatchObject({ kind: 'refused', reason: 'invalidWord' });
    for (const bad of ['', '10', '3', 'D AY1', Array(33).fill('1').join(' ')]) {
      expect(await writer.save(writer.inspect('Hare'), bad)).toMatchObject({ kind: 'refused', reason: 'invalidPattern' });
    }
    expect(write).not.toHaveBeenCalled();
  });

  it('serializes saves and retains unrelated edits made while a sheet is open', async () => {
    const { writer, values, settings } = project({ Dinah: '1 0' });
    const originalWrite = settings.updateWorkspace.bind(settings);
    let unblock!: () => void;
    const hold = new Promise<void>(resolve => { unblock = resolve; });
    const write = jest.spyOn(settings, 'updateWorkspace').mockImplementationOnce(async (section, key, value) => {
      await hold;
      await originalWrite(section, key, value);
    });
    const first = writer.save(writer.inspect('Alice'), '1 0');
    const second = writer.save(writer.inspect('Hare'), '1');
    await Promise.resolve();
    expect(write).toHaveBeenCalledTimes(1);
    unblock();
    expect(await Promise.all([first, second])).toEqual([{ kind: 'saved' }, { kind: 'saved' }]);
    expect(writer.readRaw()).toEqual({ Dinah: '1 0', Alice: '1 0', Hare: '1' });
    const sheet = writer.inspect('Dinah');
    values[setting] = { ...(writer.readRaw() as object), External: '1' };
    expect(await writer.save(sheet, '2 0')).toEqual({ kind: 'saved' });
    expect(writer.readRaw()).toEqual({ Dinah: '2 0', Alice: '1 0', Hare: '1', External: '1' });
    expect(await writer.remove(sheet)).toMatchObject({ kind: 'refused', reason: 'conflict' });
  });

  it('returns a plain refusal on a failed write and releases the queue for retry', async () => {
    const { writer, settings } = project();
    jest.spyOn(settings, 'updateWorkspace').mockRejectedValueOnce(new Error('private config path'));
    const sheet = writer.inspect('Alice');
    const failed = await writer.save(sheet, '1 0');
    expect(failed).toMatchObject({ kind: 'refused', reason: 'writeFailed' });
    expect(JSON.stringify(failed)).not.toContain('private config path');
    expect(await writer.save(sheet, '1 0')).toEqual({ kind: 'saved' });
  });
});
