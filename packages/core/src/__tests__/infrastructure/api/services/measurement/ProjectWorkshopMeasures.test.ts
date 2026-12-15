import { WorkshopMeasureCapability } from '@/application/services/workshop/measure/WorkshopMeasureCapability';
import { workshopReadEvidenceTokens } from '@/application/services/workshop/reads/WorkshopReadWindowFit';
import { translateWorkshopNativeToolCall } from '@/application/services/workshop/WorkshopNativeToolCallTranslator';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import type { ContextResourceCandidate } from '@/domain/models/ContextGeneration';
import { workshopStatsRows } from '@services/measurement/WorkshopMeasureStatsRows';
import type { WorkshopMeasureFirstRequest } from '@shared/types/workshopCapabilities';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { projectWorkshopMeasureHost as host } from './projectWorkshopMeasureHost';

const limits = PROMPT_BUDGETS.workshopMeasure;
const context = { signal: new AbortController().signal, excerpt: 'Alice ran', selectedTexts: ['after the Rabbit.', 'Alice followed.'] };

describe('ProjectWorkshopMeasures', () => {
  it('resolves markers and overlapping catalog scopes once, keeps per-file searching and Settings, and counts omissions', async () => {
    const { measures, listGroupFiles, readFile, editor } = host();
    const result = await measures.run({ capability: 'measure.search', scopes: [
      { kind: 'excerpt' }, { kind: 'selectedText' }, { kind: 'group', group: 'chapters' },
      { kind: 'file', file: { group: 'chapters', path: 'one.md' } }
    ], targets: ['Alice', 'alice', 'ran after'] }, context);
    expect(result).toMatchObject({ kind: 'rows', sources: 4, omitted: 1 });
    if (result.kind !== 'rows') {
      throw Error(result.reason);
    }
    expect(result.rows).toEqual(expect.arrayContaining(['Alice: 2 occurrences in 2 sources', 'alice: 0 occurrences in 0 sources', 'ran after: 0 occurrences in 0 sources']));
    expect(listGroupFiles).toHaveBeenCalledTimes(1);
    expect(readFile).toHaveBeenCalledTimes(2);
    expect(editor.currentSelection).not.toHaveBeenCalled();
  });

  it.each([
    {
      count: 1, bytes: limits.fileBytes + 1,
      reason: `1 source exceeds the per-source limit of ${limits.fileBytes} UTF-8 bytes. The largest is ${limits.fileBytes + 1} bytes. Use a shorter passage or narrow the group with match.`
    },
    {
      count: limits.files + 1, bytes: 1,
      reason: `${limits.files + 1} files or text sources were requested. A measurement reads at most ${limits.files}. Narrow the group with match or request fewer sources.`
    }
  ])('refuses $count sources of $bytes bytes before reading, while the paid caller reads the same group', async ({ count, bytes, reason }) => {
    const { measures, resolver, secretRoot, listGroupFiles, readFile } = host();
    const scopes = [{ kind: 'group' as const, group: 'chapters' as const }];
    const listed = Array.from({ length: count }, (_, index) => ({
      group: 'chapters' as const, relativePath: `chapter-${index}.md`, workspaceFolderPath: secretRoot,
      absolutePath: `${secretRoot}/chapter-${index}.md`, sizeBytes: bytes
    }));
    listGroupFiles.mockResolvedValue(listed);
    readFile.mockResolvedValue(Buffer.alloc(bytes, 65));

    await expect(measures.run({ capability: 'measure.flags', scopes }, context))
      .resolves.toEqual({ kind: 'refused', reason });
    expect(readFile).not.toHaveBeenCalled();
    const ordinary = await resolver.resolve(scopes, { editor: undefined });
    expect(ordinary.kind === 'files' && ordinary.files.length).toBe(count);
    expect(readFile).toHaveBeenCalledTimes(count);
  });

  it('checks actual bytes when a catalog file grows between the listing and the content read', async () => {
    const { measures, resolver, secretRoot, listGroupFiles, readFile, stats } = host();
    const limit = PROMPT_BUDGETS.workshopMeasure.fileBytes;
    const scopes = [{ kind: 'group' as const, group: 'chapters' as const }];
    listGroupFiles.mockResolvedValue([{ group: 'chapters', relativePath: 'growing.md', workspaceFolderPath: secretRoot,
      absolutePath: `${secretRoot}/growing.md`, sizeBytes: limit }]);
    readFile.mockResolvedValue(Buffer.alloc(limit + 1, 65));
    const analyze = jest.spyOn(stats, 'analyze');
    await expect(measures.run({ capability: 'measure.stats', scopes }, context))
      .resolves.toEqual({ kind: 'refused', reason: `1 source exceeds the per-source limit of ${limit} UTF-8 bytes. The largest is ${limit + 1} bytes. Use a shorter passage or narrow the group with match.` });
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(analyze).not.toHaveBeenCalled();
    const ordinary = await resolver.resolve(scopes, { editor: undefined });
    expect(ordinary.kind === 'files' && ordinary.files[0].text.length).toBe(limit + 1);
  });

  it('admits exactly 100 catalog files, including a manuscript exactly 1 MiB in UTF-8', async () => {
    const { measures, secretRoot, listGroupFiles, readFile } = host();
    const atLimit = 'é' + ' '.repeat(limits.fileBytes - 6) + 'Tea.';
    expect(Buffer.byteLength(atLimit, 'utf8')).toBe(limits.fileBytes);
    listGroupFiles.mockResolvedValue(Array.from({ length: 100 }, (_, i) => ({
      group: 'chapters', relativePath: `chapter-${i}.md`, workspaceFolderPath: secretRoot,
      absolutePath: `${secretRoot}/chapter-${i}.md`, sizeBytes: i === 0 ? 1024 * 1024 : 4
    })));
    readFile.mockImplementation(async path => Buffer.from(path.endsWith('chapter-0.md') ? atLimit : 'Tea.'));
    const result = await measures.run({ capability: 'measure.search', scopes: [{ kind: 'group', group: 'chapters' }], targets: ['Tea'] }, context);
    expect(result).toMatchObject({ kind: 'rows', sources: 100, omitted: 0, rows: expect.arrayContaining(['Tea: 100 occurrences in 100 sources']) });
    expect(readFile).toHaveBeenCalledTimes(100);
  });

  it('refuses oversized by-value sources before listing, with their count, largest UTF-8 size and a remedy', async () => {
    const { measures, listGroupFiles, readFile, logs } = host();
    const request: WorkshopMeasureFirstRequest = { capability: 'measure.flags', scopes: [{ kind: 'group', group: 'chapters' }, { kind: 'selectedText' }] };
    const text = 'é'.repeat(limits.fileBytes / 2);
    const result = await measures.run(request, { ...context, selectedTexts: [text + 'x', text + 'abc'] });
    expect(result).toEqual({ kind: 'refused', reason: `2 sources exceed the per-source limit of ${limits.fileBytes} UTF-8 bytes. The largest is ${limits.fileBytes + 3} bytes. Use a shorter passage or narrow the group with match.` });
    expect(listGroupFiles).not.toHaveBeenCalled();
    expect(readFile).not.toHaveBeenCalled();
    expect(logs.appendLine).not.toHaveBeenCalled();
  });

  it('keeps the eight public scopes and allows one Selected Text marker to expand to all seven attachments', async () => {
    const { measures, resolver, listGroupFiles } = host();
    const file = { kind: 'file' as const, file: { group: 'chapters' as const, path: 'one.md' } };
    const selectedTexts = Array.from({ length: 7 }, (_, i) => `Selection ${i}.`);
    const scopes: WorkshopMeasureFirstRequest['scopes'] = [{ kind: 'selectedText' }, ...Array(7).fill(file)];
    const resolve = jest.spyOn(resolver, 'resolve');
    expect(await measures.run({ capability: 'measure.stats', view: 'sentences', scopes }, { ...context, selectedTexts }))
      .toMatchObject({ kind: 'rows', sources: 8 });
    expect(resolve.mock.calls[0][0]).toHaveLength(14);
    expect(resolve.mock.calls[0][2]?.scopes).toBe(14);
    expect(await measures.run({ capability: 'measure.flags', scopes: [...scopes, file] }, { ...context, selectedTexts }))
      .toEqual({ kind: 'refused', reason: '9 scopes were requested. This measurement accepts at most 8. Request fewer scopes.' });
    expect(listGroupFiles).toHaveBeenCalledTimes(1);
  });

  it('measures XML and native group/file/group scopes in the same order with the same sentence ids', async () => {
    const { measures, listGroupFiles, readFile, secretRoot } = host();
    const candidate = (group: ContextResourceCandidate['group'], relativePath: string): ContextResourceCandidate => ({
      group, relativePath, absolutePath: secretRoot + '/' + relativePath, workspaceFolderPath: secretRoot, sizeBytes: 24
    });
    // The manuscript lists both earlier files. The explicit character file must precede its remaining file.
    listGroupFiles.mockResolvedValue([
      candidate('chapters', 'first.md'), candidate('characters', 'Alice.md'),
      candidate('manuscript', 'first.md'), candidate('manuscript', 'Alice.md'), candidate('manuscript', 'after.md')
    ]);
    readFile.mockImplementation(async path => Buffer.from(path.endsWith('Alice.md') ? 'Alice sat. She waited.' : 'Tea.'));
    const written = '<prose-minion-tool-call name="measure.stats"><group>chapters</group>' +
      '<path group="characters">Alice.md</path><group>manuscript</group><view>sentences</view></prose-minion-tool-call>';
    const native = translateWorkshopNativeToolCall({ name: 'measure.stats', arguments: JSON.stringify({
      scopes: [{ group: 'chapters' }, { path: { text: 'Alice.md', group: 'characters' } }, { group: 'manuscript' }],
      view: 'sentences'
    }) });
    if (native.kind !== 'translated') { throw new Error(native.fault); }
    const codec = new WorkshopCapabilityXmlCodec();
    const measure = async (xml: string) => {
      const call = codec.inspect(xml);
      if (call.kind !== 'request' || call.request.capability !== 'measure.stats' || !('scopes' in call.request)) {
        throw new Error('Expected an initial measurement');
      }
      return measures.run(call.request, context);
    };
    const fromXml = await measure(written);
    const fromNative = await measure(native.envelope);
    expect(fromNative).toEqual(fromXml);
    if (fromNative.kind !== 'rows') { throw new Error(fromNative.reason); }
    const reads = ['first.md', 'Alice.md', 'after.md'].map(file => [secretRoot + '/' + file]);
    expect(readFile.mock.calls).toEqual([...reads, ...reads]);
    expect(fromNative.rows.flatMap(row => row.match(/^F\d+:S\d+/) ?? [])).toEqual(['F1:S1', 'F2:S1', 'F2:S2', 'F3:S1']);
  });

  it('preserves attached bodies individually, including more bodies than public scope elements', async () => {
    const { measures } = host();
    const selectedTexts = Array.from({ length: 15 }, (_, i) => `Tea ${i}.`);
    const result = await measures.run({ capability: 'measure.stats', view: 'sentences', scopes: [{ kind: 'selectedText' }] }, { ...context, selectedTexts });
    expect(result).toMatchObject({ kind: 'rows', sources: 15, rows: expect.arrayContaining([expect.stringMatching(/^F15:S1/)]) });
  });

  it('rejects missing context, oversize UTF-8 text or cancellation before starting the file listing', async () => {
    const { measures, listGroupFiles } = host();
    const request: WorkshopMeasureFirstRequest = { capability: 'measure.flags', scopes: [{ kind: 'group', group: 'chapters' }, { kind: 'selectedText' }] };
    const controller = new AbortController();
    controller.abort();
    for (const contextOverride of [{ selectedTexts: [] }, { selectedTexts: ['é'.repeat(PROMPT_BUDGETS.workshopMeasure.fileBytes)] }, { signal: controller.signal }]) {
      await expect(measures.run(request, { ...context, ...contextOverride })).resolves.toMatchObject({ kind: 'refused' });
    }
    expect(listGroupFiles).not.toHaveBeenCalled();
  });

  it('keeps a failing standards read and an unexpected service exception out of logs and refusal text', async () => {
    const { measures, logs, stats, secretRoot, readFile } = host();
    const request: WorkshopMeasureFirstRequest = { capability: 'measure.stats', scopes: [{ kind: 'excerpt' }] };
    const fallback = await measures.run(request, context);
    expect(readFile).toHaveBeenCalledWith(secretRoot + '/resources/repository/publishing_standards.json');
    expect(logs.appendLine).toHaveBeenCalledWith('[StandardsService] Standards enrichment failed');
    const baseRows = workshopStatsRows(stats.analyze({ text: context.excerpt }));
    expect(baseRows.slice(0, 3)).toEqual(['Words: 2', 'Sentences: 1', 'Paragraphs: 1']);
    expect(fallback).toEqual({ kind: 'rows', rows: ['F1 · Excerpt', ...baseRows], sources: 1, omitted: 0 });
    expect(baseRows.some(row => row.startsWith('Standard ·'))).toBe(false);
    jest.spyOn(stats, 'analyze').mockImplementation(() => { throw new Error('private exception'); });
    const result = await measures.run(request, context);
    expect(result).toEqual({ kind: 'refused', reason: 'The measurement could not be completed.' });
    const logText = JSON.stringify(logs.appendLine.mock.calls);
    expect(logText).not.toContain(secretRoot);
    expect(logText).not.toContain('private exception');
    expect(logText).not.toContain(context.excerpt);
  });
});

it('uses sidebar target and file order even when the scope arrives in reverse order', async () => {
  const { measures, secretRoot, listGroupFiles, readFile } = host();
  listGroupFiles.mockResolvedValue(['Watch.md', 'Alice.md'].map(relativePath => ({
    group: 'chapters', relativePath, workspaceFolderPath: secretRoot, absolutePath: secretRoot + '/' + relativePath, sizeBytes: 12
  })));
  readFile.mockResolvedValue(Buffer.from('Tea. Cake.'));
  const result = await measures.run({
    capability: 'measure.search', scopes: [
      { kind: 'file', file: { group: 'chapters', path: 'Watch.md' } },
      { kind: 'file', file: { group: 'chapters', path: 'Alice.md' } }
    ], targets: ['Tea', 'Cake'], sections: ['files']
  }, context);
  if (result.kind !== 'rows') { throw new Error(result.reason); }
  expect(result.rows.filter(row => /^\| F\d+ · /.test(row)).map(row => row.split(' | ').slice(0, 2))).toEqual([
    ['| F2 · "Alice.md"', '`Tea`'], ['| F1 · "Watch.md"', '`Tea`'], ['| F2 · "Alice.md"', '`Cake`'], ['| F1 · "Watch.md"', '`Cake`']
  ]);
  expect(result.rows.join('\n')).not.toContain(secretRoot);
});

it('puts summary and one matching file on the first real page even across 100 sources', async () => {
  const { measures, secretRoot, listGroupFiles, readFile } = host();
  listGroupFiles.mockResolvedValue(Array.from({ length: 100 }, (_, index) => {
    const relativePath = `manuscript/Book One/Draft chapters/Chapter ${index}.md`;
    return { group: 'chapters', relativePath, workspaceFolderPath: secretRoot, absolutePath: secretRoot + '/' + relativePath, sizeBytes: 12 };
  }));
  readFile.mockImplementation(async path => Buffer.from(path.endsWith('Chapter 99.md') ? 'Tea.' : 'Alice.'));
  const reader = new WorkshopMeasureCapability(measures, context);
  const request: WorkshopMeasureFirstRequest = { capability: 'measure.search', scopes: [{ kind: 'group', group: 'chapters' }], targets: ['Tea'] };
  const summary = await reader.fulfill({ ...request, sections: ['summary'] });
  const defaults = await reader.fulfill(request);
  for (const page of [summary, defaults]) {
    expect(workshopReadEvidenceTokens(page)).toBeLessThanOrEqual(limits.unknownWindowTokens);
    expect(page.content).toContain('Sources measured: 100.');
    expect(page.content).toContain('Targets: Tea');
    expect(page.content).toContain('Tea: 1 occurrences in 1 sources');
    expect(page.content).not.toMatch(/Chapter 0|<cursor>/);
  }
  expect(summary.content).not.toContain('Chapter 99');
  expect(defaults.content).toContain('Chapter 99');
});

it('distinguishes matching sources after their long labels clip to the same text', async () => {
  const { measures, secretRoot, listGroupFiles, readFile } = host();
  listGroupFiles.mockResolvedValue(['A', 'B'].map(letter => {
    const relativePath = 'Drafts/'.repeat(30) + letter + '.md';
    return { group: 'chapters' as const, relativePath, workspaceFolderPath: secretRoot, absolutePath: secretRoot + '/' + relativePath, sizeBytes: 12 };
  }));
  readFile.mockResolvedValue(Buffer.from('Tea.'));
  const result = await new WorkshopMeasureCapability(measures, context).fulfill({
    capability: 'measure.search', scopes: [{ kind: 'group', group: 'chapters' }], targets: ['Tea'], sections: ['files', 'context']
  });
  for (const id of ['F1', 'F2']) {
    expect(result.content).toContain(`| ${id} · "Drafts/`);
    expect(result.content).toContain(`Tea · ${id} · "Drafts/`);
  }
  expect(result.content).toContain('…');
  expect(workshopReadEvidenceTokens(result)).toBeLessThanOrEqual(limits.unknownWindowTokens);
});
