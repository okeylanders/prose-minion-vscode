/**
 * The grammar the helper is given for one failed request (ADR 2026-12-04
 * D8; PR #417 review P2-3): that request's own section of its prompt file,
 * cut by its forms, for every operation and every checked trailer, never
 * the file's opening alone.
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  workshopRepairCallMarker,
  workshopRepairGrammarSection,
  workshopRepairTrailerMarker
} from '@/application/services/workshop/trailerOutcomes/WorkshopRepairGrammar';
import { createWorkshopCapabilityInstruction } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { WORKSHOP_CAPABILITY_OPERATIONS, workshopCapabilityFamily, type WorkshopCapabilityFamily } from '@shared/types/workshopCapabilities';
import { CONTEXT_PATH_GROUPS } from '@shared/types/context';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const BUDGET = PROMPT_BUDGETS.helper['tool-call-repair'].grammarCharacters;
const PROMPTS = path.join(__dirname, '../../../../../../resources/system-prompts/workshop-personas');
const prompt = (file: string) => fs.readFileSync(path.join(PROMPTS, file), 'utf8');
/* eslint-disable @typescript-eslint/naming-convention -- keyed by the closed family names. */
const FILES: Record<WorkshopCapabilityFamily, string | undefined> = {
  // Exercise the private grammar here even though runtime repair never calls a helper for these reads.
  saved: 'saved-capability.md',
  dictionary: undefined, resource: undefined, analysis: 'analysis-capability.md', transcript: 'transcript-recall-capability.md',
  memory: 'project-memory-capability.md', lens: 'lens-capability.md', help: 'help-capability.md', history: 'history-capability.md',
  locations: 'locations-capability.md', problems: 'problems-capability.md', measure: 'measure-capability.md'
};
/* eslint-enable @typescript-eslint/naming-convention */
const contract = createWorkshopCapabilityInstruction(CONTEXT_PATH_GROUPS.map((group) => ({ group, fileCount: 1 })));

describe('every operation gets its own form (P2-3)', () => {
  it.each([...WORKSHOP_CAPABILITY_OPERATIONS])('%s: its section holds its own form, no other operation\'s, within the bound', (operation) => {
    const file = FILES[workshopCapabilityFamily(operation)];
    const section = workshopRepairGrammarSection(file ? prompt(file) : contract, workshopRepairCallMarker(operation), BUDGET);
    expect(section).toContain(workshopRepairCallMarker(operation));
    expect(section.length).toBeLessThanOrEqual(BUDGET);
    for (const other of WORKSHOP_CAPABILITY_OPERATIONS.filter((candidate) => candidate !== operation)) {
      expect(section).not.toContain(workshopRepairCallMarker(other));
    }
  });

  it('reaches an operation the file\'s opening never did: recall\'s reactions, near the end of a 19,000-character file', () => {
    const recall = prompt('transcript-recall-capability.md');
    expect(recall.slice(0, BUDGET)).not.toContain(workshopRepairCallMarker('transcript.reactions'));
    const section = workshopRepairGrammarSection(recall, workshopRepairCallMarker('transcript.reactions'), BUDGET);
    expect(section.startsWith('## Saved-session recall')).toBe(true);
    expect(section).toContain('`<by>` is `writer` or `persona`.');
  });

  it('builds the resource forms from the contract in code, with every configured group', () => {
    const section = workshopRepairGrammarSection(contract, workshopRepairCallMarker('resource.read'), BUDGET);
    expect(section).toContain('<prose-minion-tool-call name="resource.read">');
    expect(section).not.toContain('Project resource access is unavailable');
  });
});

describe('every checked trailer gets its own form (P2-3)', () => {
  it.each([
    ['passage-search-request.md', 'prose-minion-passage-search'],
    ['category-search-request.md', 'prose-minion-category-search']
  ])('%s: the trailer\'s section holds its form, within the bound', (file, tag) => {
    const section = workshopRepairGrammarSection(prompt(file), workshopRepairTrailerMarker(tag), BUDGET);
    expect(section).toContain(`<${tag}>`);
    expect(section.length).toBeLessThanOrEqual(BUDGET);
  });
});

describe('how a section is cut', () => {
  const TEXT = [
    '## Alice\'s calls',
    '',
    'Some general advice about the Rabbit.',
    '',
    'Read a page:',
    '',
    '```xml',
    '<prose-minion-tool-call name="book.read">',
    '  <page>2</page>',
    '</prose-minion-tool-call>',
    '```',
    '',
    '`<page>` is required.',
    '',
    'List the chapters:',
    '',
    '```xml',
    '<prose-minion-tool-call name="book.list"></prose-minion-tool-call>',
    '```',
    '',
    'The list is short.',
    '',
    '### Limits',
    '',
    'At most one read a turn.'
  ].join('\n');

  it('keeps the opening heading, the lead-in, the form and the prose after it, up to the next lead-in', () => {
    expect(workshopRepairGrammarSection(TEXT, workshopRepairCallMarker('book.read'), 2_000)).toBe([
      '## Alice\'s calls',
      'Read a page:',
      '```xml\n<prose-minion-tool-call name="book.read">\n  <page>2</page>\n</prose-minion-tool-call>\n```',
      '`<page>` is required.'
    ].join('\n\n'));
    expect(workshopRepairGrammarSection(TEXT, workshopRepairCallMarker('book.list'), 2_000)).toBe([
      '## Alice\'s calls',
      'List the chapters:',
      '```xml\n<prose-minion-tool-call name="book.list"></prose-minion-tool-call>\n```',
      'The list is short.'
    ].join('\n\n'));
  });

  it('reads a form written straight into the text, with no blank line, as its own block', () => {
    const inline = ['## Calls', 'Read a page:', '<prose-minion-tool-call name="book.read">', '  <page>2</page>', '</prose-minion-tool-call>', 'Pages count from 1.', 'Another line.'].join('\n');
    expect(workshopRepairGrammarSection(inline, workshopRepairCallMarker('book.read'), 2_000)).toBe([
      '## Calls\nRead a page:',
      '<prose-minion-tool-call name="book.read">\n  <page>2</page>\n</prose-minion-tool-call>',
      'Pages count from 1.\nAnother line.'
    ].join('\n\n'));
  });

  it('keeps whole blocks within the bound, the first form always, and falls back to the opening when nothing names the request', () => {
    const section = workshopRepairGrammarSection(TEXT, workshopRepairCallMarker('book.read'), 60);
    expect(section).toContain('name="book.read"');
    expect(section).not.toContain('`<page>` is required.');
    expect(workshopRepairGrammarSection(TEXT, workshopRepairCallMarker('book.burn'), 30)).toBe(TEXT.slice(0, 30));
  });
});
