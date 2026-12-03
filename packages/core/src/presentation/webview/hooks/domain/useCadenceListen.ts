import * as React from 'react';
import {
  MessageType, type CadenceDrawingView, type CadenceListenEstimateMessage, type CadenceListenEstimateRefusal,
  type CadenceListenPlanPayload, type CadenceListenProgressMessage, type CadenceListenReading, type CadenceListenResultMessage,
  type CadenceListenResultPayload, type CadenceListenRunPayload, type CadenceListenStance
} from '@messages';
import type { AppMessagePort } from '../../ports/AppMessagePort';

export type CadenceListenPlan =
  | { status: 'idle' | 'pricing' }
  | { status: 'ready'; model: string; estimatedOutputTokens?: number; usd?: number }
  | { status: 'refused'; reason: CadenceListenEstimateRefusal };

export type CadenceClaimFilter = 'all' | CadenceListenStance;

export interface CadenceListenState {
  listenPlan: CadenceListenPlan;
  listenRun: 'idle' | 'running' | 'stopping';
  listenResult: CadenceListenResultPayload | undefined;
  listenReading: CadenceListenReading | undefined;
  earlierReading: boolean;
  listenAgain: boolean;
  priceChanged: boolean;
  claimFilter: CadenceClaimFilter;
  litClaim: number | undefined;
}

export interface CadenceListenActions {
  startListen(): void;
  stopListen(): void;
  isListenRunning(): boolean;
  handleListenEstimate(message: CadenceListenEstimateMessage): void;
  handleListenProgress(message: CadenceListenProgressMessage): void;
  handleListenResult(message: CadenceListenResultMessage): void;
  setClaimFilter(filter: CadenceClaimFilter): void;
  selectClaim(ordinal: number): void;
  toggleClaim(ordinal: number): void;
  clearClaim(): void;
}

/** Estimates, readings, and claim navigation last only for the current window. */
export type CadenceListenPersistence = Record<string, never>;

export type UseCadenceListenReturn = CadenceListenState & CadenceListenActions & {
  persistedState: CadenceListenPersistence;
};

interface ListenOptions {
  readonly vscode: Pick<AppMessagePort, 'postMessage'>;
  readonly nextId: () => string;
  readonly canStart: (snapshotId: string) => boolean;
  readonly measurement?: CadenceDrawingView;
  readonly model?: string;
  readonly confirmedModel?: string;
  readonly credentialRevision?: string | number | boolean;
}

function isRun(reply: CadenceListenRunPayload, run?: CadenceListenRunPayload): boolean {
  return !!run && reply.requestId === run.requestId && reply.snapshotId === run.snapshotId
    && reply.runId === run.runId && reply.planKey === run.planKey;
}

/** Listen has its own paid run. Previewing, selecting a claim and estimating never dispatch a run. */
export function useCadenceListen({ vscode, nextId, canStart, measurement, model, confirmedModel, credentialRevision }: ListenOptions): UseCadenceListenReturn {
  const snapshotId = measurement?.id;
  const [listenPlan, setPlan] = React.useState<CadenceListenPlan>({ status: 'idle' });
  const [phase, setPhase] = React.useState<'idle' | 'starting' | 'running' | 'stopping'>('idle');
  const [listenResult, setResult] = React.useState<CadenceListenResultPayload>();
  const [claimedBefore, setClaimedBefore] = React.useState(false);
  const [claimFilter, setFilter] = React.useState<CadenceClaimFilter>('all');
  const [litClaim, setLit] = React.useState<number>();
  const [priceCycle, reprice] = React.useReducer((n: number) => n + 1, 0);

  const pending = React.useRef<CadenceListenPlanPayload>();
  const offer = React.useRef<{ snapshotId: string; planKey: string }>();
  const active = React.useRef<CadenceListenRunPayload>();
  const stopping = React.useRef(false);
  const retriedModel = React.useRef(false);
  const previouslyConfirmed = React.useRef(confirmedModel);
  const live = React.useRef(true);
  const isListenRunning = React.useCallback(() => !!active.current, []);

  React.useLayoutEffect(() => {
    retriedModel.current = false;
  }, [snapshotId, model, confirmedModel, credentialRevision]);

  React.useLayoutEffect(() => {
    const previous = previouslyConfirmed.current;
    previouslyConfirmed.current = confirmedModel;
    if (previous && confirmedModel && previous !== confirmedModel) {
      setResult(result => result?.status === 'failed' || result?.status === 'stopped' ? undefined : result);
    }
  }, [confirmedModel]);

  React.useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      pending.current = undefined;
      offer.current = undefined;
      active.current = undefined;
    };
  }, []);

  React.useLayoutEffect(() => {
    pending.current = undefined;
    offer.current = undefined;
    if (!snapshotId || active.current) {
      setPlan({ status: 'idle' });
      return;
    }
    setPlan({ status: 'pricing' });
    if (model && confirmedModel && model !== confirmedModel) { return; }
    const payload = { requestId: nextId(), snapshotId };
    pending.current = payload;
    vscode.postMessage({ type: MessageType.CADENCE_LISTEN_PLAN, source: 'webview.metrics.cadence', payload, timestamp: Date.now() });
  }, [vscode, nextId, snapshotId, model, confirmedModel, credentialRevision, priceCycle]);

  const handleListenEstimate = React.useCallback(({ payload }: CadenceListenEstimateMessage) => {
    if (!live.current || pending.current?.requestId !== payload.requestId || pending.current.snapshotId !== payload.snapshotId) { return; }
    pending.current = undefined;
    if (payload.status === 'refused') {
      setPlan({ status: 'refused', reason: payload.reason });
    } else if (!model || model === payload.model) {
      offer.current = { planKey: payload.planKey, snapshotId: payload.snapshotId };
      setPlan({ status: 'ready', model: payload.model, estimatedOutputTokens: payload.estimatedOutputTokens, usd: payload.usd });
    } else if (confirmedModel === model) {
      // A confirmed selection may cross a plan already in flight. Retry once after confirmation.
      if (retriedModel.current) { setPlan({ status: 'refused', reason: 'unavailable' }); }
      else { retriedModel.current = true; reprice(); }
    }
  }, [model, confirmedModel]);

  const startListen = React.useCallback(() => {
    const priced = offer.current;
    if (!live.current || !priced || active.current || !canStart(priced.snapshotId)) { return; }
    const payload = { requestId: nextId(), ...priced, runId: nextId() };
    active.current = payload;
    offer.current = undefined;
    stopping.current = false;
    setPlan({ status: 'idle' });
    setPhase('starting');
    setResult(undefined);
    setLit(undefined);
    setFilter('all');
    vscode.postMessage({ type: MessageType.CADENCE_LISTEN_RUN, source: 'webview.metrics.cadence', payload, timestamp: Date.now() });
  }, [vscode, nextId, canStart]);

  const stopListen = React.useCallback(() => {
    const run = active.current;
    if (!live.current || !run || stopping.current) { return; }
    stopping.current = true;
    setPhase('stopping');
    const payload = { requestId: nextId(), snapshotId: run.snapshotId, runId: run.runId };
    vscode.postMessage({ type: MessageType.CADENCE_LISTEN_STOP, source: 'webview.metrics.cadence', payload, timestamp: Date.now() });
  }, [vscode, nextId]);

  const handleListenProgress = React.useCallback(({ payload }: CadenceListenProgressMessage) => {
    if (live.current && isRun(payload, active.current) && !stopping.current) { setPhase('running'); }
  }, []);

  const handleListenResult = React.useCallback(({ payload }: CadenceListenResultMessage) => {
    const run = active.current;
    if (!live.current || !run || !isRun(payload, run)) { return; }
    active.current = undefined;
    const stopped = stopping.current;
    stopping.current = false;
    setPhase('idle');
    setResult(stopped && payload.status === 'read' ? { ...run, status: 'stopped' } : payload);
    if (payload.status !== 'priceChanged') { setClaimedBefore(true); }
    // The host consumed this plan. A retry always needs a fresh estimate and an explicit press.
    reprice();
  }, []);

  const listenReading = listenResult?.status === 'read' ? listenResult.reading : undefined;
  const earlierReading = !!listenReading && listenReading.measurementIdentity !== measurement?.measurementIdentity;
  React.useEffect(() => {
    if (earlierReading) { setLit(undefined); }
  }, [earlierReading]);
  const setClaimFilter = React.useCallback((filter: CadenceClaimFilter) => {
    setFilter(filter);
    setLit(current => current && filter !== 'all' && listenReading?.claims[current - 1]?.stance !== filter ? undefined : current);
  }, [listenReading]);
  const selectClaim = React.useCallback((ordinal: number) => {
    const claim = listenReading?.claims[ordinal - 1];
    if (earlierReading || !claim) { return; }
    if (claimFilter !== 'all' && claim.stance !== claimFilter) { setFilter('all'); }
    setLit(ordinal);
  }, [listenReading, earlierReading, claimFilter]);
  const toggleClaim = React.useCallback((ordinal: number) => {
    if (ordinal === litClaim) { setLit(undefined); }
    else { selectClaim(ordinal); }
  }, [selectClaim, litClaim]);
  const clearClaim = React.useCallback(() => setLit(undefined), []);

  return {
    listenPlan, listenRun: phase === 'starting' ? 'running' as const : phase, listenResult, listenReading,
    earlierReading, listenAgain: claimedBefore, priceChanged: listenResult?.status === 'priceChanged',
    startListen, stopListen, handleListenEstimate, handleListenProgress, handleListenResult,
    claimFilter, setClaimFilter, litClaim: earlierReading ? undefined : litClaim, selectClaim, toggleClaim, clearClaim, isListenRunning,
    persistedState: {}
  };
}
