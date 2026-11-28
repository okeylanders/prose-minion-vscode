/**
 * usePassageSearch - the Search tab's Passage Search subtab (ADR 2026-11-20
 * D15), mirrored on the host by `PassageSearchRoute`.
 *
 * - **Two steps, both correlated.** Estimate asks for a plan; Run names the
 *   host's `planId`. Each request carries an id minted here, the host echoes
 *   it, and only the answer still waited for is taken.
 * - **An estimate is for exactly what was asked.** Changing the question, a
 *   scope or the organize toggle drops the shown plan, and stops waiting for
 *   one still on its way.
 * - **Text never leaves the webview** but the question, the path or pattern
 *   field and the scope choices. An instance is opened by its number, and a
 *   report is copied or saved by the result's id: the host writes it.
 * - **One scope at a time, in the shared `ScopeBox`** (Category Search's
 *   layout). The choice is this hook's own, never the Metrics tab's. What is
 *   sent is still `PassageSearchScopeChoices`: `passageSearchScopeChoicesOf`
 *   holds the mapping.
 * - **The scope box's fills are taken here.** `ScopeBox` asks the host for
 *   the active file or a group's patterns through `scopeTransport`, which
 *   notes the reply awaited; `takeScopeSource` takes that one reply, so it
 *   never moves the Metrics tab's field. A reply never replaces what the
 *   writer typed, so it never changes what an estimate was for. A sources
 *   error ends the wait (`abandonScopeSource`), so a failed fill never
 *   leaves this hook to take another tab's reply.
 * - **Only UI preferences persist:** the scope choice and the "Organize the
 *   results" toggle. The question, the plan and the result are never put in
 *   `setState`.
 */

import * as React from 'react';
import {
  ActiveFileMessage,
  ChapterGlobsMessage,
  ManuscriptGlobsMessage,
  MessageType,
  PassageSearchEstimateView,
  PassageSearchOpenInstanceResultMessage,
  PassageSearchOrganizeEstimateView,
  PassageSearchOrganizePlanMessage,
  PassageSearchPlanMessage,
  PassageSearchProgressMessage,
  PassageSearchProgressPayload,
  PassageSearchReportResultMessage,
  PassageSearchReportResultPayload,
  PassageSearchResultMessage,
  PassageSearchResultView,
  PassageSearchScopeChoices
} from '@messages';
import type { TextSourceMode } from '@shared/types';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { usePersistedState } from '@hooks/usePersistence';
import {
  passageSearchScopeChoicesOf,
  passageSearchScopeFollowsHost,
  passageSearchScopeForMode,
  passageSearchScopeFrom,
  type PassageSearchScopeChoice
} from '@utils/passageSearchScope';
import type { VSCodeAPI } from '../../types/vscode';

const SOURCE = 'webview.search.passage';

export type PassageSearchPlanState =
  | { status: 'none' }
  | { status: 'estimating' }
  | { status: 'planned'; planId: string; estimate: PassageSearchEstimateView }
  | { status: 'refused'; message: string };

export type PassageSearchRunState =
  | { status: 'idle' }
  | { status: 'running'; kind: 'search' | 'organize'; stopping: boolean; progress?: Omit<PassageSearchProgressPayload, 'requestId'> };

export type PassageSearchOrganizeOffer =
  | { status: 'none' }
  | { status: 'estimating' }
  | { status: 'planned'; organizePlanId: string; estimate: PassageSearchOrganizeEstimateView }
  | { status: 'refused'; message: string };

/** What the host said of the newest Copy or Save. */
export type PassageSearchReportOutcome =
  | { status: 'copied' }
  | { status: 'saved'; filePath: string; opened: boolean }
  | { status: 'refused'; message: string };

const reportOutcomeOf = (payload: PassageSearchReportResultPayload): PassageSearchReportOutcome => {
  switch (payload.status) {
    case 'copied':
      return { status: 'copied' };
    case 'saved':
      return { status: 'saved', filePath: payload.filePath, opened: payload.opened };
    default:
      return { status: 'refused', message: payload.message };
  }
};

export interface PassageSearchState {
  question: string;
  /** The scope box's one choice. */
  scope: PassageSearchScopeChoice;
  /** What that choice sends: the route's own shape. */
  scopes: PassageSearchScopeChoices;
  /** `ScopeBox`'s transport: posts as the webview's does, and notes the fill it asked for. */
  scopeTransport: VSCodeAPI;
  /** "Organize the results". */
  organize: boolean;
  plan: PassageSearchPlanState;
  run: PassageSearchRunState;
  /** The newest result the host answered with. */
  result?: PassageSearchResultView;
  /** Why the last Run or organizing run was refused, in host words. */
  runRefusal?: string;
  /** "Organize these results", for the result on screen. */
  organizeOffer: PassageSearchOrganizeOffer;
  /** Why the last instance could not be opened, in host words. */
  openRefusal?: string;
  /** How the newest Copy or Save of the report on screen ended. */
  reportOutcome?: PassageSearchReportOutcome;
}

export interface PassageSearchActions {
  setQuestion: (question: string) => void;
  setScopeMode: (mode: TextSourceMode) => void;
  /** The writer edited the Path / Pattern field. */
  setScopePathText: (text: string) => void;
  /** Take the host's fill this hook's scope box asked for; false when the reply is another tab's. */
  takeScopeSource: (message: PassageSearchScopeSourceMessage) => boolean;
  /** The host failed a fill request: stop waiting, so the next fill of that kind is not taken as this hook's. */
  abandonScopeSource: () => void;
  /** Drop the shown estimate: something it was for (the model) changed outside this hook. */
  dropEstimate: () => void;
  setOrganize: (on: boolean) => void;
  requestEstimate: () => void;
  runSearch: () => void;
  stopSearch: () => void;
  openInstance: (instance: number) => void;
  requestOrganizeEstimate: () => void;
  runOrganize: () => void;
  /** Ask the host to copy the report of the result on screen. Sends its id, never the report. */
  copyReport: () => void;
  /** Ask the host to save the report of the result on screen. Sends its id, never the report. */
  saveReport: () => void;
  handleReportResult: (message: PassageSearchReportResultMessage) => void;
  handlePlan: (message: PassageSearchPlanMessage) => void;
  handleProgress: (message: PassageSearchProgressMessage) => void;
  handleResult: (message: PassageSearchResultMessage) => void;
  handleOrganizePlan: (message: PassageSearchOrganizePlanMessage) => void;
  handleOpenInstanceResult: (message: PassageSearchOpenInstanceResultMessage) => void;
}

/** UI preferences only: never the question, a plan or a result. */
export interface PassageSearchPersistence {
  passageSearchScope: PassageSearchScopeChoice;
  passageSearchOrganize: boolean;
}

export type PassageSearchScopeSourceMessage = ActiveFileMessage | ManuscriptGlobsMessage | ChapterGlobsMessage;

/** The request `ScopeBox` posts for each mode, and the reply that fills its field. */
const SCOPE_SOURCE: Partial<Record<TextSourceMode, { request: MessageType; reply: MessageType }>> = {
  activeFile: { request: MessageType.REQUEST_ACTIVE_FILE, reply: MessageType.ACTIVE_FILE },
  manuscript: { request: MessageType.REQUEST_MANUSCRIPT_GLOBS, reply: MessageType.MANUSCRIPT_GLOBS },
  chapters: { request: MessageType.REQUEST_CHAPTER_GLOBS, reply: MessageType.CHAPTER_GLOBS }
};

const scopeSourceText = (message: PassageSearchScopeSourceMessage): string =>
  (message.type === MessageType.ACTIVE_FILE ? message.payload?.relativePath : message.payload?.globs) ?? '';

export type UsePassageSearchReturn = PassageSearchState & PassageSearchActions & { persistedState: PassageSearchPersistence };

const NO_PLAN: PassageSearchPlanState = { status: 'none' };
const IDLE: PassageSearchRunState = { status: 'idle' };
const NO_OFFER: PassageSearchOrganizeOffer = { status: 'none' };

export const usePassageSearch = (): UsePassageSearchReturn => {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<Partial<PassageSearchPersistence>>();

  const [question, setQuestionState] = React.useState('');
  const [scope, setScope] = React.useState<PassageSearchScopeChoice>(() => passageSearchScopeFrom(persisted?.passageSearchScope));
  const scopes = React.useMemo(() => passageSearchScopeChoicesOf(scope), [scope]);
  // The scope as of now, for a host fill that lands between renders.
  const scopeNow = React.useRef(scope);
  scopeNow.current = scope;
  // The one fill this hook's scope box still waits for.
  const pendingScopeSource = React.useRef<MessageType | undefined>(undefined);
  const [organize, setOrganizeState] = React.useState<boolean>(() => persisted?.passageSearchOrganize !== false);
  const [plan, setPlan] = React.useState<PassageSearchPlanState>(NO_PLAN);
  const [run, setRun] = React.useState<PassageSearchRunState>(IDLE);
  const [result, setResult] = React.useState<PassageSearchResultView | undefined>(undefined);
  const [runRefusal, setRunRefusal] = React.useState<string | undefined>(undefined);
  const [organizeOffer, setOrganizeOffer] = React.useState<PassageSearchOrganizeOffer>(NO_OFFER);
  const [openRefusal, setOpenRefusal] = React.useState<string | undefined>(undefined);
  const [reportOutcome, setReportOutcome] = React.useState<PassageSearchReportOutcome | undefined>(undefined);

  // Request ids: this webview's prefix, so a reloaded webview never takes an answer meant for the one before it.
  const idPrefix = React.useRef(`ps-${Math.random().toString(36).slice(2, 10)}`);
  const minted = React.useRef(0);
  const pendingPlan = React.useRef<string | undefined>(undefined);
  const pendingRun = React.useRef<string | undefined>(undefined);
  const pendingOrganizePlan = React.useRef<string | undefined>(undefined);
  const pendingOpen = React.useRef<string | undefined>(undefined);
  const pendingReport = React.useRef<string | undefined>(undefined);

  const mint = React.useCallback((): string => {
    minted.current += 1;
    return `${idPrefix.current}:${minted.current}`;
  }, []);

  const post = React.useCallback((type: MessageType, payload: Record<string, unknown>) => {
    vscode.postMessage({ type, source: SOURCE, payload, timestamp: Date.now() });
  }, [vscode]);

  /** An estimate is for exactly what was asked: any edit drops it, and stops waiting for one on its way. */
  const dropPlan = React.useCallback(() => {
    pendingPlan.current = undefined;
    setPlan((current) => (current.status === 'none' ? current : NO_PLAN));
  }, []);

  const setQuestion = React.useCallback((next: string) => {
    dropPlan();
    setQuestionState(next);
  }, [dropPlan]);

  const setScopeMode = React.useCallback((mode: TextSourceMode) => {
    dropPlan();
    // A fill asked for by the mode before is no longer wanted; `ScopeBox` asks for this mode's next.
    pendingScopeSource.current = undefined;
    setScope(passageSearchScopeForMode(mode));
  }, [dropPlan]);

  const setScopePathText = React.useCallback((text: string) => {
    dropPlan();
    setScope((current) => (current.mode === 'selection' ? current : { ...current, pathText: text, typed: true }));
  }, [dropPlan]);

  /** Ask the host for the mode's fill, noting the reply awaited. */
  const postScopeSourceRequest = React.useCallback((message: Parameters<VSCodeAPI['postMessage']>[0]) => {
    const awaited = Object.values(SCOPE_SOURCE).find((source) => source.request === message.type);
    if (awaited) {
      pendingScopeSource.current = awaited.reply;
    }
    vscode.postMessage(message);
  }, [vscode]);

  const scopeTransport = React.useMemo<VSCodeAPI>(() => ({
    postMessage: postScopeSourceRequest,
    getState: () => vscode.getState(),
    setState: (state) => vscode.setState(state)
  }), [postScopeSourceRequest, vscode]);

  const takeScopeSource = React.useCallback((message: PassageSearchScopeSourceMessage): boolean => {
    if (pendingScopeSource.current === undefined || message.type !== pendingScopeSource.current) {
      return false;
    }
    pendingScopeSource.current = undefined;
    const current = scopeNow.current;
    // What the writer typed since stands, so a fill never changes what is sent, and no estimate is dropped for it.
    if (SCOPE_SOURCE[current.mode]?.reply === message.type && passageSearchScopeFollowsHost(current)) {
      setScope({ mode: current.mode, pathText: scopeSourceText(message), typed: false });
    }
    return true;
  }, []);

  // The fills carry no id, so a failed one cannot be told from another tab's: any sources error ends the wait.
  const abandonScopeSource = React.useCallback(() => {
    pendingScopeSource.current = undefined;
  }, []);

  const setOrganize = React.useCallback((on: boolean) => {
    dropPlan();
    setOrganizeState(on);
  }, [dropPlan]);

  const requestEstimate = React.useCallback(() => {
    if (pendingRun.current !== undefined) {
      return;
    }
    const requestId = mint();
    pendingPlan.current = requestId;
    setPlan({ status: 'estimating' });
    setRunRefusal(undefined);
    // The field shows what will be read: the active file or the group's patterns as they are at this press.
    const source = passageSearchScopeFollowsHost(scope) ? SCOPE_SOURCE[scope.mode] : undefined;
    if (source) {
      pendingScopeSource.current = source.reply;
      post(source.request, {});
    }
    post(MessageType.PASSAGE_SEARCH_PLAN_REQUEST, { requestId, question, scopes, organize });
  }, [mint, organize, post, question, scope, scopes]);

  const handlePlan = React.useCallback((message: PassageSearchPlanMessage) => {
    const payload = message.payload;
    if (!payload || pendingPlan.current === undefined || payload.requestId !== pendingPlan.current) {
      return;
    }
    pendingPlan.current = undefined;
    setPlan(payload.status === 'planned'
      ? { status: 'planned', planId: payload.planId, estimate: payload.estimate }
      : { status: 'refused', message: payload.message });
  }, []);

  const runSearch = React.useCallback(() => {
    if (plan.status !== 'planned' || pendingRun.current !== undefined) {
      return;
    }
    const requestId = mint();
    pendingRun.current = requestId;
    pendingOrganizePlan.current = undefined;
    // The plan is spent by the run; a second search is estimated again.
    setPlan(NO_PLAN);
    setRun({ status: 'running', kind: 'search', stopping: false });
    setRunRefusal(undefined);
    setOpenRefusal(undefined);
    setReportOutcome(undefined);
    pendingReport.current = undefined;
    setOrganizeOffer(NO_OFFER);
    post(MessageType.PASSAGE_SEARCH_RUN, { requestId, planId: plan.planId });
  }, [mint, plan, post]);

  const stopSearch = React.useCallback(() => {
    const requestId = pendingRun.current;
    if (requestId === undefined) {
      return;
    }
    setRun((current) => (current.status === 'running' ? { ...current, stopping: true } : current));
    post(MessageType.PASSAGE_SEARCH_STOP, { requestId });
  }, [post]);

  const handleProgress = React.useCallback((message: PassageSearchProgressMessage) => {
    const payload = message.payload;
    if (!payload || pendingRun.current === undefined || payload.requestId !== pendingRun.current) {
      return;
    }
    const progress = { calls: payload.calls, found: payload.found };
    setRun((current) => (current.status === 'running' ? { ...current, progress } : current));
  }, []);

  const handleResult = React.useCallback((message: PassageSearchResultMessage) => {
    const payload = message.payload;
    if (!payload || pendingRun.current === undefined || payload.requestId !== pendingRun.current) {
      return;
    }
    pendingRun.current = undefined;
    setRun(IDLE);
    setOrganizeOffer(NO_OFFER);
    if (payload.status === 'finished') {
      // A report outcome was the earlier result's; it says nothing of this one.
      pendingReport.current = undefined;
      setReportOutcome(undefined);
      setResult(payload.result);
      return;
    }
    setRunRefusal(payload.message);
    if (payload.reason === 'run-failed') {
      // The host kept nothing of a search that failed, so nothing here still names a result it holds.
      setResult(undefined);
    }
  }, []);

  const openInstance = React.useCallback((instance: number) => {
    if (!result) {
      return;
    }
    const requestId = mint();
    pendingOpen.current = requestId;
    setOpenRefusal(undefined);
    post(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE, { requestId, resultId: result.resultId, instance });
  }, [mint, post, result]);

  const handleOpenInstanceResult = React.useCallback((message: PassageSearchOpenInstanceResultMessage) => {
    const payload = message.payload;
    if (!payload || pendingOpen.current === undefined || payload.requestId !== pendingOpen.current) {
      return;
    }
    pendingOpen.current = undefined;
    setOpenRefusal(payload.status === 'refused' ? payload.message : undefined);
  }, []);

  const requestOrganizeEstimate = React.useCallback(() => {
    if (!result?.canOrganize || pendingRun.current !== undefined) {
      return;
    }
    const requestId = mint();
    pendingOrganizePlan.current = requestId;
    setOrganizeOffer({ status: 'estimating' });
    setRunRefusal(undefined);
    post(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN_REQUEST, { requestId, resultId: result.resultId });
  }, [mint, post, result]);

  const handleOrganizePlan = React.useCallback((message: PassageSearchOrganizePlanMessage) => {
    const payload = message.payload;
    if (!payload || pendingOrganizePlan.current === undefined || payload.requestId !== pendingOrganizePlan.current) {
      return;
    }
    pendingOrganizePlan.current = undefined;
    setOrganizeOffer(payload.status === 'planned'
      ? { status: 'planned', organizePlanId: payload.organizePlanId, estimate: payload.estimate }
      : { status: 'refused', message: payload.message });
  }, []);

  const runOrganize = React.useCallback(() => {
    if (!result || organizeOffer.status !== 'planned' || pendingRun.current !== undefined) {
      return;
    }
    const requestId = mint();
    pendingRun.current = requestId;
    setRun({ status: 'running', kind: 'organize', stopping: false });
    setRunRefusal(undefined);
    setOrganizeOffer(NO_OFFER);
    post(MessageType.PASSAGE_SEARCH_ORGANIZE_RUN, { requestId, resultId: result.resultId, organizePlanId: organizeOffer.organizePlanId });
  }, [mint, organizeOffer, post, result]);

  const requestReport = React.useCallback((type: MessageType.PASSAGE_SEARCH_COPY_REPORT | MessageType.PASSAGE_SEARCH_SAVE_REPORT) => {
    if (!result) {
      return;
    }
    const requestId = mint();
    pendingReport.current = requestId;
    setReportOutcome(undefined);
    post(type, { requestId, resultId: result.resultId });
  }, [mint, post, result]);

  const copyReport = React.useCallback(() => requestReport(MessageType.PASSAGE_SEARCH_COPY_REPORT), [requestReport]);
  const saveReport = React.useCallback(() => requestReport(MessageType.PASSAGE_SEARCH_SAVE_REPORT), [requestReport]);

  const handleReportResult = React.useCallback((message: PassageSearchReportResultMessage) => {
    const payload = message.payload;
    if (!payload || pendingReport.current === undefined || payload.requestId !== pendingReport.current) {
      return;
    }
    pendingReport.current = undefined;
    setReportOutcome(reportOutcomeOf(payload));
  }, []);

  const persistedState = React.useMemo<PassageSearchPersistence>(
    () => ({ passageSearchScope: scope, passageSearchOrganize: organize }),
    [organize, scope]
  );

  return {
    // State
    question,
    scope,
    scopes,
    scopeTransport,
    organize,
    plan,
    run,
    result,
    runRefusal,
    organizeOffer,
    openRefusal,
    reportOutcome,

    // Actions
    setQuestion,
    setScopeMode,
    setScopePathText,
    takeScopeSource,
    abandonScopeSource,
    dropEstimate: dropPlan,
    setOrganize,
    requestEstimate,
    runSearch,
    stopSearch,
    openInstance,
    requestOrganizeEstimate,
    runOrganize,
    copyReport,
    saveReport,
    handleReportResult,
    handlePlan,
    handleProgress,
    handleResult,
    handleOrganizePlan,
    handleOpenInstanceResult,

    // Persistence
    persistedState
  };
};
