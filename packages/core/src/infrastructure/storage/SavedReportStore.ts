/** One instance in the host. All file versions, including session-only results, share its ordered queue. */
import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import type { FileSystem, LogSink, ReportStorage, Workspace } from '@/platform';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import { isPathWithinRoot } from './pathContainment';
import { isSavedReport, reportDigest, type SavedReportDraft } from './SavedReportCodec';
import { SavedReportFiles, reportSummary, type ProjectReportFile, type ReportListing, type ReportSummary, type ReportVersion } from './SavedReportFiles';
import {
  listReportTree, readReportRecord, snapshotReportFolder, type ReportFolderSnapshot, type ReportRecordRead, type ReportTreeListing
} from './SavedReportTree';

type Availability = ReportStorage | 'folders';
export type SavedReportAddress = { readonly workspace: string } & (
  | ({ readonly kind: 'project' } & ProjectReportFile)
  | { readonly kind: 'session'; readonly key: string; readonly reason: Exclude<Availability, 'project' | 'deferred'> }
);
export type ReportSave = { kind: 'saved' | 'session'; id: string } | { kind: 'failed' | 'withdrawn' };
type SessionReason = Extract<SavedReportAddress, { kind: 'session' }>['reason'];
/** The whole store as the Reports tab sees it (ADR 2026-12-15, addendum R3). Host-only: keys and files never leave. */
export type ReportTreeBrowse =
  | { kind: 'project'; workspace: string; root: string; listing: ReportTreeListing }
  | { kind: 'session'; workspace: string; reason: SessionReason; files: Array<{ key: string; file: string; entries: ReportSummary[] }> };

export class SavedReportStore {
  /** Invalidate a passive reader if the first permitted publication check selected session storage. */
  onStorageChanged?: () => void;
  private readonly windowId = randomUUID();
  private queue = Promise.resolve();
  private closed = false;
  private generation = 0;
  private mode?: { workspace: string; result: Availability };
  private readonly files: SavedReportFiles;
  private readonly keys = new Map<string, string>();
  /** The host file each session key names, so the Reports tab can label and open it. */
  private readonly sessionFiles = new Map<string, string>();
  private readonly memory = new Map<string, Map<string, ReportVersion>>();

  constructor(
    private readonly fs: FileSystem,
    private readonly workspace: Pick<Workspace, 'workspaceFolders' | 'reportSource'>,
    private readonly log: Pick<LogSink, 'appendLine'>,
    private readonly mintId: () => string = randomUUID
  ) {
    this.files = new SavedReportFiles(fs);
  }

  /** Distinguish a return to the same folder set from an uninterrupted run. */
  workspaceChanged(): void {
    this.generation++;
    this.mode = undefined;
    this.keys.clear();
    this.sessionFiles.clear();
    this.memory.clear();
  }
  get workspaceVersion(): number { return this.generation; }

  private scope(roots: ReturnType<Workspace['workspaceFolders']>): string {
    return JSON.stringify([this.windowId, this.generation, roots.map(folder => [folder.path, folder.nonLocal, folder.providerRoot])]);
  }

  private storage(roots: ReturnType<Workspace['workspaceFolders']>, allowProbe: boolean): Availability {
    const workspace = this.scope(roots);
    if (this.mode?.workspace === workspace && (this.mode.result !== 'deferred' || !allowProbe)) { return this.mode.result; }
    let result: Availability = 'folders';
    if (roots.length === 1) {
      const [folder] = roots;
      if (folder.nonLocal) {
        result = folder.providerRoot?.startsWith('vscode-remote:') ? 'remote' : 'provider';
      } else {
        result = this.fs.publishExclusive && this.fs.preparePrivateFile && this.fs.reportStorage
          ? this.fs.reportStorage(folder.path, allowProbe) : 'provider';
      }
    }
    const switched = this.mode?.workspace === workspace && this.mode.result === 'deferred'
      && result !== 'deferred' && result !== 'project';
    if (switched) { this.workspaceChanged(); }
    this.mode = { workspace: this.scope(roots), result };
    if (switched) { this.onStorageChanged?.(); }
    return result;
  }

  /** The batch planner has explicit storage consent and must use the same decision. */
  get durability(): SavedReportAddress['kind'] {
    return this.storage(this.workspace.workspaceFolders(), true) === 'project' ? 'project' : 'session';
  }

  /** Called with a trusted host file only. The returned address and the key map stay in this process. */
  address(file: string, allowProbe = true): SavedReportAddress | undefined {
    if (this.closed) { return undefined; }
    const roots = this.workspace.workspaceFolders();
    const provider = path.isAbsolute(file) ? undefined : this.workspace.reportSource?.(file);
    if (!provider && !path.isAbsolute(file)) { return undefined; }
    const folder = roots.find(item => provider
      ? item.nonLocal && item.providerRoot === provider.root
      : !item.nonLocal && isPathWithinRoot(item.path, file));
    if ((roots.length || provider) && !folder) { return undefined; }
    const mode = this.storage(roots, allowProbe);
    const workspace = this.scope(roots);
    const physical = provider?.uri ?? (folder && this.fs.reportSourceSpelling
      ? this.fs.reportSourceSpelling(folder.path, file) : file);
    if (!physical) { return undefined; }
    if (mode === 'project' || mode === 'deferred') {
      if (!folder || folder.nonLocal || !isPathWithinRoot(folder.path, physical)) { return undefined; }
      const relativePath = path.relative(folder.path, physical).split(path.sep).join('/');
      return isSafeConfiguredResourcePath(relativePath)
        ? { kind: 'project', workspace, root: folder.path, relativePath } : undefined;
    }
    const identity = JSON.stringify([workspace, physical]);
    const key = this.keys.get(identity) ?? randomUUID();
    this.keys.set(identity, key);
    this.sessionFiles.set(key, file);
    return { kind: 'session', workspace, key, reason: mode };
  }

  current(address: SavedReportAddress): boolean {
    const roots = this.workspace.workspaceFolders();
    if (address.workspace !== this.scope(roots) || this.mode?.workspace !== address.workspace) { return false; }
    return address.kind === 'project'
      ? (this.mode.result === 'project' || this.mode.result === 'deferred')
        && roots.length === 1 && !roots[0].nonLocal && roots[0].path === address.root && isSafeConfiguredResourcePath(address.relativePath)
      : this.mode.result === address.reason;
  }

  save(target: SavedReportAddress, draft: SavedReportDraft, consent: () => boolean = () => true): Promise<ReportSave> {
    const address = { ...target };
    const frozen = structuredClone(draft);
    const permitted = () => this.mode?.result !== 'deferred' && this.current(address) && consent();
    return this.enqueue<ReportSave>({ kind: 'failed' }, async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const id = this.mintId();
        const report = { ...frozen, id };
        if (!isSavedReport(report)) { throw new Error('invalid'); }
        if (!permitted()) { return { kind: 'withdrawn' }; }
        if (address.kind === 'session') {
          const versions = this.memory.get(address.key) ?? new Map<string, ReportVersion>();
          if (versions.has(id)) { continue; }
          versions.set(id, { report, revision: reportDigest(JSON.stringify(report)) });
          this.memory.set(address.key, versions);
          return { kind: 'session', id };
        }
        const outcome = await this.files.save(address, report, permitted);
        if (outcome === 'collision') { continue; }
        return outcome === 'saved' ? { kind: 'saved', id } : { kind: 'withdrawn' };
      }
      throw new Error('collision');
    });
  }

  list(target: SavedReportAddress): Promise<ReportListing | undefined> {
    const address = { ...target };
    return this.enqueue(undefined, async () => {
      if (!this.current(address)) { return undefined; }
      const listing = address.kind === 'project' ? await this.files.list(address) : {
        entries: [...(this.memory.get(address.key)?.values() ?? [])].map(record => reportSummary(structuredClone(record))),
        unreadable: 0, recoveryNeeded: 0
      };
      listing.entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      return this.current(address) ? listing : undefined;
    });
  }

  get(target: SavedReportAddress, id: string): Promise<ReportVersion | undefined> {
    const address = { ...target };
    return this.enqueue(undefined, async () => {
      if (!this.current(address)) { return undefined; }
      const found = address.kind === 'project'
        ? await this.files.get(address, id) : structuredClone(this.memory.get(address.key)?.get(id));
      return this.current(address) ? found : undefined;
    });
  }

  delete(target: SavedReportAddress, id: string, revision: string, stillSelected: () => boolean): Promise<boolean> {
    const address = { ...target };
    const permitted = () => this.current(address) && stillSelected();
    return this.enqueue(false, async () => {
      if (!permitted()) { return false; }
      if (address.kind === 'project') { return this.files.delete(address, id, revision, permitted); }
      const entries = this.memory.get(address.key);
      return !!entries && entries.get(id)?.revision === revision && entries.delete(id);
    });
  }

  /** One look at every file with reports. A passive look never probes when `allowProbe` is false (D1a). */
  browse(allowProbe: boolean, listedFiles: number): Promise<ReportTreeBrowse | undefined> {
    return this.enqueue(undefined, async () => {
      if (this.closed) { return undefined; }
      const roots = this.workspace.workspaceFolders();
      const mode = this.storage(roots, allowProbe);
      const workspace = this.scope(roots);
      if (mode === 'project' || mode === 'deferred') {
        const [folder] = roots;
        if (roots.length !== 1 || folder.nonLocal) { return undefined; }
        const listing = await listReportTree(this.fs, folder.path, listedFiles);
        return this.treeCurrent(workspace, folder.path) ? { kind: 'project', workspace, root: folder.path, listing } : undefined;
      }
      const files = [...this.memory].flatMap(([key, versions]) => {
        const file = this.sessionFiles.get(key);
        const entries = [...versions.values()].map(record => reportSummary(structuredClone(record)))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
        return file !== undefined && entries.length ? [{ key, file, entries }] : [];
      });
      return { kind: 'session', workspace, reason: mode, files };
    });
  }

  /** The project tree a browse named is still this window's decision. */
  private treeCurrent(workspace: string, root: string): boolean {
    return this.current({ kind: 'project', workspace, root, relativePath: 'x' });
  }

  /**
   * One file folder's record names, for a project browse. `undefined` when the
   * browse no longer describes this window's store; `failed` when the folder
   * couldn't be listed, which the walk counts and moves past (PR #503 P2-1).
   */
  snapshotTreeFolder(workspace: string, root: string, name: string, limit: number): Promise<ReportFolderSnapshot | 'failed' | undefined> {
    return this.enqueue<ReportFolderSnapshot | 'failed' | undefined>('failed', async () => {
      if (!this.treeCurrent(workspace, root)) { return undefined; }
      const snapshot = await snapshotReportFolder(this.fs, root, name, limit);
      return this.treeCurrent(workspace, root) ? snapshot : undefined;
    });
  }

  /** One record of a snapshot, read only if it fits `maxBytes`; a throw reads as unreadable, never as an ended browse. */
  readTreeRecord(workspace: string, root: string, name: string, id: string, maxBytes: number): Promise<ReportRecordRead | undefined> {
    return this.enqueue<ReportRecordRead | undefined>({ kind: 'unreadable', bytes: 0 }, async () => {
      if (!this.treeCurrent(workspace, root)) { return undefined; }
      const read = await readReportRecord(this.fs, root, name, id, maxBytes);
      return this.treeCurrent(workspace, root) ? read : undefined;
    });
  }

  /** A project address for a path a tree read found, even when no file stands there now (a moved file keeps its reports). */
  treeAddress(workspace: string, root: string, relativePath: string): SavedReportAddress | undefined {
    const address: SavedReportAddress = { kind: 'project', workspace, root, relativePath };
    return this.current(address) ? address : undefined;
  }

  /** The session address a browse named, while its generation lasts. */
  sessionAddress(workspace: string, key: string): SavedReportAddress | undefined {
    const reason = this.mode?.result;
    if (this.mode?.workspace !== workspace || !reason || reason === 'project' || reason === 'deferred' || !this.memory.has(key)) {
      return undefined;
    }
    const address: SavedReportAddress = { kind: 'session', workspace, key, reason };
    return this.current(address) ? address : undefined;
  }

  private enqueue<T>(fallback: T, operation: () => Promise<T>): Promise<T> {
    if (this.closed) { return Promise.resolve(fallback); }
    const pending = this.queue.then(operation).catch(() => {
      try { this.log.appendLine('[SavedReportStore] outcome=failed'); } catch { /* output closed during drain */ }
      return fallback;
    });
    this.queue = pending.then(() => undefined);
    return pending;
  }

  async shutDown(): Promise<void> {
    this.closed = true;
    this.onStorageChanged = undefined;
    await this.queue;
    this.memory.clear();
    this.keys.clear();
    this.sessionFiles.clear();
  }
}
