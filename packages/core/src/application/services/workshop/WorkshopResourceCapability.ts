/**
 * Bounded, allowlisted project-resource operations for one Workshop host
 * turn. Search and read go through the browse catalog; the catalog is the
 * group inventory, from the authoritative listing a passage search reads
 * (`WorkshopResourceCatalog`; ADR 2026-11-20 S46).
 */

import type { StageWorkshopReadDelivery } from '@/application/services/workshop/reads/WorkshopReadWindowFit';
import {
  ContextResourceContent,
  ContextResourceProvider,
  ContextResourceProviderFactory,
  ContextResourceSummary,
  DEFAULT_CONTEXT_GROUPS
} from '@/domain/models/ContextGeneration';
import { LogSink } from '@/platform';
import type { CapabilityContextWindow, CapabilityDeliveredSource } from '@orchestration/AgentRunContracts';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { ContextPathGroup, WorkshopPersonaId } from '@shared/types';
import {
  WorkshopCapabilityRequest,
  WorkshopCapabilityResult
} from '@shared/types/workshopCapabilities';
import { WorkshopResourceGroupAvailability } from './WorkshopCapabilityXmlCodec';
import { sliceUtf8 } from './WorkshopConfiguredResourceLookup';
import { WorkshopResourceReadOperation } from './WorkshopResourceRead';
import { neutralizeWorkshopResourceFence } from './WorkshopResourceReadRenderer';
import { workshopCapabilityPageOf } from './WorkshopCapabilityPaging';
import { workshopResourceRequestSummary, workshopResourceSearchCall } from './WorkshopResourceRequestCopy';
import { runWorkshopResourceCatalog, type WorkshopResourceGroupListing } from './WorkshopResourceCatalog';

/** What the family reads: the browse catalog (search, read, availability) and the authoritative listing (the catalog). */
export type WorkshopResourceSources = ContextResourceProviderFactory & WorkshopResourceGroupListing;

type ResourceRequest = Extract<WorkshopCapabilityRequest, {
  capability: 'resource.catalog' | 'resource.search' | 'resource.read';
}>;

interface ResourceSearchMatch {
  readonly group: ContextPathGroup;
  readonly path: string;
  readonly label: string;
  readonly source: 'catalog' | 'content';
  readonly line?: number;
  readonly context: string;
}

const CATALOG_SEARCH_STOP_WORDS = new Set([
  'a', 'about', 'an', 'and', 'chapter', 'chapters', 'character', 'characters',
  'file', 'files', 'for', 'guide', 'guides', 'info', 'information', 'location',
  'locations', 'md', 'note', 'notes', 'or', 'profile', 'profiles', 'project',
  'scene', 'scenes', 'sheet', 'sheets', 'the', 'txt'
]);

export interface WorkshopResourceTurnContext {
  readonly requestId: string;
  readonly personaId: WorkshopPersonaId;
  readonly signal: AbortSignal;
}

export class WorkshopResourceCapability {
  private providerPromise?: Promise<ContextResourceProvider>;
  private readonly readOperation: WorkshopResourceReadOperation;
  /** Manifest rows, beside each read's result: host-private, never in the card's metadata. */
  private readonly sources = new WeakMap<WorkshopCapabilityResult, readonly CapabilityDeliveredSource[]>();

  constructor(
    private readonly providerFactory: WorkshopResourceSources,
    private readonly outputChannel: LogSink,
    private readonly turn: WorkshopResourceTurnContext
  ) {
    this.readOperation = new WorkshopResourceReadOperation({
      resources: () => this.resources(),
      groupFiles: this.providerFactory,
      load: async (resourcePath) => (await this.provider()).loadResources([resourcePath]),
      throwIfAborted: () => this.throwIfAborted(),
      rejected: (request, error, metadata) => this.rejected(request, error, metadata),
      log: (line) => this.outputChannel.appendLine(
        `[WorkshopResourceCapability] request=${this.turn.requestId} persona=${this.turn.personaId} ${line}`
      )
    });
  }

  async availability(): Promise<WorkshopResourceGroupAvailability[]> {
    const resources = await this.resources();
    const counts = new Map<ContextPathGroup, number>();
    for (const resource of resources) {
      counts.set(resource.group, (counts.get(resource.group) ?? 0) + 1);
    }
    return DEFAULT_CONTEXT_GROUPS
      .filter(group => counts.has(group))
      .map(group => ({ group, fileCount: counts.get(group)! }));
  }

  /**
   * Catalog and search ignore the window. A read is fitted to half the room
   * it leaves (ADR 2026-11-14 D2).
   */
  async fulfill(
    request: ResourceRequest, window?: CapabilityContextWindow, stageDelivery?: StageWorkshopReadDelivery
  ): Promise<WorkshopCapabilityResult> {
    this.throwIfAborted();
    switch (request.capability) {
      case 'resource.catalog':
        return this.catalog(request);
      case 'resource.search':
        return this.search(request);
      case 'resource.read':
        return this.read(request, window, stageDelivery);
      default:
        return this.assertNever(request);
    }
  }

  /**
   * Manifest rows for what a read put in context (D7): one per file that
   * delivered a line, each with its own line range and fingerprint. None
   * for a catalog, a search, or a read that delivered nothing.
   */
  deliveredSources(result: WorkshopCapabilityResult): readonly CapabilityDeliveredSource[] {
    return this.sources.get(result) ?? [];
  }

  private async read(
    request: Extract<ResourceRequest, { capability: 'resource.read' }>,
    window: CapabilityContextWindow | undefined,
    stageDelivery?: StageWorkshopReadDelivery
  ): Promise<WorkshopCapabilityResult> {
    const outcome = await this.readOperation.run(request, window, stageDelivery);
    if (outcome.sources) {
      this.sources.set(outcome.result, outcome.sources);
    }
    return outcome.result;
  }

  private async catalog(
    request: Extract<ResourceRequest, { capability: 'resource.catalog' }>
  ): Promise<WorkshopCapabilityResult> {
    const { result, log } = await runWorkshopResourceCatalog(this.providerFactory, request, () => this.throwIfAborted());
    this.outputChannel.appendLine(`[WorkshopResourceCapability] request=${this.turn.requestId} persona=${this.turn.personaId} ${log}`);
    return result;
  }

  private async search(
    request: Extract<ResourceRequest, { capability: 'resource.search' }>
  ): Promise<WorkshopCapabilityResult> {
    const budgets = PROMPT_BUDGETS.workshopResource;
    const page = request.page ?? 1;
    const offset = (page - 1) * budgets.searchMatches;
    let provider: ContextResourceProvider;
    let entries: ContextResourceSummary[];
    try {
      provider = await this.providerFactory.createProvider(DEFAULT_CONTEXT_GROUPS, 'counts');
      entries = provider.listResources().filter(entry => !request.group || entry.group === request.group);
    } catch {
      this.throwIfAborted();
      this.outputChannel.appendLine(`[WorkshopResourceCapability] capability=resource.search page=${page} outcome=failed`);
      return {
        capability: request.capability, status: 'failed', requestSummary: workshopResourceRequestSummary(request),
        error: 'The live file listing could not be read. Try the search again.'
      };
    }
    this.throwIfAborted();
    const catalogTerms = this.catalogSearchTerms(request.query);
    const query = request.query.toLowerCase();
    const matches: ResourceSearchMatch[] = [];
    const reasons = new Set<string>();
    const incomplete = provider.incompleteGroups;
    if (request.group ? incomplete?.has(request.group) : incomplete?.size) {
      reasons.add('catalog lookup or metadata read failure');
    }
    let bytesScanned = 0;
    let filesScanned = 0;
    let matchingFiles = 0;
    let totalMatches = 0;
    let nameHits = 0;

    // Count every hit, but build context only for the requested page.
    const countAndKeep = (): boolean => {
      totalMatches++;
      return totalMatches > offset && matches.length < budgets.searchMatches;
    };
    for (const [position, entry] of entries.entries()) {
      this.throwIfAborted();
      const terms = new Set(`${entry.path}\n${entry.label}`.toLowerCase().match(/[\p{L}\p{N}_'-]+/gu) ?? []);
      let matched = catalogTerms.some(term => terms.has(term));
      if (matched) {
        nameHits++;
        matchingFiles++;
        if (countAndKeep()) {
          matches.push({
            group: entry.group, path: entry.path, label: entry.label, source: 'catalog',
            context: `Matched configured path or label term(s): ${catalogTerms.join(', ')}`
          });
        }
      }

      if (position >= budgets.searchFiles) {
        reasons.add('file count limit');
        continue;
      }
      const remaining = budgets.searchTotalBytes - bytesScanned;
      const limit = Math.min(budgets.searchFileBytes, remaining);
      const sizeReason = limit === budgets.searchFileBytes ? 'per-file size limit' : 'remaining bytes limit';
      if (remaining <= 0 || entry.sizeBytes > limit) {
        reasons.add(sizeReason);
        continue;
      }

      let resource: ContextResourceContent | undefined;
      try {
        const loaded = await provider.loadResources([entry.path]);
        resource = loaded.find(item => this.resourceKey(item) === this.resourceKey(entry));
      } catch {
        // A failed read leaves a gap. Never pass on the provider's raw error.
      }
      this.throwIfAborted();
      if (!resource) {
        reasons.add('read failure');
        continue;
      }
      const sliced = sliceUtf8(resource.content, limit);
      bytesScanned += sliced.bytes;
      filesScanned++;
      if (sliced.truncated) { reasons.add(sizeReason); }
      const lines = sliced.content.split(/\r?\n/);
      for (const [index, line] of lines.entries()) {
        if (!line.toLowerCase().includes(query)) { continue; }
        if (!matched) {
          matched = true;
          matchingFiles++;
        }
        if (!countAndKeep()) { continue; }
        const start = Math.max(0, index - budgets.searchContextLines);
        matches.push({
          group: resource.group, path: resource.path, label: resource.label, source: 'content',
          line: index + 1,
          context: lines.slice(start, index + budgets.searchContextLines + 1).join('\n').trim()
        });
      }
    }

    const { start, end, pages, next, pastEnd } = workshopCapabilityPageOf(totalMatches, budgets.searchMatches, page);
    const bounded = reasons.size > 0;
    const qualifier = bounded ? 'at least ' : '';
    const range = matches.length
      ? `Matches ${start + 1}–${end} of `
      : pastEnd ? `Page ${page} is past the end. Found ` : 'Found ';
    const unit = matches.length ? '' : totalMatches === 1 ? ' match' : ' matches';
    const totals = `${qualifier}${totalMatches}${unit} in ${qualifier}${matchingFiles} file${matchingFiles === 1 ? '' : 's'}.`;
    const content = [
      `## Project resource search · “${request.query}”`,
      request.group ? `Group: ${request.group}` : 'Group: all configured groups',
      range + totals,
      ...(bounded ? [`Search was bounded (${[...reasons].join(', ')}). Use measure.search for counts.`] : []),
      'Each page searches live files. Edits can shift matches.',
      '',
      ...this.formatSearchMatches(matches),
      ...(next ? ['Next page:', workshopResourceSearchCall(request, next)] : [])
    ].join('\n');
    const status = bounded ? 'partial' : 'success';
    this.outputChannel.appendLine(
      `[WorkshopResourceCapability] capability=resource.search page=${page} matches=${totalMatches} files=${matchingFiles} shown=${matches.length} outcome=${status}`
    );
    return {
      capability: request.capability,
      status,
      requestSummary: request.group
        ? `“${request.query}” in ${request.group}`
        : `“${request.query}” across configured resources`,
      content,
      metadata: {
        group: request.group ?? 'all',
        searchMode: nameHits === 0 ? 'content' : filesScanned ? 'catalog+content' : 'catalog',
        catalogEntriesScanned: entries.length,
        filesScanned,
        configuredFiles: entries.length,
        bytesScanned,
        matchCount: matches.length,
        page, pages, matchingFiles, totalMatches, bounded,
        truncated: bounded || next !== undefined
      }
    };
  }

  private async provider(): Promise<ContextResourceProvider> {
    this.providerPromise ??= this.providerFactory.createProvider(DEFAULT_CONTEXT_GROUPS);
    return this.providerPromise;
  }

  private async resources(): Promise<ContextResourceSummary[]> {
    const resources = (await this.provider()).listResources();
    this.throwIfAborted();
    return resources;
  }

  private catalogSearchTerms(query: string): string[] {
    return (query.toLowerCase().match(/[\p{L}\p{N}_'-]+/gu) ?? [])
      .filter(term => !CATALOG_SEARCH_STOP_WORDS.has(term));
  }

  private formatSearchMatches(matches: readonly ResourceSearchMatch[]): string[] {
    return matches.flatMap(match => match.source === 'catalog'
        ? [
            `### [${match.group}] ${match.path} — ${match.label}`,
            match.context,
            ''
          ]
        : [
            `### [${match.group}] ${match.path}:${match.line} — ${match.label}`,
            '```text',
            this.neutralizeFence(match.context),
            '```',
            ''
          ]);
  }

  private resourceKey(resource: Pick<ContextResourceSummary, 'group' | 'path'>): string {
    return `${resource.group}\0${this.normalizeResourcePath(resource.path)}`;
  }

  private normalizeResourcePath(resourcePath: string): string {
    return resourcePath.toLowerCase();
  }

  private neutralizeFence(value: string): string {
    return neutralizeWorkshopResourceFence(value);
  }

  private rejected(
    request: ResourceRequest,
    error: string,
    metadata?: Readonly<Record<string, unknown>>
  ): WorkshopCapabilityResult {
    this.outputChannel.appendLine(
      `[WorkshopResourceCapability] request=${this.turn.requestId} persona=${this.turn.personaId} ` +
      `capability=${request.capability} rejected=${error}`
    );
    return {
      capability: request.capability,
      status: 'rejected',
      requestSummary: request.capability === 'resource.read'
        ? workshopResourceRequestSummary(request)
        : request.capability === 'resource.search'
          ? request.query
          : request.group ?? 'all',
      error,
      ...(metadata ? { metadata: { ...metadata } } : {})
    };
  }

  private throwIfAborted(): void {
    if (!this.turn.signal.aborted) return;
    const error = this.turn.signal.reason instanceof Error
      ? this.turn.signal.reason
      : new Error('Workshop resource capability cancelled');
    error.name = 'AbortError';
    throw error;
  }

  private assertNever(request: never): never {
    throw new Error(`Unhandled Workshop resource capability: ${JSON.stringify(request)}`);
  }
}
