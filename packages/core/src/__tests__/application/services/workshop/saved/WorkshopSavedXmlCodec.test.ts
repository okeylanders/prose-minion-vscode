import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WORKSHOP_CAPABILITY_LARGEST_LISTING } from '@/application/services/workshop/WorkshopCapabilityPaging';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import {
  getWorkshopPersona, WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH,
  WORKSHOP_SAVED_CAPABILITY_PROMPT_PATH, workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const codec = new WorkshopCapabilityXmlCodec();
const parse = (name: string, body = '') => codec.inspect('<prose-minion-tool-call name="' + name + '">' + body + '</prose-minion-tool-call>');
const uuid = '0a1b2c3d-0000-4000-8000-000000000001';
const report = 'report.chapters.' + 'c'.repeat(64) + '.' + uuid;
const entry = 'dict-hist-1797300000000-' + uuid;

describe('Private saved report and dictionary calls', () => {
  it.each([
    ['reports.catalog', '<group>chapters</group>', { group: 'chapters' }],
    ['reports.catalog', '<path group="chapters">A &amp; B.md</path><versions>all</versions><page>3</page>',
      { group: 'chapters', path: 'A & B.md', versions: 'all', page: 3 }],
    ['reports.read', '<id>' + report + '</id>', { ids: [report] }],
    ['dictionary.history', '', {}],
    ['dictionary.history', '<query>héllo</query><file>tea.md</file><page>2</page>', { query: 'héllo', file: 'tea.md', page: 2 }],
    ['dictionary.entry', '<id>' + entry + '</id>', { ids: [entry] }]
  ] as const)('decodes %s with its own grammar', (capability, body, fields) => {
    expect(parse(capability, body)).toEqual({ kind: 'request', request: { capability, ...fields } });
  });

  it.each([
    ['reports.catalog', '<path group="chapters">   </path>'], ['dictionary.history', '<file>  </file>'],
    ['reports.catalog', ''], ['reports.catalog', '<group>elsewhere</group>'],
    ['reports.catalog', '<path>tea.md</path>'], ['reports.catalog', '<group>chapters</group><versions>all</versions>'],
    ['reports.catalog', '<group>chapters</group><path group="chapters">tea.md</path>'],
    ['reports.catalog', '<path group="chapters">../tea.md</path>'],
    ['reports.catalog', '<path group="chapters">tea.md</path><versions>current</versions>'],
    ['reports.catalog', '<group>chapters</group><page>01</page>'],
    ['reports.read', '<id>' + entry + '</id>'], ['reports.read', '<id>../escape</id>'],
    ['reports.read', ('<id>' + report + '</id>').repeat(2)],
    ['dictionary.history', '<file>file:///secret</file>'], ['dictionary.history', '<page>0</page>'],
    ['dictionary.history', '<query> </query>'], ['dictionary.history', '<word>mouse</word>'],
    ['dictionary.entry', '<id>' + report + '</id>'], ['dictionary.entry', '<id>../entry</id>'],
    ['dictionary.entry', '<query>rabbit</query><id>' + entry + '</id>'],
    ['dictionary.entry', ('<id>' + entry + '</id>').repeat(2)]
  ])('rejects %s %s', (operation, body) => {
    expect(parse(operation, body)).toMatchObject({ kind: 'invalid', operation });
  });

  it('bounds the number of references before opening any record', () => {
    const ids = Array.from({ length: PROMPT_BUDGETS.workshopSaved.readItems + 1 }, (_, n) =>
      '<id>dict-hist-' + (1000000000000 + n) + '-' + uuid + '</id>').join('');
    expect(parse('dictionary.entry', ids)).toMatchObject({ kind: 'invalid', reason: 'too-many-saved-items' });
  });
});

it('bounds both file filters by the configured resource path limit', () => {
  const tooLong = 'x'.repeat(PROMPT_BUDGETS.workshopResource.pathCharacters + 1);
  expect(parse('reports.catalog', '<path group="chapters">' + tooLong + '</path>')).toMatchObject({ reason: 'oversized-input' });
  expect(parse('dictionary.history', '<file>' + tooLong + '</file>')).toMatchObject({ reason: 'oversized-input' });
});

it('decodes every example taught to hosts and guests and keeps both read limits synchronized', () => {
  const prompt = readFileSync(resolve(__dirname, '../../../../../../resources/system-prompts/workshop-personas/saved-capability.md'), 'utf8');
  expect(prompt).toContain('Keep a folder prefix only when history shows it.');
  expect(prompt).toContain('`alice/06.md` and `Novel/alice/06.md`');
  const examples = prompt.match(/<prose-minion-tool-call[^>]*>.*?<\/prose-minion-tool-call>/g) ?? [];
  expect(examples.map(example => {
    const result = codec.inspect(example);
    return result.kind === 'request' ? result.request.capability : result.kind;
  })).toEqual(['reports.catalog', 'reports.catalog', 'reports.read', 'dictionary.history', 'dictionary.entry']);
  expect(prompt.split('1 to ' + PROMPT_BUDGETS.workshopSaved.readItems + ' distinct')).toHaveLength(3);
});

it.each([' Tea.md', 'Tea.md ', '\nTea.md', 'Tea.md&#9;', '&#160;Tea.md'])('rejects outer whitespace in %j', file => {
  expect(parse('dictionary.history', '<file>' + file + '</file>')).toMatchObject({
    kind: 'invalid', field: 'file', reason: 'invalid-resource-path'
  });
  expect(parse('reports.catalog', '<path group="chapters">' + file + '</path>')).toMatchObject({
    kind: 'invalid', field: 'path', reason: 'invalid-resource-path'
  });
});

it('preserves exact saved file spellings in XML while keeping existing operations trimmed', () => {
  expect(parse('dictionary.history', '<file>Tea&#13;Table.md</file>')).toMatchObject({ request: { file: 'Tea\rTable.md' } });
  expect(parse('reports.catalog', '<path group="chapters">Tea&#13;Table.md</path>'))
    .toMatchObject({ request: { path: 'Tea\rTable.md' } });
  expect(parse('dictionary.lookup', '<word> tea </word><context> page </context><purpose> tone </purpose>')).toMatchObject({ request: { word: 'tea' } });
});

it('can address the last page of even the largest saved listing', () => {
  const lastPage = Math.ceil(WORKSHOP_CAPABILITY_LARGEST_LISTING / PROMPT_BUDGETS.workshopSaved.catalogItems);
  const page = '<page>' + lastPage + '</page>';
  expect(parse('reports.catalog', '<group>chapters</group>' + page)).toMatchObject({ request: { page: lastPage } });
  expect(parse('dictionary.history', page)).toMatchObject({ request: { page: lastPage } });
});

it('teaches the four private operations only to hosts and guests and keeps them off tool sidecars', () => {
  const jill = getWorkshopPersona('jill')!;
  const behavior = { interactionMode: 'balanced', expressionLevel: 'subtle', relationalDepth: 'attuned' } as const;
  const grammar = (base: string) => workshopPersonaSystemPromptPaths(base, jill, behavior,
    { projectMemory: true, fileEdits: true }).filter(part => part === WORKSHOP_SAVED_CAPABILITY_PROMPT_PATH);
  for (const base of [WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH]) {
    expect(grammar(base)).toEqual([WORKSHOP_SAVED_CAPABILITY_PROMPT_PATH]);
  }
  expect(grammar('workshop-tools/example.md')).toEqual([]);
});
