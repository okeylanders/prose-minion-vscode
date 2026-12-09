/**
 * Guard the next-prompt prompt (ADR 2026-12-04, addendum 2026-12-09, N3,
 * N10) against drift from the code it teaches:
 *
 * - its numbers are `PROMPT_BUDGETS.workshopNextPrompt`'s, and its tag the
 *   codec's;
 * - its worked example is a trailer the production extractor keeps;
 * - it states the rules: only on a clear next step, never as a habit, in the
 *   writer's voice, never instructions or frame markers, at most one;
 * - it is taught to host and guest only while suggestions are on, and is a
 *   tool-use section of the context breakdown.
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
  WORKSHOP_NEXT_PROMPT_PROMPT_PATH,
  workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import { WORKSHOP_TOOL_USE_PROMPT_PATHS } from '@/infrastructure/api/services/analysis/WorkshopPersonaSystemPrompt';
import { WORKSHOP_TRAILER_FORMS } from '@shared/constants/workshopTrailerForms';

const PROMPT = fs.readFileSync(path.resolve(__dirname, '../../../resources/system-prompts', WORKSHOP_NEXT_PROMPT_PROMPT_PATH), 'utf8');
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

describe('next-prompt prompt in the persona chain (N3)', () => {
  it('is taught to host and guest only while suggestions are on', () => {
    for (const base of [WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH]) {
      expect(workshopPersonaSystemPromptPaths(base, jill, behavior, { nextPrompt: true })).toContain(WORKSHOP_NEXT_PROMPT_PROMPT_PATH);
      expect(workshopPersonaSystemPromptPaths(base, jill, behavior, { nextPrompt: false })).not.toContain(WORKSHOP_NEXT_PROMPT_PROMPT_PATH);
      expect(workshopPersonaSystemPromptPaths(base, jill, behavior)).not.toContain(WORKSHOP_NEXT_PROMPT_PROMPT_PATH);
    }
  });

  it('is a tool-use section of the context breakdown', () => {
    expect(WORKSHOP_TOOL_USE_PROMPT_PATHS.has(WORKSHOP_NEXT_PROMPT_PROMPT_PATH)).toBe(true);
  });
});
