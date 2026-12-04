/**
 * Guard the helper's prompts (ADR 2026-11-05 D1, D5) against drift from the
 * code they teach:
 *
 * - every task in the registry has its prompt section on disk;
 * - the generic prompt names no task and quotes no number;
 * - the memory draft's numbers are the memory's own bounds, and it quotes
 *   no other number; its kinds are the closed list, with the boundaries
 *   the persona prompt teaches;
 * - its worked example's request is byte-identical to what the engine
 *   sends, and its reply decodes through the production reader and codec;
 * - the project-locations section (ADR 2026-11-19 D21) quotes only the
 *   checker's per-group cap, names every group and the refused forms, and
 *   its worked example is sent byte for byte and decodes, every pattern in
 *   it one the checker would check;
 * - the tool-call-repair section (ADR 2026-12-04 D8) quotes only
 *   `whatChanged`'s bound, teaches the placeholder rules, and its worked
 *   example is sent byte for byte and decodes, its correction holding only
 *   the attempt's placeholders, each once, and no value of its own.
 */
import * as fs from 'fs';
import * as path from 'path';
import { PROJECT_MEMORY_FIELD_CHARACTERS, PROJECT_MEMORY_KINDS } from '@shared/types/projectMemory';
import { buildHelperUserMessage } from '@services/helper/HelperAgentService';
import { readHelperReply } from '@services/helper/HelperReply';
import { HELPER_TASK_POLICIES } from '@services/helper/HelperTaskPolicies';
import { HELPER_BASE_PROMPT } from '@services/helper/HelperTaskPolicy';
import { MEMORY_DRAFT_POLICY } from '@services/helper/tasks/MemoryDraftTask';
import { PROJECT_LOCATIONS_POLICY, type ProjectLocationsInput } from '@services/helper/tasks/ProjectLocationsTask';
import { TOOL_CALL_REPAIR_POLICY, type ToolCallRepairInput } from '@services/helper/tasks/ToolCallRepairTask';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { CONTEXT_PATH_GROUPS } from '@shared/types/context';
import { triageContextPathPatterns } from '@/application/services/contextPaths/ContextPathPatternSafety';

const PROMPTS = path.resolve(__dirname, '../../../resources/system-prompts');
const read = (file: string) => fs.readFileSync(path.join(PROMPTS, file), 'utf8');
const number = (quoted: string): number => Number(quoted.replace(/,/g, ''));
const withoutFences = (text: string) => text.replace(/```[\s\S]*?```/g, '');
const fences = (text: string) => [...text.matchAll(/```[a-z]*\n([\s\S]*?)\n```/g)].map((match) => match[1]);

describe('the helper\'s prompts ↔ its registry', () => {
  it('has a prompt section on disk for every task, and the generic prompt first', () => {
    expect(fs.existsSync(path.join(PROMPTS, HELPER_BASE_PROMPT))).toBe(true);
    for (const policy of Object.values(HELPER_TASK_POLICIES)) {
      expect(fs.existsSync(path.join(PROMPTS, policy.promptSection))).toBe(true);
    }
  });

  it('keeps the generic prompt generic: no task named, no number, and the D1 rules', () => {
    const base = read(HELPER_BASE_PROMPT);
    for (const task of Object.keys(HELPER_TASK_POLICIES)) {
      expect(base).not.toContain(task);
    }
    expect(base.match(/\d/g)).toBeNull();
    expect(base).toContain('Be brief and exact.');
    expect(base).toContain('Return only the JSON the task asks for.');
    expect(base).toContain('Never invent facts.');
    expect(base).toContain('The writer\'s words outrank yours.');
  });
});

describe('memory-draft prompt ↔ code', () => {
  const prompt = read(MEMORY_DRAFT_POLICY.promptSection);
  const prose = withoutFences(prompt);
  const pinned: ReadonlyArray<readonly [RegExp, number]> = [
    [/`title`: one line, at most ([\d,]+) characters/, PROJECT_MEMORY_FIELD_CHARACTERS.title],
    [/`summary`: one line, at most ([\d,]+) characters/, PROJECT_MEMORY_FIELD_CHARACTERS.summary]
  ];

  it.each(pinned)('quotes %s from the memory\'s bound', (pattern, expected) => {
    const match = pattern.exec(prose);
    expect(match).not.toBeNull();
    expect(number(match![1])).toBe(expected);
  });

  it('quotes no number it does not pin', () => {
    const unpinned = pinned.reduce((text, [pattern]) => text.replace(new RegExp(pattern.source, 'g'), ''), prose);
    expect(unpinned.match(/\d[\d,.]*/g)).toBeNull();
  });

  it('names the closed kinds, in order, and only those', () => {
    const named = [...prose.matchAll(/`([a-z-]+)` \(/g)].map((match) => match[1]);
    expect(named).toEqual([...PROJECT_MEMORY_KINDS]);
  });

  it('teaches the kinds\' boundaries as the persona prompt does, and never to invent', () => {
    expect(prose).toContain('Canon is what happens in the story; a theme is what it means.');
    expect(prose).toContain('An idea is unsettled');
    expect(prose).toContain('an idea is a candidate answer or direction');
    expect(prose).toContain('Never add a fact, a name or a reason it does not hold.');
  });

  it('shows a request the engine sends byte for byte, and a reply the production codec reads', () => {
    const [request, reply] = fences(prompt);
    const sent = JSON.parse(request.split('\n\n').slice(1).join('\n\n')) as { task: string; source: 'writer' | 'persona'; passage: string };
    expect(sent.task).toBe('memory-draft');
    expect(request).toBe(buildHelperUserMessage('memory-draft', MEMORY_DRAFT_POLICY.buildInput({ text: sent.passage, source: sent.source })));

    const decoded = readHelperReply(MEMORY_DRAFT_POLICY, reply, 'stop');
    expect(decoded).toEqual({ ok: true, value: JSON.parse(reply), repairs: [] });
    expect(sent.passage).toMatch(/Alice/);
  });
});

describe('project-locations prompt ↔ code', () => {
  const prompt = read(PROJECT_LOCATIONS_POLICY.promptSection);
  const prose = withoutFences(prompt);

  it('quotes the checker\'s per-group cap, and no other number', () => {
    const cap = /At most ([\d,]+) patterns a group\./.exec(prose);
    expect(cap).not.toBeNull();
    expect(number(cap![1])).toBe(PROMPT_BUDGETS.contextPaths.patternsPerGroup);
    expect(prose.replace(cap![0], '').match(/\d[\d,.]*/g)).toBeNull();
  });

  it('teaches the refused forms and that a group left out keeps its patterns', () => {
    expect(prose).toContain('Leave a group out when no folder fits it; it keeps the patterns it has.');
    expect(prose).toContain('never start with `/`, `~`, a drive or `workspace:`');
    expect(prose).toContain('No `..`, no backslash and no comma.');
    expect(prose).toContain('You see names only, never a file\'s contents.');
  });

  it('shows a request the engine sends byte for byte, and a reply the production codec reads, every pattern one the checker checks', () => {
    const [request, reply] = fences(prompt);
    const sent = JSON.parse(request.split('\n\n').slice(1).join('\n\n')) as { task: string; groups: Array<{ name: string }>; folders: ProjectLocationsInput['folders']; scanStopped: boolean; foldersUnreadable: number };
    expect(sent.task).toBe('project-locations');
    expect(sent.groups.map((group) => group.name)).toEqual([...CONTEXT_PATH_GROUPS]);
    expect(request).toBe(buildHelperUserMessage('project-locations', PROJECT_LOCATIONS_POLICY.buildInput({ folders: sent.folders, scanStopped: sent.scanStopped, foldersUnreadable: sent.foldersUnreadable })));

    const decoded = readHelperReply(PROJECT_LOCATIONS_POLICY, reply, 'stop');
    expect(decoded).toEqual({ ok: true, value: JSON.parse(reply), repairs: [] });
    for (const patterns of Object.values((JSON.parse(reply) as { groups: Record<string, string[]> }).groups)) {
      expect(triageContextPathPatterns(patterns).refused).toEqual([]);
    }
    expect(request).toMatch(/Alice/);
  });
});

describe('tool-call-repair prompt ↔ code', () => {
  const prompt = read(TOOL_CALL_REPAIR_POLICY.promptSection);
  const prose = withoutFences(prompt);
  const placeholdersIn = (text: string) => [...text.matchAll(/⟦\d+⟧/g)].map((match) => match[0]);
  const textValues = (xml: string) => [...xml.matchAll(/>([^<]+)</g)].map((match) => match[1]).filter((value) => value.trim() !== '');

  it('quotes `whatChanged`\'s bound, and no other number but its placeholders', () => {
    const bound = /`whatChanged`: one line, at most ([\d,]+) characters/.exec(prose);
    expect(bound).not.toBeNull();
    expect(number(bound![1])).toBe(PROMPT_BUDGETS.helper['tool-call-repair'].whatChangedCharacters);
    expect(prose.replace(bound![0], '').replace(/⟦\d+⟧/g, '').match(/\d[\d,.]*/g)).toBeNull();
  });

  it('teaches the skeleton: placeholders kept as written and used once, nothing invented, form only, names as written, no value in `whatChanged`', () => {
    expect(prose).toContain('A placeholder stands for the persona\'s own text, which you never see.');
    expect(prose).toContain('**Keep every placeholder exactly as written,** brackets and number included, and use each one at most once');
    expect(prose).toContain('**Never invent** a value, a placeholder number, a file, a group, or an element or attribute the grammar does not have.');
    expect(prose).toContain('Fix only the request\'s form: tag and element names, nesting, order, a missing or extra wrapper, and attributes the grammar defines.');
    expect(prose).toContain('Then use that name exactly as `names` writes it.');
    expect(prose).toContain('Never turn a visible value into a placeholder, or a placeholder into text.');
    expect(prose).toContain('Name elements, attributes and placeholders, never a value.');
    expect(prose).toContain('Return only the JSON');
  });

  it('shows a request the engine sends byte for byte, and a reply the production codec reads, its correction holding only the attempt\'s placeholders and visible names', () => {
    const [request, reply] = fences(prompt);
    const sent = JSON.parse(request.split('\n\n').slice(1).join('\n\n')) as { task: string } & ToolCallRepairInput;
    expect(sent.task).toBe('tool-call-repair');
    expect(request).toBe(buildHelperUserMessage('tool-call-repair', TOOL_CALL_REPAIR_POLICY.buildInput({
      form: sent.form,
      name: sent.name,
      attempt: sent.attempt,
      reason: sent.reason,
      grammar: sent.grammar,
      names: sent.names
    })));

    const decoded = readHelperReply(TOOL_CALL_REPAIR_POLICY, reply, 'stop');
    expect(decoded).toEqual({ ok: true, value: JSON.parse(reply), repairs: [] });
    const { corrected, whatChanged } = JSON.parse(reply) as { corrected: string; whatChanged: string };

    // The skeleton holds no free text: each value is a placeholder or a configured group.
    const visible = textValues(sent.attempt).filter((value) => placeholdersIn(value).length === 0);
    for (const value of visible) {
      expect(CONTEXT_PATH_GROUPS).toContain(value);
    }
    // The correction keeps every placeholder the attempt holds, once each, and adds none.
    expect(placeholdersIn(corrected).sort()).toEqual(placeholdersIn(sent.attempt).sort());
    expect(new Set(placeholdersIn(corrected)).size).toBe(placeholdersIn(corrected).length);
    // Its text is placeholders and the attempt's visible values, never a value of its own; `whatChanged` names none.
    for (const value of textValues(corrected)) {
      expect(placeholdersIn(value).length > 0 || visible.includes(value)).toBe(true);
    }
    for (const value of visible) {
      expect(whatChanged).not.toContain(value);
    }
    // One frame of the trailer it names, standing alone, and a trailer the personas are taught.
    expect(sent.form).toBe('trailer');
    expect(corrected.startsWith(`<${sent.name}>`)).toBe(true);
    expect(corrected.endsWith(`</${sent.name}>`)).toBe(true);
    expect(read('workshop-personas/passage-search-request.md')).toContain(`<${sent.name}>`);
  });
});
