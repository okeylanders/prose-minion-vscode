/**
 * usePassageSearch - the Search tab's Passage Search subtab (ADR 2026-11-20
 * D15), mirrored on the host by `PassageSearchRoute`.
 *
 * Estimate and Run have separate, correlated requests. Edits invalidate the
 * search estimate. A retry names the held result only and requires its own
 * estimate. One estimate is current on the host, so pricing a new search
 * drops a retry offer and vice versa.
 *
 * The shared ScopeBox has its own choice, fill owner and ticket here.
 * Only the latest matching ticket may fill a field that still follows its
 * source. Typed fields and estimates survive late fills.
 *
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
import { noteScopeSourceRequest, scopeSourceKindOfReply, scopeSourceRequestType } from '@utils/scopeSourceRequests';

export const PASSAGE_SEARCH_SOURCE = 'webview.search.passage';
const SOURCE = PASSAGE_SEARCH_SOURCE;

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
  /** "Organize the results". */
  organize: boolean;
  plan: PassageSearchPlanState;
  run: PassageSearchRunState;
  /** The estimate for missing reads of the result on screen. */
  retryOffer: PassageSearchPlanState;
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
  /** The scope box posted a fill request under this ticket: its answer is the one waited for. */
  expectScopeSource: (ticket: number) => void;
  /** An answer to one of this hook's own fill requests, by ticket. Applied only when it is the one still waited for. */
  takeScopeSource: (message: PassageSearchScopeSourceMessage, ticket: number) => void;
  /** The host failed one of this hook's own fill requests, by ticket. */
  abandonScopeSource: (ticket: number) => void;
  /** Drop the shown estimate: something it was for (the model) changed outside this hook. */
  dropEstimate: () => void;
  setOrganize: (on: boolean) => void;
  requestEstimate: () => void;
  runSearch: () => void;
  requestRetryEstimate: () => void;
  runRetry: () => void;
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
  // The ticket of the one fill still waited for: the newest request for the mode on screen.
  const awaitedScopeSource = React.useRef<number | undefined>(undefined);
  const [organize, setOrganizeState] = React.useState<boolean>(() => persisted?.passageSearchOrganize !== false);
  const [plan, setPlan] = React.useState<PassageSearchPlanState>(NO_PLAN);
  const [retryOffer, setRetryOffer] = React.useState<PassageSearchPlanState>(NO_PLAN);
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
  const pendingRetryPlan = React.useRef<string | undefined>(undefined);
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

  const dropRetryOffer = React.useCallback(() => {
    pendingRetryPlan.current = undefined;
    setRetryOffer(NO_PLAN);
  }, []);

  const setQuestion = React.useCallback((next: string) => {
    dropPlan();
    setQuestionState(next);
  }, [dropPlan]);

  const setScopeMode = React.useCallback((mode: TextSourceMode) => {
    dropPlan();
    // A fill asked for by the mode before is no longer wanted; `ScopeBox` names this mode's ticket next.
    awaitedScopeSource.current = undefined;
    setScope(passageSearchScopeForMode(mode));
  }, [dropPlan]);

  const setScopePathText = React.useCallback((text: string) => {
    dropPlan();
    setScope((current) => (current.mode === 'selection' ? current : { ...current, pathText: text, typed: true }));
  }, [dropPlan]);

  const expectScopeSource = React.useCallback((ticket: number) => {
    awaitedScopeSource.current = ticket;
  }, []);

  const takeScopeSource = React.useCallback((message: PassageSearchScopeSourceMessage, ticket: number) => {
    // An answer to an earlier request (a mode since left, or a press since repeated) changes nothing.
    if (ticket !== awaitedScopeSource.current) {
      return;
    }
    awaitedScopeSource.current = undefined;
    const current = scopeNow.current;
    // What the writer typed since stands, so a fill never changes what is sent, and no estimate is dropped for it.
    if (scopeSourceKindOfReply(message.type) === current.mode && passageSearchScopeFollowsHost(current)) {
      setScope({ mode: current.mode, pathText: scopeSourceText(message), typed: false });
    }
  }, []);

  const abandonScopeSource = React.useCallback((ticket: number) => {
    if (ticket === awaitedScopeSource.current) {
      awaitedScopeSource.current = undefined;
    }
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
    dropRetryOffer();
    setPlan({ status: 'estimating' });
    setRunRefusal(undefined);
    // The field shows what will be read: the active file or the group's patterns as they are at this press.
    if (scope.mode !== 'selection' && passageSearchScopeFollowsHost(scope)) {
      awaitedScopeSource.current = noteScopeSourceRequest(scope.mode, SOURCE);
      post(scopeSourceRequestType(scope.mode), {});
    }
    post(MessageType.PASSAGE_SEARCH_PLAN_REQUEST, { requestId, question, scopes, organize });
  }, [dropRetryOffer, mint, organize, post, question, scope, scopes]);

  const requestRetryEstimate = React.useCallback(() => {
    if (!result?.files.unsearched?.length || pendingRun.current !== undefined) {
      return;
    }
    const requestId = mint();
    dropPlan();
    pendingRetryPlan.current = requestId;
    setRetryOffer({ status: 'estimating' });
    setRunRefusal(undefined);
    post(MessageType.PASSAGE_SEARCH_PLAN_REQUEST, { requestId, resultId: result.resultId });
  }, [dropPlan, mint, post, result]);

  const handlePlan = React.useCallback((message: PassageSearchPlanMessage) => {
    const payload = message.payload;
    if (!payload?.requestId) {
      return;
    }
    const state: PassageSearchPlanState = payload.status === 'planned'
      ? { status: 'planned', planId: payload.planId, estimate: payload.estimate }
      : { status: 'refused', message: payload.message };
    if (pendingRetryPlan.current === payload.requestId) {
      pendingRetryPlan.current = undefined;
      setRetryOffer(state);
    } else if (pendingPlan.current === payload.requestId) {
      pendingPlan.current = undefined;
      setPlan(state);
    }
  }, []);

  const startRun = React.useCallback((offer: PassageSearchPlanState, resultId?: string) => {
    if (offer.status !== 'planned' || pendingRun.current !== undefined) {
      return;
    }
    const requestId = mint();
    pendingRun.current = requestId;
    pendingOrganizePlan.current = undefined;
    dropPlan();
    dropRetryOffer();
    setRun({ status: 'running', kind: 'search', stopping: false });
    setRunRefusal(undefined);
    setOpenRefusal(undefined);
    setReportOutcome(undefined);
    pendingReport.current = undefined;
    setOrganizeOffer(NO_OFFER);
    post(MessageType.PASSAGE_SEARCH_RUN, { requestId, planId: offer.planId, ...(resultId ? { resultId } : {}) });
  }, [dropPlan, dropRetryOffer, mint, post]);

  const runSearch = React.useCallback(() => startRun(plan), [plan, startRun]);
  const runRetry = React.useCallback(() => {
    if (result) {
      startRun(retryOffer, result.resultId);
    }
  }, [result, retryOffer, startRun]);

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
    dropRetryOffer();
    setRun({ status: 'running', kind: 'organize', stopping: false });
    setRunRefusal(undefined);
    setOrganizeOffer(NO_OFFER);
    post(MessageType.PASSAGE_SEARCH_ORGANIZE_RUN, { requestId, resultId: result.resultId, organizePlanId: organizeOffer.organizePlanId });
  }, [dropRetryOffer, mint, organizeOffer, post, result]);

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
    organize,
    plan,
    run,
    result,
    runRefusal,
    retryOffer,
    organizeOffer,
    openRefusal,
    reportOutcome,

    // Actions
    setQuestion,
    setScopeMode,
    setScopePathText,
    expectScopeSource,
    takeScopeSource,
    abandonScopeSource,
    dropEstimate: dropPlan,
    setOrganize,
    requestEstimate,
    runSearch,
    requestRetryEstimate,
    runRetry,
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
