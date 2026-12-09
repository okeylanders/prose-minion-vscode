import { promises as fs, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import { createFakeFileSystem } from '@/__tests__/mocks/platform';
import { buildCadenceTestAsset } from '@/__tests__/tools/measure/cadence/cadenceTestAsset';
import { PromptLoader } from '@/tools/shared/prompts';
import { decodeCadenceListenReply } from '@services/cadenceListen/CadenceListenReplyCodec';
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
const fullFrame = example.split('## Response\n\n```\n')[1].split('\n```')[0];

it('expands the approved asks in the shipped prompt and keeps the hidden ceilings private', async () => {
  const asks = { claimSentences: 4, momentWords: 25, whoWords: 8, readingWords: 45, suggestionWords: 25, lineWords: 40, sectionWords: 80 };
  const keys = Array.from(prompt.matchAll(/\{\{cadence\.listen\.(\w+)\}\}/g), match => match[1]);
  expect(keys.sort()).toEqual(Object.keys(asks).sort());
  const budget = PROMPT_BUDGETS.cadence.listen;
  expect(budget).toMatchObject(asks);
  expect(budget.estimate.baseTokens).toBeGreaterThan(0);
  expect(budget.estimate.maxTokens).toBeGreaterThanOrEqual(budget.estimate.baseTokens);
  expect(budget.outputTokens).toBeGreaterThanOrEqual(budget.estimate.maxTokens);
  const loader = new PromptLoader(core, createFakeFileSystem({ readFile: fs.readFile }));
  const expanded = prompt.replace(/\{\{cadence\.listen\.(\w+)\}\}/g, (_, key: keyof typeof asks) => String(asks[key]));
  expect(await loadCadenceListenPrompt(loader)).toBe(expanded + '\n\n---\n\n' + example);
  expect(expanded).not.toMatch(/\{\{|claimsCeiling|safetyMultiple/i);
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

it('grounds the shipped verdict before any finding, including at a length stop and on a short selection', async () => {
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
    const frozen = snapshots.lookup(first.snapshot.id)!;
    expect(buildCadenceListenRequest(frozen)).toBe(request);
    const wire = JSON.parse(fullFrame.split('===CADENCE_LISTEN_V1===\n')[1].split('\n===END_CADENCE_LISTEN_V1===')[0]);
    expect(Object.keys(wire)).toEqual(['version', 'sections', 'claims']);
    const verdict = wire.sections[0];
    expect(verdict).toMatchObject({ kind: 'verdict', sentences: ['F1:S6', 'F1:S7', 'F1:S8'] });
    expect(verdict).not.toHaveProperty('claims');
    const encodedVerdict = JSON.stringify(verdict);
    const verdictStart = fullFrame.indexOf(encodedVerdict);
    expect(verdictStart).toBeGreaterThan(0);
    const verdictEnd = verdictStart + encodedVerdict.length;
    const cutoff = await decodeCadenceListenReply(fullFrame.slice(0, verdictEnd), true, frozen, async () => undefined);
    expect(cutoff).toMatchObject({ status: 'read', claims: [], sections: [verdict], cutoff: true });
    const second = await snapshots.measure('selection');
    if (second.status !== 'measured') { throw new Error(second.status); }
    const body = JSON.parse(buildCadenceListenRequest(snapshots.lookup(second.snapshot.id)!));
    expect(body.passage).toBe(active);
    expect(body.sentences.flatMap((row: { pileups: unknown[] }) => row.pileups)).toEqual(JSON.parse(request).sentences.flatMap((row: { pileups: unknown[] }) => row.pileups));
    const short = example.split('## A short selection')[1];
    const frame = short.split('```\n')[1].split('\n```')[0];
    active = body.sentences[body.sentences.length - 1].text;
    const excerpt = await snapshots.measure('selection');
    if (excerpt.status !== 'measured') { throw new Error(excerpt.status); }
    const reading = await decodeCadenceListenReply(frame, false, snapshots.lookup(excerpt.snapshot.id)!, async () => undefined);
    expect(reading).toMatchObject({
      status: 'read', dropped: 0, claims: [],
      sections: [{ kind: 'verdict', sentences: ['F1:S1'] }]
    });
  } finally { snapshots.dispose(); }
}, 30_000);
