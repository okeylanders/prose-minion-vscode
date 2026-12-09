/**
 * Drawings in replies (ADR 2026-12-09 D4): the prompt sections, the setting
 * and the bounds, held together.
 *
 * - **On teaches, off mentions.** Host and guest carry exactly one of the
 *   two files; off names where the writer turns drawings on.
 * - **The prompt states the bound** `PROMPT_BUDGETS.workshopDrawings` holds.
 * - **The worked example draws** through both sanitizers.
 * - **The default lives in one constant;** the manifest repeats it.
 */
import * as fs from 'fs';
import * as path from 'path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { coerceWorkshopDrawings, WORKSHOP_DRAWINGS_SETTING } from '@shared/constants/workshopDrawings';
import {
  getWorkshopPersona,
  WORKSHOP_DRAWINGS_PROMPT_PATHS,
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

const PROMPTS = path.resolve(__dirname, '..', '..', '..', 'resources', 'system-prompts');
const MANIFEST = path.resolve(__dirname, '..', '..', '..', '..', '..', 'apps', 'vscode-extension', 'package.json');
const read = (relative: string): string => fs.readFileSync(path.join(PROMPTS, relative), 'utf8');

const persona = getWorkshopPersona('jill')!;
const paths = (base: string, drawings?: boolean): string[] =>
  workshopPersonaSystemPromptPaths(base, persona, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
    drawings === undefined ? {} : { drawings });

describe('drawings prompt sections', () => {
  it.each([WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH])('%s carries exactly one of the two files', (base) => {
    const on = paths(base, true);
    const off = paths(base, false);
    expect(on.filter((p) => p === WORKSHOP_DRAWINGS_PROMPT_PATHS.on)).toHaveLength(1);
    expect(on).not.toContain(WORKSHOP_DRAWINGS_PROMPT_PATHS.off);
    expect(off.filter((p) => p === WORKSHOP_DRAWINGS_PROMPT_PATHS.off)).toHaveLength(1);
    expect(off).not.toContain(WORKSHOP_DRAWINGS_PROMPT_PATHS.on);
    expect(paths(base)).toEqual(paths(base, WORKSHOP_DRAWINGS_SETTING.default));
  });

  it('teaches no persona base that is not a room participant', () => {
    const other = paths('workshop-personas/tool-sidecar.md', true);
    expect(other).not.toContain(WORKSHOP_DRAWINGS_PROMPT_PATHS.on);
    expect(other).not.toContain(WORKSHOP_DRAWINGS_PROMPT_PATHS.off);
  });

  it('states the byte bound in KB', () => {
    const kb = PROMPT_BUDGETS.workshopDrawings.svgBytes / 1024;
    expect(Number.isInteger(kb)).toBe(true);
    expect(read(WORKSHOP_DRAWINGS_PROMPT_PATHS.on)).toContain(`under ${kb} KB`);
  });

  it("teaches restraint: one drawing a reply, never decoration", () => {
    const text = read(WORKSHOP_DRAWINGS_PROMPT_PATHS.on);
    expect(text).toContain('Never draw for decoration');
    expect(text).toContain('One drawing\nin a reply is usual');
  });

  it('keeps off to one short paragraph that names the row', () => {
    const text = read(WORKSHOP_DRAWINGS_PROMPT_PATHS.off);
    expect(text).toContain('Conversation\nsettings → Advanced → Drawings in replies');
    expect(text.split(/\s+/).length).toBeLessThan(50);
  });

  it("draws the worked example on the host's sanitizer, whole", () => {
    const example = /```svg\n([\s\S]*?)\n```/.exec(read(WORKSHOP_DRAWINGS_PROMPT_PATHS.on))?.[1];
    expect(example).toBeDefined();
    const drawing = sanitizeWorkshopTranscriptSvg(example!);
    expect(drawing.kind).toBe('drawn');
    if (drawing.kind === 'drawn') {
      expect(drawing.svg).toContain('<polyline');
      expect(drawing.svg).toContain('the dock');
      expect(drawing.alt).toContain('Tension rises');
    }
  });

  it('measures both files as tool-use instructions, by name', () => {
    expect(WORKSHOP_TOOL_USE_PROMPT_PATHS.has(WORKSHOP_DRAWINGS_PROMPT_PATHS.on)).toBe(true);
    expect(WORKSHOP_TOOL_USE_PROMPT_PATHS.has(WORKSHOP_DRAWINGS_PROMPT_PATHS.off)).toBe(true);
    expect(workshopSystemPromptSectionName(WORKSHOP_DRAWINGS_PROMPT_PATHS.on, persona)).toBe('Drawings');
    expect(workshopSystemPromptSectionName(WORKSHOP_DRAWINGS_PROMPT_PATHS.off, persona)).toBe('Drawings (off)');
  });
});

describe('the drawings setting', () => {
  it('declares the default in the manifest as the constant holds it', () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    const declared = manifest.contributes.configuration.properties[`proseMinion.${WORKSHOP_DRAWINGS_SETTING.key}`];
    expect(declared.type).toBe('boolean');
    expect(declared.default).toBe(WORKSHOP_DRAWINGS_SETTING.default);
  });

  it('reads a boolean as written and anything else as the default', () => {
    expect(coerceWorkshopDrawings(true)).toBe(true);
    expect(coerceWorkshopDrawings(false)).toBe(false);
    expect(coerceWorkshopDrawings(undefined)).toBe(WORKSHOP_DRAWINGS_SETTING.default);
    expect(coerceWorkshopDrawings('off')).toBe(WORKSHOP_DRAWINGS_SETTING.default);
  });
});
