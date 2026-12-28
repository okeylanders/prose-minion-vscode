import {
  MessageType,
  type WorkshopSessionDraftRequestPayload,
  type WorkshopSessionDraftResultPayload,
  type WorkshopSessionTopics,
  type WorkshopTurn
} from '@messages';
import {
  WorkshopSessionDraftHandler,
  workshopSessionDraftFactsOfState,
  type WorkshopSessionDraftHelper,
  type WorkshopSessionDraftRoomFacts
} from '@handlers/domain/workshop/WorkshopSessionDraftHandler';
import { workshopTurnsHoldExchange } from '@utils/workshop/workshopSessionDraftSheet';
import type { HelperRunResult } from '@services/helper/HelperAgentService';
import type { SessionDraft } from '@services/helper/tasks/SessionDraftTask';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import { workshopSessionExcerptName, workshopSessionName } from '@shared/utils/workshopSessionName';
import type { WorkshopExcerpt, WorkshopExcerptSource, WorkshopSessionScope } from '@messages';

const writer = (id: string, content: string): WorkshopTurn => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp: 1, excerptVersion: 1
} as WorkshopTurn);
const jill = (id: string, content: string): WorkshopTurn => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp: 2, excerptVersion: 1
} as WorkshopTurn);

const EXCHANGE = [
  writer('turn-1', 'Should the White Rabbit’s watch run backward from the start?'),
  jill('turn-2', 'Only after the fall, so the first backward tick is a jolt.')
];
const RUN: WorkshopTurn = {
  ...writer('run', 'Run **Dialogue & Beats** on the pinned excerpt.'),
  kind: 'tool_run', artifact: 'tool_request', toolId: 'dialogue', toolLabel: 'Dialogue & Beats'
};
const REPORT: WorkshopTurn = {
  ...RUN, id: 'report', role: 'assistant', participant: 'tool', artifact: 'tool_report',
  reportTurnId: 'report', content: 'RAW REPORT'
};
const SYNTHESIS: WorkshopTurn = {
  ...jill('reply', 'Leave a beat before the watch ticks.'), kind: 'tool_run', artifact: 'persona_synthesis', reportTurnId: 'report'
};
const PRIVATE: WorkshopTurn[] = [
  { ...RUN, id: 'aside', kind: 'message', artifact: 'direct_tool_message', content: 'PRIVATE QUESTION' },
  { ...REPORT, id: 'answer', kind: 'message', artifact: 'direct_tool_response', content: 'PRIVATE ANSWER' }
];
const CAPABILITY: WorkshopTurn = {
  ...REPORT, id: 'analysis', content: 'CAPABILITY EVIDENCE', capability: { operation: 'analysis.run', status: 'success' } as never
};
// 23:50 on Nov 4 in Los Angeles: already Nov 5 in UTC.
const START = { startedAt: Date.parse('2026-11-05T07:50:00Z'), timezone: 'America/Los_Angeles' };
const DRAFT = { nameSummary: 'The Rabbit’s watch runs backward', topics: 'When the watch starts running backward, and why.' } satisfies SessionDraft;

interface SetupOptions {
  readonly enabled?: unknown;
  readonly turns?: readonly WorkshopTurn[];
  readonly named?: string;
  readonly result?: HelperRunResult<SessionDraft> | Error;
  readonly saved?: WorkshopPersistedSessionV2;
  readonly facts?: () => WorkshopSessionDraftRoomFacts;
}

function setup(options: SetupOptions = {}) {
  const revision = { value: 3 };
  const facts = options.facts ?? ((): WorkshopSessionDraftRoomFacts => ({
    turns: options.turns ?? EXCHANGE,
    todos: [],
    scope: 'excerpt',
    excerptSource: { kind: 'file', relativePath: 'chapters/alice-ch3.md' },
    start: START
  }));
  const run = jest.fn<ReturnType<WorkshopSessionDraftHelper['run']>, Parameters<WorkshopSessionDraftHelper['run']>>(async () => {
    const result = options.result ?? { kind: 'drafted', value: DRAFT };
    if (result instanceof Error) {
      throw result;
    }
    return result;
  });
  const settings = { get: jest.fn(() => options.enabled), levelOf: jest.fn(() => 'default' as const) };
  const sessions = {
    acceptMachineTopics: jest.fn((_topics: WorkshopSessionTopics) => 'landed' as const),
    offerSavedTopics: jest.fn(),
    readNamedForDraft: jest.fn(async () => options.saved)
  };
  const posted: WorkshopSessionDraftResultPayload[] = [];
  const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const handler = new WorkshopSessionDraftHandler(
    { helper: { run }, settings, now: () => new Date('2026-11-05T08:00:00.000Z') },
    { readRoomRevision: () => revision.value, facts, namedSessionId: () => options.named },
    sessions,
    async (message) => { posted.push((message as { payload: WorkshopSessionDraftResultPayload }).payload); },
    log
  );
  const ask = (payload: Partial<WorkshopSessionDraftRequestPayload>) => handler.handleRequest({
    type: MessageType.WORKSHOP_SESSION_DRAFT_REQUEST,
    source: 'webview.workshop.session-draft',
    timestamp: 1,
    payload: { requestId: 'draft-1', trigger: 'open', roomRevision: 3, ...payload } as WorkshopSessionDraftRequestPayload
  });
  const logged = () => log.appendLine.mock.calls.map(([line]) => String(line)).join('\n');
  return { run, settings, sessions, posted, log, handler, ask, revision, logged };
}

describe('WorkshopSessionDraftHandler (ADR 2026-12-04 D7; ADR 2026-11-05 amendment D7)', () => {
  it('drafts on opening, builds the name by code, and lands the topics by the machine rule', async () => {
    const { ask, run, sessions, posted } = setup();
    await ask({});
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toBe('session-draft');
    expect(posted).toEqual([{
      requestId: 'draft-1',
      outcome: 'drafted',
      name: 'alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026',
      topics: { text: DRAFT.topics, by: 'helper', turnCount: 2, writtenAt: '2026-11-05T08:00:00.000Z' }
    }]);
    expect(sessions.acceptMachineTopics).toHaveBeenCalledWith(posted[0].topics);
  });

  it('sends the projected messages and the changes lines, never the room\'s ids or the excerpt', async () => {
    const { ask, run } = setup();
    await ask({});
    const input = run.mock.calls[0][1];
    expect(input.messages).toEqual([
      { from: 'writer', text: EXCHANGE[0].content },
      { from: 'persona', persona: 'Jill', text: EXCHANGE[1].content }
    ]);
    expect(input.changes).toEqual([]);
    expect(JSON.stringify(input)).not.toMatch(/turn-1|alice-ch3|chapters/);
  });

  it('makes no call on opening while helper drafts are off, and a press still drafts (design Q6)', async () => {
    const { ask, run, posted } = setup({ enabled: false });
    await ask({});
    expect(run).not.toHaveBeenCalled();
    expect(posted).toEqual([{ requestId: 'draft-1', outcome: 'off' }]);
    await ask({ requestId: 'draft-2', trigger: 'press' });
    expect(run).toHaveBeenCalledTimes(1);
    expect(posted[1]).toEqual(expect.objectContaining({ requestId: 'draft-2', outcome: 'drafted' }));
  });

  it('keeps the writer\'s opt-out while the rename\'s copy is unfinished: the old key\'s false makes no call on opening', async () => {
    const { ask, run, posted, settings } = setup();
    settings.get.mockImplementation(((_section: string, key: string) => (key === 'workshop.memory.helperDrafts' ? false : undefined)) as never);
    settings.levelOf.mockImplementation(((_section: string, key: string) => (key === 'workshop.memory.helperDrafts' ? 'user' : 'default')) as never);
    await ask({});
    expect(run).not.toHaveBeenCalled();
    expect(posted).toEqual([{ requestId: 'draft-1', outcome: 'off' }]);
  });

  it('drafts nothing on opening a named room (N4), but a press drafts it', async () => {
    const { ask, run, posted } = setup({ named: 'saved-alice' });
    await ask({});
    expect(run).not.toHaveBeenCalled();
    expect(posted).toEqual([{ requestId: 'draft-1', outcome: 'named' }]);
    await ask({ requestId: 'draft-2', trigger: 'press' });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each<[string, WorkshopTurn[], string]>([
    ['ordinary conversation', EXCHANGE, 'ready'],
    ['Tools and a synthesis', [RUN, SYNTHESIS], 'ready'],
    ['Tools and a report', [RUN, REPORT], 'ready'],
    ['Tools, report, synthesis and private asides', [RUN, REPORT, SYNTHESIS, ...PRIVATE], 'ready'],
    ['guest', [EXCHANGE[0], { ...EXCHANGE[1], participant: 'guest' }], 'ready'],
    ['empty', [], 'empty'],
    ['private conversation', PRIVATE, 'private-only'],
    ['private question and public reply', [...PRIVATE, SYNTHESIS], 'needs-writer'],
    ['writer alone', [EXCHANGE[0]], 'needs-reply'],
    ['blank writer', [writer('blank', '  '), SYNTHESIS], 'needs-writer'],
    ['no public reply', [RUN, ...PRIVATE], 'runs-only'],
    ['blank report', [RUN, { ...REPORT, content: '  ' }], 'runs-only'],
    ['capability report', [RUN, CAPABILITY], 'runs-only'],
    ['reaction only', [RUN, { ...SYNTHESIS, reactionOnly: 'heart' }], 'runs-only'],
    ['no message', [RUN, { ...SYNTHESIS, noMessage: true }], 'runs-only'],
    ['divider', [RUN, { ...SYNTHESIS, kind: 'divider' }], 'runs-only'],
    ['event', [{ ...RUN, artifact: 'session_start', participant: 'session' }, SYNTHESIS], 'needs-writer'],
    ['button press', [{ ...EXCHANGE[0], editOfferRequest: {} as never }, SYNTHESIS], 'needs-writer']
  ])('agrees with the webview on %s', async (_label, turns, status) => {
    expect(workshopTurnsHoldExchange(turns)).toBe(status === 'ready');
    const { ask, run, posted } = setup({ turns });
    await ask({ trigger: 'press' });
    expect(run).toHaveBeenCalledTimes(status === 'ready' ? 1 : 0);
    if (status === 'ready') {
      expect(posted[0]).toMatchObject({ outcome: 'drafted', name: expect.any(String), topics: { text: DRAFT.topics } });
    } else {
      expect(posted).toEqual([{ requestId: 'draft-1', outcome: 'nothing-to-draft', reason: status }]);
    }
  });

  it('drafts on opening a Tools room from the run label and Jill’s synthesis, even after private asides', async () => {
    const { ask, run } = setup({ turns: [RUN, REPORT, SYNTHESIS, ...PRIVATE, CAPABILITY] });
    await ask({});
    expect(run).toHaveBeenCalledTimes(1);
    const input = run.mock.calls[0][1];
    expect(input.messages).toEqual([
      { from: 'writer', text: expect.stringContaining('Dialogue & Beats') },
      { from: 'persona', persona: 'Jill', text: SYNTHESIS.content }
    ]);
    expect(JSON.stringify(input)).not.toMatch(/PRIVATE|RAW REPORT|CAPABILITY/);
  });

  it.each([[], EXCHANGE])('uses a report label for a run without a synthesis (case %#)', async (...earlier) => {
    const { ask, run } = setup({ turns: [...earlier, RUN, REPORT] });
    await ask({});
    expect(run).toHaveBeenCalledTimes(1);
    const input = run.mock.calls[0][1];
    expect(input.messages.at(-1)).toEqual({ from: 'tool', text: expect.stringContaining('Dialogue & Beats') });
    expect(JSON.stringify(input)).not.toContain(REPORT.content);
  });

  it('explains a private-only saved room without asking the helper', async () => {
    const saved = {
      workshop: { turns: PRIVATE, todos: [], scope: 'open' },
      temporal: { startedAt: '2026-10-29T15:00:00.000Z', timezone: 'UTC' }
    } as unknown as WorkshopPersistedSessionV2;
    const { ask, run, posted } = setup({ saved });
    await ask({ trigger: 'press', sessionId: 'saved-tea', roomRevision: undefined });
    expect(run).not.toHaveBeenCalled();
    expect(posted[0]).toMatchObject({ outcome: 'nothing-to-draft', reason: 'private-only' });
  });

  it('refuses a request for a room already replaced, and an answer that lands after the room moved', async () => {
    const stale = setup();
    await stale.ask({ roomRevision: 2 });
    expect(stale.run).not.toHaveBeenCalled();
    expect(stale.posted).toEqual([{ requestId: 'draft-1', outcome: 'refused' }]);

    const moved = setup();
    moved.run.mockImplementation(async () => {
      moved.revision.value = 4;
      return { kind: 'drafted', value: DRAFT };
    });
    await moved.ask({});
    expect(moved.posted).toEqual([{ requestId: 'draft-1', outcome: 'refused' }]);
    expect(moved.sessions.acceptMachineTopics).not.toHaveBeenCalled();
  });

  it('answers nothing and lands nothing once the sheet cancels (design Q4)', async () => {
    const { ask, run, handler, posted, sessions } = setup();
    let release!: (value: HelperRunResult<SessionDraft>) => void;
    let signal: AbortSignal | undefined;
    run.mockImplementation((_task, _input, options) => {
      signal = options?.signal;
      return new Promise((resolve) => { release = resolve; });
    });
    const pending = ask({});
    await Promise.resolve();
    await handler.handleCancel({ type: MessageType.WORKSHOP_SESSION_DRAFT_CANCEL, source: 'webview.workshop.session-draft', timestamp: 1, payload: { requestId: 'draft-1' } });
    expect(signal?.aborted).toBe(true);
    release({ kind: 'drafted', value: DRAFT });
    await pending;
    expect(posted).toEqual([]);
    expect(sessions.acceptMachineTopics).not.toHaveBeenCalled();
  });

  it('serves a second opening of the same room from the last draft, with no call', async () => {
    const { ask, run, posted } = setup();
    await ask({});
    await ask({ requestId: 'draft-2' });
    expect(run).toHaveBeenCalledTimes(1);
    expect(posted[1]).toEqual({ ...posted[0], requestId: 'draft-2' });
  });

  it('fails quietly: no key, a fault or an error answer `failed`, and land nothing', async () => {
    for (const result of [{ kind: 'unconfigured' } as const, { kind: 'rejected', fault: 'over-bound' } as const, new Error('boom')]) {
      const { ask, posted, sessions } = setup({ result });
      await ask({});
      expect(posted).toEqual([{ requestId: 'draft-1', outcome: 'failed' }]);
      expect(sessions.acceptMachineTopics).not.toHaveBeenCalled();
    }
  });

  it('keeps the topics and answers no name when the draft\'s name could not be used', async () => {
    const { ask, posted, sessions, logged } = setup({ result: { kind: 'drafted', value: { nameFault: 'over-bound', topics: DRAFT.topics } } });
    await ask({});
    expect(posted).toEqual([{ requestId: 'draft-1', outcome: 'drafted', topics: expect.objectContaining({ text: DRAFT.topics, by: 'helper' }) }]);
    expect(posted[0]).not.toHaveProperty('name');
    expect(sessions.acceptMachineTopics).toHaveBeenCalledWith(posted[0].topics);
    expect(logged()).toContain('name left out: over-bound');
  });

  const nameless = { kind: 'drafted', value: { nameFault: 'over-bound', topics: 'What the Queen counted.' } } as const;

  it('asks again on the next opening when the last draft had no name', async () => {
    const { ask, posted, run } = setup();
    run.mockResolvedValueOnce(nameless);
    await ask({});
    await ask({ requestId: 'draft-2' });
    expect(run).toHaveBeenCalledTimes(2);
    expect(posted[0]).not.toHaveProperty('name');
    expect(posted[1]).toMatchObject({ requestId: 'draft-2', outcome: 'drafted', name: expect.stringContaining(DRAFT.nameSummary) });
  });

  it('drops an earlier named draft when Draft again brings none, so its older topics never return', async () => {
    const { ask, posted, run } = setup();
    await ask({});
    run.mockResolvedValueOnce(nameless);
    await ask({ requestId: 'draft-2', trigger: 'press' });
    await ask({ requestId: 'draft-3' });
    expect(run).toHaveBeenCalledTimes(3);
    expect(posted[2]).toMatchObject({ requestId: 'draft-3', outcome: 'drafted', name: posted[0].name });
    // That one came with a name, so it serves the room as it stands.
    await ask({ requestId: 'draft-4' });
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('drafts a saved session\'s topics from its file, by id, and only offers them', async () => {
    const saved = {
      workshop: { turns: EXCHANGE, todos: [], scope: 'open' },
      temporal: { startedAt: '2026-10-29T15:00:00.000Z', timezone: 'UTC' }
    } as unknown as WorkshopPersistedSessionV2;
    const { ask, posted, sessions } = setup({ saved });
    await ask({ trigger: 'press', sessionId: 'saved-tea', roomRevision: undefined });
    expect(sessions.readNamedForDraft).toHaveBeenCalledWith('saved-tea');
    expect(posted[0]).toEqual(expect.objectContaining({ outcome: 'drafted', name: 'The Rabbit’s watch runs backward - Oct 29, 2026' }));
    expect(sessions.offerSavedTopics).toHaveBeenCalledWith('saved-tea', posted[0].topics);
    expect(sessions.acceptMachineTopics).not.toHaveBeenCalled();
  });

  it('refuses an opening for a saved session, and a malformed request', async () => {
    const { ask, run, posted } = setup();
    await ask({ trigger: 'open', sessionId: 'saved-tea' });
    await ask({ requestId: 'draft-2', trigger: 'later' as never });
    expect(run).not.toHaveBeenCalled();
    expect(posted.map((answer) => answer.outcome)).toEqual(['refused', 'refused']);
  });

  it('logs ids, outcomes and counts, never the name, the topics or a turn\'s text', async () => {
    const { ask, logged } = setup();
    await ask({});
    const lines = logged();
    expect(lines).toContain('draft-1 drafted');
    for (const text of [DRAFT.nameSummary, DRAFT.topics, 'White Rabbit', 'alice-ch3']) {
      expect(lines).not.toContain(text);
    }
  });

  describe('the drafted name keeps the default name\'s first part (PR #404 review P2)', () => {
    const excerptOf = (source: WorkshopExcerptSource): WorkshopExcerpt => ({ text: 'Alice was beginning to get very tired.', version: 1, source, pinnedAt: 1 });
    const SOURCES: readonly [string, WorkshopSessionScope, WorkshopExcerptSource][] = [
      ['a file', 'excerpt', { kind: 'file', sourceUri: 'file:///w/chapters/alice-ch3.md', relativePath: 'chapters/alice-ch3.md' } as WorkshopExcerptSource],
      ['a verified editor selection', 'excerpt', { kind: 'editor-selection', sourceUri: 'file:///w/chapters/alice-ch3.md', relativePath: 'chapters/alice-ch3.md', startLine: 4, endLine: 9 }],
      ['a pasted excerpt', 'excerpt', { kind: 'manual' }],
      ['an open conversation over a file', 'open', { kind: 'editor-selection', sourceUri: 'file:///w/chapters/alice-ch3.md', relativePath: 'chapters/alice-ch3.md' }]
    ];

    it.each(SOURCES)('for %s', async (_label, scope, source) => {
      const facts = workshopSessionDraftFactsOfState({ turns: EXCHANGE, todos: [], scope, excerpt: excerptOf(source) }, START);
      // The webview's default, from the room's own source.
      const defaultName = workshopSessionName({
        excerptName: workshopSessionExcerptName(scope, source),
        middle: 'Jill',
        startedAt: START.startedAt,
        timeZone: START.timezone
      });
      const { ask, posted } = setup({ facts: () => facts });
      await ask({});
      const drafted = posted[0].name!;
      const prefix = (name: string, middle: string) => name.slice(0, name.indexOf(middle));
      expect(prefix(drafted, DRAFT.nameSummary)).toBe(prefix(defaultName, 'Jill'));
      expect(JSON.stringify(facts)).not.toContain('file:///');
    });
  });
});
