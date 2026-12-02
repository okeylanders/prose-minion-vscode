import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { pathToFileURL } from 'url';
import { gzipSync } from 'zlib';
import { createCadenceDictionaryLoader } from '@/tools/measure/cadence/CadenceDictionary';

const app = resolve(__dirname, '../../../../../../../apps/vscode-extension');
const generator = join(app, 'scripts/generate-cadence-table.mjs');
const tableName = 'pronunciations.v2.tsv.gz';

describe('packaged cadence pronunciation data', () => {
  it('round-trips a fixture with numerically ordered alternates, annotations, stress and consonant clusters', async () => {
    const fixture = Object.fromEntries([
      ['reading(10)', 'R IY2 D IH0 NG'],
      ['hmm', 'HH M'],
      ['reading(2)', 'R EH0 D IH1 NG'],
      ['strict', 'S T R IH1 K T # not a phoneme: AH0'],
      ['reading', 'R IY1 D IH0 NG'],
    ]);
    const encode = (entries: Record<string, string>) => execFileSync(process.execPath, [
      '--input-type=module', '-e',
      `import { encodeCadenceDictionary } from ${JSON.stringify(pathToFileURL(generator).href)};
       process.stdout.write(encodeCadenceDictionary(JSON.parse(process.argv[1])));`, JSON.stringify(entries),
    ]);
    const bytes = encode(fixture);
    expect(encode(Object.fromEntries(Object.entries(fixture).reverse()))).toEqual(bytes);
    const dictionary = await createCadenceDictionaryLoader(async () => bytes)();
    expect([...dictionary]).toEqual([
      ['hmm', [{ stress: '', initial: 2, final: 2, lastPhoneme: 'M' }]],
      ['reading', [
        { stress: '10', initial: 1, final: 1, lastPhoneme: 'NG' },
        { stress: '01', initial: 1, final: 1, lastPhoneme: 'NG' },
        { stress: '20', initial: 1, final: 1, lastPhoneme: 'NG' },
      ]],
      ['strict', [{ stress: '1', initial: 3, final: 2, lastPhoneme: 'T' }]],
    ]);
  });

  it('stages the entire pinned dictionary and byte-for-byte copies of all three notices', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'cadence-assets-'));
    try {
      execFileSync(process.execPath, [generator, directory]);
      const dict = await createCadenceDictionaryLoader(async () => readFileSync(join(directory, tableName)))();
      expect(dict.size).toBe(126046);
      expect([...dict.values()].reduce((sum, variants) => sum + variants.length, 0)).toBe(135155);
      expect(dict.get('hmm')).toEqual([{ stress: '', initial: 2, final: 2, lastPhoneme: 'M' }]);
      expect(dict.get('aalborg')).toEqual([
        { stress: '10', initial: 0, final: 2, lastPhoneme: 'G' }, { stress: '10', initial: 0, final: 2, lastPhoneme: 'G' },
      ]);
      const originals = [
        ['cmudict.LICENSE', join(app, 'scripts/licenses/cmudict.LICENSE')],
        ['cmu-pronouncing-dictionary.LICENSE', join(dirname(require.resolve('cmu-pronouncing-dictionary')), 'license')],
        ['syllable.LICENSE', join(dirname(require.resolve('syllable')), 'license')],
      ];
      for (const [notice, source] of originals) {
        expect(readFileSync(join(directory, notice))).toEqual(readFileSync(source));
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 30000);

  it('reads lazily, shares a pending attempt and caches successful decoding after a failed read', async () => {
    const read = jest.fn<Promise<Uint8Array>, []>()
      .mockRejectedValueOnce(new Error('asset unavailable'))
      .mockResolvedValueOnce(gzipSync('PM-CADENCE\t2\t1\ncat\t1:1:1:T\n'));
    const load = createCadenceDictionaryLoader(read);
    expect(read).not.toHaveBeenCalled();
    const missing = load();
    expect(load()).toBe(missing);
    await expect(missing).rejects.toThrow('asset unavailable');
    const retry = load();
    expect(load()).toBe(retry);
    const dictionary = await retry;
    expect(dictionary.get('cat')).toEqual([{ stress: '1', initial: 1, final: 1, lastPhoneme: 'T' }]);
    expect(await load()).toBe(dictionary);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['invalid gzip', Buffer.from('bad gzip')],
    ['wrong version', gzipSync('PM-CADENCE\t3\t1\ncat\t1:1:1:T\n')],
    ['missing row', gzipSync('PM-CADENCE\t2\t2\ncat\t1:1:1:T\n')],
    ['duplicate key', gzipSync('PM-CADENCE\t2\t2\ncat\t1:1:1:T\ncat\t1:1:1:T\n')],
    ['missing final phoneme', gzipSync('PM-CADENCE\t2\t1\ncat\t1:1:1\n')],
    ['invalid stress', gzipSync('PM-CADENCE\t2\t1\ncat\t3:1:1:T\n')],
  ])('clears a failed decode for retry (%s)', async (_reason, bytes) => {
    const read = jest.fn().mockResolvedValueOnce(bytes)
      .mockResolvedValueOnce(gzipSync('PM-CADENCE\t2\t1\ncat\t1:1:1:T\n'));
    const load = createCadenceDictionaryLoader(read);
    await expect(load()).rejects.toThrow();
    expect((await load()).has('cat')).toBe(true);
  });
});
