import { gzipSync } from 'node:zlib';
import { CadenceService } from '@services/measurement/CadenceService';

const table = gzipSync('PM-CADENCE\t2\t1\nzella\t1:1:0:AH1\n');
const sources = [{ text: 'Zella.' }, { text: 'Zella.' }];

describe('CadenceService', () => {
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
