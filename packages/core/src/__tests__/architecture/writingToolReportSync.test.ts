/**
 * Holds the two #89 reports' prompts to one list of section titles each, and
 * the tools they defer to by name to the writing-tool registry (ADR
 * 2026-07-03, addendum of 2026-12-19). A report has two copies of its
 * template: the focus file's `### N.` headings, and the fallback's "Sections,
 * in order" line, which is sent when the prompt files can't be loaded.
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { WORKSHOP_TOOL_CATALOG } from '@shared/constants/workshopTools';
import { WRITING_TOOL_DEFINITIONS } from '@shared/constants/writingTools';
import { WritingToolsAssistant, WritingToolsFocus } from '@/tools/assist/writingToolsAssistant';

type ReportTool = Extract<WritingToolsFocus, 'restraint-and-resonance' | 'verbs-and-vitality'>;

/** Each report's sections, in order. Change a title here and in both copies. */
const REPORT_SECTIONS: readonly (readonly [ReportTool, readonly string[]])[] = [
  ['restraint-and-resonance', [
    'Quick Read', 'Preservation Inventory', 'Resonance Map', 'Competing Resonance', 'Decorative Excess',
    'Dialogue Furniture', 'Volume Ladder', 'Fidelity Check', 'Left to Other Tools', 'Questions'
  ]],
  ['verbs-and-vitality', [
    'Quick Read', 'Preservation Inventory', 'Agency Map', 'Parked Energy', 'Priorities',
    'Sample Revision', 'Fidelity Check', 'Left to Other Tools', 'Questions'
  ]]
];

/** A Metrics tool, not a writing tool: the one deferral outside the catalog. */
const STYLE_FLAGS = 'Style Flags';

const focusPrompt = (id: ReportTool): string =>
  readFileSync(join(__dirname, `../../../resources/system-prompts/writing-tools-assistant/focus/${id}.md`), 'utf8');

/** A run whose prompt files can't be loaded: its system message is the role, a rule, then the fallback. */
async function fallbackRun(id: ReportTool): Promise<{ systemMessage: string; userMessage: string }> {
  const engine = { runInitial: jest.fn().mockResolvedValue({ content: 'Report', usedGuides: [], requestedResources: [], artifacts: [] }) };
  const promptLoader = {
    loadSharedPrompts: jest.fn().mockResolvedValue(''),
    loadPrompts: jest.fn().mockRejectedValue(new Error('Resource unavailable'))
  };
  const assistant = new WritingToolsAssistant(engine as never, promptLoader as never, (() => undefined) as never, { appendLine: jest.fn() } as never);
  await assistant.analyze({ text: 'Alice sat on the bank.' }, { focus: id, includeCraftGuides: false });
  return engine.runInitial.mock.calls[0][0];
}

/** A tool's four prompt texts, each on its own. */
async function promptTexts(id: ReportTool): Promise<Record<'role' | 'instruction' | 'focus' | 'fallback', string>> {
  const { systemMessage, userMessage } = await fallbackRun(id);
  const parts = systemMessage.split('\n\n---\n\n');
  expect(parts).toHaveLength(2);
  return { role: parts[0], instruction: userMessage.split('\n')[0], focus: focusPrompt(id), fallback: parts[1] };
}

const fallbackPrompt = async (id: ReportTool): Promise<string> => (await promptTexts(id)).fallback;

/** The tools named in "What Belongs to Other Tools": the table's second column. */
function deferredTools(prompt: string): string[] {
  const section = prompt.split('\n## What Belongs to Other Tools\n')[1].split('\n## ')[0];
  const rows = section.split('\n').filter((line) => line.startsWith('|')).slice(2);
  return rows.flatMap((row) => row.split('|')[2].split(',').map((name) => name.replace(/\(.*\)/, '').trim()));
}

/** The tools a deferral-table row hands the first matching finding to. */
function deferredTo(prompt: string, finding: RegExp): string {
  const section = prompt.split('\n## What Belongs to Other Tools\n')[1].split('\n## ')[0];
  return section.split('\n').filter((line) => line.startsWith('|') && finding.test(line.split('|')[1]))
    .map((line) => line.split('|')[2].trim()).join(' / ');
}

/** The fallback's own text, its line wraps removed. */
const unwrapped = async (id: ReportTool): Promise<string> => (await fallbackPrompt(id)).replace(/\s+/g, ' ');

const ONE_OFF = /a single inflated sentence against an otherwise plain baseline/i;

/** Each report's own hard rule stands in all four of its prompt texts. */
describe('the rule each report never breaks', () => {
  it.each(['role', 'instruction', 'focus', 'fallback'] as const)("Restraint & Resonance only subtracts, in its %s", async (part) => {
    const text = (await promptTexts('restraint-and-resonance'))[part];
    for (const rule of [/\bcut(s|ting)?\b/i, /\bplain(s|er)?\b/i, /\bmov(e|es|ing)\b/i, /\bnever adds?\b/i]) {
      expect(text).toMatch(rule);
    }
  });

  it.each(['role', 'instruction', 'focus', 'fallback'] as const)('Verbs & Vitality states no counts, in its %s', async (part) => {
    expect((await promptTexts('verbs-and-vitality'))[part]).toMatch(/\bstate no counts\b|\bdo not state counts\b/i);
  });
});

/** Where the two reports meet (#89 design D7, §3.3): each side of the line, in both copies of both prompts. */
describe('the boundary between Restraint & Resonance and Verbs & Vitality', () => {
  it.each(REPORT_SECTIONS.map(([id]) => id))('%s leaves a one-off inflated sentence to Style, in both copies', async (id) => {
    expect(deferredTo(focusPrompt(id), ONE_OFF)).toBe('Style');
    expect(await unwrapped(id)).toMatch(/A single inflated sentence against an otherwise plain baseline is Style's/);
  });

  it.each(REPORT_SECTIONS.map(([id]) => id))('%s puts Style first when that sentence is also parked, in both copies', async (id) => {
    expect(deferredTo(focusPrompt(id), /plain baseline\. This comes first, even when the sentence is also parked\./)).toBe('Style');
    expect(await unwrapped(id)).toContain("is Style's first, even when it is also parked. Otherwise, a sentence that is both too loud and parked");
  });

  it('keeps the one-off out of the Nominalization lens', () => {
    const lens = focusPrompt('verbs-and-vitality').split('\n').find((line) => line.startsWith('- **Nominalization**'));
    expect(lens).toMatch(/A single inflated sentence against an otherwise plain baseline is Style's: point to it in one line and don't analyse it\./);
  });

  it('keeps the one-off out of the Diction inflation lens', () => {
    const lens = focusPrompt('restraint-and-resonance').split('\n').find((line) => line.startsWith('- **Diction inflation**'));
    expect(lens).toContain('where the elevation recurs or competes with something else');
    expect(lens).toMatch(/A single inflated sentence against an otherwise plain baseline is Style's: point to it in one line and don't analyse it\./);
  });

  it('gives a loud, parked sentence to Verbs & Vitality when the fix is the verb', async () => {
    const finding = /both too loud and parked, where the fix is to give the verb its action back/;
    expect(deferredTo(focusPrompt('restraint-and-resonance'), finding)).toBe('Verbs & Vitality');
    expect(await unwrapped('restraint-and-resonance'))
      .toContain("both too loud and parked is Verbs & Vitality's when the fix is to give the verb its action back");
  });

  it('gives a loud, parked sentence to Restraint & Resonance when cutting or plain wording fixes it', async () => {
    const finding = /both too loud and parked, where cutting or plain wording fixes it/;
    expect(deferredTo(focusPrompt('verbs-and-vitality'), finding)).toMatch(/^Restraint & Resonance\b/);
    expect(await unwrapped('verbs-and-vitality'))
      .toContain("both too loud and parked is Restraint & Resonance's when cutting or plain wording fixes it");
  });
});

describe.each(REPORT_SECTIONS)('%s report prompt', (id, sections) => {
  const label = WRITING_TOOL_DEFINITIONS[id].label;
  const numbered = sections.map((title, index) => `${index + 1}. ${title}`);

  it("heads the focus file's template with exactly its sections, in order", () => {
    const headings = [...focusPrompt(id).matchAll(/^### (\d+)\. \S+ \*\*(.+?)\*\*/gm)]
      .filter((match) => match.index > focusPrompt(id).indexOf('## OVERRIDE: Report Template'));
    expect(headings.map((match) => `${match[1]}. ${match[2]}`)).toEqual(numbered);
  });

  it('names the same sections, in order, in the fallback', async () => {
    const fallback = await fallbackPrompt(id);
    const line = fallback.split('Sections, in order: ')[1].split('\n\n')[0].replace(/\n/g, ' ');
    expect([...line.matchAll(/(\d+)\. ([^.,(]+)/g)].map((match) => `${match[1]}. ${match[2].trim()}`)).toEqual(numbered);
  });

  it("titles both copies with the tool's label", async () => {
    expect(focusPrompt(id)).toContain(`# ANALYSIS FOCUS: ${label}\n`);
    expect(focusPrompt(id)).toContain(`Use the title **${label}**`);
    expect(await fallbackPrompt(id)).toContain(`# ${label}\n`);
  });

  it('defers only to tools that exist, by their labels, and never to itself', () => {
    const labels = new Set<string>([...WORKSHOP_TOOL_CATALOG.map((tool) => tool.label), STYLE_FLAGS]);
    const named = deferredTools(focusPrompt(id));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((name) => !labels.has(name))).toEqual([]);
    expect(named).not.toContain(label);
  });

  it('defers in the fallback only to tools that exist', async () => {
    const labels = new Set<string>([...WORKSHOP_TOOL_CATALOG.map((tool) => tool.label), STYLE_FLAGS]);
    const list = (await fallbackPrompt(id)).split('Leave to other tools: ')[1].split('\n\n')[0].replace(/\n/g, ' ');
    const named = [...list.matchAll(/\(([^)]+)\)/g)].flatMap((match) => match[1].split(',').map((name) => name.trim()));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((name) => !labels.has(name))).toEqual([]);
  });
});
