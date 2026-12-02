import { buildCadenceTestAsset } from '@/__tests__/tools/measure/cadence/cadenceTestAsset';
import { aliceProject } from '../../contextPaths/aliceProject';
import { measurePersona } from './workshopMeasurePersonaFixture';
import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { ContextResourceResolver } from '@/infrastructure/context/ContextResourceResolver';
import { createCadenceDictionaryLoader, type CadenceDictionary } from '@/tools/measure/cadence/CadenceDictionary';
import { parseCadenceOverrides } from '@/tools/measure/cadence/cadencePronunciations';
import { scanCadenceSource, type CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';
import { measureField } from '@/tools/measure/measureField';
import { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { ConversationManager } from '@orchestration/ConversationManager';
import { CadenceService } from '@services/measurement/CadenceService';
import { ProjectWorkshopMeasures } from '@services/measurement/ProjectWorkshopMeasures';
import { ProseStatsService } from '@services/measurement/ProseStatsService';
import { StyleFlagsService } from '@services/measurement/StyleFlagsService';
import { WordFrequencyService } from '@services/measurement/WordFrequencyService';
import { WordSearchService } from '@services/search/WordSearchService';
import { StandardsService } from '@services/resources/StandardsService';
import { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const excerpt = 'Cold stone, to her in the hall.';
const selected = 'Glimfelin.';
const chapterOne = 'Zella. Zella.';
const chapterTwo = 'Zella.';
const projectNames = { zella: 'Z EH1 L AH0' };
const paths = ['Drafts/scene-1.md', 'Drafts/scene-2.md', 'Drafts/unasked.md'];
const scopeXml = '<excerpt/><selectedText/><group match="Drafts/scene-1*.md">chapters</group>' +
  '<path group="chapters">Drafts/scene-2.md</path><path group="chapters">Drafts/scene-1.md</path>';
const knownWindow = { contextLength: 100000, requestTokens: 0, outputTokens: 0, headroomTokens: 0, freeInputTokens: 100000 };

let bytes: Buffer;
let dictionary: CadenceDictionary;
beforeAll(async () => {
  bytes = await buildCadenceTestAsset();
  dictionary = await createCadenceDictionaryLoader(async () => bytes)();
}, 30000);

function participant(pinned = excerpt) {
  const root = '/private-story';
  const project = aliceProject({
    roots: { [root]: paths },
    settings: Object.fromEntries([['contextPaths.chapters', 'Drafts/**']])
  });
  const contents = new Map([[root + '/' + paths[0], chapterOne], [root + '/' + paths[1], chapterTwo]]);
  const read = jest.spyOn(project.fileSystem, 'readFile').mockImplementation(async path => {
    const body = contents.get(path);
    if (body === undefined) {
      throw new Error('A source outside the request was opened.');
    }
    return Buffer.from(body);
  });
  const { fileSystem, workspace, settings } = project;
  const listing = new ContextResourceResolver(settings, fileSystem, workspace, project.log);
  const narrow = jest.spyOn(listing, 'matchPatterns');
  const editor = { currentSelection: jest.fn(() => { throw new Error('A live selection was sampled.'); }) };
  const resolver = new ProjectScopeFiles({ fileSystem, workspace, editor, listing, limits: PROMPT_BUDGETS.passageSearch });
  const readAsset = jest.fn(async () => bytes);
  const cadence = new CadenceService(readAsset, () => projectNames);
  const options = new ToolOptionsProvider(settings);
  const adapter = new ProjectWorkshopMeasures(resolver, new ProseStatsService(fileSystem, workspace),
    new StyleFlagsService(), new WordFrequencyService(options), new WordSearchService(options, fileSystem, workspace),
    new StandardsService(root, fileSystem, settings), cadence);
  const persona = measurePersona({ excerpt: pinned, selectedTexts: [{ content: selected }] });
  persona.run.mockImplementation(adapter.run.bind(adapter));
  return { ...persona, read, readAsset, narrow, editor, root };
}

/** Read the actual committed card text; send every continuation back through the persona's decoder. */
async function collectRows(persona: ReturnType<typeof participant>, first: string) {
  const seen = new Set<string>();
  const rows: string[] = [];
  let call: string | undefined = first;
  while (call) {
    expect(seen.has(call)).toBe(false);
    seen.add(call);
    const decoded = persona.capability.inspectRequest(call);
    if (decoded.kind !== 'request') {
      throw new Error('A written measurement call did not decode.');
    }
    const result = await persona.capability.fulfill(decoded.request, knownWindow);
    expect(result.usage).toBeUndefined();
    expect(result.inferenceCalls).toBeUndefined();
    const receipt = persona.session.readRoomLedger().at(-1)!;
    expect(receipt.capability?.status).toMatch(/^(?:success|partial)$/);
    const lines = receipt.content.split('\n');
    rows.push(...lines.filter(line => /^F\d+(?::S\d+)? ·/.test(line)));
    call = lines.find(line => line.startsWith('<prose-minion-tool-call'));
  }
  return { rows, calls: seen.size };
}

function requestCadence(fields: string, scopes = scopeXml): string {
  return `<prose-minion-tool-call name="measure.cadence">${scopes}${fields}</prose-minion-tool-call>`;
}

function wordsView(ids: readonly string[]): string {
  return '<view>words</view>' + ids.map(id => `<sentence>${id}</sentence>`).join('');
}

function scanSources(texts: readonly string[] = [excerpt, selected, chapterOne, chapterTwo]) {
  return texts.map((text, i) => scanCadenceSource(text, i + 1, dictionary, parseCadenceOverrides(projectNames)));
}

it('publishes the actual B1 measurements with the same source and sentence ids as stats over the combined scope', async () => {
  const persona = participant();
  const { rows: stats } = await collectRows(persona,
    `<prose-minion-tool-call name="measure.stats">${scopeXml}<view>sentences</view></prose-minion-tool-call>`);
  expect(persona.readAsset).not.toHaveBeenCalled();
  persona.read.mockClear();
  persona.narrow.mockClear();
  const ids = ['F1:S1', 'F2:S1', 'F3:S1', 'F3:S2', 'F4:S1'];
  const { rows } = await collectRows(persona, requestCadence(wordsView(ids)));
  expect(persona.run).toHaveBeenCalledTimes(2); // Continuations read the snapshot.
  expect(persona.readAsset).toHaveBeenCalledTimes(1);
  expect(persona.read.mock.calls.map(([path]) => path)).toEqual(paths.slice(0, 2).map(path => persona.root + '/' + path));
  expect(persona.narrow).toHaveBeenCalledTimes(1);
  expect(persona.editor.currentSelection).not.toHaveBeenCalled();
  expect(rows.filter(row => /^F\d+ ·/.test(row))).toEqual(stats.filter(row => /^F\d+ ·/.test(row)));

  const expected = [excerpt, selected, chapterOne, chapterTwo].flatMap((text, i) =>
    scanCadenceSource(text, i + 1, dictionary, parseCadenceOverrides(projectNames)).map(sentence => ({ text, sentence })));
  expect(expected.map(({ sentence }) => sentence.id)).toEqual(ids);
  expect(stats.filter(row => row.includes(' · words ')).map(row => row.split(' · ')[0])).toEqual(ids);
  expect(rows.filter(row => /^F\d+:S\d+ · syllables/.test(row)).map(row => row.split(' · ')[0])).toEqual(ids);
  expect(expected[3].sentence.twin).toBe('F3:S1');
  expect(expected[4].sentence.twin).toBeNull();
  expect(expected[0].sentence).toMatchObject({ sags: [{ length: 4 }], pileups: [{ consonants: 4 }] });
  expect(expected[1].sentence).toMatchObject({ stress: '???', terminal: 'unknown' });

  for (const { sentence, text } of expected) {
    const { id, syllables, terminal, twin, start, end, stress } = sentence;
    expect(rows).toContain(`${id} · syllables ${syllables} · terminal ${terminal} · twin ${twin ?? 'none'} · span [${start},${end})`);
    expect(rows).toContain(`${id} · stress 1–${syllables}: ${stress}`);
    expect(rows).toContain(`${id} · excerpt: ${measureField(text.slice(start, end).trim())}`);
    const unknown = sentence.words.filter(word => word.origin === 'fallback');
    const unknownSyllables = unknown.reduce((sum, word) => sum + word.stress.length, 0);
    expect(rows).toContain(`${id} · words ${sentence.words.length} · unknown-stress words ${unknown.length}` +
      ` · unknown syllable beats ${unknownSyllables} · sags ${sentence.sags.length} · breaths ${sentence.breaths.length} · pileups ${sentence.pileups.length}`);
    expect(rows.filter(row => row.startsWith(id + ' · '))).toHaveLength(
      4 + sentence.words.length + sentence.sags.length + sentence.breaths.length + sentence.pileups.length
    );
    for (const [i, word] of sentence.words.entries()) {
      expect(rows).toContain(`${id} · word ${i + 1} [${word.start},${word.end}) · ${word.origin} · syllables ${word.stress.length}` +
        ` · text: ${measureField(text.slice(word.start, word.end))} · stress: ${word.stress}`);
    }
    for (const [i, sag] of sentence.sags.entries()) {
      expect(rows).toContain(`${id} · sag ${i + 1} · from beat ${sag.start} · length ${sag.length}`);
    }
    for (const [i, breath] of sentence.breaths.entries()) {
      expect(rows).toContain(`${id} · breath ${i + 1} [${breath.start},${breath.end}) · syllables ${breath.syllables}`);
    }
    for (const [i, pair] of sentence.pileups.entries()) {
      expect(rows).toContain(`${id} · pileup ${i + 1} [${pair.leftStart},${pair.leftEnd}) + [${pair.rightStart},${pair.rightEnd}) · consonants ${pair.consonants}`);
    }
  }
});

it('returns exactly three selected word tables in scan order in one call, and refuses an unknown id as a unit', async () => {
  const persona = participant();
  const { rows, calls } = await collectRows(persona, requestCadence(wordsView(['F4:S1', 'F1:S1', 'F3:S2'])));
  expect(calls).toBe(1);
  expect(rows.filter(row => row.includes(' · span [')).map(row => row.split(' · ')[0]))
    .toEqual(['F1:S1', 'F3:S2', 'F4:S1']);
  expect(rows).toContain('F3:S2 · syllables 2 · terminal weak · twin F3:S1 · span [6,13)');
  expect(rows.join('\n')).not.toMatch(/^F(?:2:S1|3:S1) ·/m);
  const decoded = persona.capability.inspectRequest(requestCadence(wordsView(['F1:S1', 'F1:S99'])));
  if (decoded.kind !== 'request') {
    throw new Error('A syntactically valid ID must reach the resolved source check.');
  }
  await persona.capability.fulfill(decoded.request, knownWindow);
  const refusal = persona.session.readRoomLedger().at(-1)!;
  expect(refusal.capability?.status).toBe('rejected');
  expect(refusal.content).toContain('A requested sentence ID is unavailable in these scopes.');
  expect(refusal.content).not.toMatch(/^F1:S1 ·/m);
});

it('defaults to a compact row for every scanned sentence with all figures and no word detail', async () => {
  const persona = participant();
  const expected = scanSources().flat().map(row =>
    `${row.id} · syllables ${row.syllables} · terminal ${row.terminal} · twin ${row.twin ?? 'none'} · ` +
    `sags ${row.sags.length} · breaths ${row.breaths.length} · pileups ${row.pileups.length} · stress: ${row.stress || 'none'}`);
  for (const view of ['', '<view>sentences</view>']) {
    const { rows } = await collectRows(persona, requestCadence(view));
    expect(rows.filter(row => /^F\d+:S/.test(row))).toEqual(expected);
  }
});

function heavyPileups(sentence: CadenceSentence): number {
  return sentence.pileups.filter(boundary => boundary.consonants >= 5).length;
}

function sourceSummary(id: string, scanned: readonly CadenceSentence[], median: number | null, longest: number | null): string {
  const counts = (count: (sentence: CadenceSentence) => number) => scanned.reduce((sum, row) => sum + count(row), 0);
  const terminalMix = (['stressed', 'weak', 'unknown', 'none'] as const)
    .map(kind => `${kind} ${scanned.filter(row => row.terminal === kind).length}`).join(', ');
  const length = (n: number | null) => n === null ? 'none' : `${n} syllables`;
  return `${id} · sentences ${scanned.length} · syllables ${counts(row => row.syllables)} · ` +
    `twins ${scanned.filter(row => row.twin !== null).length} · sags ${counts(row => row.sags.length)} · terminal ${terminalMix} · ` +
    `breaths ${counts(row => row.breaths.length)} · median breath ${length(median)} · longest breath ${length(longest)} · pileups ${counts(row => row.pileups.length)} (5+ consonants: ${counts(heavyPileups)})`;
}

it('summarizes each resolved source, then lists every sentence the scanner flags in scan order', async () => {
  const persona = participant();
  const { rows } = await collectRows(persona, requestCadence('<view>summary</view>'));
  const sources = scanSources();
  // The four sources have breath lengths [2,5], [3], [2,2] and [2] respectively.
  const summary = [
    sourceSummary('F1', sources[0], 3.5, 5), sourceSummary('F2', sources[1], 3, 3),
    sourceSummary('F3', sources[2], 2, 2), sourceSummary('F4', sources[3], 2, 2)
  ];
  const flagged = sources.flat().filter(row => row.twin !== null || row.sags.length || heavyPileups(row));
  expect(flagged.map(row => row.id)).toEqual(['F1:S1', 'F3:S2']);
  expect(rows.filter(row => row.includes(' · sentences ') || /^F\d+:S/.test(row))).toEqual([
    ...summary, ...flagged.map(row => `${row.id} · twin ${row.twin ?? 'none'} · sags ${row.sags.length} · 5+ consonant pileups ${heavyPileups(row)}`)
  ]);
});

it('includes unknown numeral beats in the source totals shown to the persona', async () => {
  const { rows } = await collectRows(participant('In 1984 she paid 3.5 pounds.'), requestCadence('<view>summary</view>', '<excerpt/>'));
  expect(rows).toContain('F1 · sentences 1 · syllables 7 · twins 0 · sags 0 · terminal stressed 1, weak 0, unknown 0, none 0' +
    ' · breaths 1 · median breath 7 syllables · longest breath 7 syllables · pileups 0 (5+ consonants: 0)');
});

it.each([
  ['Cold…cold stone--cold stone tea.', [1, 2, 3], 2, 3],
  ['; ;', [], null, null],
  ['Hmm.', [0], 0, 0]
] as const)('reports the actual median and longest breath for “%s”', async (text, breathLengths, median, longest) => {
  const { rows } = await collectRows(participant(text), requestCadence('<view>summary</view>', '<excerpt/>'));
  const [scanned] = scanSources([text]);
  expect(scanned.flatMap(row => row.breaths.map(breath => breath.syllables))).toEqual(breathLengths);
  expect(rows).toContain(sourceSummary('F1', scanned, median, longest));
});

it('returns local measurements to the next provider call without issuing an inference for the scan', async () => {
  const persona = participant();
  const provider = { createChatCompletion: jest.fn()
    .mockResolvedValueOnce({ content: '', toolCalls: [{ name: 'measure_cadence', arguments: '{"selectedText":""}' }], finishReason: 'tool_calls' })
    .mockResolvedValueOnce({ content: 'The name has three syllables and unknown stress.' }) };
  const engine = new AgentRunEngine(provider as never, new ConversationManager(), undefined, persona.log);
  try {
    const result = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Read this name.', policy: AGENT_RUN_POLICIES.workshopHost,
      capability: persona.capability
    });
    expect(result.content).toBe('The name has three syllables and unknown stress.');
    expect(result.inferenceCalls?.map(row => row.purpose)).toEqual(['reply', 'capability-follow-up']);
    expect(provider.createChatCompletion).toHaveBeenCalledTimes(2);
    expect(persona.run).toHaveBeenCalledTimes(1);
    expect(persona.readAsset).toHaveBeenCalledTimes(1);
    const evidence = provider.createChatCompletion.mock.calls[1][0].at(-1).content;
    expect(evidence).toContain('F1:S1 · syllables 3 · terminal unknown');
    expect(evidence).toContain('sags 0 · breaths 1 · pileups 0 · stress: ???');
  } finally {
    engine.dispose();
  }
});
