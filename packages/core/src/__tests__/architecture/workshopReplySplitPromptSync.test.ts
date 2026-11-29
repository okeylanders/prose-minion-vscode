import * as fs from 'fs';
import * as path from 'path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  getWorkshopPersona,
  WORKSHOP_GUEST_BASE_PROMPT_PATH,
  WORKSHOP_HOST_BASE_PROMPT_PATH,
  WORKSHOP_REPLY_SPLIT_PROMPT_PATH,
  workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR } from '@messages';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import { parseWorkshopReplyParts, WORKSHOP_REPLY_SPLIT_MARKER, workshopReplyParts } from '@/utils/workshopReplyParts';

const prompt = fs.readFileSync(path.resolve(__dirname, '../../../resources/system-prompts', WORKSHOP_REPLY_SPLIT_PROMPT_PATH), 'utf8');

describe('split-reply prompt', () => {
  it('teaches the reserved marker, bounds and distinct expression-level guidance', () => {
    const { maxParts, minPartCharacters } = PROMPT_BUDGETS.workshopReplySplit;
    const prose = prompt.replace(/\s+/g, ' ');
    expect(prose).toContain(`Put \`${WORKSHOP_REPLY_SPLIT_MARKER}\` on a line by itself, outside code fences`);
    expect(prose).toContain(`at most ${maxParts} parts per reply, with at least ${minPartCharacters} characters`);
    expect(prose).toContain('**Subtle:** split sparingly');
    expect(prose).toContain('**Full:** split when a separate message');
    expect(prose).toContain('**Amplified:** split more readily');
    expect(neutralizeReservedPersonaPromptDelimiters(WORKSHOP_REPLY_SPLIT_MARKER)).not.toBe(WORKSHOP_REPLY_SPLIT_MARKER);
  });

  it('uses the actual grammar in its worked example', () => {
    const example = prompt.match(/```text\n([\s\S]*?)\n```/)?.[1];
    expect(example).toBeDefined();
    const split = parseWorkshopReplyParts(example!);
    const parts = workshopReplyParts(split.content, split.replyPartStarts);
    expect(parts).toHaveLength(2);
    expect(split.content).not.toContain(WORKSHOP_REPLY_SPLIT_MARKER);
  });

  it.each([WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH])(
    'teaches %s to split regardless of the persona-reactions setting', (base) => {
      const persona = getWorkshopPersona('jill')!;
      for (const personaReactions of [true, false]) {
        const paths = workshopPersonaSystemPromptPaths(base, persona, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR, { personaReactions });
        expect(paths.filter(promptPath => promptPath === WORKSHOP_REPLY_SPLIT_PROMPT_PATH)).toHaveLength(1);
      }
    }
  );

  it('omits the prompt for a tool conversation', () => {
    const persona = getWorkshopPersona('jill')!;
    expect(workshopPersonaSystemPromptPaths('workshop-tools/prose.md', persona, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR))
      .not.toContain(WORKSHOP_REPLY_SPLIT_PROMPT_PATH);
  });
});
