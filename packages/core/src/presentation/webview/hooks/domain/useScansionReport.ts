/**
 * useScansionReport - the Cadence tab's Scansion Report button.
 *
 * The same Scansion writing tool the tools menu runs, on the passage the
 * current measurement froze. The webview names the measurement by id; the
 * host reads its text. The report lands in the Assistant tab like any
 * other writing tool's.
 */

import * as React from 'react';
import { MessageType, type CadenceDrawingView } from '@messages';
import type { VSCodeAPI } from '../../types/vscode';

/** What the Assistant tab records about a run it did not start, for Copy and Save. */
export interface ScansionSubmission {
  readonly toolName: 'writing_tools_scansion';
  readonly excerpt: string;
  readonly context: string;
  readonly relativePath?: string;
}

export interface ScansionReportState {
  /** True when a measurement is held and no analysis is running. */
  canRun: boolean;
  /** True while an analysis is loading or streaming, whoever started it. */
  busy: boolean;
  /** The latest run started here, for the Assistant tab's Copy and Save. */
  submission: ScansionSubmission | undefined;
}

export interface ScansionReportActions {
  run(): void;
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
  const canRun = Boolean(measurement) && !analysisBusy;

  const run = React.useCallback(() => {
    if (!measurement || analysisBusy) { return; }
    const context = contextText.trim() ? contextText : '';
    setSubmission({
      toolName: 'writing_tools_scansion',
      excerpt: measurement.sentences.map(sentence => sentence.text.trim()).join(' '),
      context,
      ...(measurement.source.fileName !== 'Untitled' && { relativePath: measurement.source.fileName })
    });
    vscode.postMessage({
      type: MessageType.CADENCE_SCANSION_REPORT,
      source: 'webview.metrics.cadence',
      payload: { snapshotId: measurement.id, ...(context && { contextText: context }) },
      timestamp: Date.now()
    });
    onStarted();
  }, [vscode, measurement, contextText, analysisBusy, onStarted]);

  return { canRun, busy: analysisBusy, submission, run, persistedState };
}
