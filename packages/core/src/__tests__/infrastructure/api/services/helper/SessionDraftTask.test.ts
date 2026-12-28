/**
 * The `session-draft` task (ADR 2026-11-05 amendment D7): exact fields, the
 * name's middle held to one line and its bound and never judged by what it
 * says, a name that can't be used left out with the topics kept, the topics
 * held to the summary's own bound, and the prompt's worked example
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
  decodeSessionDraft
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
    expect(decodeSessionDraft({})).toEqual({ ok: false, fault: 'missing-field' });
    expect(decodeSessionDraft({ ...DRAFT, title: 'Alice' })).toEqual({ ok: false, fault: 'unknown-field' });
  });

  it.each([
    'Tea party ending Nov 4',
    'Croquet notes 2026',
    'Chapter 5 may need a new door',
    'Whether the watch runs backward before or after the fall',
    'one two three four five six seven eight nine ten eleven'
  ])('takes a name whatever it says, a date or more than ten words included: %s', (nameSummary) => {
    expect(decodeSessionDraft({ ...DRAFT, nameSummary })).toEqual({ ok: true, value: { nameSummary, topics: DRAFT.topics } });
  });

  it.each<[string, unknown, string]>([
    ['over its bound', 'A'.repeat(BUDGET.nameSummaryCharacters + 1), 'over-bound'],
    ['on two lines', 'The watch\nruns backward', 'multi-line'],
    ['empty', '   ', 'empty-field'],
    ['not text', 7, 'wrong-type'],
    ['missing', undefined, 'missing-field']
  ])('leaves out a name %s and keeps the topics', (_label, nameSummary, nameFault) => {
    const reply = { topics: DRAFT.topics, ...(nameSummary === undefined ? {} : { nameSummary }) };
    expect(decodeSessionDraft(reply)).toEqual({ ok: true, value: { nameFault, topics: DRAFT.topics } });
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
