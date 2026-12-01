import { translateWorkshopNativeToolCall } from '@/application/services/workshop/WorkshopNativeToolCallTranslator';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import type { ContextResourceCandidate } from '@/domain/models/ContextGeneration';
import { ProjectWorkshopMeasures } from '@services/measurement/ProjectWorkshopMeasures';
import { ProseStatsService } from '@services/measurement/ProseStatsService';
import { StyleFlagsService } from '@services/measurement/StyleFlagsService';
import { WordFrequencyService } from '@services/measurement/WordFrequencyService';
import { StandardsService } from '@services/resources/StandardsService';
import { WordSearchService } from '@services/search/WordSearchService';
import { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import type { WorkshopMeasureFirstRequest } from '@shared/types/workshopCapabilities';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '../../../../mocks/platform';

const context = { signal: new AbortController().signal, excerpt: 'Alice ran', selectedTexts: ['after the Rabbit.', 'Alice followed.'] };

function host() {
  const secretRoot = '/not-for-the-model';
  const listed: ContextResourceCandidate[] = ['one.md', 'broken.md'].map(relativePath => ({
    group: 'chapters', relativePath, workspaceFolderPath: secretRoot, absolutePath: secretRoot + '/' + relativePath, sizeBytes: 12
  }));
  const listGroupFiles = jest.fn(async () => listed);
  const readFile = jest.fn(async (path: string) => {
    if (path === listed[0].absolutePath) {
      return Buffer.from('Rabbit ran.');
    }
    throw new Error('sensitive path ' + path);
  });
  const fileSystem = createFakeFileSystem({ readFile });
  const workspace = createFakeWorkspace();
  const editor = { currentSelection: jest.fn(() => { throw new Error('live editor read'); }) };
  const limits = PROMPT_BUDGETS.workshopMeasure;
  const resolver = new ProjectScopeFiles({ limits: { ...PROMPT_BUDGETS.passageSearch, scopes: limits.files + limits.scopes },
    fileSystem, workspace, editor, listing: { listGroupFiles, listPatternFiles: jest.fn(), matchPatterns: jest.fn() } });
  const settings = createFakeSettings(Object.fromEntries([['wordSearch.caseSensitive', true], ['publishingStandards.preset', 'genre:absent']]));
  const logs = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const options = new ToolOptionsProvider(settings);
  const stats = new ProseStatsService(fileSystem, workspace, logs);
  const measures = new ProjectWorkshopMeasures(resolver, stats, new StyleFlagsService(), new WordFrequencyService(options, logs),
    new WordSearchService(options, fileSystem, workspace, logs), new StandardsService(secretRoot, fileSystem, settings, logs));
  return { measures, resolver, stats, logs, listGroupFiles, readFile, editor, secretRoot };
}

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
    { count: 1, bytes: PROMPT_BUDGETS.workshopMeasure.fileBytes + 1, reason: 'file-too-large' },
    { count: PROMPT_BUDGETS.workshopMeasure.files + 1, bytes: 1, reason: 'too-many-files' }
  ])('refuses a group over the measure $reason bound before reading, while the paid caller reads the same group', async ({ count, bytes, reason }) => {
    const { measures, resolver, secretRoot, listGroupFiles, readFile } = host();
    const scopes = [{ kind: 'group' as const, group: 'chapters' as const }];
    const listed = Array.from({ length: count }, (_, index) => ({
      group: 'chapters' as const, relativePath: `chapter-${index}.md`, workspaceFolderPath: secretRoot,
      absolutePath: `${secretRoot}/chapter-${index}.md`, sizeBytes: bytes
    }));
    listGroupFiles.mockResolvedValue(listed);
    readFile.mockResolvedValue(Buffer.alloc(bytes, 65));

    await expect(measures.run({ capability: 'measure.flags', scopes }, context))
      .resolves.toEqual({ kind: 'refused', reason: `Measurement scope refused (${reason}).` });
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
      .resolves.toEqual({ kind: 'refused', reason: 'Measurement scope refused (file-too-large).' });
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(analyze).not.toHaveBeenCalled();
    const ordinary = await resolver.resolve(scopes, { editor: undefined });
    expect(ordinary.kind === 'files' && ordinary.files[0].text.length).toBe(limit + 1);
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
    expect(fallback).toEqual({ kind: 'rows', rows: ['Words: 2', 'Sentences: 1', 'Paragraphs: 1'], sources: 1, omitted: 0 });
    jest.spyOn(stats, 'analyze').mockImplementation(() => { throw new Error('private exception'); });
    const result = await measures.run(request, context);
    expect(result).toEqual({ kind: 'refused', reason: 'The measurement could not be completed.' });
    const logText = JSON.stringify(logs.appendLine.mock.calls);
    expect(logText).not.toContain(secretRoot);
    expect(logText).not.toContain('private exception');
    expect(logText).not.toContain(context.excerpt);
  });
});
