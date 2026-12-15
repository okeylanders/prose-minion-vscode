import * as fs from 'fs';
import * as path from 'path';
import { CRAFT_FLAG_CATEGORIES } from '@/domain/models/CraftFlag';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import { WORKSHOP_DRAFT_EDIT_RUN_TAG } from '@/utils/workshopReplyDraftEditRun';
import {
  getWorkshopPersona, WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH, WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH,
  workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import { WORKSHOP_TOOL_USE_PROMPT_PATHS, workshopSystemPromptSectionName } from '@/infrastructure/api/services/analysis/WorkshopPersonaSystemPrompt';

const prompt = fs.readFileSync(path.resolve(__dirname, '../../../resources/system-prompts', WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH), 'utf8');
const examples = Array.from(prompt.matchAll(/```xml\n([\s\S]*?)```/g), ([, form]) => form.trim());
const read = (reply: string) => extractWorkshopReplyControls(reply, { memoryOpen: false });

describe('Draft Edit requests (ADR 2026-11-19 D29 and D32)', () => {
  it('teaches host and guest and accounts for the instructions under tool use', () => {
    const persona = getWorkshopPersona('jill')!;
    const behavior = { interactionMode: 'balanced', expressionLevel: 'subtle', relationalDepth: 'reserved' } as const;
    for (const base of [WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH]) {
      expect(workshopPersonaSystemPromptPaths(base, persona, behavior)).toContain(WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH);
    }
    expect(WORKSHOP_TOOL_USE_PROMPT_PATHS.has(WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH)).toBe(true);
    expect(workshopSystemPromptSectionName(WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH, persona)).toBe('Draft Edit requests');
  });

  it('reads every form exactly as taught and keeps paths out of logs and quoted instructions', () => {
    expect(examples).toHaveLength(2);
    expect(examples.map(form => read(form).draftEditRun)).toEqual([
      { request: { pass: 'proofread', file: { kind: 'excerpt' } }, rejections: [] },
      { request: {
        pass: 'craft-flags', categories: ['gesture', 'continuity'],
        file: { kind: 'configured', group: 'chapters', path: 'Chapters/Chapter 1.md' }
      }, rejections: [] }
    ]);
    for (const form of examples) {
      const controls = read('Here it is.\n' + form);
      expect(controls.rest).toBe('Here it is.');
      expect(controls.redacted).toBe('Here it is.\n\n[Draft Edit request removed]');
      expect(read(neutralizeReservedPersonaPromptDelimiters(form)).draftEditRun).toBeUndefined();
    }
    for (const category of CRAFT_FLAG_CATEGORIES) {
      expect(prompt).toContain('`' + category + '`');
    }
  });

  it.each([
    '<pass>fix</pass><group>excerpt</group>',
    '<pass>proofread</pass><group>excerpt</group><category>gesture</category>',
    '<pass>proofread</pass><group>excerpt</group><path>some.md</path>',
    '<pass>proofread</pass><group>chapters</group>',
    '<pass>proofread</pass><group>chapters</group><path>&#46;./secret</path>',
    '<pass>proofread</pass><group>chapters</group><path>file:///tmp/test</path>',
    '<pass>craft-flags</pass><group>excerpt</group><category>typo</category>',
    '<pass>craft-flags</pass><group>excerpt</group><category>gesture</category><category>gesture</category>',
    '<pass>craft-flags</pass><group>excerpt</group><group>excerpt</group>',
    '<pass>proofread</pass><group>excerpt</group><fix/>'
  ])('rejects an invalid request %s', inner => {
    const tag = WORKSHOP_DRAFT_EDIT_RUN_TAG;
    expect(read(`<${tag}>${inner}</${tag}>`).draftEditRun).toEqual({ rejections: ['malformed'] });
  });

  it('counts each frame once, retaining only the first well-formed tail request', () => {
    const [first, second] = examples;
    expect(read([first, 'More.', first, second].join('\n')).draftEditRun).toEqual({
      request: { pass: 'proofread', file: { kind: 'excerpt' } }, rejections: ['misplaced', 'extra-run']
    });
  });
});
