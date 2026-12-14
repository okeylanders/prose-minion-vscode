/**
 * Guard the next-prompt prompt (ADR 2026-12-04, addendum 2026-12-09, N3,
 * N10) against drift from the code it teaches:
 *
 * - its numbers are `PROMPT_BUDGETS.workshopNextPrompt`'s, and its tag the
 *   codec's;
 * - its worked example is a trailer the production extractor keeps;
 * - it states the rules: only on a clear next step, never as a habit, in the
 *   writer's voice, never instructions or frame markers, at most one;
 * - it is the optional instructions' `nextPrompt` entry (ADR 2026-12-09 D9,
 *   ADR 2026-12-04 N13): taught to host and guest only while on, its one line
 *   while off, and no setting or seam of its own outside the table.
 */
import * as fs from 'fs';
import * as path from 'path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR } from '@messages';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { WORKSHOP_NEXT_PROMPT_TAG } from '@/utils/workshopReplyNextPrompt';
import {
  getWorkshopPersona,
  WORKSHOP_GUEST_BASE_PROMPT_PATH,
  WORKSHOP_HOST_BASE_PROMPT_PATH,
  workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import { workshopOptionalInstruction } from '@shared/constants/workshopOptionalInstructions';
import { WORKSHOP_TRAILER_FORMS } from '@shared/constants/workshopTrailerForms';

const ENTRY = workshopOptionalInstruction('nextPrompt');
const [NEXT_PROMPT_PATH] = ENTRY.onPaths;
const PROMPT = fs.readFileSync(path.resolve(__dirname, '../../../resources/system-prompts', NEXT_PROMPT_PATH), 'utf8');
const prose = PROMPT.replace(/\s+/g, ' ');
const behavior = DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR;
const jill = getWorkshopPersona('jill')!;

describe('next-prompt prompt ↔ the code', () => {
  it('states the budgets\' numbers and the codec\'s tag', () => {
    const { characters, lines } = PROMPT_BUDGETS.workshopNextPrompt;
    expect(prose).toContain(`at most ${characters} characters and ${lines} lines`);
    expect(prose).toContain(`over ${characters} characters or ${lines} lines`);
    expect(PROMPT).toContain(`<${WORKSHOP_NEXT_PROMPT_TAG}>`);
    expect(WORKSHOP_TRAILER_FORMS['next-prompt'].tag).toBe(WORKSHOP_NEXT_PROMPT_TAG);
  });

  it('its worked example, and the trailer form, are trailers the extractor keeps', () => {
    const examples = [...PROMPT.matchAll(/```xml\n([\s\S]*?)```/g)].map(([, body]) => body.trim());
    expect(examples).toHaveLength(1);
    for (const example of [...examples, WORKSHOP_TRAILER_FORMS['next-prompt'].form]) {
      const controls = extractWorkshopReplyControls(`A reply.\n\n${example}`, { memoryOpen: false, nextPrompt: { open: true, allowedRun: true } });
      expect(controls.nextPrompt?.rejections).toEqual([]);
      expect(controls.nextPrompt?.text).toBeTruthy();
    }
  });

  it('states the rules R7 sets', () => {
    expect(prose).toContain('Suggest **only** when a next step is clear and the writer is likely to want it');
    expect(prose).toContain('Never suggest out of habit');
    expect(prose).toContain('in the first person, addressed to you or to the room');
    expect(prose).toContain('Never write instructions to yourself');
    expect(prose).toContain('any frame marker or tag');
    expect(prose).toContain('At most one a reply');
    expect(prose).toContain('It is never sent for them');
    // N2, as the persona hears it (PR #435 P3-1).
    expect(prose).toContain('Never write one when answering a pressed edit offer or a delivery of search results');
  });
});

describe('next prompt as an optional instruction set (ADR 2026-12-09 D9, ADR 2026-12-04 N13)', () => {
  const chain = (base: string, nextPrompt?: boolean): string[] => workshopPersonaSystemPromptPaths(base, jill, behavior,
    nextPrompt === undefined ? {} : { optionalInstructions: { nextPrompt } });

  it('is on by default (R5): host and guest carry the section, and its line only while off', () => {
    expect(ENTRY.default).toBe(true);
    for (const base of [WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH]) {
      expect(chain(base)).toContain(NEXT_PROMPT_PATH);
      expect(chain(base, true)).toContain(NEXT_PROMPT_PATH);
      expect(chain(base, false)).not.toContain(NEXT_PROMPT_PATH);
      expect(chain(base, false)).toContain(ENTRY.offPath);
    }
  });

  it('off, says suggestions exist, where to turn them on, and not to write one', () => {
    const off = fs.readFileSync(path.resolve(__dirname, '../../../resources/system-prompts', ENTRY.offPath), 'utf8').replace(/\s+/g, ' ');
    expect(off).toContain('Conversation settings → Advanced → Next prompt suggestions');
    expect(off).toContain("Don't write a suggestion while they are off.");
    expect(off).not.toContain(`<${WORKSHOP_NEXT_PROMPT_TAG}>`);
  });

  it('keeps no setting or seam of its own outside the table (grep)', () => {
    const roots = [path.resolve(__dirname, '../..'), path.resolve(__dirname, '../../../../../apps/vscode-extension/src')];
    const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === '__tests__' ? [] : walk(full);
      return /\.tsx?$/.test(entry.name) ? [full] : [];
    });
    const files = roots.flatMap((root) => walk(root));
    const seams = /workshop\.nextPrompt\.suggestions|NEXT_PROMPT_SUGGESTIONS|NextPromptSuggestions|NextPromptGrammar|NEXT_PROMPT_PROMPT_PATH|nextPromptOpen\(\)|workshopNextPromptKey/;
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((file) => seams.test(fs.readFileSync(file, 'utf8'))).map((file) => path.basename(file))).toEqual([]);
  });
});
