/**
 * The Reports tab's routes (ADR 2026-12-15, addendum R1–R7): every saved
 * report in the project, for the writer, over the window's one
 * `SavedReports`. One per Workshop panel, built by `WorkshopSliceComposition`.
 *
 * - **Reads and one writer's delete, never behind the session gate.** A
 *   report belongs to a file, not a room (#86 D8): no request names a room
 *   revision, and nothing here changes a session.
 * - **One walk per webview** (`SavedReportWalk`), named by its key. A newer
 *   walk replaces it; a workspace or storage change ends it.
 * - **One page in flight.** A newer page or `cancel` stops the older at its
 *   next record, and a stopped page answers nothing. A page never stops a
 *   search, nor a search a page: `cancel` with `only` stops just one.
 * - **Every request names a webview-minted `requestId`**, echoed in its
 *   answer. A request without one is ignored; a malformed one answers
 *   `failed`.
 * - **Pushes** (`refresh`) while a walk is open: `workspace` ends the walk;
 *   `saved` and `deleted-elsewhere` leave it as read. This tab's own delete
 *   is not pushed back to it.
 *
 * - **The text search** (`search`, addendum R8) reads report bodies on the
 *   host and answers ids and bounded snippets; one search in flight, a newer
 *   one or `cancel` stops the older, which answers nothing.
 *
 * Logs carry the action, counts and closed outcomes: never a query, a
 * snippet, a path, a file name, a label or report text. A thrown error is
 * not logged.
 */

import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { LogSink } from '@/platform';
import {
  MessageType,
  type WorkshopReportBrowserReply,
  type WorkshopReportBrowserReplyMessage,
  type WorkshopReportBrowserRequestMessage,
  type WorkshopReportBrowserResult
} from '@messages';
import type { SavedReports } from '@/application/services/savedReports/SavedReports';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { foldSearchQuery } from '@shared/utils/foldedTextSearch';
import { SavedReportWalk } from '@/application/services/savedReports/SavedReportWalk';

/** What the tab needs of the window's `SavedReports`. */
export type WorkshopReportBrowserPorts = Pick<SavedReports,
  | 'browseTree' | 'snapshotTreeFolder' | 'readTreeRecord' | 'reportFile' | 'sessionLabel' | 'treeAddress'
  | 'sessionAddress' | 'workspaceVersion' | 'openAt' | 'deleteAt' | 'openReportFile' | 'onChanged' | 'readReportBody' | 'savesAutomatically' | 'openSavingSetting'>;

const LOG = '[WorkshopReportBrowserHandler]';
const REQUEST_ID = /^[A-Za-z0-9_-]{1,128}$/;
const KEY = /^[0-9a-f-]{36}$/;
const REVISION = /^[0-9a-f]{64}$/;

const isKey = (value: unknown): value is string => typeof value === 'string' && KEY.test(value);

export class WorkshopReportBrowserHandler {
  private walk?: SavedReportWalk;
  /** Moves with every page, cancel and walk change: a page whose ticket moved stops. */
  private ticket = 0;
  /** Moves with every search and cancel: a search whose ticket moved stops and answers nothing. */
  private searchTicket = 0;
  private disposed = false;
  private readonly unsubscribe: () => void;

  constructor(
    private readonly reports: WorkshopReportBrowserPorts | undefined,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink
  ) {
    this.unsubscribe = reports?.onChanged((change) => {
      if (!this.walk || this.disposed) { return; }
      if (change.reason === 'source-changed') {
        this.walk = undefined;
        this.ticket++;
        this.push('workspace');
      } else if (change.reason === 'saved') {
        this.push('saved');
      } else if (change.reason === 'deleted' && change.by !== this) {
        this.push('deleted-elsewhere');
      }
    }) ?? (() => undefined);
  }

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.WORKSHOP_REPORT_BROWSER_REQUEST, this.handleRequest.bind(this));
  }

  dispose(): void {
    this.disposed = true;
    this.walk = undefined;
    this.ticket++;
    this.unsubscribe();
  }

  async handleRequest(message: WorkshopReportBrowserRequestMessage): Promise<void> {
    const payload = message.payload as unknown as Record<string, unknown> | undefined;
    const requestId = payload?.requestId;
    if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) {
      this.log('ignored a request with no request id');
      return;
    }
    if (this.disposed) { return; }
    const action = payload?.action;
    if (action === 'cancel') {
      // `only` stops one of the two; anything else stops both.
      const only = payload?.only;
      if (only !== 'search') { this.ticket++; }
      if (only !== 'page') { this.searchTicket++; }
      return;
    }
    if (action === 'open-setting') { await this.reports?.openSavingSetting(); return; }
    let result: WorkshopReportBrowserResult | undefined;
    try {
      result = !this.reports ? { kind: 'failed' }
        : action === 'page' ? await this.page(this.reports, payload?.walkKey)
          : action === 'open' || action === 'delete' ? await this.row(this.reports, action, payload)
            : action === 'open-file' ? await this.openFile(this.reports, payload)
              : action === 'search' ? await this.search(payload)
              : { kind: 'failed' };
    } catch {
      this.log(`${typeof action === 'string' ? action : 'request'} outcome=failed`);
      result = { kind: 'failed' };
    }
    if (result && !this.disposed) { this.send({ ...result, requestId }); }
  }

  private async page(reports: WorkshopReportBrowserPorts, walkKey: unknown): Promise<WorkshopReportBrowserResult | undefined> {
    const ticket = ++this.ticket;
    const stopped = () => ticket !== this.ticket || this.disposed;
    let walk = this.walk;
    if (walkKey === null) {
      this.walk = undefined;
      const browse = await reports.browseTree();
      if (stopped()) { return undefined; }
      if (!browse) {
        this.log('page outcome=failed reason=unavailable');
        return { kind: 'failed' };
      }
      walk = this.walk = new SavedReportWalk(reports, browse);
    } else if (!isKey(walkKey) || !walk || walk.key !== walkKey) {
      return { kind: 'expired' };
    }
    const page = await walk.page(() => stopped() || this.walk !== walk);
    if (!page) {
      this.log('page outcome=stopped');
      return undefined;
    }
    if (page.kind === 'expired' || this.walk !== walk) {
      if (this.walk === walk) { this.walk = undefined; }
      this.log('page outcome=expired');
      return { kind: 'expired' };
    }
    const { coverage } = page;
    this.log(`page outcome=sent storage=${walk.durability} files=${page.files.length} rows=${page.rows} bytes=${page.bytes} `
      + `read=${coverage.filesRead} listed=${coverage.filesListed} cut=${coverage.listingCut} unreadable=${coverage.unreadable} `
      + `recovery=${coverage.recoveryNeeded} done=${coverage.done}`);
    const sessionReason = walk.sessionReason;
    return {
      kind: 'page', walkKey: walk.key, files: page.files, coverage, durability: walk.durability,
      ...(sessionReason && { sessionReason }), ...(!reports.savesAutomatically && { savingOff: true as const })
    };
  }

  /** The walk a request names, alive; anything else is expired. */
  private named(walkKey: unknown): SavedReportWalk | undefined {
    const walk = this.walk;
    return walk && isKey(walkKey) && walk.key === walkKey && walk.alive ? walk : undefined;
  }

  private async row(
    reports: WorkshopReportBrowserPorts, action: 'open' | 'delete', payload: Record<string, unknown> | undefined
  ): Promise<WorkshopReportBrowserResult> {
    const walk = this.named(payload?.walkKey);
    if (!walk) { return { kind: 'expired' }; }
    const { id, revision } = payload ?? {};
    if (!isKey(id) || typeof revision !== 'string' || !REVISION.test(revision)) { return { kind: 'failed' }; }
    const issued = walk.row(id, revision);
    const changed = { kind: 'record-changed' as const, walkKey: walk.key, id, action };
    if (!issued) {
      this.log(`${action} outcome=record-changed reason=not-issued`);
      return changed;
    }
    if (action === 'open') {
      const found = await reports.openAt(issued.address, id, issued.file);
      if (!found || found.revision !== revision || this.walk !== walk) {
        this.log('open outcome=record-changed');
        return changed;
      }
      const currentId = found.standing === 'current' ? undefined : walk.currentOf(id);
      this.log(`open outcome=sent standing=${found.standing}`);
      return {
        kind: 'open', walkKey: walk.key, row: { ...issued.row, standing: found.standing }, markdown: found.report.markdown,
        ...(currentId && { currentId })
      };
    }
    const deleted = await reports.deleteAt(issued.address, id, revision,
      () => !this.disposed && this.walk === walk && walk.alive, this);
    if (!deleted) {
      this.log('delete outcome=record-changed');
      return changed;
    }
    walk.forget(id);
    this.log('delete outcome=deleted');
    return { kind: 'deleted', walkKey: walk.key, id };
  }

  /**
   * Report text on the host (addendum R8): folded, plain substring, the query
   * clipped not refused. Answers ids, bounded snippets, rows for hits a page
   * hasn't sent, and coverage; never a body. Nothing of the query is logged.
   */
  private async search(payload: Record<string, unknown> | undefined): Promise<WorkshopReportBrowserResult | undefined> {
    const ticket = ++this.searchTicket;
    const walk = this.named(payload?.walkKey);
    if (!walk) { return { kind: 'expired' }; }
    const { query, continueFrom } = payload ?? {};
    if (typeof query !== 'string' || (continueFrom !== undefined && !isKey(continueFrom))) { return { kind: 'failed' }; }
    const folded = foldSearchQuery(query, PROMPT_BUDGETS.savedReportsBrowser.queryCharacters);
    if (folded.length === 0) {
      return { kind: 'search', walkKey: walk.key, matches: [], files: [],
        coverage: { filesSearched: 0, filesListed: 0, reportsSearched: 0, changed: 0 } };
    }
    const found = await walk.search(folded, continueFrom, () => ticket !== this.searchTicket || this.disposed || this.walk !== walk);
    if (!found) {
      this.log('search outcome=stopped');
      return undefined;
    }
    if (found.kind === 'expired') {
      this.log('search outcome=expired');
      return { kind: 'expired' };
    }
    if (found.kind === 'refused') {
      this.log('search outcome=refused reason=continuation');
      return { kind: 'failed' };
    }
    const { coverage } = found;
    this.log(`search outcome=sent reports=${coverage.reportsSearched} matches=${found.matches.length} files=${found.files.length} `
      + `bytes=${found.bytes} searched=${coverage.filesSearched} listed=${coverage.filesListed} changed=${coverage.changed} `
      + `stopped=${coverage.stopped ?? 'none'}`);
    return {
      kind: 'search', walkKey: walk.key, matches: found.matches, files: found.files, coverage,
      ...(found.continueFrom && { continueFrom: found.continueFrom })
    };
  }

  private async openFile(reports: WorkshopReportBrowserPorts, payload: Record<string, unknown> | undefined): Promise<WorkshopReportBrowserResult> {
    const walk = this.named(payload?.walkKey);
    if (!walk) { return { kind: 'expired' }; }
    const fileKey = payload?.fileKey;
    const file = isKey(fileKey) ? walk.file(fileKey) : undefined;
    if (!file || !isKey(fileKey)) { return { kind: 'failed' }; }
    const reason = await reports.openReportFile(file);
    if (reason === 'opened') {
      this.log('open-file outcome=opened');
      return { kind: 'opened', walkKey: walk.key, fileKey };
    }
    this.log(`open-file outcome=unavailable reason=${reason}`);
    return { kind: 'file-unavailable', walkKey: walk.key, fileKey, reason };
  }

  /** The automatic-saving setting changed. The list stays as read. */
  savingChanged(): void {
    if (this.walk && this.reports) { this.send({ kind: 'saving', off: !this.reports.savesAutomatically }); }
  }

  private push(reason: 'workspace' | 'saved' | 'deleted-elsewhere'): void {
    this.log(`refresh reason=${reason}`);
    this.send({ kind: 'refresh', reason });
  }

  private send(payload: WorkshopReportBrowserReply): void {
    if (this.disposed) { return; }
    const reply: WorkshopReportBrowserReplyMessage = {
      type: MessageType.WORKSHOP_REPORT_BROWSER_REPLY,
      source: 'extension.workshop',
      payload,
      timestamp: Date.now()
    };
    void Promise.resolve(this.postMessage(reply)).catch(() => undefined);
  }

  private log(line: string): void {
    try { this.outputChannel.appendLine(`${LOG} ${line}`); } catch { /* output closed */ }
  }
}
