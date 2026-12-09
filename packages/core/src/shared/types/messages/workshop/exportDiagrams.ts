/**
 * The HTML export's diagrams (ADR 2026-12-09 D7). The host has no layout
 * engine, so before it writes a styled-HTML export it asks the open Workshop
 * webview to render the room's ` ```mermaid ` blocks, by request id. The
 * webview answers each with Mermaid's SVG or a closed reason; the host
 * sanitizes every SVG again before it draws one. Bounded by
 * `PROMPT_BUDGETS.workshopDrawings` (`exportDiagrams`, `exportWaitMs`).
 */

import { MessageEnvelope, MessageType } from '../base';
import type { WorkshopDrawingRefusal } from '@shared/utils/workshopDrawingPolicy';

export interface WorkshopExportDiagramsRequestMessage extends MessageEnvelope<{
  requestId: string;
  /** Each diagram's source, distinct, in the order the export meets them. */
  sources: string[];
}> {
  type: MessageType.WORKSHOP_EXPORT_DIAGRAMS_REQUEST;
}

/** One diagram, as the webview rendered it: Mermaid's SVG (not yet sanitized), or why not. */
export type WorkshopExportDiagram =
  | { readonly svg: string }
  | { readonly reason: WorkshopDrawingRefusal };

export interface WorkshopExportDiagramsResultMessage extends MessageEnvelope<{
  requestId: string;
  /** One per source, in the request's order. */
  diagrams: WorkshopExportDiagram[];
}> {
  type: MessageType.WORKSHOP_EXPORT_DIAGRAMS_RESULT;
}
