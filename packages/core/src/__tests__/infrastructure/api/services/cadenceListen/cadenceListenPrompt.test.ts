import { promises as fs, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import { createFakeFileSystem } from '@/__tests__/mocks/platform';
import { buildCadenceTestAsset } from '@/__tests__/tools/measure/cadence/cadenceTestAsset';
import { PromptLoader } from '@/tools/shared/prompts';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { CadenceService } from '@services/measurement/CadenceService';
import { buildCadenceListenRequest, loadCadenceListenPrompt } from '@services/cadenceListen/cadenceListenPrompt';
import {
  CADENCE_COUNT_WORDS, CADENCE_MEASURE_NOUNS, CADENCE_FORBIDDEN_FORMS, CADENCE_FORBIDDEN_PHRASES, CADENCE_IMPERATIVE_OPENERS
} from '@services/cadenceListen/cadenceListenPhrasing';

const core = resolve(__dirname, '../../../../../..');
const directory = join(core, 'resources/system-prompts/cadence-listen');
const prompt = readFileSync(join(directory, '00-cadence-listen.md'), 'utf8');
const example = readFileSync(join(directory, '10-example.md'), 'utf8');
const request = example.split('## Request\n\n```\n')[1].split('\n```')[0];

it('expands the six approved asks in the shipped prompt and keeps the hidden ceilings private', async () => {
  const asks = { claimSentences: 4, momentWords: 25, whoWords: 8, readingWords: 45, suggestionWords: 25, lineWords: 40 };
  const keys = Array.from(prompt.matchAll(/\{\{cadence\.listen\.(\w+)\}\}/g), match => match[1]);
  expect(keys.sort()).toEqual(Object.keys(asks).sort());
  expect(PROMPT_BUDGETS.cadence.listen).toEqual({
    ...asks, claimsCeiling: 12, safetyMultiple: 4, passageWords: 1500, typicalOutputTokens: 700, outputTokens: 3000
  });
  const loader = new PromptLoader(core, createFakeFileSystem({ readFile: fs.readFile }));
  const expanded = prompt.replace(/\{\{cadence\.listen\.(\w+)\}\}/g, (_, key: keyof typeof asks) => String(asks[key]));
  expect(await loadCadenceListenPrompt(loader)).toBe(expanded + '\n\n---\n\n' + example);
  expect(expanded).not.toMatch(/\{\{|claimsCeiling|safetyMultiple|\b12 claims\b/i);
});

it('ships the count words, nouns, phrasing fences and openers checked by the host', () => {
  const normalized = prompt.replace(/\s+/g, ' ');
  for (const [label, words] of [
    ['Count words', CADENCE_COUNT_WORDS], ['Measure nouns', CADENCE_MEASURE_NOUNS],
    ['Withheld forms', CADENCE_FORBIDDEN_FORMS], ['Withheld phrases', CADENCE_FORBIDDEN_PHRASES],
    ['Withheld clause openers', CADENCE_IMPERATIVE_OPENERS]
  ] as const) {
    expect(normalized).toContain(label + ': ' + [...new Set(words)].join(', ') + '.');
  }
});

it('serializes the worked request byte-for-byte from the production dictionary and a frozen capture', async () => {
  const text: string = JSON.parse(request).passage;
  const dictionary = await buildCadenceTestAsset();
  let active = text;
  const snapshots = new CadenceSnapshots({ cadenceFileMetadata: jest.fn(), captureCadenceSource: () => ({
    text: active, startUtf16: 0, endUtf16: active.length, startLine: 1, endLine: active.split('\n').length,
    fileName: 'example.md', uriString: 'file:///example.md', fileRevision: 'revision-1', version: 1, dispose() {}, reveal: async () => true
  }) }, new CadenceService(async () => dictionary, () => ({})));
  try {
    const first = await snapshots.measure('selection');
    if (first.status !== 'measured') { throw new Error(first.status); }
    active = '🫖\r\n\r\n' + text;
    expect(buildCadenceListenRequest(snapshots.lookup(first.snapshot.id)!)).toBe(request);
    const second = await snapshots.measure('selection');
    if (second.status !== 'measured') { throw new Error(second.status); }
    const body = JSON.parse(buildCadenceListenRequest(snapshots.lookup(second.snapshot.id)!));
    expect(body.passage).toBe(active);
    expect(body.sentences.flatMap((row: { pileups: unknown[] }) => row.pileups)).toEqual(JSON.parse(request).sentences.flatMap((row: { pileups: unknown[] }) => row.pileups));
  } finally { snapshots.dispose(); }
});
