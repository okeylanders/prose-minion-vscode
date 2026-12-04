/**
 * The `session-draft` task (ADR 2026-11-05 amendment D7): exact fields, the
 * name's middle held to 1–10 words with no date, the topics to the summary's
 * own bound, every fault a drop by kind, and the prompt's worked example
 * byte for byte the builder's request, its reply decoding through the
 * production codec. Alice fixtures.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { buildHelperUserMessage } from '@services/helper/HelperAgentService';
import { readHelperReply } from '@services/helper/HelperReply';
import { HELPER_TASK_POLICIES } from '@services/helper/HelperTaskPolicies';
import {
  SESSION_DRAFT_POLICY,
  buildSessionDraftInput,
  decodeSessionDraft,
  sessionDraftHoldsDate
} from '@services/helper/tasks/SessionDraftTask';

const DRAFT = { nameSummary: 'The Rabbit’s watch runs backward', topics: 'Whether the White Rabbit’s watch runs backward, and how much Alice notices.' };
const PROMPT = fs.readFileSync(path.join(__dirname, '../../../../../../resources/system-prompts/helper/10-session-draft.md'), 'utf8');
const BUDGET = PROMPT_BUDGETS.helper['session-draft'];

describe('session-draft codec', () => {
  it('is a registered task with its own prompt section', () => {
    expect(HELPER_TASK_POLICIES['session-draft']).toBe(SESSION_DRAFT_POLICY);
    expect(SESSION_DRAFT_POLICY.promptSection).toBe('helper/10-session-draft.md');
  });

  it('reads exactly its two fields, trimmed', () => {
    expect(decodeSessionDraft({ nameSummary: ` ${DRAFT.nameSummary} `, topics: DRAFT.topics })).toEqual({ ok: true, value: DRAFT });
    expect(decodeSessionDraft({ nameSummary: DRAFT.nameSummary })).toEqual({ ok: false, fault: 'missing-field' });
    expect(decodeSessionDraft({ ...DRAFT, title: 'Alice' })).toEqual({ ok: false, fault: 'unknown-field' });
  });

  it('holds the name to 1–10 words and its bound, one line, never clipping', () => {
    expect(decodeSessionDraft({ ...DRAFT, nameSummary: 'one two three four five six seven eight nine ten' })).toMatchObject({ ok: true });
    expect(decodeSessionDraft({ ...DRAFT, nameSummary: 'one two three four five six seven eight nine ten eleven' })).toEqual({ ok: false, fault: 'word-count' });
    expect(decodeSessionDraft({ ...DRAFT, nameSummary: 'A'.repeat(BUDGET.nameSummaryCharacters + 1) })).toEqual({ ok: false, fault: 'over-bound' });
    expect(decodeSessionDraft({ ...DRAFT, nameSummary: 'The watch\nruns backward' })).toEqual({ ok: false, fault: 'multi-line' });
    expect(decodeSessionDraft({ ...DRAFT, nameSummary: '   ' })).toEqual({ ok: false, fault: 'empty-field' });
  });

  it.each(['Tea party ending Nov 4', 'Croquet notes 2026', '4 November croquet notes', 'Sept. 30 rewrite'])('drops a name holding a date: %s', (nameSummary) => {
    expect(decodeSessionDraft({ ...DRAFT, nameSummary })).toEqual({ ok: false, fault: 'holds-a-date' });
  });

  it('keeps names with numbers that are not dates', () => {
    expect(sessionDraftHoldsDate('Chapter 6.7 cliché pass')).toBe(false);
    expect(sessionDraftHoldsDate('May she leave the tea party')).toBe(false);
    expect(sessionDraftHoldsDate('Three doors and a key')).toBe(false);
  });

  it('holds the topics to the summary’s own 600, one line', () => {
    expect(decodeSessionDraft({ ...DRAFT, topics: 'A'.repeat(600) })).toMatchObject({ ok: true });
    expect(decodeSessionDraft({ ...DRAFT, topics: 'A'.repeat(601) })).toEqual({ ok: false, fault: 'over-bound' });
    expect(decodeSessionDraft({ ...DRAFT, topics: 'Alice falls.\nShe lands.' })).toEqual({ ok: false, fault: 'multi-line' });
  });

  it('cuts each message to its bound and names a persona only on a persona’s message', () => {
    const input = buildSessionDraftInput({
      messages: [{ from: 'writer', text: 'x'.repeat(BUDGET.turnCharacters + 50) }, { from: 'persona', persona: 'Jill', text: 'Only after the fall.' }],
      changes: []
    }) as { messages: Array<{ text: string; persona?: string }> };
    expect(input.messages[0].text).toHaveLength(BUDGET.turnCharacters);
    expect(input.messages[0]).not.toHaveProperty('persona');
    expect(input.messages[1].persona).toBe('Jill');
  });
});

describe('the prompt’s worked example', () => {
  const blocks = [...PROMPT.matchAll(/```(?:text|json)\n([\s\S]*?)\n```/g)].map((match) => match[1]);

  it('is byte for byte the request the builder writes, and its reply decodes through the production reader', () => {
    expect(blocks).toHaveLength(2);
    const request = JSON.parse(blocks[0].split('\n\n').slice(1).join('\n\n'));
    const { task, ...data } = request;
    expect(task).toBe('session-draft');
    expect(blocks[0]).toBe(buildHelperUserMessage('session-draft', buildSessionDraftInput(data)));
    const read = readHelperReply(SESSION_DRAFT_POLICY, blocks[1], 'stop');
    expect(read).toMatchObject({ ok: true, value: { nameSummary: expect.any(String), topics: expect.any(String) } });
  });

  it('states the decoder’s numbers', () => {
    expect(PROMPT).toContain(`at most ${BUDGET.nameSummaryCharacters} characters`);
    expect(PROMPT).toContain(`at most ${PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters} characters`);
    expect(PROMPT).toContain('1 to 10 words');
  });
});
