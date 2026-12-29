/** Window service for the Assistant, Workshop and the writer's file browser (ADR 2026-12-15 D1–D5). */
import { savedReportCharges } from './SavedReportCharges';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AssistantExcerptSource, WorkshopExcerpt, WorkshopToolId } from '@messages';
import type { WorkshopAnalysisInputMode } from '@shared/types/workshopCapabilities';
import type { AnalysisResult } from '@/domain/models/AnalysisResult';
import type { ReportNotSavedReason } from '@shared/constants/reportNotSavedWords';
import { FileType, type Platform } from '@/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import { hostFileIdentity } from '@/infrastructure/context/ContextGroupFiles';
import { inspectWorkspaceResource } from '@/infrastructure/context/inspectWorkspaceResource';
import { assistantSourceDisplayPath } from '@/utils/assistantSourceDisplayPath';
import { isPathWithinRoot } from '@/infrastructure/storage/pathContainment';
import { type SavedReportStore, type SavedReportAddress, type ReportSave } from '@/infrastructure/storage/SavedReportStore';
import { reportDigest, type SavedReportDraft } from '@/infrastructure/storage/SavedReportCodec';
import { SavedReportSources } from './SavedReportSources';
import { reportStanding, verifyReportText, type ReportProvenance } from './SavedReportProvenance';

// The reader owns a fresh cache per operation, shared only across versions of each file.
export type ReportStandings = Map<string, ReturnType<typeof reportStanding>>;

type ReportPorts = Pick<Platform, 'workspace' | 'fileSystem' | 'editor' | 'settings' | 'shell' | 'log'>;
/** Closed, for the log: never a path, a tool's text or an error. `no-source` is text with no file. */
type NotSaved = Exclude<ReportNotSavedReason, 'save-failed'> | 'no-source' | 'saving-off';
export const SAVED_REPORTS_SETTING = { section: 'proseMinion', key: 'reports.saveAutomatically' } as const;
type Origin = SavedReportDraft['origin'];
export interface ReportCapture {
  readonly address: SavedReportAddress;
  readonly provenance: ReportProvenance;
  readonly toolId: WorkshopToolId;
  readonly origin: Origin;
}

/** A capture that can't become a report, with its reason. The writer hears it once the analysis finishes. */
export interface ReportNotSaved { readonly notSaved: NotSaved }
export type ReportAttempt = ReportCapture | ReportNotSaved;
type ReportOutcome = Exclude<ReportSave, { kind: 'withdrawn' }> | { kind: 'withdrawn' | 'not-saved'; reason: NotSaved };

/**
 * What the writer is told of an outcome (D4b). Nothing for a saved report, for text with no file, or while the
 * writer has saving off: that is said once, where reports are listed.
 */
export function reportNotSavedReason(outcome: ReportOutcome | undefined): ReportNotSavedReason | undefined {
  if (outcome?.kind === 'failed') { return 'save-failed'; }
  if (!outcome || !('reason' in outcome) || outcome.reason === 'no-source' || outcome.reason === 'saving-off') { return undefined; }
  return outcome.reason;
}

interface Source {
  readonly uri: string;
  readonly startLine?: number;
  readonly endLine?: number;
}

/** Reject aliases such as a URL fragment or a non-file scheme before touching a file. */
function sourcePath(uri: string): string | undefined {
  // URL normalisation would erase a raw or escaped parent segment.
  if (!uri.startsWith('file:///') || /[\\?#\u0000-\u0020]|%(?:00|2f|5c)/i.test(uri)
    || uri.slice(8).split('/').some(part => !part || /^(?:\.|%2e){1,2}$/i.test(part))) { return undefined; }
  const url = new URL(uri);
  return url.protocol === 'file:' && !url.host && !url.search && !url.hash
    ? fileURLToPath(url) : undefined;
}

type ReportChange =
  | { reason: 'saved' | 'save-failed'; address: SavedReportAddress }
  /** `by` is the view that asked, so it can leave its own delete out of its refresh. */
  | { reason: 'deleted'; address: SavedReportAddress; by?: object }
  | { reason: 'source-changed' };

export class SavedReports {
  readonly sources = new SavedReportSources();
  private announced?: string;
  private readonly changes = new Set<(change: ReportChange) => void>();

  constructor(
    private readonly store: SavedReportStore,
    private readonly ports: ReportPorts,
    private readonly peekBounded: (uri: string, maximumBytes: number) => { text: string } | 'too-large' | undefined
  ) {
    this.store.onStorageChanged = () => this.notify({ reason: 'source-changed' });
  }

  onChanged(listener: (change: ReportChange) => void): () => void {
    this.changes.add(listener);
    return () => this.changes.delete(listener);
  }

  private notify(change: ReportChange): void {
    for (const listener of this.changes) {
      try { listener(change); } catch { /* A closing sidebar cannot undo a committed save. */ }
    }
  }

  get durability(): SavedReportAddress['kind'] { return this.store.durability; }

  private sourcePath(uri: string): string | undefined {
    return sourcePath(uri) ?? this.ports.workspace.reportSource?.(uri)?.uri;
  }

  get workspaceVersion(): number { return this.store.workspaceVersion; }

  private enabled(): boolean {
    const { settings } = this.ports;
    const { section, key } = SAVED_REPORTS_SETTING;
    const user = settings.getUserValue?.<boolean>(section, key);
    return (user === undefined || user === true) && settings.get<boolean>(section, key, true) === true;
  }

  /** What the sidebar tells the writer. A batch's Run saves either way. */
  get savesAutomatically(): boolean { return this.enabled(); }

  async openSavingSetting(): Promise<void> {
    const { section, key } = SAVED_REPORTS_SETTING;
    const { shell } = this.ports;
    try { await shell.openSetting(section + '.' + key); }
    catch {
      void shell.showWarningMessage('Couldn’t open Settings. Search Settings for “' + section + '.' + key + '”.')
        .catch(() => undefined);
    }
  }

  private notSaved(origin: Origin, reason: NotSaved): ReportNotSaved {
    try { this.ports.log.appendLine(`[SavedReports] origin=${origin} outcome=not-saved reason=${reason}`); }
    catch { /* The output closed during a drain. */ }
    return { notSaved: reason };
  }

  private async inspect(file: string) {
    const { workspace, editor, fileSystem } = this.ports;
    const folders = workspace.workspaceFolders();
    if (!path.isAbsolute(file)) {
      const provider = workspace.reportSource?.(file);
      const folder = folders.find(item => provider && item.nonLocal && item.providerRoot === provider.root);
      if (!provider || !folder) { return undefined; }
      const sizeBytes = await provider.size();
      if (sizeBytes === undefined || !Number.isSafeInteger(sizeBytes) || sizeBytes < 0) { return undefined; }
      return { folder, folders, sizeBytes, provider, relative: provider.relativePath };
    }
    const folder = folders.find(item => !item.nonLocal && isPathWithinRoot(item.path, file));
    if (!folder) {
      const active = editor.currentFile?.();
      if (folders.length || !active || hostFileIdentity(active.fsPath) !== hostFileIdentity(file)) { return undefined; }
    }
    const root = folder?.path ?? path.dirname(file);
    // A linked ancestor of a chosen workspace rules out publication. All source descendants must still be link-free.
    const rootType = (await fileSystem.stat(root)).type;
    if (rootType !== FileType.Directory && !(folder && (rootType & FileType.SymbolicLink)
      && this.store.address(file, this.enabled())?.kind === 'session')) { return undefined; }
    const inspected = await inspectWorkspaceResource(fileSystem, root, file);
    if (inspected.kind !== 'ok' || inspected.fileType !== FileType.File || !Number.isSafeInteger(inspected.sizeBytes)
      || inspected.sizeBytes < 0) { return undefined; }
    return { folder, folders, sizeBytes: inspected.sizeBytes, relative: path.relative(root, file).split(path.sep).join('/') };
  }

  /** A rootless file is available only while its editor remains the host's current file. */
  get rootless(): boolean { return this.ports.workspace.workspaceFolders().length === 0; }

  /** Recheck file metadata before each browser command, even for a previously valid source. */
  async browserFileAvailable(file: string, address: SavedReportAddress): Promise<boolean> {
    const source = await this.inspect(file).catch(() => undefined);
    const latest = this.store.address(file, this.enabled());
    return !!source && this.store.current(address) && (address.kind === 'session'
      ? latest?.kind === 'session' && latest.key === address.key
      : latest?.kind === 'project' && latest.relativePath === address.relativePath);
  }

  /** The label from a view never chooses a file. Resolve a host source and count only valid records. */
  async browserSource(uri: string) {
    const file = this.sourcePath(uri);
    if (!file) { return undefined; }
    const address = this.store.address(file, this.enabled());
    if (!address) { return undefined; }
    const source = await this.inspect(file);
    if (!source || !this.store.current(address)) { return undefined; }
    const prefix = source.folders.length > 1 && source.folder ? source.folder.name + '/' : '';
    const displayPath = assistantSourceDisplayPath(prefix + source.relative);
    if (!displayPath) { return undefined; }
    const listing = await this.store.list(address);
    if (!listing) { throw new Error('listing-unavailable'); }
    return { file, address, displayPath, total: listing.entries.length };
  }

  private async savedText(file: string): Promise<string | undefined> {
    const inspected = await this.inspect(file);
    const max = PROMPT_BUDGETS.fileExcerpt.bytes;
    if (!inspected || inspected.sizeBytes > max) { return undefined; }
    const { fileSystem } = this.ports;
    const bytes = await (inspected.provider?.read() ?? fileSystem.readFileBounded?.(file, max) ?? fileSystem.readFile(file));
    return bytes !== 'too-large' && bytes.byteLength === inspected.sizeBytes ? new TextDecoder('utf-8', { fatal: true }).decode(bytes) : undefined;
  }

  /** Only a host-verified file pin may stand for a complete file. */
  batchPin(excerpt: WorkshopExcerpt) {
    if (excerpt.source.kind !== 'file' || excerpt.truncation || !excerpt.sourceFingerprint) { return undefined; }
    const file = this.sourcePath(excerpt.source.sourceUri);
    if (!file) { return undefined; }
    // A persisted pin label can be stale. Derive the disclosed target from the same URI as the read.
    const { workspace } = this.ports;
    const roots = workspace.workspaceFolders();
    const provider = path.isAbsolute(file) ? undefined : workspace.reportSource?.(file);
    const root = roots.find(folder => provider
      ? folder.nonLocal && folder.providerRoot === provider.root
      : !folder.nonLocal && isPathWithinRoot(folder.path, file));
    if ((!root && roots.length) || (!provider && !path.isAbsolute(file))) { return undefined; }
    const relative = provider?.relativePath ?? path.relative(root?.path ?? path.dirname(file), file).split(path.sep).join('/');
    const label = roots.length > 1 && root ? root.name + '/' + relative : relative;
    return { file, identity: provider ? file : hostFileIdentity(file), label };
  }

  /** Explicit Run authorizes its own saves. A read never consults or writes the automatic preference. */
  async batchSource(file: string, pinned?: WorkshopExcerpt) {
    const address = this.store.address(file);
    if (!address) { throw new Error('source-unavailable'); }
    const inspected = await this.inspect(file);
    if (!inspected || inspected.folders.some(item => item.nonLocal && path.isAbsolute(file) && isPathWithinRoot(item.path, file))) {
      throw new Error('source-unavailable');
    }
    const limit = PROMPT_BUDGETS.fileExcerpt.bytes;
    if (inspected.sizeBytes > limit) {
      if (pinned) { throw new Error('pin-unavailable'); }
      return 'too-large' as const;
    }
    const fs = this.ports.fileSystem;
    const bytes = await (inspected.provider?.read() ?? fs.readFileBounded?.(file, limit) ?? fs.readFile(file));
    if (bytes === 'too-large' || bytes.byteLength !== inspected.sizeBytes || !this.store.current(address)) {
      throw new Error('source-changed');
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (pinned && (pinned.text.replace(/^\uFEFF/, '') !== text || pinned.sourceFingerprint !== reportDigest(bytes))) {
      throw new Error('pin-changed');
    }
    const provenance = verifyReportText(text, text, {}, 'file');
    if (!provenance) { throw new Error('source-unavailable'); }
    return { address, provenance, text };
  }

  private async capture(
    toolId: WorkshopToolId, origin: Origin, source: Source, text: string, mode: 'auto' | 'file' | 'selection',
    savedFile = false
  ): Promise<ReportAttempt> {
    const unavailable = () => this.notSaved(origin, 'source-unavailable');
    try {
      if (!this.enabled()) { return this.notSaved(origin, 'saving-off'); }
      // A document never saved has an address in the editor, and no file.
      if (/^untitled:/i.test(source.uri)) { return this.notSaved(origin, 'no-source'); }
      const absolute = this.sourcePath(source.uri);
      if (!absolute) { return unavailable(); }
      const address = this.store.address(absolute);
      if (!address) { return unavailable(); }
      const disk = await this.savedText(absolute);
      if (disk === undefined || !this.store.current(address)) { return unavailable(); }
      const live = savedFile ? undefined : this.peekBounded(source.uri, PROMPT_BUDGETS.fileExcerpt.bytes);
      if (live === 'too-large') { return unavailable(); }
      const provenance = verifyReportText(live?.text ?? disk, text, source, mode);
      if (provenance && live && reportStanding(disk)(provenance) !== 'current') { provenance.unsaved = true; }
      return provenance ? { address, toolId, origin, provenance } : this.notSaved(origin, 'text-mismatch');
    } catch { return unavailable(); }
  }

  async assistant(
    toolId: WorkshopToolId, source: Omit<AssistantExcerptSource, 'uri'> & { uri?: string } | undefined, text: string,
    measured?: ReturnType<CadenceSnapshots['reportSource']>
  ): Promise<ReportAttempt> {
    if (measured) {
      return this.capture(toolId, 'assistant', measured, text, measured.choice === 'selection' ? 'selection' : 'file');
    }
    if (!source?.uri) { return this.notSaved('assistant', 'no-source'); }
    // The writer edited it in the box, or a search found it by its words alone.
    if (source.lineLayoutVerified === false) { return this.notSaved('assistant', 'text-mismatch'); }
    const { uri, startLine, endLine, wholeFile } = source;
    // An editor selection can cover the complete buffer. Later appends still fall outside that span.
    const mode = wholeFile ? 'file' : startLine !== undefined && endLine !== undefined ? 'selection' : 'auto';
    return this.capture(toolId, 'assistant', { uri, startLine, endLine }, text, mode, wholeFile);
  }

  async workshop(toolId: WorkshopToolId, text: string, mode: WorkshopAnalysisInputMode, excerpt?: WorkshopExcerpt, configured?: { absolutePath?: string }): Promise<ReportAttempt> {
    if (mode !== 'inherit') { return this.notSaved('workshop', 'no-source'); }
    if (configured) {
      if (!this.enabled()) { return this.notSaved('workshop', 'saving-off'); }
      if (!configured.absolutePath) { return this.notSaved('workshop', 'source-unavailable'); }
      // ProjectScopeFiles already verified and read the configured file. Keep that exact input.
      const address = this.store.address(configured.absolutePath);
      const provenance = verifyReportText(text, text, {});
      return address && provenance ? { address, toolId, origin: 'workshop' as const, provenance }
        : this.notSaved('workshop', 'source-unavailable');
    }
    if (!excerpt || excerpt.source.kind === 'manual') { return this.notSaved('workshop', 'no-source'); }
    if (excerpt.truncation) { return this.notSaved('workshop', 'excerpt-cut'); }
    if (excerpt.text !== text) { return this.notSaved('workshop', 'text-mismatch'); }
    const { source } = excerpt;
    const selection = source.kind === 'editor-selection';
    return this.capture(toolId, 'workshop', {
      uri: source.sourceUri, ...(selection && { startLine: source.startLine, endLine: source.endLine })
      // A pin keeps the file's byte-order mark. Reading the file for the check drops it.
    }, text.replace(/^\uFEFF/, ''), selection ? 'selection' : 'file', !selection);
  }

  /** Only an adopted result calls this. Queue synchronously so shutdown can drain the accepted write. */
  async completed(capture: ReportAttempt | undefined, result: AnalysisResult): Promise<ReportOutcome | undefined> {
    if (!capture) { return undefined; }
    // The host's own words stand where a report would be, so there was nothing to save.
    const noReport = !result.model || result.replySource !== 'provider' || result.hostRefusal || !result.content.trim();
    if ('notSaved' in capture) { return noReport ? undefined : { kind: 'not-saved', reason: capture.notSaved }; }
    if (noReport || !result.model || (result.finishReason !== undefined && result.finishReason !== 'stop')) {
      const { notSaved: reason } = this.notSaved(capture.origin, 'result-incomplete');
      return noReport ? undefined : { kind: 'not-saved', reason };
    }
    const { origin, toolId, address, provenance } = capture;
    const usage = result.usage?.isEstimate ? undefined : result.usage;
    const counts = usage && {
      promptTokens: usage.promptTokens, completionTokens: usage.completionTokens, totalTokens: usage.totalTokens,
      ...(usage.requestCount !== undefined && { requestCount: usage.requestCount }),
      ...(usage.cachedTokens !== undefined && { cachedTokens: usage.cachedTokens }),
      ...(usage.cacheWriteTokens !== undefined && { cacheWriteTokens: usage.cacheWriteTokens })
    };
    const costsKnown = !result.inferenceCalls?.length || (
      result.inferenceCalls.length >= (usage?.requestCount ?? 1)
      && result.inferenceCalls.every(call => call.billedCostUsd !== undefined && Number.isFinite(call.billedCostUsd)
        && call.billedCostUsd >= 0)
    );
    let outcome: ReportSave;
    try {
      outcome = await this.store.save(address, {
        toolId, origin, ...provenance, createdAt: result.timestamp.toISOString(),
        model: { requestedModelId: result.model.requestedModelId, servedModelIds: [...result.model.servedModelIds] },
        markdown: result.content,
        ...(counts && { usage: counts }),
        ...(costsKnown && usage?.costUsd !== undefined && { costUsd: usage.costUsd }),
        ...savedReportCharges(result.inferenceCalls, usage?.requestCount)
      }, () => origin === 'batch' || this.enabled());
    } catch { outcome = { kind: 'failed' }; }
    if (outcome.kind === 'withdrawn') {
      // Turned off during the run, or the workspace or its storage changed under it.
      const { notSaved: reason } = this.notSaved(origin, origin === 'batch' || this.enabled() ? 'source-unavailable' : 'saving-off');
      return { kind: 'withdrawn', reason };
    }
    this.notify({ reason: outcome.kind === 'failed' ? 'save-failed' : 'saved', address });
    if (origin !== 'batch') {
      if (outcome.kind === 'failed') {
        void this.ports.shell.showWarningMessage('Couldn’t save this report. The result is still available.').catch(() => undefined);
      } else if (outcome.kind === 'session' && this.announced !== address.workspace) {
        this.announced = address.workspace;
        void this.ports.shell.showInformationMessage('Saved reports · Session only. Closing this window clears these reports.').catch(() => undefined);
      }
    }
    return outcome;
  }

  /** Callers must first resolve the source on the host. Never accept an absolute path from a view or persona. */
  async list(file: string, allVersions = false) {
    const address = this.store.address(file, this.enabled());
    if (!address) { return undefined; }
    const listing = await this.store.list(address);
    if (!listing) { return undefined; }
    const standing = reportStanding(await this.savedText(file).catch(() => undefined));
    if (!this.store.current(address)) { return undefined; }
    const seen = new Set<WorkshopToolId>();
    const entries = listing.entries.filter(row => {
      if (!allVersions && seen.has(row.toolId)) { return false; }
      seen.add(row.toolId);
      return true;
    }).map(row => ({ ...row, standing: standing(row) }));
    return { entries, total: listing.entries.length, unreadable: listing.unreadable,
      recoveryNeeded: listing.recoveryNeeded, durability: address.kind };
  }

  /** The newest saved report of one tool on exactly this text, whatever the file holds now. */
  async newestOn(uri: string, toolId: WorkshopToolId, text: string): Promise<string | undefined> {
    const file = this.sourcePath(uri);
    const address = file && this.store.address(file, this.enabled());
    if (!address) { return undefined; }
    const sha256 = reportDigest(text);
    const found = (await this.store.list(address))?.entries.find(entry => entry.toolId === toolId && entry.sha256 === sha256);
    return found && (await this.store.get(address, found.id))?.report.markdown;
  }

  /** A group inventory needs counts only. Skip the manuscript read and standing calculation. */
  async count(file: string): Promise<number | undefined> {
    const address = this.store.address(file, this.enabled());
    return address ? (await this.store.list(address))?.entries.length : undefined;
  }

  async open(file: string, id: string, standings?: ReportStandings) {
    const address = this.store.address(file, this.enabled());
    if (!address) { return undefined; }
    const read = await this.store.get(address, id);
    if (!read) { return undefined; }
    let standing = standings?.get(file);
    if (!standing) {
      standing = reportStanding(await this.savedText(file).catch(() => undefined));
      standings?.set(file, standing);
    }
    return this.store.current(address) ? { ...read, standing: standing(read.report) } : undefined;
  }

  delete(file: string, id: string, revision: string, stillViewing?: () => boolean, by?: object): Promise<boolean> {
    const address = this.store.address(file, this.enabled());
    if (!address) { return Promise.resolve(false); }
    return this.deleteAt(address, id, revision, stillViewing ?? (() => {
      const active = this.ports.editor.currentFile?.();
      return !!active && (path.isAbsolute(file)
        ? hostFileIdentity(active.fsPath) === hostFileIdentity(file)
        : active.uriString === file);
    }), by);
  }

  // ---- The Workshop's Reports tab (ADR 2026-12-15, addendum R3–R7) ----

  /** One look at every file with reports. Passive: it never probes while saving is off (D1a). */
  browseTree() {
    return this.store.browse(this.enabled(), PROMPT_BUDGETS.savedReportsBrowser.listedFiles);
  }

  snapshotTreeFolder(workspace: string, root: string, name: string) {
    return this.store.snapshotTreeFolder(workspace, root, name, PROMPT_BUDGETS.savedReportsBrowser.recordsPerFolder);
  }

  readTreeRecord(workspace: string, root: string, name: string, id: string, maxBytes: number) {
    return this.store.readTreeRecord(workspace, root, name, id, maxBytes);
  }

  treeAddress(workspace: string, root: string, relativePath: string) {
    return this.store.treeAddress(workspace, root, relativePath);
  }

  sessionAddress(workspace: string, key: string) {
    return this.store.sessionAddress(workspace, key);
  }

  /** A session file's label, worked out as the sidebar's is. Never the absolute path. */
  sessionLabel(file: string): string | undefined {
    const { workspace } = this.ports;
    const roots = workspace.workspaceFolders();
    const provider = path.isAbsolute(file) ? undefined : workspace.reportSource?.(file);
    const folder = roots.find(item => provider
      ? item.nonLocal && item.providerRoot === provider.root
      : !item.nonLocal && isPathWithinRoot(item.path, file));
    const relative = provider?.relativePath
      ?? (folder ? path.relative(folder.path, file).split(path.sep).join('/') : path.basename(file));
    return assistantSourceDisplayPath((roots.length > 1 && folder ? folder.name + '/' : '') + relative);
  }

  /** Why a file can't be opened now: nothing at its path, or a file this window can only reach through its editor. */
  private unopenable(file: string): 'missing' | 'not-openable' {
    return path.isAbsolute(file) && this.ports.workspace.workspaceFolders().length > 0 ? 'missing' : 'not-openable';
  }

  /** Whether the file can be opened now (a local file at its path, no link) and each version's standing against it. */
  async reportFile(file: string) {
    const openable = path.isAbsolute(file) && !!(await this.inspect(file).catch(() => undefined));
    const standing = reportStanding(openable ? await this.savedText(file).catch(() => undefined) : undefined);
    return { ...(!openable && { unavailable: this.unopenable(file) }), standing };
  }

  /** Re-proves the file at the press, then opens it; otherwise why it can't. */
  async openReportFile(file: string): Promise<'opened' | 'missing' | 'not-openable'> {
    if (!path.isAbsolute(file) || !(await this.inspect(file).catch(() => undefined))) { return this.unopenable(file); }
    await this.ports.shell.openFileInEditor(file);
    return 'opened';
  }

  /** A record by an address a tree read named; standing from the file when one stands there. */
  async openAt(address: SavedReportAddress, id: string, file?: string) {
    const read = await this.store.get(address, id);
    if (!read) { return undefined; }
    const { standing } = file !== undefined ? await this.reportFile(file) : { standing: reportStanding(undefined) };
    return this.store.current(address) ? { ...read, standing: standing(read.report) } : undefined;
  }

  /** A record's text by an address a tree read named, for the host's text search; never leaves the host. */
  readReportBody(address: SavedReportAddress, id: string) {
    return this.store.get(address, id);
  }

  async deleteAt(address: SavedReportAddress, id: string, revision: string, stillViewing: () => boolean, by?: object): Promise<boolean> {
    const deleted = await this.store.delete(address, id, revision, stillViewing);
    if (deleted) { this.notify({ reason: 'deleted', address, ...(by && { by }) }); }
    return deleted;
  }

  workspaceChanged(): void {
    this.sources.clear();
    this.store.workspaceChanged();
    this.notify({ reason: 'source-changed' });
  }

  shutDown(): Promise<void> { this.sources.clear(); return this.store.shutDown(); }
}
