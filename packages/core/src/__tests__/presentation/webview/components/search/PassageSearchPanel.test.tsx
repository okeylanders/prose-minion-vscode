/** @jest-environment jsdom */

/**
 * The Passage Search panel (ADR 2026-11-20 D15): Category Search's layout
 * (the shared scope box, the model, then the question), the payload each
 * scope choice sends, the estimate line's variants, Run and Stop, the result's sections and endings,
 * and controls that stay focusable and say why they cannot act.
 */

import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { PassageSearchPanel } from '@components/search/PassageSearchPanel';
import { SearchTab } from '@components/tabs/SearchTab';
import { PassageSearchState, usePassageSearch, UsePassageSearchReturn } from '@hooks/domain/usePassageSearch';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType, PassageSearchEstimateView, PassageSearchResultView } from '@messages';
import { passageSearchAnnouncement, passageSearchEstimateBlocked, passageSearchEstimateOutdated, passageSearchProgressShare, passageSearchRunBlocked } from '@utils/passageSearchPanel';
import { resetScopeSourceRequests, scopeSourceKindOfReply, settleScopeSourceRequest } from '@utils/scopeSourceRequests';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { ESTIMATE, RESULT } from '@/__tests__/shared/utils/passageSearchViewFixtures';

jest.mock('@hooks/useVSCodeApi');

const QUESTION = 'Find every time the White Rabbit checks his watch.';
const checked = (element: HTMLElement): boolean => (element as HTMLInputElement).checked;
const NONE = { activeFile: false, selection: false, groups: [], pattern: '' };

/** The shared models hook, as far as the panel reads it: Passage Search follows Category Search's model. */
const modelsStub = () => ({
  modelOptions: [{ id: 'test/reader', label: 'Test Reader' }, { id: 'test/other', label: 'Other Reader' }],
  categoryModelOptions: [{ id: 'test/reader', label: 'Category Reader' }],
  // The model the fixtures' estimate names: Passage Search follows Category Search's.
  modelSelections: { category: 'test/reader', passageSearch: 'test/reader' } as Record<string, string>,
  followingModelScopes: ['passageSearch'],
  setModelSelection: jest.fn(),
  followModelSelection: jest.fn(),
  requestModelData: jest.fn()
});
/** The text a control is described by, as assistive technology reads it. */
const described = (element: HTMLElement): string | undefined =>
  document.getElementById(element.getAttribute('aria-describedby') ?? '')?.textContent ?? undefined;

describe('PassageSearchPanel', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  let hook: UsePassageSearchReturn;
  let models: ReturnType<typeof modelsStub>;

  // eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
  function Harness() {
    hook = usePassageSearch();
    return <PassageSearchPanel vscode={vscode as never} passageSearch={hook} modelsSettings={models as never} />;
  }
  let view: ReturnType<typeof render>;
  const scopeTab = (name: string) => screen.getByRole('tab', { name });
  const pathField = () => screen.getByLabelText('Path / Pattern') as HTMLInputElement;
  /** The host's answer to the oldest fill request of its kind, as the app router settles it. */
  const fill = (type: MessageType, payload: unknown) => {
    const request = settleScopeSourceRequest(scopeSourceKindOfReply(type)!)!;
    expect(request.owner).toBe('webview.search.passage');
    act(() => hook.takeScopeSource({ type, source: 'extension.sources', payload, timestamp: 1 } as never, request.ticket));
  };
  const plannedScopes = () => {
    ask();
    fireEvent.click(button('Estimate'));
    return sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST).slice(-1)[0].scopes;
  };

  const sent = (type: MessageType): Array<Record<string, any>> =>
    vscode.postMessage.mock.calls.map(([message]) => message).filter((message) => message.type === type).map((message) => message.payload);
  const answer = (type: MessageType, payload: unknown) => ({ type, source: 'extension.search.passage', payload, timestamp: 1 }) as never;
  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const ask = () => fireEvent.change(screen.getByLabelText('Question'), { target: { value: QUESTION } });

  const estimate = (view: PassageSearchEstimateView = ESTIMATE) => {
    ask();
    fireEvent.click(button('Estimate'));
    const requestId = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST).slice(-1)[0].requestId;
    act(() => hook.handlePlan(answer(MessageType.PASSAGE_SEARCH_PLAN, { requestId, status: 'planned', planId: 'plan-1', estimate: view })));
  };
  const run = (): string => {
    estimate();
    fireEvent.click(button('Run'));
    return sent(MessageType.PASSAGE_SEARCH_RUN).slice(-1)[0].requestId;
  };
  const finish = (result: PassageSearchResultView = RESULT) => {
    const requestId = run();
    act(() => hook.handleResult(answer(MessageType.PASSAGE_SEARCH_RESULT, { requestId, status: 'finished', result })));
  };

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    models = modelsStub();
    resetScopeSourceRequests();
    view = render(<Harness />);
  });

  describe('the layout, as Category Search has it', () => {
    it('draws the scope box, the model, then the question, in that order', () => {
      const tabs = within(screen.getByRole('tablist', { name: 'Passage search scope' })).getAllByRole('tab');
      expect(tabs.map((tab) => tab.textContent)).toEqual(['Active File', 'Manuscripts', 'Chapters', 'Selection']);
      expect(scopeTab('Search active file').getAttribute('aria-selected')).toBe('true');
      expect(pathField().value).toBe('');
      expect(screen.queryAllByRole('checkbox').map((box) => box.parentElement?.textContent)).toEqual([
        'Organize the results (one more call that reads what was found)'
      ]);
      expect(checked(screen.getByRole('checkbox', { name: /Organize the results/ }))).toBe(true);

      const inOrder = [tabs[0], pathField(), button(/^Browse passage search model options/), screen.getByLabelText('Question'), button('Estimate')];
      inOrder.slice(1).forEach((later, index) => {
        expect(inOrder[index].compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      });
    });

    it('shows Passage Search\'s own model scope, following Category Search\'s until picked', () => {
      const trigger = button(/^Browse passage search model options/);
      expect(trigger.textContent).toContain('Same as Category Search (Category Reader)');
      fireEvent.click(trigger);
      expect(models.requestModelData).toHaveBeenCalledWith(true);
      expect(screen.getByRole('dialog', { name: 'Passage Search Model browser' })).toBeTruthy();
    });

    it('a new model drops the shown estimate, and is set on the passageSearch scope only', () => {
      estimate();
      expect(hook.plan.status).toBe('planned');
      fireEvent.click(button(/^Browse passage search model options/));
      fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button').find((item) => item.textContent?.includes('Other Reader'))!);
      expect(models.setModelSelection).toHaveBeenCalledWith('passageSearch', 'test/other');
      expect(hook.plan).toEqual({ status: 'none' });
    });
  });

  describe('an estimate for a model the scope no longer runs on (PR #323 P3)', () => {
    const modelMoves = (modelId: string) => {
      models.modelSelections = { ...models.modelSelections, passageSearch: modelId };
      view.rerender(<Harness />);
    };

    it('is dropped when the model changes outside the panel: Settings, or the Category model it follows', () => {
      estimate();
      expect(hook.plan.status).toBe('planned');
      modelMoves('test/other');
      expect(hook.plan).toEqual({ status: 'none' });
      expect(button('Run').getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(button('Run'));
      expect(sent(MessageType.PASSAGE_SEARCH_RUN)).toEqual([]);
    });

    it('is dropped when it was planned before the host took a model just picked', () => {
      // The pick shows at once; the host has not saved it when Estimate is pressed.
      modelMoves('test/other');
      ask();
      fireEvent.click(button('Estimate'));
      const requestId = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST).slice(-1)[0].requestId;
      act(() => hook.handlePlan(answer(MessageType.PASSAGE_SEARCH_PLAN, { requestId, status: 'planned', planId: 'plan-early', estimate: ESTIMATE })));
      expect(ESTIMATE.model).toBe('test/reader');
      expect(hook.plan).toEqual({ status: 'none' });

      // Asked again once the host runs on the picked model: that estimate stands.
      fireEvent.click(button('Estimate'));
      const next = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST).slice(-1)[0].requestId;
      act(() => hook.handlePlan(answer(MessageType.PASSAGE_SEARCH_PLAN, { requestId: next, status: 'planned', planId: 'plan-2', estimate: { ...ESTIMATE, model: 'test/other' } })));
      expect(hook.plan.status).toBe('planned');
    });

    it('stands while the model is the one it names, and before the host has said which model runs', () => {
      estimate();
      view.rerender(<Harness />);
      expect(hook.plan.status).toBe('planned');
      expect(passageSearchEstimateOutdated(hook.plan, undefined)).toBe(false);
      expect(passageSearchEstimateOutdated(hook.plan, 'test/reader')).toBe(false);
      expect(passageSearchEstimateOutdated(hook.plan, 'test/other')).toBe(true);
      expect(passageSearchEstimateOutdated({ status: 'estimating' }, 'test/other')).toBe(false);
    });
  });

  describe('each scope choice, and the payload it sends', () => {
    it('Active File asks the host for the file, shows it, and sends the active file', () => {
      fireEvent.click(scopeTab('Search active file'));
      expect(sent(MessageType.REQUEST_ACTIVE_FILE)).toHaveLength(1);
      fill(MessageType.ACTIVE_FILE, { relativePath: 'chapters/down-the-rabbit-hole.md' });
      expect(pathField().value).toBe('chapters/down-the-rabbit-hole.md');
      expect(plannedScopes()).toEqual({ ...NONE, activeFile: true });
    });

    it('Manuscripts asks for the group\'s patterns, shows them, and sends the manuscript group', () => {
      fireEvent.click(scopeTab('Search manuscripts'));
      expect(sent(MessageType.REQUEST_MANUSCRIPT_GLOBS)).toHaveLength(1);
      fill(MessageType.MANUSCRIPT_GLOBS, { globs: 'manuscript/**/*.md' });
      expect(pathField().value).toBe('manuscript/**/*.md');
      expect(plannedScopes()).toEqual({ ...NONE, groups: ['manuscript'] });
    });

    it('Chapters asks for the group\'s patterns, shows them, and sends the chapters group', () => {
      fireEvent.click(scopeTab('Search chapters'));
      expect(sent(MessageType.REQUEST_CHAPTER_GLOBS)).toHaveLength(1);
      fill(MessageType.CHAPTER_GLOBS, { globs: 'drafts/**/*.md' });
      expect(pathField().value).toBe('drafts/**/*.md');
      expect(plannedScopes()).toEqual({ ...NONE, groups: ['chapters'] });
    });

    it('Selection sends the selection', () => {
      fireEvent.click(scopeTab('Search selection'));
      expect(pathField().value).toBe('[selected text]');
      expect(plannedScopes()).toEqual({ ...NONE, selection: true });
    });

    it('a path or pattern the writer types is sent as typed, with the question', () => {
      fireEvent.click(scopeTab('Search manuscripts'));
      fill(MessageType.MANUSCRIPT_GLOBS, { globs: 'manuscript/**/*.md' });
      fireEvent.change(pathField(), { target: { value: 'characters/*.md, themes/time.md' } });
      ask();
      fireEvent.click(button('Estimate'));
      expect(sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST)).toEqual([{
        requestId: expect.any(String),
        question: QUESTION,
        scopes: { ...NONE, pattern: 'characters/*.md, themes/time.md' },
        organize: true
      }]);
    });

    it('holds the scope box still while a search runs', () => {
      run();
      expect((scopeTab('Search chapters') as HTMLButtonElement).disabled).toBe(true);
      expect(pathField().disabled).toBe(true);
    });
  });

  describe('controls that cannot act', () => {
    it('stay focusable, say why, and send nothing', () => {
      const estimateButton = button('Estimate');
      const runButton = button('Run');
      expect((estimateButton as HTMLButtonElement).disabled).toBe(false);
      expect(estimateButton.getAttribute('aria-disabled')).toBe('true');
      expect(described(estimateButton)).toBe('Ask a question to search for first.');
      expect(runButton.getAttribute('aria-disabled')).toBe('true');
      expect(described(runButton)).toBe('Estimate the search first. Run sends exactly what was estimated.');
      fireEvent.click(estimateButton);
      fireEvent.click(runButton);
      expect(vscode.postMessage).not.toHaveBeenCalled();
    });

    it('give their reasons as pure rules', () => {
      const base: Pick<PassageSearchState, 'question' | 'plan' | 'run'> = {
        question: QUESTION, plan: { status: 'none' }, run: { status: 'idle' }
      };
      expect(passageSearchEstimateBlocked(base)).toBeUndefined();
      expect(passageSearchEstimateBlocked({ ...base, question: '  ' })).toBe('Ask a question to search for first.');
      expect(passageSearchEstimateBlocked({ ...base, run: { status: 'running', kind: 'search', stopping: false } })).toContain('A search is running.');
      expect(passageSearchRunBlocked(base)).toContain('Estimate the search first.');
      expect(passageSearchRunBlocked({ ...base, plan: { status: 'planned', planId: 'plan-1', estimate: ESTIMATE } })).toBeUndefined();
    });
  });

  describe('the estimate line', () => {
    it('shows calls, the approximate price and the model, and lets Run go ahead', () => {
      estimate();
      expect(screen.getByText('23 calls · ≈ $0.42 · test/reader')).toBeTruthy();
      expect(screen.getByText('22 files to read. The price is an estimate, not a limit.')).toBeTruthy();
      expect(button('Run').getAttribute('aria-disabled')).toBe('false');
      expect(described(button('Run'))).toBe('23 calls · ≈ $0.42 · test/reader');
    });

    it('says "price unavailable" beside the count with no live price', () => {
      const { usd: _usd, ...unpriced } = ESTIMATE;
      estimate(unpriced);
      expect(screen.getByText('23 calls · price unavailable · test/reader')).toBeTruthy();
    });

    it('says when it includes an allowance for organizing, and the files left out', () => {
      estimate({ ...ESTIMATE, organizeAllowance: true, leftOutMessage: '1 file left out: it has no place to split.' });
      expect(screen.getByText('It includes an allowance for organizing the results.')).toBeTruthy();
      expect(screen.getByText('1 file left out: it has no place to split.')).toBeTruthy();
    });

    it('shows a refusal in the host\'s words', () => {
      ask();
      fireEvent.click(button('Estimate'));
      const requestId = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST)[0].requestId;
      act(() => hook.handlePlan(answer(MessageType.PASSAGE_SEARCH_PLAN, { requestId, status: 'refused', reason: 'no-active-file', message: 'No saved file is open in the editor.' })));
      expect(screen.getAllByText('No saved file is open in the editor.').length).toBeGreaterThan(0);
      expect(button('Run').getAttribute('aria-disabled')).toBe('true');
    });

    it('goes away when the question changes', () => {
      estimate();
      fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'Where does the Cheshire Cat grin?' } });
      expect(screen.queryByText('23 calls · ≈ $0.42 · test/reader')).toBeNull();
      expect(button('Run').getAttribute('aria-disabled')).toBe('true');
    });
  });

  describe('a run', () => {
    it('shows progress in a live region, and Stop', () => {
      const requestId = run();
      expect(screen.getByRole('status').textContent).toContain('Starting the search…');
      act(() => hook.handleProgress(answer(MessageType.PASSAGE_SEARCH_PROGRESS, { requestId, calls: { planned: 23, done: 7 }, found: 5 })));
      expect(screen.getByRole('status').textContent).toContain('Reading 7 of 23 · 5 found');

      fireEvent.click(button('Stop'));
      expect(sent(MessageType.PASSAGE_SEARCH_STOP)).toEqual([{ requestId }]);
      expect(screen.getByRole('status').textContent).toContain('Stopping…');
      expect(described(button('Estimate'))).toBe('A search is running. Stop it, or wait for it to finish.');
    });

    it('draws the progress as a bar under its centered line: calls read of calls planned', () => {
      const requestId = run();
      const bar = screen.getByRole('progressbar', { name: 'Passage search progress' });
      const fill = bar.querySelector<HTMLElement>('.pm-ps-bar-fill')!;
      // No count yet: the bar only moves.
      expect(bar.className).toContain('is-indeterminate');
      expect(bar.getAttribute('aria-valuenow')).toBeNull();
      expect(document.querySelector('.pm-ps-progress-line')?.textContent).toBe('Starting the search…');

      act(() => hook.handleProgress(answer(MessageType.PASSAGE_SEARCH_PROGRESS, { requestId, calls: { planned: 5, done: 1 }, found: 7 })));
      expect(bar.className).not.toContain('is-indeterminate');
      expect(bar.getAttribute('aria-valuenow')).toBe('20');
      expect(fill.style.width).toBe('20%');
      // The line is drawn for the eye; the live region above says it once.
      const line = document.querySelector('.pm-ps-progress-line')!;
      expect(line.textContent).toBe('Reading 1 of 5 · 7 found');
      expect(line.getAttribute('aria-hidden')).toBe('true');

      fireEvent.click(button('Stop'));
      expect(bar.className).toContain('is-indeterminate');
      expect(bar.getAttribute('aria-valuenow')).toBeNull();
    });

    it('gives the share as a pure rule', () => {
      const reading = (done: number, planned: number) =>
        passageSearchProgressShare({ status: 'running', kind: 'search', stopping: false, progress: { calls: { planned, done }, found: 0 } });
      expect(reading(0, 5)).toBe(0);
      expect(reading(5, 5)).toBe(1);
      expect(reading(9, 5)).toBe(1);
      expect(reading(0, 0)).toBeUndefined();
      expect(passageSearchProgressShare({ status: 'idle' })).toBeUndefined();
      expect(passageSearchProgressShare({ status: 'running', kind: 'search', stopping: false })).toBeUndefined();
      expect(passageSearchProgressShare({ status: 'running', kind: 'organize', stopping: false, progress: { calls: { planned: 1, done: 0 }, found: 0 } })).toBeUndefined();
    });

    it('announces the outcome, with how the run ended', () => {
      finish();
      expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
      expect(screen.getByRole('status').textContent).toContain('3 instances in 2 files. Stopped before every call was answered.');
    });

    it('shows a refused Run in the host\'s words', () => {
      const requestId = run();
      act(() => hook.handleResult(answer(MessageType.PASSAGE_SEARCH_RESULT, { requestId, status: 'refused', reason: 'plan-expired', message: 'That estimate is no longer current, so nothing was sent.' })));
      expect(screen.getAllByText('That estimate is no longer current, so nothing was sent.').length).toBeGreaterThan(0);
    });
  });

  describe('the result', () => {
    it('shows the headline, the analysis, the label table, every instance and what was left out', () => {
      finish();
      expect(screen.getByRole('heading', { name: 'The Rabbit checks the time whenever Alice is watching' })).toBeTruthy();
      expect(screen.getByText('Stopped before every call was answered.')).toBeTruthy();

      const analysis = screen.getByRole('region', { name: 'Analysis' });
      expect(within(analysis).getByRole('heading', { name: 'The watch as a prop' })).toBeTruthy();
      expect(within(analysis).getByText(/He takes the watch out before he speaks\./)).toBeTruthy();
      expect(within(analysis).getAllByRole('button').map((cite) => cite.textContent)).toEqual(['#1', '#3', '#2']);

      const rows = within(screen.getByRole('table', { name: /Labels/ })).getAllByRole('row').map((row) => row.textContent);
      expect(rows).toEqual(['LabelInstancesFiles', 'Watch checked22', 'Late | hurrying11']);

      const instances = within(screen.getByRole('region', { name: 'Instances' })).getAllByRole('listitem');
      expect(instances).toHaveLength(3);
      expect(instances[0].textContent).toContain('when the Rabbit actually took a watch out of its waistcoat-pocket, and looked at it');
      expect(instances[0].textContent).toContain('The Rabbit consults the watch and hurries on.');
      expect(within(instances[0]).getByText('took a watch out of its waistcoat-pocket').tagName).toBe('MARK');

      const missing = within(screen.getByRole('region', { name: 'What was left out' })).getAllByRole('listitem').map((item) => item.textContent);
      expect(missing).toContain('15 of 22 files were not searched.');
      expect(missing).toContain('2 calls were stopped in flight, so the text they cover was not searched; they may still have been charged.');
      expect(missing).toContain('13 calls were not made, so the text they cover was not searched.');
      expect(missing).toContain('2 quotes matched more than one place, so they are not listed.');
    });

    it('opens an instance by its number, and offers no button for text with nothing to open', () => {
      finish();
      fireEvent.click(button('Open chapters/alice-ch1.md · line 31'));
      expect(sent(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE)).toEqual([{ requestId: expect.any(String), resultId: 'result-1', instance: 2 }]);
      expect(screen.queryByRole('button', { name: /Open Selected text/ })).toBeNull();
      expect(screen.getByText('Selected text · line 2 of the searched text')).toBeTruthy();
    });

    it('says why an instance could not be opened', () => {
      finish();
      fireEvent.click(button('Open chapters/alice-ch1.md · line 12'));
      const requestId = sent(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE)[0].requestId;
      act(() => hook.handleOpenInstanceResult(answer(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE_RESULT, { requestId, status: 'refused', message: 'The file could not be opened.' })));
      expect(screen.getByRole('alert').textContent).toContain('The file could not be opened.');
    });

    it('scrolls a cite to its instance and moves focus there', () => {
      finish();
      const target = document.getElementById('pm-ps-instance-3')!;
      target.scrollIntoView = jest.fn();
      fireEvent.click(button('Show instance 3'));
      expect(target.scrollIntoView).toHaveBeenCalled();
      expect(document.activeElement).toBe(target);
    });

    it('uses the host\'s own headline with no analysis, and says why one is missing', () => {
      const { analysis: _analysis, ...plain } = RESULT;
      finish({ ...plain, analysisMissing: 'failed' });
      expect(screen.getByRole('heading', { name: '3 instances in 2 files' })).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Analysis' })).toBeNull();
      expect(screen.getByText('The results were not organized: the organizing call failed. The list below is whole.')).toBeTruthy();
    });

    it.each([
      ['key-changed', 'The API key changed during the search, so the remaining calls were not made.'],
      ['provider-failed', 'The provider refused 5 calls in a row, so the remaining calls were not made.'],
      ['instance-limit', 'The search reached 2,000 instances, the most it keeps, and stopped there.']
    ] as const)('shows a %s ending in the host\'s words', (ended, endedMessage) => {
      finish({ ...RESULT, ended, endedMessage });
      expect(screen.getByText(endedMessage)).toBeTruthy();
    });

    it('shows no ending line for a complete search, and says when nothing was found', () => {
      const { analysis: _analysis, endedMessage: _ended, ...plain } = RESULT;
      finish({ ...plain, ended: 'complete', instances: [], labels: [], files: { ...RESULT.files, searched: { full: 22, partial: 0, none: 0 }, withInstances: 0 } });
      expect(screen.getByRole('heading', { name: 'No instances found in 22 files.' })).toBeTruthy();
      expect(screen.queryByText('Stopped before every call was answered.')).toBeNull();
      expect(screen.queryByRole('region', { name: 'Instances' })).toBeNull();
    });

    it('copies and saves by the result\'s id, sending no report text, and says how each ended', () => {
      finish();
      fireEvent.click(button('Copy passage search report'));
      const [copy] = sent(MessageType.PASSAGE_SEARCH_COPY_REPORT);
      expect(copy).toEqual({ requestId: expect.any(String), resultId: 'result-1' });
      act(() => hook.handleReportResult(answer(MessageType.PASSAGE_SEARCH_REPORT_RESULT, { requestId: copy.requestId, status: 'copied' })));
      expect(screen.getByText('Report copied.')).toBeTruthy();

      fireEvent.click(button('Save passage search report'));
      const [save] = sent(MessageType.PASSAGE_SEARCH_SAVE_REPORT);
      expect(save).toEqual({ requestId: expect.any(String), resultId: 'result-1' });
      act(() => hook.handleReportResult(answer(MessageType.PASSAGE_SEARCH_REPORT_RESULT, {
        requestId: save.requestId, status: 'saved', filePath: 'prose-minion/reports/passage-search-20261121-090507.md', opened: false
      })));
      expect(screen.getByText('Report saved to prose-minion/reports/passage-search-20261121-090507.md, but it could not be opened.')).toBeTruthy();

      expect(sent(MessageType.COPY_RESULT)).toEqual([]);
      expect(sent(MessageType.SAVE_RESULT)).toEqual([]);
      expect(JSON.stringify(vscode.postMessage.mock.calls.slice(-2))).not.toContain('waistcoat');
    });

    it('says in the host\'s words when a report could not be written', () => {
      finish();
      fireEvent.click(button('Save passage search report'));
      const requestId = sent(MessageType.PASSAGE_SEARCH_SAVE_REPORT)[0].requestId;
      act(() => hook.handleReportResult(answer(MessageType.PASSAGE_SEARCH_REPORT_RESULT, { requestId, status: 'refused', message: 'The report could not be saved.' })));
      expect(screen.getByText('The report could not be saved.')).toBeTruthy();
    });
  });

  describe('the question a result answers (PR #294)', () => {
    const QUESTION_B = 'Where does the Cheshire Cat grin?';
    const resultsFor = () => screen.getByText('Results for:').parentElement?.textContent;

    it('shows the result\'s own question when the field changed while the search ran', () => {
      const requestId = run();
      fireEvent.change(screen.getByLabelText('Question'), { target: { value: QUESTION_B } });
      act(() => hook.handleResult(answer(MessageType.PASSAGE_SEARCH_RESULT, { requestId, status: 'finished', result: RESULT })));

      expect((screen.getByLabelText('Question') as HTMLTextAreaElement).value).toBe(QUESTION_B);
      expect(resultsFor()).toBe(`Results for: ${QUESTION}`);
    });

    it('keeps showing the result\'s own question when the field is edited afterwards, and exports that result', () => {
      finish();
      fireEvent.change(screen.getByLabelText('Question'), { target: { value: QUESTION_B } });

      expect(resultsFor()).toBe(`Results for: ${QUESTION}`);
      expect(screen.getByRole('heading', { name: 'The Rabbit checks the time whenever Alice is watching' })).toBeTruthy();
      fireEvent.click(button('Copy passage search report'));
      expect(sent(MessageType.PASSAGE_SEARCH_COPY_REPORT)[0].resultId).toBe('result-1');
    });
  });

  it('prices only the held result at the first retry press and names the read count and price before Run', () => {
    finish({
      ...RESULT,
      calls: { planned: 3, answered: 1, failed: 2, cancelled: 0, unsent: 0, tooLarge: 0, cut: 0, dispatched: 3 },
      files: {
        ...RESULT.files,
        unsearched: [{ label: 'late.md', searched: 'partial', chunks: { planned: 3, answered: 1 }, reasons: { 'rate-limited': 2 } }]
      }
    });
    // The sidebar model for a new search may differ; this retry uses the held result's model.
    models.modelSelections.passageSearch = 'different/model';
    view.rerender(<Harness />);
    fireEvent.click(button(/Retry failed reads: estimate the price for 2 missing reads/));
    const estimateRequest = sent(MessageType.PASSAGE_SEARCH_PLAN_REQUEST).slice(-1)[0];
    expect(estimateRequest).toEqual({ requestId: expect.any(String), resultId: RESULT.resultId });
    act(() => hook.handlePlan(answer(MessageType.PASSAGE_SEARCH_PLAN, {
      requestId: estimateRequest.requestId, status: 'planned', planId: 'retry-offer',
      estimate: { ...ESTIMATE, calls: 1, usd: 0.03, changedFiles: ['draft.md'] }
    })));
    expect(screen.getByText(/Changed since the search.*draft.md/)).toBeTruthy();
    expect(sent(MessageType.PASSAGE_SEARCH_RUN)).toHaveLength(1);
    fireEvent.click(button(/Retry failed reads: 1 read · ≈ \$0.03/));
    expect(sent(MessageType.PASSAGE_SEARCH_RUN)[1]).toEqual({
      requestId: expect.any(String), planId: 'retry-offer', resultId: RESULT.resultId
    });
  });

  describe('organize these results', () => {
    const organizeEstimate = { model: 'test/reader', calls: 1, inputTokens: 900, outputTokens: 1200, usd: 0.03, instances: { read: 400, of: 1240 } };

    it('is hidden when the host says the result cannot be organized', () => {
      finish();
      expect(screen.queryByRole('button', { name: 'Organize these results' })).toBeNull();
    });

    it('is hidden with the toggle off', () => {
      finish({ ...RESULT, canOrganize: true });
      expect(button('Organize these results')).toBeTruthy();
      fireEvent.click(screen.getByRole('checkbox', { name: /Organize the results/ }));
      expect(screen.queryByRole('button', { name: 'Organize these results' })).toBeNull();
    });

    it('shows its own price before the pass is made', () => {
      const { analysis: _analysis, ...plain } = RESULT;
      finish({ ...plain, canOrganize: true });
      fireEvent.click(button('Organize these results'));
      const [request] = sent(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN_REQUEST);
      expect(request).toEqual({ requestId: expect.any(String), resultId: 'result-1' });
      act(() => hook.handleOrganizePlan(answer(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN, {
        requestId: request.requestId, status: 'planned', resultId: 'result-1', organizePlanId: 'organize-1', estimate: organizeEstimate
      })));
      expect(screen.getByText('1 call · ≈ $0.03 · test/reader')).toBeTruthy();
      expect(screen.getByText('It would read 400 of 1,240 instances.')).toBeTruthy();
      expect(sent(MessageType.PASSAGE_SEARCH_ORGANIZE_RUN)).toEqual([]);

      fireEvent.click(button('Organize'));
      expect(sent(MessageType.PASSAGE_SEARCH_ORGANIZE_RUN)).toEqual([{ requestId: expect.any(String), resultId: 'result-1', organizePlanId: 'organize-1' }]);
      expect(screen.getByRole('status').textContent).toContain('Organizing the results…');
    });

    it('says in the host\'s words when the pass cannot be priced', () => {
      finish({ ...RESULT, canOrganize: true });
      fireEvent.click(button('Organize these results'));
      const requestId = sent(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN_REQUEST)[0].requestId;
      act(() => hook.handleOrganizePlan(answer(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN, {
        requestId, status: 'refused', reason: 'unavailable', message: 'Organizing the results is not available yet.'
      })));
      expect(screen.getByText('Organizing the results is not available yet.')).toBeTruthy();
    });
  });

  it('writes no announcement before anything is asked', () => {
    expect(screen.getByRole('status').textContent).toBe('');
    expect(passageSearchAnnouncement({
      question: '',
      plan: { status: 'none' }, run: { status: 'idle' }, organizeOffer: { status: 'none' }
    })).toBe('');
  });
});

describe('SearchTab', () => {
  it('offers Passage Search as its third subtab', () => {
    const vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    // eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
    function TabHarness() {
      const passageSearch = usePassageSearch();
      const metrics = { sourceMode: 'activeFile', pathText: '', setSourceMode: jest.fn(), setPathText: jest.fn() };
      const search = {
        searchResult: null, isLoading: false, wordSearchTargets: '', statusMessage: '', setWordSearchTargets: jest.fn(),
        categorySearch: { query: '', result: null, isLoading: false, error: null, relevance: 'focused', wordLimit: 50, ngramMode: 'words', minOccurrences: 2 }
      };
      const wordSearchSettings = { settings: { contextWords: 3, clusterWindow: 50, minClusterSize: 2, caseSensitive: false, enableAssistantExpansion: false }, updateSetting: jest.fn() };
      return (
        <SearchTab
          vscode={vscode}
          search={search as never}
          metrics={metrics as never}
          wordSearchSettings={wordSearchSettings as never}
          modelsSettings={modelsStub() as never}
          passageSearch={passageSearch}
        />
      );
    }
    render(<TabHarness />);
    const tabs = within(screen.getByRole('tablist', { name: 'Search tools' })).getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toEqual(['Word Search', 'Category Search', 'Passage Search']);
    fireEvent.click(screen.getByRole('tab', { name: 'Passage Search' }));
    expect(screen.getByLabelText('Question')).toBeTruthy();
  });
});
