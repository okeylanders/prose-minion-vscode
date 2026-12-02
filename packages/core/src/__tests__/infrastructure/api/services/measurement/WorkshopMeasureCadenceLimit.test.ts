import { gzipSync } from 'zlib';
import { CadenceService } from '@services/measurement/CadenceService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopMeasureScope } from '@shared/types/workshopCapabilities';
import { projectWorkshopMeasureHost } from './projectWorkshopMeasureHost';

const limit = 64 * 1024;
const context = { selectedTexts: [], signal: new AbortController().signal };
const groupAndFile: WorkshopMeasureScope[] = [
  { kind: 'group', group: 'chapters' }, { kind: 'file', file: { group: 'chapters', path: 'private-first.md' } }
];

function prose(bytes: number) {
  const sentence = 'Tea rose. Thé.';
  return sentence + ' '.repeat(bytes - Buffer.byteLength(sentence, 'utf8'));
}

function sources(firstBytes: number, secondBytes: number) {
  const loadDictionary = jest.fn(async () => gzipSync('PM-CADENCE\t2\t1\ntea\t1:1:0:IY1\n'));
  const cadence = new CadenceService(loadDictionary, () => ({}));
  const scan = jest.spyOn(cadence, 'scan');
  const host = projectWorkshopMeasureHost(cadence);
  const files = new Map<string, string>([
    ['private-first.md', prose(firstBytes)], ['private-second.md', prose(secondBytes)]
  ]);
  // A stale listing cannot hide bytes in a surviving file. An unreadable file contributes no text.
  host.listGroupFiles.mockResolvedValue([...files.keys(), 'omitted.md'].map(relativePath => ({
    group: 'chapters', relativePath, workspaceFolderPath: host.secretRoot,
    absolutePath: `${host.secretRoot}/${relativePath}`, sizeBytes: relativePath === 'omitted.md' ? limit : 12
  })));
  host.readFile.mockImplementation(async path => {
    const body = files.get(path.slice(host.secretRoot.length + 1));
    if (body === undefined) { throw new Error('Private unreadable path'); }
    return Buffer.from(body, 'utf8');
  });
  return { ...host, loadDictionary, scan };
}

describe('cadence total byte admission', () => {
  it('admits exactly 64 KiB across deduplicated files and excludes unreadable sources before the real scan', async () => {
    expect(PROMPT_BUDGETS.workshopMeasure.cadenceBytes).toBe(limit);
    const { measures, readFile, scan, loadDictionary } = sources(limit / 2, limit / 2);
    const result = await measures.run({ capability: 'measure.cadence', scopes: groupAndFile }, context);
    expect(result).toMatchObject({ kind: 'rows', sources: 2, omitted: 1 });
    expect(readFile).toHaveBeenCalledTimes(3);
    expect(scan).toHaveBeenCalledTimes(1);
    expect(scan.mock.calls[0][0].map(source => Buffer.byteLength(source.text, 'utf8'))).toEqual([limit / 2, limit / 2]);
    expect(loadDictionary).toHaveBeenCalledTimes(1);
  });

  it('refuses a single extra UTF-8 byte across two files before scansion, while counting measures still admit the group', async () => {
    const { measures, scan, loadDictionary, logs } = sources(limit / 2, limit / 2 + 1);
    const refusal = await measures.run({ capability: 'measure.cadence', scopes: groupAndFile }, context);
    expect(refusal).toEqual({
      kind: 'refused', reason: 'The sources total 65537 UTF-8 bytes. Cadence reads at most 65536 bytes in total. Measure one chapter or passage at a time.'
    });
    expect(scan).not.toHaveBeenCalled();
    expect(loadDictionary).not.toHaveBeenCalled();
    expect(logs.appendLine).not.toHaveBeenCalled();
    expect(await measures.run({ capability: 'measure.search', scopes: groupAndFile, targets: ['Tea'] }, context))
      .toMatchObject({ kind: 'rows', sources: 2, omitted: 1, rows: expect.arrayContaining(['Tea: 2 occurrences in 2 sources']) });
  });

  it.each([
    { includesGroup: false, observation: 'The sources total' },
    { includesGroup: true, observation: 'The supplied text alone totals' }
  ])('reports the known byte quantity when supplied text trips the early safety check (catalog: $includesGroup)', async ({ includesGroup, observation }) => {
    const { measures, listGroupFiles, readFile, loadDictionary } = sources(20, 20);
    const scopes: WorkshopMeasureScope[] = [{ kind: 'excerpt' }, { kind: 'selectedText' }];
    if (includesGroup) {
      scopes.push({ kind: 'group', group: 'chapters' });
    }
    const threshold = PROMPT_BUDGETS.workshopMeasure.fileBytes;
    const selectedTexts = ['é'.repeat(threshold / 2) + 'x', 'ab'];
    const result = await measures.run({ capability: 'measure.cadence', scopes }, { ...context, excerpt: 'tea', selectedTexts });
    expect(result).toEqual({
      kind: 'refused',
      reason: `${observation} ${threshold + 6} UTF-8 bytes. Cadence reads at most 65536 bytes in total. Measure one chapter or passage at a time.`
    });
    expect(listGroupFiles).not.toHaveBeenCalled();
    expect(readFile).not.toHaveBeenCalled();
    expect(loadDictionary).not.toHaveBeenCalled();
  });

  it('reports an oversized catalog entry without reading any file or claiming to know the readable-text total', async () => {
    const { measures, secretRoot, listGroupFiles, readFile, scan } = sources(20, 20);
    const sizeBytes = PROMPT_BUDGETS.workshopMeasure.fileBytes + 8;
    listGroupFiles.mockResolvedValue(['private-first.md', 'private-second.md'].map((relativePath, i) => ({
      group: 'chapters', relativePath, workspaceFolderPath: secretRoot,
      absolutePath: `${secretRoot}/${relativePath}`, sizeBytes: i === 0 ? sizeBytes : 40
    })));
    expect(await measures.run({ capability: 'measure.cadence', scopes: groupAndFile }, context)).toEqual({
      kind: 'refused',
      reason: `A source was sized at ${sizeBytes} bytes. Cadence reads at most 65536 bytes in total. Measure one chapter or passage at a time.`
    });
    expect(readFile).not.toHaveBeenCalled();
    expect(scan).not.toHaveBeenCalled();
  });

  it.each([
    { lastFileBytes: limit + 1, reads: 0, observation: 'A source was sized at 65537 bytes.' },
    { lastFileBytes: 15_000, reads: 40, observation: 'The sources total 600000 UTF-8 bytes.' }
  ])('checks a 40-chapter group with a $lastFileBytes-byte final file before scanning', async ({ lastFileBytes, reads, observation }) => {
    const { measures, secretRoot, listGroupFiles, readFile, loadDictionary } = sources(20, 20);
    const chapters = Array.from({ length: 40 }, (_, i) => {
      const relativePath = `private-chapter-${i + 1}.md`;
      return {
        group: 'chapters' as const, relativePath, workspaceFolderPath: secretRoot,
        absolutePath: `${secretRoot}/${relativePath}`, sizeBytes: i === 39 ? lastFileBytes : 15_000
      };
    });
    listGroupFiles.mockResolvedValue(chapters);
    readFile.mockImplementation(async path => Buffer.from(prose(path.endsWith('chapter-40.md') ? lastFileBytes : 15_000)));
    expect(await measures.run({ capability: 'measure.cadence', scopes: [{ kind: 'group', group: 'chapters' }] }, context))
      .toEqual({ kind: 'refused', reason: `${observation} Cadence reads at most 65536 bytes in total. Measure one chapter or passage at a time.` });
    expect(listGroupFiles).toHaveBeenCalledTimes(1);
    expect(readFile).toHaveBeenCalledTimes(reads);
    expect(loadDictionary).not.toHaveBeenCalled();
  });

  it('reports the exact total for an entirely by-value 65537-byte request', async () => {
    const { measures, listGroupFiles, readFile, loadDictionary } = sources(20, 20);
    const selectedTexts = ['é'.repeat(limit / 2) + 'x'];
    expect(await measures.run({ capability: 'measure.cadence', scopes: [{ kind: 'selectedText' }] }, { ...context, selectedTexts }))
      .toEqual({ kind: 'refused', reason: 'The sources total 65537 UTF-8 bytes. Cadence reads at most 65536 bytes in total. Measure one chapter or passage at a time.' });
    expect(listGroupFiles).not.toHaveBeenCalled();
    expect(readFile).not.toHaveBeenCalled();
    expect(loadDictionary).not.toHaveBeenCalled();
  });

  it('rechecks a source that grew past the cadence per-file limit and keeps the observed-size refusal', async () => {
    const { measures, readFile, scan } = sources(limit + 1, 30);
    expect(await measures.run({ capability: 'measure.cadence', scopes: [groupAndFile[1]] }, context)).toEqual({
      kind: 'refused', reason: 'A source was sized at 65537 bytes. Cadence reads at most 65536 bytes in total. Measure one chapter or passage at a time.'
    });
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(scan).not.toHaveBeenCalled();
  });

  it('charges decoded text for individually admissible files with BOMs and omits invalid UTF-8', async () => {
    const { measures, readFile } = sources(limit / 2, limit / 2);
    readFile.mockImplementation(async path => path.endsWith('omitted.md')
      ? Buffer.from([0xff]) : Buffer.from('\ufeff' + prose(limit / 2)));
    expect(await measures.run({ capability: 'measure.cadence', scopes: groupAndFile }, context))
      .toMatchObject({ kind: 'rows', sources: 2, omitted: 1 });
  });

  it('charges the pinned excerpt and each Selected Text attachment alongside the readable files', async () => {
    const { measures, scan } = sources(limit / 2, limit / 2 - 3);
    const scopes: WorkshopMeasureScope[] = [{ kind: 'excerpt' }, ...groupAndFile, { kind: 'selectedText' }];
    const before = { ...context, excerpt: 'é', selectedTexts: ['a'] };
    expect(await measures.run({ capability: 'measure.cadence', scopes }, before))
      .toMatchObject({ kind: 'rows', sources: 4, omitted: 1 });
    expect(await measures.run({ capability: 'measure.cadence', scopes }, { ...before, selectedTexts: ['a', 'b'] }))
      .toEqual({ kind: 'refused', reason: 'The sources total 65537 UTF-8 bytes. Cadence reads at most 65536 bytes in total. Measure one chapter or passage at a time.' });
    expect(scan).toHaveBeenCalledTimes(1);
  });
});
