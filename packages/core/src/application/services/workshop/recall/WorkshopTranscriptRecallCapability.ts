/**
 * Session recall for one persona turn (ADR 2026-10-05 §1, §7, D9, D11):
 * turns one validated `transcript.*` request into a capability result. The
 * service returns data and the renderers write the text; each operation's
 * adapter owns its limits and what its result records, and this class only
 * dispatches and keeps the manifest rows each result delivered.
 *
 * Recall is deterministic, so a result carries no usage. Cancellation
 * propagates.
 */

import { acceptWorkshopReadDelivery, type StageWorkshopReadDelivery } from '@/application/services/workshop/reads/WorkshopReadWindowFit';
import { workshopDeliveredSavedRefs, workshopSavedRefDelivered } from '@/application/services/workshop/recall/WorkshopDeliveredSavedRefs';
import { isWorkshopLiveSearchHit, WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD } from '@shared/types/workshopCapabilities';
import type { WorkshopOpenTabRef } from '@shared/utils/workshopOpenTabRef';
import type { WorkshopRecallOpenTabLink } from '@/application/services/workshop/recall/WorkshopRecallOpenTabs';
import type { LogSink } from '@/platform';
import type { CapabilityContextWindow, CapabilityDeliveredSource } from '@orchestration/AgentRunContracts';
import type {
  WorkshopCapabilityResult,
  WorkshopTranscriptRecallRequest
} from '@shared/types/workshopCapabilities';
import type { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { runWorkshopRecallCatalog } from '@/application/services/workshop/recall/WorkshopRecallCatalogOperation';
import { runWorkshopRecallSearch } from '@/application/services/workshop/recall/WorkshopRecallSearchOperation';
import { WorkshopRecallReadOperation } from '@/application/services/workshop/recall/WorkshopRecallReadOperation';
import { runWorkshopRecallTodos } from '@/application/services/workshop/recall/WorkshopRecallTodosOperation';
import { runWorkshopRecallBookmarks } from '@/application/services/workshop/recall/WorkshopRecallBookmarksOperation';
import { runWorkshopRecallTabs } from '@/application/services/workshop/recall/WorkshopRecallTabsOperation';
import { runWorkshopRecallReactions } from '@/application/services/workshop/recall/WorkshopRecallReactionsOperation';
import {
  assertNeverRecallValue,
  throwIfRecallTurnAborted,
  WorkshopRecallOperationContext,
  WorkshopRecallOperationOutcome,
  WorkshopTranscriptRecallTurnContext
} from '@/application/services/workshop/recall/WorkshopRecallOperationResults';

export type { WorkshopTranscriptRecallTurnContext } from '@/application/services/workshop/recall/WorkshopRecallOperationResults';

/** The service's seven questions; satisfied by WorkshopTranscriptRecallService. */
export type WorkshopTranscriptRecallPort = Pick<WorkshopTranscriptRecallService, 'catalog' | 'search' | 'read' | 'todos' | 'bookmarks' | 'reactions' | 'openTabs' | 'openTabLink'>;

export class WorkshopTranscriptRecallCapability {
  private readonly liveSearchRefs = new Set<string>();
  /** Saved refs this turn's admitted recall results delivered (ADR 2026-12-04 D12). */
  private readonly savedRefs: { messages: string[]; sessions: string[] } = { messages: [], sessions: [] };
  private readonly sources = new WeakMap<WorkshopCapabilityResult, readonly CapabilityDeliveredSource[]>();
  private readonly context: WorkshopRecallOperationContext;
  private readonly reads: WorkshopRecallReadOperation;

  constructor(
    private readonly recall: WorkshopTranscriptRecallPort,
    private readonly outputChannel: LogSink,
    private readonly turn: WorkshopTranscriptRecallTurnContext,
    now: () => number = Date.now
  ) {
    this.context = { turn, now, log: (line) => this.log(line) };
    this.reads = new WorkshopRecallReadOperation(recall, this.context);
  }

  async fulfill(
    request: WorkshopTranscriptRecallRequest, window?: CapabilityContextWindow, stageDelivery?: StageWorkshopReadDelivery
  ): Promise<WorkshopCapabilityResult> {
    const result = await this.run(request, window, stageDelivery);
    const saved = workshopDeliveredSavedRefs(result.capability, result);
    if (saved.messages.length || saved.sessions.length) {
      (stageDelivery ?? acceptWorkshopReadDelivery)(() => {
        this.savedRefs.messages.push(...saved.messages);
        this.savedRefs.sessions.push(...saved.sessions);
      });
    }
    return result;
  }

  private async run(
    request: WorkshopTranscriptRecallRequest, window?: CapabilityContextWindow, stageDelivery?: StageWorkshopReadDelivery
  ): Promise<WorkshopCapabilityResult> {
    throwIfRecallTurnAborted(this.turn.signal);
    switch (request.capability) {
      case 'transcript.catalog':
        return runWorkshopRecallCatalog(this.recall, this.context, request, window);
      case 'transcript.search': {
        const result = await runWorkshopRecallSearch(this.recall, this.context, request, window);
        const refs = deliveredLiveSearchRefs(result);
        if (refs.length) {
          (stageDelivery ?? acceptWorkshopReadDelivery)(() => refs.forEach(ref => this.liveSearchRefs.add(ref)));
        }
        return result;
      }
      case 'transcript.read':
        return this.recorded(await this.reads.run(request, window, stageDelivery));
      case 'transcript.todos':
        return this.recorded(await runWorkshopRecallTodos(this.recall, this.context, request));
      case 'transcript.bookmarks':
        return this.recorded(await runWorkshopRecallBookmarks(this.recall, this.context, request, window));
      case 'transcript.reactions':
        return this.recorded(await runWorkshopRecallReactions(this.recall, this.context, request, window));
      case 'transcript.tabs':
        return runWorkshopRecallTabs(this.recall, this.context, request, window);
      default:
        return assertNeverRecallValue(request);
    }
  }

  wasCurrentSearchRefDelivered(ref: string): boolean {
    return this.liveSearchRefs.has(ref);
  }

  wasSavedRefDelivered(ref: string): boolean {
    return workshopSavedRefDelivered(ref, this.savedRefs);
  }

  /** What a link to an open tab comes to now; the caller has checked it was delivered. */
  openTabLink(ref: WorkshopOpenTabRef): WorkshopRecallOpenTabLink {
    return this.recall.openTabLink(ref);
  }

  /** Manifest rows for what a result put in context: none for a catalog, a search, or a failure. */
  deliveredSources(result: WorkshopCapabilityResult): readonly CapabilityDeliveredSource[] {
    return this.sources.get(result) ?? [];
  }

  private recorded(outcome: WorkshopRecallOperationOutcome): WorkshopCapabilityResult {
    if (outcome.sources) {
      this.sources.set(outcome.result, outcome.sources);
    }
    return outcome.result;
  }

  private log(line: string): void {
    this.outputChannel.appendLine(
      `[WorkshopTranscriptRecallCapability] request=${this.turn.requestId} persona=${this.turn.personaId} ${line}`
    );
  }
}

/** Only whole, fitted rows in an admitted private search result are navigation evidence. */
export function deliveredLiveSearchRefs(result: Pick<WorkshopCapabilityResult, 'status' | 'metadata'>): string[] {
  if ((result.status !== 'success' && result.status !== 'partial')
    || result.metadata?.[WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD] !== 'live-room-search') { return []; }
  const hits = result.metadata.liveSearchHits;
  return Array.isArray(hits) ? hits.filter(isWorkshopLiveSearchHit).map(hit => hit.ref) : [];
}
