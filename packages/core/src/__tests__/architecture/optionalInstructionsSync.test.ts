/**
 * Optional tool instructions (ADR 2026-12-09 D8): every entry of the closed
 * table held to the manifest, its prompt files, its help section, the prompt
 * assembly, the context breakdown and its Advanced row. Then the drawings
 * entry's own content (D4): restraint, the stated bound, a worked example
 * that draws, and an off line that names the row.
 */
import * as fs from 'fs';
import * as path from 'path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_MERMAID_DIAGRAM_TYPES } from '@shared/constants/workshopDrawings';
import {
  coerceWorkshopOptionalInstructions,
  WORKSHOP_OPTIONAL_INSTRUCTION_SETTING_PREFIX,
  WORKSHOP_OPTIONAL_INSTRUCTIONS,
  workshopOptionalInstruction,
  workshopOptionalInstructionKey,
  workshopOptionalInstructionOfKey,
  workshopOptionalInstructionsFrom
} from '@shared/constants/workshopOptionalInstructions';
import {
  getWorkshopPersona,
  WORKSHOP_GUEST_BASE_PROMPT_PATH,
  WORKSHOP_HOST_BASE_PROMPT_PATH,
  workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR } from '@messages';
import { sanitizeWorkshopTranscriptSvg } from '@/application/services/workshop/export/WorkshopTranscriptDrawings';
import {
  WORKSHOP_TOOL_USE_PROMPT_PATHS,
  workshopSystemPromptSectionName
} from '@services/analysis/WorkshopPersonaSystemPrompt';

const RESOURCES = path.resolve(__dirname, '..', '..', '..', 'resources');
const MANIFEST = path.resolve(__dirname, '..', '..', '..', '..', '..', 'apps', 'vscode-extension', 'package.json');
const prompt = (relative: string): string => fs.readFileSync(path.join(RESOURCES, 'system-prompts', relative), 'utf8');
const properties = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).contributes.configuration.properties as Record<string, { type: string; default: unknown }>;
const helpIndex = JSON.parse(fs.readFileSync(path.join(RESOURCES, 'help', 'index.json'), 'utf8')) as Record<string, string>;
const slug = (heading: string): string => heading.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');

const persona = getWorkshopPersona('jill')!;
const paths = (base: string, states?: Record<string, boolean>): string[] =>
  workshopPersonaSystemPromptPaths(base, persona, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
    states === undefined ? {} : { optionalInstructions: states });

describe.each(WORKSHOP_OPTIONAL_INSTRUCTIONS.map((entry) => [entry.id, entry] as const))('optional instructions: %s', (id, entry) => {
  const key = workshopOptionalInstructionKey(id);

  it('is one boolean under the shared prefix, its default as the table holds it', () => {
    expect(key).toBe(`${WORKSHOP_OPTIONAL_INSTRUCTION_SETTING_PREFIX}${id}`);
    expect(properties[`proseMinion.${key}`]).toMatchObject({ type: 'boolean', default: entry.default });
    expect(workshopOptionalInstructionOfKey(key)).toBe(entry);
    expect(workshopOptionalInstruction(id)).toBe(entry);
  });

  it('has its prompt files and its one line off', () => {
    for (const file of [...entry.onPaths, entry.offPath]) expect(prompt(file).length).toBeGreaterThan(0);
    const off = prompt(entry.offPath);
    expect(off.split(/\s+/).length).toBeLessThan(50);
    expect(off.replace(/\s+/g, ' ')).toContain(`Conversation settings → Advanced → ${entry.label}`);
  });

  it('maps its setting to its help section, which exists', () => {
    expect(helpIndex[`proseMinion.${key}`]).toBe(entry.helpSection);
    const [file, anchor] = entry.helpSection.split('#');
    const headings = fs.readFileSync(path.join(RESOURCES, 'help', `${file}.md`), 'utf8')
      .split('\n').filter((line) => line.startsWith('## ')).map((line) => slug(line.slice(3)));
    expect(headings).toContain(anchor);
  });

  it.each([WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH])('assembles its files on, its line off, for %s', (base) => {
    const on = paths(base, { [id]: true });
    const off = paths(base, { [id]: false });
    for (const file of entry.onPaths) expect(on.filter((p) => p === file)).toHaveLength(1);
    expect(on).not.toContain(entry.offPath);
    expect(off.filter((p) => p === entry.offPath)).toHaveLength(1);
    for (const file of entry.onPaths) expect(off).not.toContain(file);
    expect(paths(base)).toEqual(paths(base, { [id]: entry.default }));
  });

  it('is taught to no base that is not a room participant', () => {
    const other = paths('workshop-personas/tool-sidecar.md', { [id]: true });
    for (const file of [...entry.onPaths, entry.offPath]) expect(other).not.toContain(file);
  });

  it('is measured as tool-use instructions, named by its row', () => {
    for (const file of entry.onPaths) {
      expect(WORKSHOP_TOOL_USE_PROMPT_PATHS.has(file)).toBe(true);
      expect(workshopSystemPromptSectionName(file, persona)).toBe(entry.label);
    }
    expect(WORKSHOP_TOOL_USE_PROMPT_PATHS.has(entry.offPath)).toBe(true);
    expect(workshopSystemPromptSectionName(entry.offPath, persona)).toBe(`${entry.label} (off)`);
  });
});

describe('optional instruction states', () => {
  // Every entry, from the table: a new entry needs no edit here (release review P3-1).
  const every = (state: (entry: (typeof WORKSHOP_OPTIONAL_INSTRUCTIONS)[number]) => boolean): Record<string, boolean> =>
    Object.fromEntries(WORKSHOP_OPTIONAL_INSTRUCTIONS.map((entry) => [entry.id, state(entry)]));

  it('reads a boolean as written and anything else as the entry default', () => {
    expect(coerceWorkshopOptionalInstructions(() => false)).toEqual(every(() => false));
    expect(coerceWorkshopOptionalInstructions(() => true)).toEqual(every(() => true));
    expect(coerceWorkshopOptionalInstructions(() => 'off')).toEqual(every((entry) => entry.default));
    expect(workshopOptionalInstructionsFrom(undefined)).toEqual(every((entry) => entry.default));
    expect(workshopOptionalInstructionsFrom({ ...every((entry) => !entry.default), toString: true }))
      .toEqual(every((entry) => !entry.default));
  });
});

describe('the drawings entry (ADR 2026-12-09 D4)', () => {
  const drawings = workshopOptionalInstruction('drawings');
  const text = prompt(drawings.onPaths[0]);

  it('states the byte bound in KB', () => {
    const kb = PROMPT_BUDGETS.workshopDrawings.svgBytes / 1024;
    expect(Number.isInteger(kb)).toBe(true);
    expect(text).toContain(`under ${kb} KB`);
  });

  it('teaches restraint: one drawing a reply, never decoration', () => {
    expect(text).toContain('Never draw for decoration');
    expect(text).toContain('One drawing\nin a reply is usual');
  });

  it('states the diagram bound and names exactly the writer diagram kinds the build ships', () => {
    expect(text).toContain(`under ${PROMPT_BUDGETS.workshopDrawings.mermaidCharacters.toLocaleString('en-US')} characters`);
    // Each kind as a persona writes it, and the type id Mermaid's detectType gives it.
    const KINDS: Record<string, string> = {
      flowchart: 'flowchart-v2', sequenceDiagram: 'sequence', 'stateDiagram-v2': 'stateDiagram',
      timeline: 'timeline', mindmap: 'mindmap', quadrantChart: 'quadrantChart', journey: 'journey'
    };
    const listed = /draws these kinds:\s*([\s\S]*?)\. Any other kind/.exec(text)?.[1] ?? '';
    expect([...listed.matchAll(/`([^`]+)`/g)].map((match) => match[1])).toEqual(Object.keys(KINDS));
    for (const type of Object.values(KINDS)) expect(WORKSHOP_MERMAID_DIAGRAM_TYPES.has(type)).toBe(true);
    const example = /```mermaid\n([\s\S]*?)\n```/.exec(text)?.[1] ?? '';
    expect(Object.keys(KINDS)).toContain(example.split(/\s/)[0]);
    expect(example.length).toBeLessThan(PROMPT_BUDGETS.workshopDrawings.mermaidCharacters);
  });

  it("draws its worked example on the host's sanitizer, whole", () => {
    const example = /```svg\n([\s\S]*?)\n```/.exec(text)?.[1];
    expect(example).toBeDefined();
    const drawing = sanitizeWorkshopTranscriptSvg(example!);
    expect(drawing.kind).toBe('drawn');
    if (drawing.kind === 'drawn') {
      expect(drawing.svg).toContain('<polyline');
      expect(drawing.svg).toContain('the dock');
      expect(drawing.alt).toContain('Tension rises');
    }
  });
});
