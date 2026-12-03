/**
 * useScansionReport - the Cadence tab's Scansion Report button.
 *
 * The same Scansion writing tool the tools menu runs, on the passage the
 * current measurement froze. The webview names the measurement by id; the
 * host reads its text. The report lands in the Assistant tab like any
 * other writing tool's.
 */

import * as React from 'react';
import { MessageType, type CadenceDrawingView, type CadenceScansionStartedMessage } from '@messages';
import type { VSCodeAPI } from '../../types/vscode';

/**
 * What the Assistant tab records about a run it did not start, for Copy and
 * Save. The excerpt and its source are the host's: the passage exactly as
 * it was measured, never the editor's selection when the report is saved.
 */
export interface ScansionSubmission {
  readonly toolName: 'writing_tools_scansion';
  readonly excerpt: string;
  readonly context: string;
  /** The measurement's own source label; absent for an untitled document. */
  readonly relativePath?: string;
  /** A run another tab started: Copy and Save never fall back to the live selection. */
  readonly external: true;
}

export interface ScansionReportState {
  /** True when a measurement is held and no analysis is running. */
  canRun: boolean;
  /** True while an analysis is loading or streaming, whoever started it. */
  busy: boolean;
  /** What the button will read: the frozen measurement's source, which the live source line may no longer match. */
  sourceLabel: string | undefined;
  /** The latest run started here, as the host described it, for the Assistant tab's Copy and Save. */
  submission: ScansionSubmission | undefined;
}

export interface ScansionReportActions {
  run(): void;
  /** The host's word on what a run reads; taken only for the run this hook is waiting on. */
  handleStarted(message: CadenceScansionStartedMessage): void;
  /** The Assistant tab started a run of its own: this hook's record no longer describes the result. */
  clearSubmission(): void;
}

/** Nothing is persisted: the report is the Assistant tab's result, and the measurement is the host's. */
export type ScansionReportPersistence = Record<string, never>;

export type UseScansionReportReturn = ScansionReportState & ScansionReportActions & { persistedState: ScansionReportPersistence };

export interface ScansionReportInputs {
  vscode: VSCodeAPI;
  measurement: CadenceDrawingView | undefined;
  contextText: string;
  analysisBusy: boolean;
  /** Marks the Assistant tab loading and brings it forward. */
  onStarted(): void;
}

const persistedState: ScansionReportPersistence = {};

export function useScansionReport({ vscode, measurement, contextText, analysisBusy, onStarted }: ScansionReportInputs): UseScansionReportReturn {
  const [submission, setSubmission] = React.useState<ScansionSubmission>();
  const pending = React.useRef<{ snapshotId: string; context: string }>();
  const canRun = Boolean(measurement) && !analysisBusy;

  const run = React.useCallback(() => {
    if (!measurement || analysisBusy) { return; }
    const context = contextText.trim() ? contextText : '';
    pending.current = { snapshotId: measurement.id, context };
    setSubmission(undefined);
    vscode.postMessage({
      type: MessageType.CADENCE_SCANSION_REPORT,
      source: 'webview.metrics.cadence',
      payload: { snapshotId: measurement.id, ...(context && { contextText: context }) },
      timestamp: Date.now()
    });
    onStarted();
  }, [vscode, measurement, contextText, analysisBusy, onStarted]);

  const handleStarted = React.useCallback(({ payload }: CadenceScansionStartedMessage) => {
    const waiting = pending.current;
    if (!waiting || payload?.snapshotId !== waiting.snapshotId) { return; }
    pending.current = undefined;
    setSubmission({
      toolName: 'writing_tools_scansion',
      excerpt: payload.excerpt,
      context: waiting.context,
      ...(payload.sourceLabel && !payload.sourceLabel.startsWith('Untitled') && { relativePath: payload.sourceLabel }),
      external: true
    });
  }, []);

  const clearSubmission = React.useCallback(() => {
    pending.current = undefined;
    setSubmission(undefined);
  }, []);

  return {
    canRun, busy: analysisBusy, sourceLabel: measurement?.source.label, submission,
    run, handleStarted, clearSubmission, persistedState
  };
}
