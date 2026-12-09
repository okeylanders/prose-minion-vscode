/**
 * The HTML export's diagrams, rendered here for the host (ADR 2026-12-09 D7):
 * the host has no layout engine, so it asks this webview to render each
 * ` ```mermaid ` source, by request id. Each is rendered as the bubble renders
 * it, one at a time, and answered with Mermaid's SVG or the closed reason.
 * The host sanitizes every SVG again before drawing it. Persists nothing.
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopExportDiagram,
  type WorkshopExportDiagramsRequestMessage
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { renderWorkshopMermaid } from '@components/workshop/drawings/workshopMermaidDrawing';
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

export function useWorkshopExportDiagrams(): UseWorkshopExportDiagramsReturn {
  const vscode = useVSCodeApi();

  const handleRequest = React.useCallback((message: WorkshopExportDiagramsRequestMessage) => {
    const { requestId, sources } = message.payload ?? {};
    if (typeof requestId !== 'string' || !Array.isArray(sources)) return;
    void (async () => {
      const diagrams: WorkshopExportDiagram[] = [];
      for (const source of sources.slice(0, PROMPT_BUDGETS.workshopDrawings.exportDiagrams)) {
        const rendered = typeof source === 'string'
          ? await renderWorkshopMermaid(source)
          : { kind: 'not-drawn' as const, reason: 'unreadable' as const };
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
