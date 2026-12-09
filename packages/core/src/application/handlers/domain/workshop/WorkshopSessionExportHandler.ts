/**
 * Transcript-export IPC slice for Workshop.
 *
 * Read-only with respect to the room: it projects the live ledger into a
 * file and never touches session state, so it registers directly rather than
 * behind the mutation gate. It still waits out a session replacement (New,
 * Open, Rewind, Branch) so an export never captures a room mid-swap.
 *
 * A styled-HTML export first asks this panel's webview to render the room's
 * diagrams (ADR 2026-12-09 D7), by request id, and waits at most
 * `exportWaitMs`; what does not come back is drawn as code.
 */

import { MessageRouter } from '@handlers/MessageRouter';
import { MessageTransport } from '@handlers/MessageHandlerContracts';
import { LogSink, ShellService } from '@/platform';
import {
  MessageType,
  WorkshopExportDiagram,
  WorkshopExportDiagramsRequestMessage,
  WorkshopExportDiagramsResultMessage,
  WorkshopExportSessionMessage,
  WorkshopSessionActionResultMessage,
  WorkshopTranscriptExportFormat,
  isWorkshopTranscriptExportFormat
} from '@messages';
import type {
  WorkshopTranscriptExportResult
} from '@/application/services/workshop/export/WorkshopTranscriptExportService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopDrawingRefusal } from '@shared/utils/workshopDrawingPolicy';

const DIAGRAM_REFUSALS: ReadonlySet<WorkshopDrawingRefusal> = new Set<WorkshopDrawingRefusal>([
  'too-large', 'unreadable', 'too-long-diagram', 'unsupported-diagram', 'not-rendered'
]);

interface PendingDiagrams {
  sources: string[];
  resolve: (diagrams: ReadonlyMap<string, WorkshopExportDiagram>) => void;
  timer: ReturnType<typeof setTimeout>;
}
import type {
  WorkshopTranscriptExportPort
} from '@handlers/domain/workshop/WorkshopRouteContracts';

/** The one persistence fact export needs: is a room replacement in flight? */
export interface WorkshopSessionOperationGate {
  isSessionOperationPending(): boolean;
}

const FORMAT_LABELS: Readonly<Record<WorkshopTranscriptExportFormat, string>> = {
  markdown: 'Markdown',
  json: 'JSON',
  html: 'styled HTML'
};

export class WorkshopSessionExportHandler {
  private readonly pendingDiagrams = new Map<string, PendingDiagrams>();
  private diagramRequests = 0;

  constructor(
    private readonly transcriptExport: WorkshopTranscriptExportPort,
    private readonly sessionOperations: WorkshopSessionOperationGate,
    private readonly shell: ShellService,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink
  ) {}

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.WORKSHOP_EXPORT_SESSION, this.handleExportSession.bind(this));
    router.register(MessageType.WORKSHOP_EXPORT_DIAGRAMS_RESULT, this.handleDiagramsResult.bind(this));
  }

  /**
   * Ask this panel's webview to render diagrams; resolves with what came back
   * in time, and never rejects. A post the panel didn't take (a closed or
   * disposed panel: rejected, or answered `false`) settles at once with
   * nothing drawn, rather than waiting out `exportWaitMs` (release review P3-5).
   */
  renderDiagrams(sources: string[]): Promise<ReadonlyMap<string, WorkshopExportDiagram>> {
    this.diagramRequests += 1;
    const requestId = `export-diagrams-${Date.now()}-${this.diagramRequests}`;
    return new Promise((resolve) => {
      const giveUp = (why: string): void => {
        const pending = this.pendingDiagrams.get(requestId);
        if (!pending) return;
        this.pendingDiagrams.delete(requestId);
        clearTimeout(pending.timer);
        this.outputChannel.appendLine(`[WorkshopSessionExportHandler] Diagrams not rendered (${why}) count=${sources.length}`);
        resolve(new Map());
      };
      const timer = setTimeout(() => giveUp('timeout'), PROMPT_BUDGETS.workshopDrawings.exportWaitMs);
      this.pendingDiagrams.set(requestId, { sources, resolve, timer });
      const request: WorkshopExportDiagramsRequestMessage = {
        type: MessageType.WORKSHOP_EXPORT_DIAGRAMS_REQUEST,
        source: 'extension.workshop',
        payload: { requestId, sources },
        timestamp: Date.now()
      };
      try {
        Promise.resolve(this.postMessage(request)).then(
          (delivered) => { if (delivered === false) giveUp('not delivered'); },
          () => giveUp('post failed')
        );
      } catch {
        giveUp('post failed');
      }
    });
  }

  async handleDiagramsResult(message: WorkshopExportDiagramsResultMessage): Promise<void> {
    const requestId = message.payload?.requestId;
    const pending = typeof requestId === 'string' ? this.pendingDiagrams.get(requestId) : undefined;
    if (!pending || typeof requestId !== 'string') return;
    this.pendingDiagrams.delete(requestId);
    clearTimeout(pending.timer);
    const answers = Array.isArray(message.payload.diagrams) ? message.payload.diagrams : [];
    const diagrams = new Map<string, WorkshopExportDiagram>();
    pending.sources.forEach((source, index) => {
      const answer: unknown = answers[index];
      if (answer && typeof answer === 'object' && typeof (answer as { svg?: unknown }).svg === 'string') {
        diagrams.set(source, { svg: (answer as { svg: string }).svg });
      } else if (answer && typeof answer === 'object' && DIAGRAM_REFUSALS.has((answer as { reason: WorkshopDrawingRefusal }).reason)) {
        diagrams.set(source, { reason: (answer as { reason: WorkshopDrawingRefusal }).reason });
      }
    });
    this.outputChannel.appendLine(
      `[WorkshopSessionExportHandler] Diagrams rendered ${[...diagrams.values()].filter((item) => 'svg' in item).length} of ${pending.sources.length}`
    );
    pending.resolve(diagrams);
  }

  async handleExportSession(message: WorkshopExportSessionMessage): Promise<void> {
    if (this.sessionOperations.isSessionOperationPending()) {
      this.postResult(false, 'Wait for the current session change to finish before exporting.');
      return;
    }
    const format = message.payload?.format;
    if (!isWorkshopTranscriptExportFormat(format)) {
      this.postResult(false, 'Choose Markdown, JSON, or styled HTML for the export.');
      return;
    }
    const title = typeof message.payload?.title === 'string' ? message.payload.title : '';
    try {
      const exported = await this.transcriptExport.export({
        format, title, ...(format === 'html' ? { renderDiagrams: (sources: string[]) => this.renderDiagrams(sources) } : {})
      });
      this.outputChannel.appendLine(
        `[WorkshopSessionExportHandler] Exported ${exported.messageCount} messages as ${format}`
      );
      await this.openExport(exported);
      this.postResult(
        true,
        `Exported “${exported.title}” as ${FORMAT_LABELS[format]} to ${exported.relativePath}.`
      );
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[WorkshopSessionExportHandler] Export failed format=${format}`);
      this.postResult(false, details);
    }
  }

  /**
   * Best effort, like Save to notes: the file is written either way. HTML
   * opens where it renders. Markdown and JSON open BESIDE the Workshop, never
   * in its editor group: replacing the panel there hid the retained webview
   * mid-export, and it came back shifted up with its header out of view.
   */
  private async openExport(exported: WorkshopTranscriptExportResult): Promise<void> {
    try {
      if (exported.format === 'html') {
        await this.shell.openFileInDefaultApp(exported.absolutePath);
      } else {
        await this.shell.openFileInEditor(exported.absolutePath, { beside: true });
      }
    } catch {
      this.outputChannel.appendLine(
        `[WorkshopSessionExportHandler] Exported but could not open format=${exported.format}`
      );
    }
  }

  private postResult(ok: boolean, message: string): void {
    const result: WorkshopSessionActionResultMessage = {
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      source: 'extension.workshop',
      payload: { action: 'export', ok, message },
      timestamp: Date.now()
    };
    void this.postMessage(result);
  }
}
