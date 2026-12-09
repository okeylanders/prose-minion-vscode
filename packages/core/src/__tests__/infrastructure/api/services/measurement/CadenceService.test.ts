import { gzipSync } from 'node:zlib';
import { CadenceService } from '@services/measurement/CadenceService';
import { buildCadenceTestAsset } from '@/__tests__/tools/measure/cadence/cadenceTestAsset';
import * as scanner from '@/tools/measure/cadence/scanCadenceSource';

const table = gzipSync('PM-CADENCE\t2\t1\nzella\t1:1:0:AH1\n');
const sources = [{ text: 'Zella.' }, { text: 'Zella.' }];

describe('CadenceService', () => {
  it('keys the effective pronunciation basis independently of order, ignored entries and spelling aliases', async () => {
    const raw: Record<string, string> = { zella: '1 0', tea: 'T IY1' };
    const settings = jest.fn<unknown, []>().mockReturnValue(raw);
    const cadence = new CadenceService(async () => table, settings);
    const basis = cadence.captureBasis();
    settings.mockReturnValue({ invalid: 'wrong', tea: 'T IY1', ['ZELLA']: ' 1  0 ' });
    expect(cadence.currentRevision()).toBe(basis.revision);
    raw.zella = '0 1';
    settings.mockReturnValue(raw);
    expect(cadence.currentRevision()).not.toBe(basis.revision);
    expect((await cadence.scanWithBasis('Zella.', basis))[0].stress).toBe('10');
    expect((await cadence.scanWithBasis('Zella.', cadence.captureBasis()))[0].stress).toBe('01');
  });

  it('scans the suggested line once with the held basis and reports its own marks', async () => {
    const read = jest.fn(buildCadenceTestAsset);
    const settings = jest.fn<unknown, []>().mockReturnValue({});
    const cadence = new CadenceService(read, settings);
    const basis = cadence.captureBasis();
    settings.mockReturnValue({ front: '2 0 0' });
    const calls = jest.spyOn(scanner, 'scanCadenceSource');
    try {
      const line = 'Her name was on the front.';
      const measured = await cadence.measureSuggestedLine(line, basis);
      expect(measured).toMatchObject({ syllables: 6, stress: '011001', terminal: 'stressed' });
      expect(measured?.words.map(word => line.slice(word.start, word.end))).toEqual(['Her', 'name', 'was', 'on', 'the', 'front']);
      expect(calls).toHaveBeenCalledTimes(1);
      expect(await cadence.measureSuggestedLine('One. Two.', basis)).toBeUndefined();
      expect(await cadence.measureSuggestedLine('...', basis)).toBeUndefined();
      expect(settings).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      calls.mockRestore();
    }
  }, 30000);

  it('loads once on first use while simultaneous scans retain their own workspace pronunciations', async () => {
    let deliver!: (bytes: Uint8Array) => void;
    const read = jest.fn(() => new Promise<Uint8Array>(resolve => { deliver = resolve; }));
    const settings = jest.fn<unknown, []>()
      .mockReturnValueOnce({ zella: 'Z EH1 L AH0' })
      .mockReturnValueOnce({})
      .mockReturnValueOnce({ zella: 'Z EH0 L AH1' });
    const cadence = new CadenceService(read, settings);
    expect(read).not.toHaveBeenCalled();
    expect(settings).not.toHaveBeenCalled();

    const first = cadence.scan(sources);
    const second = cadence.scan(sources);
    await Promise.resolve();
    expect(read).toHaveBeenCalledTimes(1);
    expect(settings).toHaveBeenCalledTimes(2);
    deliver(table);
    const [projectScan, dictionaryScan] = await Promise.all([first, second]);
    expect(projectScan.map(rows => rows[0].id)).toEqual(['F1:S1', 'F2:S1']);
    for (const [row] of projectScan) {
      expect(row).toMatchObject({ syllables: 2, stress: '10', twin: null, words: [{ origin: 'project' }] });
    }
    expect(dictionaryScan.map(([row]) => row.syllables)).toEqual([1, 1]);
    const latest = await cadence.scan(sources);
    expect(latest[0][0].stress).toBe('01');
    expect(settings).toHaveBeenCalledTimes(3);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('discards a failed dictionary load and retries without exposing the failing path', async () => {
    const read = jest.fn().mockRejectedValueOnce(new Error('private-install-path')).mockResolvedValueOnce(table);
    const cadence = new CadenceService(read, () => ({}));
    await expect(cadence.scan(sources)).rejects.toThrow(/^Cadence measurements are unavailable\.$/);
    const retry = await cadence.scan(sources);
    expect(retry[0][0].words[0].origin).toBe('dictionary');
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('a cancelled scan leaves the shared dictionary available to another scan', async () => {
    const stop = new AbortController();
    const cadence = new CadenceService(async () => { stop.abort(); return table; }, () => ({}));
    const stopped = cadence.scan(sources, stop.signal);
    const other = cadence.scan(sources);
    await expect(stopped).rejects.toThrow(/^Cadence scan cancelled\.$/);
    expect((await other)[1][0].syllables).toBe(1);
  });

  it('does no host reads for a scan that was already cancelled', async () => {
    const stop = new AbortController();
    stop.abort();
    const read = jest.fn(async () => table);
    const settings = jest.fn(() => ({}));
    const cadence = new CadenceService(read, settings);
    await expect(cadence.scan(sources, stop.signal)).rejects.toThrow(/^Cadence scan cancelled\.$/);
    expect(read).not.toHaveBeenCalled();
    expect(settings).not.toHaveBeenCalled();
  });
});
