import * as fs from 'fs';
import * as path from 'path';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import { WORKSHOP_READ_ALOUD_TAG } from '@/utils/workshopReplyReadAloud';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  getWorkshopPersona, WORKSHOP_GUEST_BASE_PROMPT_PATH, WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH, workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import { WORKSHOP_TOOL_USE_PROMPT_PATHS, workshopSystemPromptSectionName } from '@/infrastructure/api/services/analysis/WorkshopPersonaSystemPrompt';

const prompt = fs.readFileSync(path.resolve(__dirname, '../../../resources/system-prompts', WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH), 'utf8');
const examples = Array.from(prompt.matchAll(/```xml\n([\s\S]*?)```/g), ([, form]) => form.trim());
const read = (reply: string) => extractWorkshopReplyControls(reply, { memoryOpen: false });
const file = '<path group="chapters">alice/03.md</path>';

describe('Read aloud requests (ADR 2026-12-29 D9)', () => {
  it('teaches host and guest, and counts under tool use', () => {
    const persona = getWorkshopPersona('jill')!;
    const behavior = { interactionMode: 'balanced', expressionLevel: 'subtle', relationalDepth: 'reserved' } as const;
    for (const base of [WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH]) {
      expect(workshopPersonaSystemPromptPaths(base, persona, behavior)).toContain(WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH);
    }
    expect(WORKSHOP_TOOL_USE_PROMPT_PATHS.has(WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH)).toBe(true);
    expect(workshopSystemPromptSectionName(WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH, persona)).toBe('Read aloud requests');
    expect(prompt).toContain(`about ${PROMPT_BUDGETS.readAloud.passageWords.toLocaleString('en-US')} words`);
  });

  it('reads every form as taught, and leaves none of it in the reply', () => {
    expect(examples.map(form => read(form).readAloud)).toEqual([
      { request: { kind: 'excerpt', quote: 'Down, down, down. Would the fall never come to an end?' }, rejections: [] },
      { request: { kind: 'file', group: 'chapters', path: 'alice/03.md', startLine: 12, endLine: 18 }, rejections: [] }
    ]);
    for (const form of examples) {
      const controls = read(`Listen to the fall.\n${form}`);
      expect(controls.rest).toBe('Listen to the fall.');
      expect(controls.redacted).toBe('Listen to the fall.\n\n[Read aloud request removed]');
      expect(read(neutralizeReservedPersonaPromptDelimiters(form)).readAloud).toBeUndefined();
    }
  });

  it('decodes what an escaped quote stands for', () => {
    expect(read(`<${WORKSHOP_READ_ALOUD_TAG}><excerpt/><quote> Alice &amp; the Hatter </quote></${WORKSHOP_READ_ALOUD_TAG}>`).readAloud?.request)
      .toEqual({ kind: 'excerpt', quote: 'Alice & the Hatter' });
  });

  it.each([
    ['a voice', '<excerpt/><voice>george</voice>'], ['a model', '<excerpt/><model>elevenlabs/eleven-v4-turbo</model>'],
    ['a price', '<excerpt/><price>0</price>'], ['how to read it', '<excerpt/><rhythm>measured</rhythm>'], ['no place', '<quote>Down.</quote>'],
    ['a whole group', '<group>chapters</group>'], ['two places', `<excerpt/>${file}`], ['a quote from a file', `${file}<quote>Down.</quote>`],
    ['an empty quote', '<excerpt/><quote> </quote>'], ['a quote past the limit', `<excerpt/><quote>${'a'.repeat(PROMPT_BUDGETS.readAloud.quoteCharacters + 1)}</quote>`],
    ['one line of two', `${file}<startLine>3</startLine>`], ['lines out of order', `${file}<startLine>9</startLine><endLine>3</endLine>`],
    ['line 0', `${file}<startLine>0</startLine><endLine>3</endLine>`], ['lines of the excerpt', '<excerpt/><startLine>1</startLine><endLine>2</endLine>'],
    ['the same field twice', '<excerpt/><quote>Down.</quote><quote>Up.</quote>'], ['a path outside the project', '<path group="chapters">../secret.md</path>']
  ])('drops a request that names %s', (_what, inner) => {
    expect(read(`<${WORKSHOP_READ_ALOUD_TAG}>${inner}</${WORKSHOP_READ_ALOUD_TAG}>`).readAloud).toEqual({ rejections: ['malformed'] });
  });

  it('keeps the first of two, and counts each frame once', () => {
    const [first, second] = examples;
    expect(read([first, 'More.', first, second].join('\n')).readAloud).toMatchObject({ request: { kind: 'excerpt' }, rejections: ['misplaced', 'extra-reading'] });
  });
});
