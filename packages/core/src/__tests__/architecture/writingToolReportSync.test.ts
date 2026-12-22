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

/** The instructions a run is sent when its prompt files can't be loaded. */
async function fallbackPrompt(id: ReportTool): Promise<string> {
  const engine = { runInitial: jest.fn().mockResolvedValue({ content: 'Report', usedGuides: [], requestedResources: [], artifacts: [] }) };
  const promptLoader = {
    loadSharedPrompts: jest.fn().mockResolvedValue(''),
    loadPrompts: jest.fn().mockRejectedValue(new Error('Resource unavailable'))
  };
  const assistant = new WritingToolsAssistant(engine as never, promptLoader as never, (() => undefined) as never, { appendLine: jest.fn() } as never);
  await assistant.analyze({ text: 'Alice sat on the bank.' }, { focus: id, includeCraftGuides: false });
  return engine.runInitial.mock.calls[0][0].systemMessage;
}

/** The tools named in "What Belongs to Other Tools": the table's second column. */
function deferredTools(prompt: string): string[] {
  const section = prompt.split('\n## What Belongs to Other Tools\n')[1].split('\n## ')[0];
  const rows = section.split('\n').filter((line) => line.startsWith('|')).slice(2);
  return rows.flatMap((row) => row.split('|')[2].split(',').map((name) => name.replace(/\(.*\)/, '').trim()));
}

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
