/**
 * The HTML export's diagrams, rendered here for the host (ADR 2026-12-09 D7):
 * the host has no layout engine, so it asks this webview to render each
 * ` ```mermaid ` source, by request id. Each is rendered as the bubble renders
 * it, one at a time, and answered with Mermaid's SVG or the closed reason.
 * The host sanitizes every SVG again before drawing it. Persists nothing.
 *
 * Each diagram has its own outcome, and the answer always goes back inside
 * the host's wait (release review P3-6): a render still running when the
 * answer is due, and every diagram not yet started, is `not-rendered`, so one
 * slow diagram costs only itself.
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopExportDiagram,
  type WorkshopExportDiagramsRequestMessage
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { renderWorkshopMermaid, type WorkshopMermaidRender } from '@components/workshop/drawings/workshopMermaidDrawing';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

export interface WorkshopExportDiagramsState {
  // Nothing on screen: the export's own status line says how it went.
}

export interface WorkshopExportDiagramsActions {
  handleRequest: (message: WorkshopExportDiagramsRequestMessage) => void;
}

export interface WorkshopExportDiagramsPersistence {
  // Nothing.
}

export type UseWorkshopExportDiagramsReturn = WorkshopExportDiagramsState &
  WorkshopExportDiagramsActions & { persistedState: WorkshopExportDiagramsPersistence };

const SOURCE = 'webview.hooks.useWorkshopExportDiagrams';
/** The answer is sent this long before the host stops waiting, so it arrives in time. */
const EXPORT_ANSWER_MARGIN_MS = 2_000;
const NOT_RENDERED: WorkshopMermaidRender = { kind: 'not-drawn', reason: 'not-rendered' };
const NOT_READABLE: WorkshopMermaidRender = { kind: 'not-drawn', reason: 'unreadable' };

/** A render, or `not-rendered` once `left` milliseconds pass. */
function beforeDue(render: Promise<WorkshopMermaidRender>, left: number): Promise<WorkshopMermaidRender> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(NOT_RENDERED), left);
    render.then(
      (value) => { clearTimeout(timer); resolve(value); },
      () => { clearTimeout(timer); resolve(NOT_RENDERED); }
    );
  });
}

export function useWorkshopExportDiagrams(): UseWorkshopExportDiagramsReturn {
  const vscode = useVSCodeApi();

  const handleRequest = React.useCallback((message: WorkshopExportDiagramsRequestMessage) => {
    const { requestId, sources } = message.payload ?? {};
    if (typeof requestId !== 'string' || !Array.isArray(sources)) return;
    void (async () => {
      const due = Date.now() + PROMPT_BUDGETS.workshopDrawings.exportWaitMs - EXPORT_ANSWER_MARGIN_MS;
      const diagrams: WorkshopExportDiagram[] = [];
      for (const source of sources.slice(0, PROMPT_BUDGETS.workshopDrawings.exportDiagrams)) {
        const left = due - Date.now();
        const rendered = typeof source !== 'string'
          ? NOT_READABLE
          : left <= 0 ? NOT_RENDERED : await beforeDue(renderWorkshopMermaid(source), left);
        diagrams.push(rendered.kind === 'rendered' ? { svg: rendered.svg } : { reason: rendered.reason });
      }
      vscode.postMessage({
        type: MessageType.WORKSHOP_EXPORT_DIAGRAMS_RESULT,
        source: SOURCE,
        payload: { requestId, diagrams },
        timestamp: Date.now()
      });
    })();
  }, [vscode]);

  return { handleRequest, persistedState: {} };
}
