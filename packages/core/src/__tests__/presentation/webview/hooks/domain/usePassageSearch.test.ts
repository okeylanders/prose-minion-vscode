/**
 * @jest-environment jsdom
 */

/**
 * usePassageSearch (ADR 2026-11-20 D15): the tripartite contract, the
 * two-step press by request id, only the pending answer taken, a plan
 * dropped on any edit, and a persisted shape that holds preferences only.
 * The scope is the shared scope box's one choice: each choice's payload is
 * pinned here, and its host fills are this hook's own.
 */

import { act, renderHook } from '@testing-library/react';
import { MessageType, PassageSearchPlanPayload, PassageSearchResultPayload } from '@messages';
import {
  PassageSearchActions,
  PassageSearchPersistence,
  PassageSearchState,
  usePassageSearch
} from '@hooks/domain/usePassageSearch';
import { PASSAGE_SEARCH_DEFAULT_SCOPE, passageSearchScopeFrom } from '@utils/passageSearchScope';
import { noteScopeSourceRequest, resetScopeSourceRequests, settleScopeSourceRequest } from '@utils/scopeSourceRequests';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { ESTIMATE, RESULT } from '@/__tests__/shared/utils/passageSearchViewFixtures';

jest.mock('@hooks/useVSCodeApi');
jest.mock('@hooks/usePersistence');

import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { usePersistedState } from '@hooks/usePersistence';

const QUESTION = 'Find every time the White Rabbit checks his watch.';

describe('usePassageSearch', () => {
  let vscode: ReturnType<typeof createMockVSCode>;

  const sent = (type: MessageType): Array<Record<string, any>> =>
    vscode.postMessage.mock.calls.map(([message]) => message).filter((message) => message.type === type).map((message) => message.payload);
  const envelope = <T>(type: MessageType, payload: T) => ({ type, source: 'extension.search.passage', payload, timestamp: 1 }) as never;
  const planAnswer = (payload: PassageSearchPlanPayload) => envelope(MessageType.PASSAGE_SEARCH_PLAN, payload);
  const resultAnswer = (payload: PassageSearchResultPayload) => envelope(MessageType.PASSAGE_SEARCH_RESULT, payload);

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    (usePersistedState as jest.Mock).mockReturnValue(undefined);
    resetScopeSourceRequests();
  });

  const mounted = () => {
    const hook = renderHook(() => usePassageSearch());
    act(() => hook.result.current.setQuestion(QUESTION));
    return hook;
  };

  /** Ask for an estimate and answer it; returns the plan request's id. */
  const estimated = (hook: ReturnType<typeof mounted>, planId = 'plan-1'): string => {
    act(() => hook.result.current.requestEstimate());
    const requestId = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST).slice(-1)[0].requestId as string;
    act(() => hook.result.current.handlePlan(planAnswer({ requestId, status: 'planned', planId, estimate: ESTIMATE })));
    return requestId;
  };

  /** Estimate, press Run, and return the run's request id. */
  const running = (hook: ReturnType<typeof mounted>): string => {
    estimated(hook);
    act(() => hook.result.current.runSearch());
    return sent(MessageType.PASSAGE_SEARCH_RUN).slice(-1)[0].requestId as string;
  };

  it('honours the tripartite interface', () => {
    const { result } = renderHook(() => usePassageSearch());
    const state: PassageSearchState = result.current;
    const actions: PassageSearchActions = result.current;
    const persistence: PassageSearchPersistence = result.current.persistedState;
    expect(state.plan).toEqual({ status: 'none' });
    expect(state.run).toEqual({ status: 'idle' });
    expect(state.organizeOffer).toEqual({ status: 'none' });
    expect(state.organize).toBe(true);
    expect(state.scope).toEqual(PASSAGE_SEARCH_DEFAULT_SCOPE);
    expect(state.scopes).toEqual({ activeFile: true, selection: false, groups: [], pattern: '' });
    expect(typeof actions.requestEstimate).toBe('function');
    expect(Object.keys(persistence).sort()).toEqual(['passageSearchOrganize', 'passageSearchScope']);
  });

  describe('persistence', () => {
    it('holds the scope choice and the organize toggle, and nothing of the question, plan or result', () => {
      const hook = mounted();
      act(() => {
        hook.result.current.setScopeMode('manuscript');
        hook.result.current.setScopePathText('drafts/*.md');
        hook.result.current.setOrganize(false);
      });
      const runId = running(hook);
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: runId, status: 'finished', result: RESULT })));

      expect(hook.result.current.result).toBe(RESULT);
      expect(hook.result.current.persistedState).toEqual({
        passageSearchScope: { mode: 'manuscript', pathText: 'drafts/*.md', typed: true },
        passageSearchOrganize: false
      });
      const persisted = JSON.stringify(hook.result.current.persistedState);
      expect(persisted).not.toContain('Rabbit');
      expect(persisted).not.toContain('waistcoat');
      expect(persisted).not.toContain('plan-1');
    });

    it('restores the choice, and reads anything else as the default', () => {
      (usePersistedState as jest.Mock).mockReturnValue({
        passageSearchScope: { mode: 'chapters', pathText: 'drafts/part-2/*.md', typed: true },
        passageSearchOrganize: false
      });
      const { result } = renderHook(() => usePassageSearch());
      expect(result.current.scope).toEqual({ mode: 'chapters', pathText: 'drafts/part-2/*.md', typed: true });
      expect(result.current.organize).toBe(false);
      expect(passageSearchScopeFrom(null)).toEqual(PASSAGE_SEARCH_DEFAULT_SCOPE);
      expect(passageSearchScopeFrom({ mode: 'tea-party', pathText: 'x', typed: true })).toEqual(PASSAGE_SEARCH_DEFAULT_SCOPE);
      expect(passageSearchScopeFrom({ mode: 'manuscript', pathText: 12, typed: 'yes' })).toEqual({ mode: 'manuscript', pathText: '', typed: false });
      // The shape from before the scope box (several scopes at once) names no mode.
      expect(passageSearchScopeFrom({ activeFile: false, selection: true, groups: ['manuscript'], pattern: '' })).toEqual(PASSAGE_SEARCH_DEFAULT_SCOPE);
    });
  });

  describe('the scope box\'s one choice, as the route is sent it', () => {
    const fill = (type: MessageType, payload: unknown) => ({ type, source: 'extension.sources', payload, timestamp: 1 }) as never;
    const planned = (hook: ReturnType<typeof mounted>) => {
      act(() => hook.result.current.requestEstimate());
      return sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST).slice(-1)[0].scopes;
    };
    /** Choose a mode as `ScopeBox` does: the mode, then the ticket of the fill request it posted. */
    const choose = (hook: ReturnType<typeof mounted>, mode: 'activeFile' | 'manuscript' | 'chapters'): number => {
      const ticket = noteScopeSourceRequest(mode, 'webview.search.passage');
      act(() => {
        hook.result.current.setScopeMode(mode);
        hook.result.current.expectScopeSource(ticket);
      });
      return ticket;
    };

    it('Active File, as the host filled it: the active file', () => {
      const hook = mounted();
      const ticket = choose(hook, 'activeFile');
      act(() => hook.result.current.takeScopeSource(fill(MessageType.ACTIVE_FILE, { relativePath: 'chapters/down-the-rabbit-hole.md' }), ticket));
      expect(hook.result.current.scope).toEqual({ mode: 'activeFile', pathText: 'chapters/down-the-rabbit-hole.md', typed: false });
      expect(planned(hook)).toEqual({ activeFile: true, selection: false, groups: [], pattern: '' });
    });

    it('Manuscripts, as the host filled it: the manuscript group', () => {
      const hook = mounted();
      const ticket = choose(hook, 'manuscript');
      act(() => hook.result.current.takeScopeSource(fill(MessageType.MANUSCRIPT_GLOBS, { globs: 'manuscript/**/*.md' }), ticket));
      expect(hook.result.current.scope.pathText).toBe('manuscript/**/*.md');
      expect(planned(hook)).toEqual({ activeFile: false, selection: false, groups: ['manuscript'], pattern: '' });
    });

    it('Chapters, as the host filled it: the chapters group', () => {
      const hook = mounted();
      const ticket = choose(hook, 'chapters');
      act(() => hook.result.current.takeScopeSource(fill(MessageType.CHAPTER_GLOBS, { globs: 'drafts/**/*.md, outlines/*.md' }), ticket));
      expect(planned(hook)).toEqual({ activeFile: false, selection: false, groups: ['chapters'], pattern: '' });
    });

    it('Selection: the selection, whatever the field says', () => {
      const hook = mounted();
      act(() => hook.result.current.setScopeMode('selection'));
      expect(hook.result.current.scope).toEqual({ mode: 'selection', pathText: '[selected text]', typed: false });
      act(() => hook.result.current.setScopePathText('drafts/*.md'));
      expect(hook.result.current.scope.pathText).toBe('[selected text]');
      expect(planned(hook)).toEqual({ activeFile: false, selection: true, groups: [], pattern: '' });
    });

    it.each(['activeFile', 'manuscript', 'chapters'] as const)('%s with a path the writer typed: the field, as a pattern', (mode) => {
      const hook = mounted();
      act(() => hook.result.current.setScopeMode(mode));
      act(() => hook.result.current.setScopePathText('characters/*.md, themes/time.md'));
      expect(planned(hook)).toEqual({ activeFile: false, selection: false, groups: [], pattern: 'characters/*.md, themes/time.md' });
    });

    it.each([
      ['activeFile', { activeFile: true, selection: false, groups: [], pattern: '' }],
      ['manuscript', { activeFile: false, selection: false, groups: ['manuscript'], pattern: '' }],
      ['chapters', { activeFile: false, selection: false, groups: ['chapters'], pattern: '' }]
    ] as const)('%s with the field emptied falls back to the mode\'s own scope', (mode, choices) => {
      const hook = mounted();
      act(() => hook.result.current.setScopeMode(mode));
      act(() => hook.result.current.setScopePathText('drafts/*.md'));
      act(() => hook.result.current.setScopePathText('  '));
      expect(planned(hook)).toEqual(choices);
    });

    it('applies only the answer whose ticket it still waits for, once', () => {
      const hook = mounted();
      const message = fill(MessageType.ACTIVE_FILE, { relativePath: 'chapters/pool-of-tears.md' });
      const first = choose(hook, 'activeFile');
      const second = choose(hook, 'activeFile');
      // The first press's answer: a newer request stands, so it changes nothing.
      act(() => hook.result.current.takeScopeSource(fill(MessageType.ACTIVE_FILE, { relativePath: 'chapters/earlier.md' }), first));
      expect(hook.result.current.scope.pathText).toBe('');
      act(() => hook.result.current.takeScopeSource(message, second));
      expect(hook.result.current.scope.pathText).toBe('chapters/pool-of-tears.md');
      // Repeated after it was taken: nothing.
      act(() => hook.result.current.takeScopeSource(fill(MessageType.ACTIVE_FILE, { relativePath: 'chapters/later.md' }), second));
      expect(hook.result.current.scope.pathText).toBe('chapters/pool-of-tears.md');
    });

    it('a failed fill ends only its own wait', () => {
      const hook = mounted();
      const earlier = choose(hook, 'activeFile');
      const ticket = choose(hook, 'activeFile');
      // An earlier request's failure leaves the newer one waited for.
      act(() => hook.result.current.abandonScopeSource(earlier));
      act(() => hook.result.current.takeScopeSource(fill(MessageType.ACTIVE_FILE, { relativePath: 'chapters/pool-of-tears.md' }), ticket));
      expect(hook.result.current.scope.pathText).toBe('chapters/pool-of-tears.md');

      const failed = choose(hook, 'activeFile');
      act(() => hook.result.current.abandonScopeSource(failed));
      act(() => hook.result.current.takeScopeSource(fill(MessageType.ACTIVE_FILE, { relativePath: 'chapters/never.md' }), failed));
      expect(hook.result.current.scope.pathText).toBe('');
    });

    it('a fill never replaces what the writer typed, nor fills a mode since left', () => {
      const hook = mounted();
      const typedOver = choose(hook, 'manuscript');
      act(() => hook.result.current.setScopePathText('drafts/*.md'));
      act(() => hook.result.current.takeScopeSource(fill(MessageType.MANUSCRIPT_GLOBS, { globs: 'manuscript/**/*.md' }), typedOver));
      expect(hook.result.current.scope).toEqual({ mode: 'manuscript', pathText: 'drafts/*.md', typed: true });

      const left = choose(hook, 'manuscript');
      act(() => hook.result.current.setScopeMode('selection'));
      act(() => hook.result.current.takeScopeSource(fill(MessageType.MANUSCRIPT_GLOBS, { globs: 'manuscript/**/*.md' }), left));
      expect(hook.result.current.scope).toEqual({ mode: 'selection', pathText: '[selected text]', typed: false });
    });

    it('Estimate asks for the field again under its own ticket, and the fill keeps the estimate', () => {
      const hook = mounted();
      const ticket = choose(hook, 'activeFile');
      act(() => hook.result.current.takeScopeSource(fill(MessageType.ACTIVE_FILE, { relativePath: 'chapters/pool-of-tears.md' }), ticket));
      estimated(hook);
      expect(sent(MessageType.REQUEST_ACTIVE_FILE)).toHaveLength(1);
      // The press noted its own request: the ledger names this hook as its owner.
      const request = settleScopeSourceRequest('activeFile');
      expect(settleScopeSourceRequest('activeFile')).toEqual({ ticket: expect.any(Number), owner: 'webview.search.passage' });
      expect(request?.ticket).toBe(ticket);
      const refresh = ticket + 1;
      act(() => hook.result.current.takeScopeSource(fill(MessageType.ACTIVE_FILE, { relativePath: 'chapters/a-mad-tea-party.md' }), refresh));
      expect(hook.result.current.scope.pathText).toBe('chapters/a-mad-tea-party.md');
      expect(hook.result.current.plan.status).toBe('planned');

      // A typed path is what is searched: nothing is asked of the host for it. Nor for a selection.
      act(() => hook.result.current.setScopePathText('drafts/*.md'));
      act(() => hook.result.current.requestEstimate());
      act(() => hook.result.current.setScopeMode('selection'));
      act(() => hook.result.current.requestEstimate());
      expect(sent(MessageType.REQUEST_ACTIVE_FILE)).toHaveLength(1);
    });
  });

  describe('the estimate', () => {
    it('sends the question, the scope choices and the toggle under a minted id', () => {
      const hook = mounted();
      act(() => hook.result.current.setScopeMode('selection'));
      act(() => hook.result.current.requestEstimate());
      const [request] = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST);
      expect(request).toEqual({
        requestId: expect.stringMatching(/^ps-[a-z0-9]+:1$/),
        question: QUESTION,
        scopes: { activeFile: false, selection: true, groups: [], pattern: '' },
        organize: true
      });
      expect(hook.result.current.plan).toEqual({ status: 'estimating' });
    });

    it('takes only the answer it still waits for', () => {
      const hook = mounted();
      act(() => hook.result.current.requestEstimate());
      act(() => hook.result.current.requestEstimate());
      const [first, second] = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST).map((request) => request.requestId as string);

      act(() => hook.result.current.handlePlan(planAnswer({ requestId: first, status: 'planned', planId: 'plan-old', estimate: ESTIMATE })));
      expect(hook.result.current.plan).toEqual({ status: 'estimating' });
      act(() => hook.result.current.handlePlan(planAnswer({ requestId: 'ps-other:9', status: 'planned', planId: 'plan-x', estimate: ESTIMATE })));
      expect(hook.result.current.plan).toEqual({ status: 'estimating' });

      act(() => hook.result.current.handlePlan(planAnswer({ requestId: second, status: 'planned', planId: 'plan-new', estimate: ESTIMATE })));
      expect(hook.result.current.plan).toEqual({ status: 'planned', planId: 'plan-new', estimate: ESTIMATE });
      // An answer repeated after it was taken changes nothing.
      act(() => hook.result.current.handlePlan(planAnswer({ requestId: second, status: 'refused', reason: 'no-files', message: 'late' })));
      expect(hook.result.current.plan.status).toBe('planned');
    });

    it('shows a refusal in the host\'s words', () => {
      const hook = mounted();
      act(() => hook.result.current.requestEstimate());
      const requestId = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST)[0].requestId as string;
      act(() => hook.result.current.handlePlan(planAnswer({ requestId, status: 'refused', reason: 'no-selection', message: 'No text is selected in the editor.' })));
      expect(hook.result.current.plan).toEqual({ status: 'refused', message: 'No text is selected in the editor.' });
    });

    it.each<[string, (actions: PassageSearchActions) => void]>([
      ['the question', (actions) => actions.setQuestion('Where does the Cheshire Cat grin?')],
      ['the scope', (actions) => actions.setScopeMode('chapters')],
      ['the path or pattern', (actions) => actions.setScopePathText('drafts/*.md')],
      ['the model', (actions) => actions.dropEstimate()],
      ['the organize toggle', (actions) => actions.setOrganize(false)]
    ])('drops the shown plan when %s changes', (_name, change) => {
      const hook = mounted();
      estimated(hook);
      expect(hook.result.current.plan.status).toBe('planned');
      act(() => change(hook.result.current));
      expect(hook.result.current.plan).toEqual({ status: 'none' });
      act(() => hook.result.current.runSearch());
      expect(sent(MessageType.PASSAGE_SEARCH_RUN)).toEqual([]);
    });

    it('stops waiting for an estimate when an edit lands first', () => {
      const hook = mounted();
      act(() => hook.result.current.requestEstimate());
      const requestId = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST)[0].requestId as string;
      act(() => hook.result.current.setQuestion(`${QUESTION} And his gloves?`));
      act(() => hook.result.current.handlePlan(planAnswer({ requestId, status: 'planned', planId: 'plan-1', estimate: ESTIMATE })));
      expect(hook.result.current.plan).toEqual({ status: 'none' });
    });
  });

  describe('the run', () => {
    it('names the held plan, and spends it', () => {
      const hook = mounted();
      const runId = running(hook);
      expect(sent(MessageType.PASSAGE_SEARCH_RUN)).toEqual([{ requestId: runId, planId: 'plan-1' }]);
      expect(hook.result.current.plan).toEqual({ status: 'none' });
      expect(hook.result.current.run).toEqual({ status: 'running', kind: 'search', stopping: false });
      act(() => hook.result.current.runSearch());
      expect(sent(MessageType.PASSAGE_SEARCH_RUN)).toHaveLength(1);
    });

    it('does not run without an estimate', () => {
      const hook = mounted();
      act(() => hook.result.current.runSearch());
      expect(sent(MessageType.PASSAGE_SEARCH_RUN)).toEqual([]);
    });

    it('shows progress and the result for its own request only', () => {
      const hook = mounted();
      const runId = running(hook);
      const progress = (requestId: string, done: number) =>
        envelope(MessageType.PASSAGE_SEARCH_PROGRESS, { requestId, calls: { planned: 23, done }, found: done });

      act(() => hook.result.current.handleProgress(progress('ps-other:4', 9)));
      expect(hook.result.current.run).toEqual({ status: 'running', kind: 'search', stopping: false });
      act(() => hook.result.current.handleProgress(progress(runId, 7)));
      expect(hook.result.current.run).toMatchObject({ progress: { calls: { planned: 23, done: 7 }, found: 7 } });

      act(() => hook.result.current.handleResult(resultAnswer({ requestId: 'ps-other:4', status: 'finished', result: { ...RESULT, resultId: 'stale' } })));
      expect(hook.result.current.result).toBeUndefined();
      expect(hook.result.current.run.status).toBe('running');

      act(() => hook.result.current.handleResult(resultAnswer({ requestId: runId, status: 'finished', result: RESULT })));
      expect(hook.result.current.result).toBe(RESULT);
      expect(hook.result.current.run).toEqual({ status: 'idle' });

      // Late progress and a repeated answer are no longer waited for.
      act(() => hook.result.current.handleProgress(progress(runId, 8)));
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: runId, status: 'refused', reason: 'run-failed', message: 'late' })));
      expect(hook.result.current.run).toEqual({ status: 'idle' });
      expect(hook.result.current.result).toBe(RESULT);
    });

    it('Stop names the run, and the result so far still lands', () => {
      const hook = mounted();
      const runId = running(hook);
      act(() => hook.result.current.stopSearch());
      expect(sent(MessageType.PASSAGE_SEARCH_STOP)).toEqual([{ requestId: runId }]);
      expect(hook.result.current.run).toMatchObject({ status: 'running', stopping: true });
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: runId, status: 'finished', result: RESULT })));
      expect(hook.result.current.result?.ended).toBe('stopped');
      expect(hook.result.current.run).toEqual({ status: 'idle' });
    });

    it('Stop does nothing when no search is running', () => {
      const hook = mounted();
      act(() => hook.result.current.stopSearch());
      expect(sent(MessageType.PASSAGE_SEARCH_STOP)).toEqual([]);
    });

    it('shows a refused Run in the host\'s words and keeps the result on screen', () => {
      const hook = mounted();
      const firstRun = running(hook);
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: firstRun, status: 'finished', result: RESULT })));
      const secondRun = running(hook);
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: secondRun, status: 'refused', reason: 'plan-expired', message: 'That estimate is no longer current.' })));
      expect(hook.result.current.runRefusal).toBe('That estimate is no longer current.');
      expect(hook.result.current.result).toBe(RESULT);
    });

    it('drops the result on screen when the host kept nothing of a failed search', () => {
      const hook = mounted();
      const firstRun = running(hook);
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: firstRun, status: 'finished', result: RESULT })));
      const secondRun = running(hook);
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: secondRun, status: 'refused', reason: 'run-failed', message: 'The search failed.' })));
      expect(hook.result.current.result).toBeUndefined();
    });

    it('asks for no estimate while a search runs', () => {
      const hook = mounted();
      running(hook);
      act(() => hook.result.current.requestEstimate());
      expect(sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST)).toHaveLength(1);
    });
  });

  describe('open an instance', () => {
    const withResult = () => {
      const hook = mounted();
      const runId = running(hook);
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: runId, status: 'finished', result: RESULT })));
      return hook;
    };

    it('sends the result id and the instance number, never a path', () => {
      const hook = withResult();
      act(() => hook.result.current.openInstance(2));
      const [open] = sent(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE);
      expect(open).toEqual({ requestId: expect.any(String), resultId: 'result-1', instance: 2 });
      expect(JSON.stringify(open)).not.toContain('alice');
    });

    it('shows why the newest open was refused, and clears it on the next press', () => {
      const hook = withResult();
      const answer = (requestId: string) =>
        envelope(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE_RESULT, { requestId, status: 'refused', message: 'This instance is in text that has no saved file to open.' });
      act(() => hook.result.current.openInstance(3));
      const first = sent(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE)[0].requestId as string;
      act(() => hook.result.current.openInstance(1));
      act(() => hook.result.current.handleOpenInstanceResult(answer(first)));
      expect(hook.result.current.openRefusal).toBeUndefined();

      const second = sent(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE)[1].requestId as string;
      act(() => hook.result.current.handleOpenInstanceResult(answer(second)));
      expect(hook.result.current.openRefusal).toBe('This instance is in text that has no saved file to open.');
      act(() => hook.result.current.openInstance(1));
      expect(hook.result.current.openRefusal).toBeUndefined();
    });

    it('opens nothing with no result on screen', () => {
      const hook = mounted();
      act(() => hook.result.current.openInstance(1));
      expect(sent(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE)).toEqual([]);
    });
  });

  describe('copy and save the report (PR #294)', () => {
    const withResult = () => {
      const hook = mounted();
      const runId = running(hook);
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: runId, status: 'finished', result: RESULT })));
      return hook;
    };
    const reportAnswer = (payload: Record<string, unknown>) => envelope(MessageType.PASSAGE_SEARCH_REPORT_RESULT, payload);

    it('sends the result id only, never the report', () => {
      const hook = withResult();
      act(() => hook.result.current.copyReport());
      act(() => hook.result.current.saveReport());
      const copy = sent(MessageType.PASSAGE_SEARCH_COPY_REPORT);
      const save = sent(MessageType.PASSAGE_SEARCH_SAVE_REPORT);
      expect(copy).toEqual([{ requestId: expect.any(String), resultId: 'result-1' }]);
      expect(save).toEqual([{ requestId: expect.any(String), resultId: 'result-1' }]);
      expect(sent(MessageType.COPY_RESULT)).toEqual([]);
      expect(sent(MessageType.SAVE_RESULT)).toEqual([]);
    });

    it('takes only the newest request\'s answer', () => {
      const hook = withResult();
      act(() => hook.result.current.copyReport());
      act(() => hook.result.current.saveReport());
      const copyId = sent(MessageType.PASSAGE_SEARCH_COPY_REPORT)[0].requestId as string;
      const saveId = sent(MessageType.PASSAGE_SEARCH_SAVE_REPORT)[0].requestId as string;
      act(() => hook.result.current.handleReportResult(reportAnswer({ requestId: copyId, status: 'copied' })));
      expect(hook.result.current.reportOutcome).toBeUndefined();
      act(() => hook.result.current.handleReportResult(reportAnswer({ requestId: saveId, status: 'saved', filePath: 'prose-minion/reports/passage-search-20261121-090507.md', opened: true })));
      expect(hook.result.current.reportOutcome).toEqual({ status: 'saved', filePath: 'prose-minion/reports/passage-search-20261121-090507.md', opened: true });
    });

    it('shows a refusal, and forgets an outcome when a new result lands', () => {
      const hook = withResult();
      act(() => hook.result.current.copyReport());
      const copyId = sent(MessageType.PASSAGE_SEARCH_COPY_REPORT)[0].requestId as string;
      act(() => hook.result.current.handleReportResult(reportAnswer({ requestId: copyId, status: 'refused', message: 'These results are no longer held. Run the search again.' })));
      expect(hook.result.current.reportOutcome).toEqual({ status: 'refused', message: 'These results are no longer held. Run the search again.' });
      const nextRun = running(hook);
      expect(hook.result.current.reportOutcome).toBeUndefined();
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: nextRun, status: 'finished', result: { ...RESULT, resultId: 'result-2' } })));
      expect(hook.result.current.reportOutcome).toBeUndefined();
    });

    it('asks nothing with no result on screen', () => {
      const hook = mounted();
      act(() => hook.result.current.copyReport());
      act(() => hook.result.current.saveReport());
      expect(vscode.postMessage).not.toHaveBeenCalled();
    });
  });

  describe('organize these results', () => {
    const organizeEstimate = { model: 'test/reader', calls: 1, inputTokens: 900, outputTokens: 1200, usd: 0.03, instances: { read: 3, of: 3 } };
    const stopped = (canOrganize: boolean) => {
      const hook = mounted();
      const runId = running(hook);
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: runId, status: 'finished', result: { ...RESULT, canOrganize } })));
      return hook;
    };
    const organizePlanAnswer = (requestId: string) => envelope(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN, {
      requestId, status: 'planned', resultId: 'result-1', organizePlanId: 'organize-1', estimate: organizeEstimate
    });

    it('is its own two-step press, by result id and request id', () => {
      const hook = stopped(true);
      act(() => hook.result.current.requestOrganizeEstimate());
      const [request] = sent(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN_REQUEST);
      expect(request).toEqual({ requestId: expect.any(String), resultId: 'result-1' });
      expect(hook.result.current.organizeOffer).toEqual({ status: 'estimating' });

      act(() => hook.result.current.handleOrganizePlan(organizePlanAnswer('ps-other:2')));
      expect(hook.result.current.organizeOffer).toEqual({ status: 'estimating' });
      act(() => hook.result.current.handleOrganizePlan(organizePlanAnswer(request.requestId)));
      expect(hook.result.current.organizeOffer).toEqual({ status: 'planned', organizePlanId: 'organize-1', estimate: organizeEstimate });

      act(() => hook.result.current.runOrganize());
      const [run] = sent(MessageType.PASSAGE_SEARCH_ORGANIZE_RUN);
      expect(run).toEqual({ requestId: expect.any(String), resultId: 'result-1', organizePlanId: 'organize-1' });
      expect(hook.result.current.run).toEqual({ status: 'running', kind: 'organize', stopping: false });

      const organized = { ...RESULT, resultId: 'result-2', canOrganize: false };
      act(() => hook.result.current.handleResult(resultAnswer({ requestId: run.requestId, status: 'finished', result: organized })));
      expect(hook.result.current.result).toBe(organized);
      expect(hook.result.current.organizeOffer).toEqual({ status: 'none' });
    });

    it('asks nothing for a result that cannot be organized, and runs nothing unpriced', () => {
      const hook = stopped(false);
      act(() => hook.result.current.requestOrganizeEstimate());
      act(() => hook.result.current.runOrganize());
      expect(sent(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN_REQUEST)).toEqual([]);
      expect(sent(MessageType.PASSAGE_SEARCH_ORGANIZE_RUN)).toEqual([]);
    });

    it('shows a refusal in the host\'s words', () => {
      const hook = stopped(true);
      act(() => hook.result.current.requestOrganizeEstimate());
      const requestId = sent(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN_REQUEST)[0].requestId as string;
      act(() => hook.result.current.handleOrganizePlan(envelope(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN, {
        requestId, status: 'refused', reason: 'unavailable', message: 'Organizing the results is not available yet.'
      })));
      expect(hook.result.current.organizeOffer).toEqual({ status: 'refused', message: 'Organizing the results is not available yet.' });
    });
  });
});
