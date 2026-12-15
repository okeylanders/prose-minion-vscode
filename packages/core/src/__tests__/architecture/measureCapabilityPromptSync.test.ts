import { readFileSync } from 'fs';
import { resolve } from 'path';
import { projectWorkshopMeasureHost } from '../infrastructure/api/services/measurement/projectWorkshopMeasureHost';
import { WorkshopMeasureCapability } from '@/application/services/workshop/measure/WorkshopMeasureCapability';
import { translateWorkshopNativeToolCall } from '@/application/services/workshop/WorkshopNativeToolCallTranslator';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { countProseSentences } from '@/tools/measure/passageProseStats';
import { measureSentences } from '@/tools/measure/measureSentences';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  getWorkshopPersona, WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH,
  WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH, workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import { workshopSystemPromptSectionPart } from '@services/analysis/WorkshopPersonaSystemPrompt';

const prompt = readFileSync(resolve(__dirname, '../../../resources/system-prompts', WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH), 'utf8');
const help = readFileSync(resolve(__dirname, '../../../resources/help/workshop.md'), 'utf8')
  .split('## Measuring prose\n')[1].split('\n## ')[0];
const codec = new WorkshopCapabilityXmlCodec();
const limits = PROMPT_BUDGETS.workshopMeasure;
const cadenceLimits = [
  `up to ${limits.cadenceBytes / 1024} KiB total across all source texts (UTF-8)`,
  `A catalog file above ${limits.cadenceBytes / 1024} KiB is refused before reading.`,
  `a twin, a sag or a pileup of ${limits.summaryPileupConsonants} or more consonants`,
  `1 to ${limits.cadenceSentences} sentence IDs`
];
const inspect = (fields: string, operation = 'measure.stats') =>
  codec.inspect(`<prose-minion-tool-call name="${operation}">${fields}</prose-minion-tool-call>`);
const cadenceScopes = [{ kind: 'excerpt' }, { kind: 'group', group: 'chapters', match: ['Drafts/*.md'] }];
const cursor = 'e1209657-80f8-4671-884c-db1d4f48ce5b.25';

describe('measure grammar', () => {
  it('decodes every worked request, preserving the written order of scopes and targets', () => {
    const examples = [...prompt.matchAll(/```xml\n([\s\S]*?)\n```/g)];
    expect(examples.map((match) => codec.inspect(match[1]))).toEqual([
      { kind: 'request', request: { capability: 'measure.stats', scopes: [{ kind: 'excerpt' }], view: 'sentences' } },
      { kind: 'request', request: { capability: 'measure.flags', scopes: [{ kind: 'selectedText' }] } },
      { kind: 'request', request: { capability: 'measure.frequency', scopes: [{ kind: 'group', group: 'chapters', match: ['Drafts/*.md'] }] } },
      { kind: 'request', request: { capability: 'measure.search', scopes: [
        { kind: 'file', file: { group: 'chapters', path: 'Drafts/Tea.md' } }, { kind: 'excerpt' }
      ], targets: ['just', 'white rabbit'] } },
      { kind: 'request', request: { capability: 'measure.search', scopes: [{ kind: 'excerpt' }], targets: ['tea'], sections: ['context', 'clusters'] } },
      { kind: 'request', request: { capability: 'measure.cadence', scopes: cadenceScopes, view: 'summary' } },
      { kind: 'request', request: { capability: 'measure.cadence', scopes: cadenceScopes } },
      { kind: 'request', request: { capability: 'measure.cadence', scopes: cadenceScopes, view: 'words', sentences: ['F1:S2', 'F2:S1'] } }
    ]);
    const publishedLimits = [
      `up to ${limits.rows} complete rows`,
      ...cadenceLimits,
      `up to ${limits.files} sources and ${limits.fileBytes / (1024 * 1024)} MiB per source`,
      `up to ${limits.scopes} scope elements`,
      `up to ${limits.targets} targets of at most ${limits.targetCharacters} characters each`
    ];
    const prose = prompt.replace(/```[\s\S]*?```/g, '');
    for (const phrase of publishedLimits) {
      expect(prose).toContain(phrase);
    }
    expect(publishedLimits.reduce((remaining, phrase) => remaining.replace(phrase, ''), prose)).not.toMatch(/\d/);
  });

  it('teaches local counts and keeps the snapshot cursor separate from section selection', () => {
    for (const text of ['how often', 'where is it densest', 'which chapters use it most', 'resource.search to locate', 'By default you get summary and files']) {
      expect(prompt).toContain(text);
    }
    const op = 'measure.search';
    const fields = '<excerpt/><target>tea</target>';
    const section = '<section>files</section>';
    expect(inspect(fields + section + section, op)).toMatchObject({ reason: 'invalid-section' });
    expect(inspect(fields + '<section/>', op)).toMatchObject({ reason: 'invalid-section' });
    expect(inspect(fields + '<section other="word">files</section>', op)).toMatchObject({ reason: 'field-attributes' });
    expect(inspect('<cursor>' + cursor + '</cursor>' + section, op)).toMatchObject({ reason: 'invalid-cursor' });
    expect(inspect('<excerpt/>' + section, 'measure.frequency')).toMatchObject({ kind: 'invalid' });
  });

  it('follows the omission guidance with a fresh search that keeps both defaults and requests context', async () => {
    const { measures } = projectWorkshopMeasureHost();
    const reader = new WorkshopMeasureCapability(measures, {
      excerpt: 'Alice poured tea.', selectedTexts: [], signal: new AbortController().signal
    });
    const search = (sections: string) => {
      const decoded = inspect('<excerpt/><target>tea</target>' + sections, 'measure.search');
      if (decoded.kind !== 'request' || decoded.request.capability !== 'measure.search' || 'cursor' in decoded.request) {
        throw new Error('Expected a fresh Word Search call');
      }
      return reader.fulfill(decoded.request);
    };
    const first = await search('');
    expect(first.metadata?.sections).toEqual(['summary', 'files']);
    expect(first.content).toContain('For omitted sections (context, clusters), start a new measure.search.');
    expect(first.content).toContain('List every section you want. An explicit list replaces the defaults.');
    const hit = 'hit 1, line 1: "Alice poured **tea**"';
    expect(first.content).not.toContain(hit);
    const fresh = await search('<section>summary</section><section>files</section><section>context</section>');
    expect(fresh.metadata?.sections).toEqual(['summary', 'files', 'context']);
    for (const page of [first, fresh]) {
      expect(page.content).toContain('tea: 1 occurrences in 1 sources');
      expect(page.content).toContain('| F1 · Excerpt | `tea` | 1');
    }
    expect(fresh.content).toContain(hit);
    expect(fresh.content).toContain('For omitted sections (clusters)');
  });

  it('gives hosts and writers the same counting bounds, separate text sources and input costs', () => {
    for (const instructions of [prompt, help]) {
      expect(instructions).toContain(`up to ${limits.rows} complete rows`);
      for (const phrase of cadenceLimits) {
        expect(instructions).toContain(phrase);
      }
      expect(instructions).toContain(`up to ${limits.files} sources and ${limits.fileBytes / (1024 * 1024)} MiB per source`);
      expect(instructions).toContain('runs locally without a separate model call');
      expect(instructions).toContain('adds billable input');
      expect(instructions).toContain('each Selected Text are independent sources');
    }
  });

  it('distinguishes chapter flags from complete counts and teaches the pronunciation lookups', () => {
    for (const instructions of [prompt, help]) {
      expect(instructions).toContain('Source totals count all pileups and give the heavier count separately.');
      expect(instructions).toContain('counts of sags, breaths and all pileups');
      expect(instructions).toMatch(/straight and curly apostrophes both work/i);
      expect(instructions).toMatch(/sibilant[^.]*weak syllable|weak syllable[^.]*sibilant/);
      expect(instructions).toContain('A plural possessive is read as its plural, so an unlisted plural name stays unknown.');
      expect(instructions).toContain('each part keeps its dictionary stress.');
      expect(instructions).toContain('If any part is unknown, the whole compound has unknown stress.');
    }
  });

  it('explains the decimal boundary used by each statistics view to both the persona and the writer', () => {
    const sample = 'Tea: 3.5 cups. Set it down. The clock read 4.15 now.';
    expect(measureSentences(sample, 1)).toHaveLength(3);
    expect(countProseSentences(sample)).toBe(5);
    for (const instructions of [prompt, help]) {
      expect(instructions).toContain('The sentence table keeps decimal numbers together.');
      expect(instructions).toContain('The summary follows Metrics and counts a decimal point as a sentence boundary, so its sentence count can be higher.');
    }
  });

  it('decodes every native worked example with the mixed scopes in the order taught', () => {
    const examples = [...prompt.matchAll(/```json\n([\s\S]*?)\n```/g)];
    expect(examples).toHaveLength(2);
    const translated = translateWorkshopNativeToolCall({ name: 'measure.stats', arguments: examples[0][1] });
    if (translated.kind !== 'translated') { throw new Error(translated.fault); }
    expect(codec.inspect(translated.envelope)).toEqual(inspect(
      '<group>chapters</group><path group="characters">Notes/Alice.md</path>' +
      '<group match="Drafts/*.md">manuscript</group><view>sentences</view>'));
    const words = translateWorkshopNativeToolCall({ name: 'measure_cadence', arguments: examples[1][1] });
    if (words.kind !== 'translated') { throw new Error(words.fault); }
    expect(codec.inspect(words.envelope)).toEqual({
      kind: 'request', request: { capability: 'measure.cadence', scopes: cadenceScopes, view: 'words', sentences: ['F1:S2', 'F2:S1'] }
    });
  });

  it('accepts ordered native cadence scopes and only a host cursor on a continuation', () => {
    const operation = 'measure.cadence';
    const translated = translateWorkshopNativeToolCall({
      name: 'measure_cadence',
      arguments: JSON.stringify({ scopes: [{ excerpt: '' }, { group: { text: 'chapters', match: 'Drafts/*.md' } }] })
    });
    if (translated.kind !== 'translated') { throw new Error(translated.fault); }
    expect(codec.inspect(translated.envelope)).toEqual({
      kind: 'request', request: { capability: operation, scopes: cadenceScopes }
    });
    expect(inspect('<excerpt/><view>sentences</view>', operation)).toEqual({
      kind: 'request', request: { capability: operation, scopes: [{ kind: 'excerpt' }], view: 'sentences' }
    });
    expect(inspect(`<cursor>${cursor}</cursor>`, operation)).toEqual({
      kind: 'request', request: { capability: operation, cursor }
    });
    for (const fields of ['<excerpt/><view>all</view>', '<excerpt/><target>tea</target>',
      '<excerpt/><view>words</view>', '<excerpt/><view>summary</view><sentence>F1:S2</sentence>',
      '<selection/>', '<group match="">chapters</group>', `<excerpt/><cursor>${cursor}</cursor>`]) {
      expect(inspect(fields, operation)).toMatchObject({ kind: 'invalid', operation });
    }
  });

  it('teaches participants the grammar once and accounts for the section as tool use', () => {
    const pathsFor = (base: string) => workshopPersonaSystemPromptPaths(base, getWorkshopPersona('jill')!,
      { interactionMode: 'balanced', expressionLevel: 'subtle', relationalDepth: 'attuned' });
    for (const base of [WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH]) {
      expect(pathsFor(base).filter(path => path === WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH)).toHaveLength(1);
    }
    expect(pathsFor('workshop-tools/x.md')).not.toContain(WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH);
    expect(workshopSystemPromptSectionPart(WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH)).toBe('tool-use');
  });

  it.each([
    ['', 'missing-field'],
    ['<selection/>', 'unexpected-field'],
    ['<pattern>**/*.md</pattern>', 'unexpected-field'],
    ['<text>untrusted</text>', 'unexpected-field'],
    ['<selectedText>other turn</selectedText>', 'invalid-scope'],
    ['<excerpt/><excerpt/>', 'duplicate-field'],
    ['<group match="../escape">chapters</group>', 'unsafe-match'],
    ['<path>Drafts/Tea.md</path>', 'unknown-resource-group'],
    ['<path group="chapters">../Tea.md</path>', 'invalid-resource-path'],
    ['<group path="Tea.md">chapters</group>', 'field-attributes'],
    ['<excerpt/><target>tea</target>', 'unexpected-field'],
    ['<excerpt/><view>all</view>', 'invalid-detail'],
    ['<group>chapters</group>'.repeat(limits.scopes + 1), 'oversized-input'],
    [`<excerpt/><cursor>${cursor}</cursor>`, 'invalid-cursor']
  ])('refuses %s as %s', (fields, reason) => {
    expect(inspect(fields)).toMatchObject({ kind: 'invalid', operation: 'measure.stats', reason });
  });

  it('accepts only a complete cursor with a positive safe row number, in a call of its own', () => {
    expect(inspect(`<cursor>${cursor}</cursor>`)).toEqual({ kind: 'request', request: { capability: 'measure.stats', cursor } });
    const id = cursor.split('.')[0];
    for (const bad of ['', 'next', id, `${id}.0`, `${id}.02`, `${id}.9007199254740992`]) {
      expect(inspect(`<cursor>${bad}</cursor>`)).toMatchObject({ kind: 'invalid', reason: 'invalid-cursor' });
    }
  });

  it('refuses a missing, empty or over-budget target without clipping it', () => {
    const exact = 'a'.repeat(limits.targetCharacters);
    const search = (targets: string[]) => inspect('<excerpt/>' + targets.map(target => `<target>${target}</target>`).join(''), 'measure.search');
    expect(search(Array(limits.targets).fill(exact)).kind).toBe('request');
    expect(search([])).toMatchObject({ kind: 'invalid', reason: 'missing-field' });
    expect(search([''])).toMatchObject({ kind: 'invalid', reason: 'empty-field' });
    expect(search([exact + 'b'])).toMatchObject({ kind: 'invalid', reason: 'oversized-input' });
    expect(search(Array(limits.targets + 1).fill('tea'))).toMatchObject({ kind: 'invalid', reason: 'oversized-input' });
  });
});
