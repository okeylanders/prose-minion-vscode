/**
 * Holds help's Workshop tool list (help/workshop.md, "Writing tools and
 * private follow-ups") to the writing-tool registry (ADR 2026-07-03, addendum
 * of 2026-12-19, W6). Personas read this text, so a tool described there must
 * be described as the table describes it: "{label} for {helpPhrase}", under
 * its group, in catalog order.
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { WORKSHOP_TOOL_CATALOG } from '@shared/constants/workshopTools';
import { WRITING_TOOL_DEFINITIONS, isWritingToolId } from '@shared/constants/writingTools';
import type { WorkshopToolGroup } from '@shared/constants/workshopTools';

const HEADING = '## Writing tools and private follow-ups';
const GROUPS: readonly WorkshopToolGroup[] = ['Primary', 'Craft & Voice', 'Technical'];

function toolList(): string {
  const help = readFileSync(join(__dirname, '../../../resources/help/workshop.md'), 'utf8');
  const start = help.indexOf(`${HEADING}\n`);
  expect(start).toBeGreaterThanOrEqual(0);
  const section = help.slice(start + HEADING.length).split(/\n## /)[0];
  const paragraphs = section.split('\n').filter((line) => line.startsWith('Use **Tools**'));
  expect(paragraphs).toHaveLength(1);
  return paragraphs[0];
}

/** The text under one group's bold name, up to the next group's. */
function groupText(list: string, group: WorkshopToolGroup): string {
  const at = list.indexOf(`**${group}**`);
  expect(at).toBeGreaterThanOrEqual(0);
  const next = GROUPS.slice(GROUPS.indexOf(group) + 1)
    .map((later) => list.indexOf(`**${later}**`))
    .find((index) => index >= 0);
  return list.slice(at, next ?? list.length);
}

describe("help's Workshop tool list", () => {
  it('keeps its section heading, so personas can still read it by id', () => {
    expect(toolList().length).toBeGreaterThan(0);
  });

  it.each(GROUPS)('names every %s tool under its group, in catalog order, as the table describes it', (group) => {
    const text = groupText(toolList(), group);
    let from = 0;
    for (const tool of WORKSHOP_TOOL_CATALOG.filter((entry) => entry.group === group)) {
      const phrase = isWritingToolId(tool.id)
        ? `${tool.label} for ${WRITING_TOOL_DEFINITIONS[tool.id].helpPhrase}`
        : tool.label;
      const at = text.indexOf(phrase, from);
      expect({ tool: tool.id, found: at >= 0 }).toEqual({ tool: tool.id, found: true });
      from = at + phrase.length;
    }
  });

  it('names each tool once', () => {
    const list = toolList();
    for (const tool of WORKSHOP_TOOL_CATALOG) {
      const pattern = new RegExp(`(?<![\\w&])${tool.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`, 'g');
      expect({ tool: tool.id, count: list.match(pattern)?.length ?? 0 }).toEqual({ tool: tool.id, count: 1 });
    }
  });
});
