/** Per-sidebar report browser. Each source change invalidates its issued ids, revisions and pending replies. */
import { randomUUID } from 'node:crypto';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { MessageRouter } from '@handlers/MessageRouter';
import {
  MessageType, SAVED_REPORT_PAGE_SIZE, type SavedReportRow, type SavedReportsRequestMessage,
  type SavedReportsReply, type SavedReportsResult
} from '@messages';
import type { EditorContext } from '@/platform';
import { catalogInferenceRates } from '@providers/CatalogInferenceRates';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';
import type { SavedReports } from '@/application/services/savedReports/SavedReports';
import type { SavedReportAddress } from '@/infrastructure/storage/SavedReportStore';

type Source = NonNullable<Awaited<ReturnType<SavedReports['browserSource']>>>;
type Binding = Source & { sourceKey: string; rows: Map<string, SavedReportRow> };
type Summary = NonNullable<Awaited<ReturnType<SavedReports['list']>>>['entries'][number];

function rowOf(summary: Summary): SavedReportRow {
  const { id, revision, createdAt, origin, toolId, standing, selection, model, costUsd, charges } = summary;
  const cost = charges ? describeInferenceCharges(charges, catalogInferenceRates) : undefined;
  return {
    id, revision, createdAt, origin, toolId, standing,
    model: model.servedModelIds.join(', ') || model.requestedModelId,
    ...(selection && { selection: { startLine: selection.startLine, endLine: selection.endLine } }),
    ...(costUsd !== undefined && { costUsd }),
    ...(cost && { cost })
  };
}

function sameSource(a: SavedReportAddress, b: SavedReportAddress): boolean {
  return a.workspace === b.workspace && (a.kind === 'session'
    ? b.kind === 'session' && a.key === b.key
    : b.kind === 'project' && a.root === b.root && a.relativePath === b.relativePath);
}

export class SavedReportsHandler {
  private binding?: Binding;
  private pending = 0;
  private changesDuringLookup?: Array<{ address: SavedReportAddress; reason: 'saved' | 'save-failed' | 'deleted' }>;
  private tracksEditor = false;
  private editorUri?: string;
  private disposed = false;
  private readonly stop: () => void;

  constructor(private readonly reports: SavedReports, private readonly editor: EditorContext, private readonly post: MessageTransport) {
    const selection = editor.onDidChangeSelection(() => {
      if (this.tracksEditor && this.editorUri !== editor.currentFile?.()?.uriString) { this.invalidate(); }
    });
    const unsubscribe = reports.onChanged(change => {
      if (change.reason === 'source-changed') { this.invalidate(); }
      else if (change.reason === 'deleted' && change.by === this) { /* Its own answer already says so. */ }
      // A save or another surface's delete during a lookup repeats it (PR #504 review).
      else if (this.changesDuringLookup) {
        this.changesDuringLookup.push({ address: change.address, reason: change.reason });
      } else if (this.binding && sameSource(this.binding.address, change.address)) {
        this.send({ kind: 'refresh', reason: change.reason, sourceKey: this.binding.sourceKey });
      }
    });
    this.stop = () => { selection.dispose(); unsubscribe(); };
  }

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.SAVED_REPORTS_REQUEST, this.receive.bind(this));
  }

  dispose(): void {
    this.disposed = true;
    this.binding = undefined;
    this.pending++;
    this.changesDuringLookup = undefined;
    this.stop();
  }

  /** The automatic-saving setting changed. The binding and any open browser stay as they are. */
  savingChanged(): void {
    this.send({ kind: 'saving', savesAutomatically: this.reports.savesAutomatically });
  }

  private send(payload: SavedReportsReply): void {
    if (this.disposed) { return; }
    void Promise.resolve(this.post({
      type: MessageType.SAVED_REPORTS_REPLY, source: 'extension.analysis', timestamp: Date.now(), payload
    })).catch(() => undefined);
  }

  private invalidate(): void {
    this.pending++;
    this.changesDuringLookup = undefined;
    this.binding = undefined;
    this.tracksEditor = false;
    this.send({ kind: 'refresh', reason: 'source-changed' });
  }

  private async receive({ source, payload }: SavedReportsRequestMessage): Promise<void> {
    if (this.disposed || source !== 'webview.analysis.tab' || typeof payload?.requestId !== 'string'
      || !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.requestId)) { return; }
    // Not a lookup: it must leave one in flight alone.
    if (payload.action === 'open-setting') { return this.reports.openSavingSetting(); }
    const ticket = ++this.pending;
    const current = () => ticket === this.pending && !this.disposed;
    this.changesDuringLookup = undefined;
    let result: SavedReportsResult;
    try {
      if (payload.action === 'source') {
        await this.bind(payload, current);
        return;
      }
      result = await this.answer(payload, current);
    } catch { result = { kind: 'failed' }; }
    if (current()) { this.send({ ...result, requestId: payload.requestId }); }
  }

  private async bind(
    payload: Extract<SavedReportsRequestMessage['payload'], { action: 'source' }>, current: () => boolean
  ): Promise<void> {
    this.binding = undefined;
    const { requestId, excerptRef, excerptUri } = payload;
    this.tracksEditor = excerptRef === undefined || this.reports.rootless;
    this.editorUri = this.tracksEditor ? this.editor.currentFile?.()?.uriString : undefined;
    // References last as long as this window's workspace; the sidebar's excerpt outlives them. Its remembered file
    // is only a claim: `browserSource` still needs an unlinked file in an open folder, or the active rootless file.
    const uri = excerptRef === undefined ? this.editorUri : this.reports.sources.resolve(excerptRef) ?? excerptUri;
    if (typeof uri !== 'string' || uri.length > 8192
      || Object.keys(payload).some(key => !['action', 'requestId', 'excerptRef', 'excerptUri'].includes(key))) {
      this.send({ kind: 'unavailable', requestId });
      return;
    }
    // A save, or a delete from another surface, can land after the count snapshot and before
    // the sidebar has a key to refresh. Coalesce matching notifications and repeat only that
    // lookup, keeping the original URI.
    const changes: NonNullable<typeof this.changesDuringLookup> = [];
    this.changesDuringLookup = changes;
    let lastSave: 'saved' | 'save-failed' | undefined;
    try {
      while (current()) {
        changes.length = 0;
        const source = await this.reports.browserSource(uri);
        if (!current()) { return; }
        if (!source || (this.tracksEditor && this.editorUri !== this.editor.currentFile?.()?.uriString)) {
          this.send({ kind: 'unavailable', requestId });
          return;
        }
        const ours = changes.filter(change => sameSource(change.address, source.address));
        for (const { reason } of ours) { if (reason !== 'deleted') { lastSave = reason; } }
        if (ours.length) { continue; }
        this.changesDuringLookup = undefined;
        const sourceKey = randomUUID();
        this.binding = { ...source, sourceKey, rows: new Map() };
        this.send({ kind: 'source', requestId, sourceKey, displayPath: source.displayPath,
          total: source.total, durability: source.address.kind, savesAutomatically: this.reports.savesAutomatically,
          ...(lastSave && { lastSave }),
          ...(source.address.kind === 'session' && { sessionReason: source.address.reason }) });
        return;
      }
    } finally {
      if (current()) { this.changesDuringLookup = undefined; }
    }
  }

  private async answer(
    payload: Exclude<SavedReportsRequestMessage['payload'], { action: 'source' | 'open-setting' }>, current: () => boolean
  ): Promise<SavedReportsResult> {
    const binding = this.binding;
    const viewing = () => current() && this.binding === binding
      && (!this.tracksEditor || this.editorUri === this.editor.currentFile?.()?.uriString);
    if (!binding || payload.sourceKey !== binding.sourceKey || !viewing()) { return { kind: 'changed' }; }
    const { sourceKey, file, displayPath } = binding;
    if (!await this.reports.browserFileAvailable(file, binding.address) || !viewing()) { return { kind: 'changed' }; }
    if (payload.action === 'list') {
      binding.rows.clear();
      if (typeof payload.all !== 'boolean' || !Number.isSafeInteger(payload.page) || payload.page < 1) { return { kind: 'failed' }; }
      const listing = await this.reports.list(file, payload.all);
      if (!listing || !viewing()) { return { kind: 'failed' }; }
      const matching = listing.entries.length;
      const pages = Math.max(1, Math.ceil(matching / SAVED_REPORT_PAGE_SIZE));
      const page = Math.min(payload.page, pages);
      const entries = listing.entries.slice((page - 1) * SAVED_REPORT_PAGE_SIZE, page * SAVED_REPORT_PAGE_SIZE).map(rowOf);
      for (const entry of entries) { binding.rows.set(entry.id, entry); }
      const { unreadable, recoveryNeeded, durability, total } = listing;
      return { kind: 'list', sourceKey, displayPath, all: payload.all, page, pages, matching, total, durability,
        savesAutomatically: this.reports.savesAutomatically,
        ...(binding.address.kind === 'session' && { sessionReason: binding.address.reason }),
        unreadable, recoveryNeeded, entries };
    }
    const entry = binding.rows.get(payload.id);
    if (!entry || entry.revision !== payload.revision) { return { kind: 'changed' }; }
    if (payload.action === 'open') {
      const found = await this.reports.open(file, entry.id);
      return found?.revision === entry.revision && viewing()
        ? { kind: 'open', sourceKey, entry: { ...entry, standing: found.standing }, markdown: found.report.markdown }
        : { kind: 'record-changed', action: 'open', sourceKey };
    }
    if (payload.action === 'delete') {
      binding.rows.delete(entry.id);
      if (await this.reports.delete(file, entry.id, entry.revision, viewing, this)) { return { kind: 'deleted', sourceKey }; }
      return { kind: 'record-changed', action: 'delete', sourceKey };
    }
    return { kind: 'changed' };
  }
}
