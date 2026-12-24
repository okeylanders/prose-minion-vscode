/**
 * Holds what the compiler can't to the writing-tool registry (ADR 2026-07-03,
 * addendum of 2026-12-19, W7–W8): the persona prompt's "Allowed tool ids",
 * each tool's focus prompt, and the table's own helpers.
 */

import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { WORKSHOP_TOOL_CATALOG } from '@shared/constants/workshopTools';
import {
  WRITING_TOOL_DEFINITIONS,
  WRITING_TOOL_IDS,
  isWritingToolId,
  mapWritingTools
} from '@shared/constants/writingTools';

const prompts = join(__dirname, '../../../resources/system-prompts');

describe('writing-tool registry sync', () => {
  it("holds analysis-capability.md's Allowed tool ids to the catalog, in order", () => {
    const grammar = readFileSync(join(prompts, 'workshop-personas/analysis-capability.md'), 'utf8');
    const lines = grammar.split('\n').filter((line) => line.startsWith('Allowed tool ids:'));
    expect(lines).toHaveLength(1);
    const listed = lines[0].replace(/^Allowed tool ids:\s*/, '').replace(/\.\s*$/, '').split(/,\s*/);
    expect(listed).toEqual(WORKSHOP_TOOL_CATALOG.map((tool) => tool.id));
  });

  it('gives every writing tool a focus prompt, and no prompt without a tool', () => {
    const files = readdirSync(join(prompts, 'writing-tools-assistant/focus'))
      .filter((name) => name.endsWith('.md'))
      .map((name) => name.replace(/\.md$/, ''))
      .sort();
    expect(files).toEqual([...WRITING_TOOL_IDS].sort());
  });

  it('lists every key of the table, once, in its order', () => {
    expect(WRITING_TOOL_IDS).toEqual(Object.keys(WRITING_TOOL_DEFINITIONS));
    expect(new Set(WRITING_TOOL_IDS).size).toBe(WRITING_TOOL_IDS.length);
    expect(WORKSHOP_TOOL_CATALOG.slice(2).map((tool) => tool.id)).toEqual(WRITING_TOOL_IDS);
  });

  it('maps every tool, and only the tools', () => {
    const mapped = mapWritingTools((definition, id) => `${id}:${definition.label}`);
    expect(Object.keys(mapped)).toEqual(WRITING_TOOL_IDS);
    for (const id of WRITING_TOOL_IDS) {
      expect(mapped[id]).toBe(`${id}:${WRITING_TOOL_DEFINITIONS[id].label}`);
    }
  });

  it('accepts a tool id and nothing inherited', () => {
    for (const id of WRITING_TOOL_IDS) expect(isWritingToolId(id)).toBe(true);
    for (const probe of ['dialogue', 'prose', 'toString', 'constructor', '__proto__', 'hasOwnProperty', '', 7, null, undefined]) {
      expect(isWritingToolId(probe)).toBe(false);
    }
  });

  it('keeps labels, status labels and file prefixes distinct, and every text filled', () => {
    const definitions = Object.values(WRITING_TOOL_DEFINITIONS);
    for (const field of ['label', 'statusLabel', 'filePrefix'] as const) {
      const values = definitions.map((definition) => definition[field]);
      expect(new Set(values).size).toBe(values.length);
    }
    for (const definition of definitions) {
      for (const value of Object.values(definition)) expect(value.trim()).toBe(value);
      expect(definition.description.length).toBeGreaterThan(0);
      expect(definition.sidebarDescription.length).toBeGreaterThan(0);
    }
  });
});
