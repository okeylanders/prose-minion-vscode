/** One instance in the host. All file versions, including session-only results, share its ordered queue. */
import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import type { FileSystem, LogSink, ReportStorage, Workspace } from '@/platform';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import { isPathWithinRoot } from './pathContainment';
import { isSavedReport, reportDigest, type SavedReportDraft } from './SavedReportCodec';
import { SavedReportFiles, reportSummary, type ProjectReportFile, type ReportListing, type ReportVersion } from './SavedReportFiles';

type Availability = ReportStorage | 'folders';
export type SavedReportAddress = { readonly workspace: string } & (
  | ({ readonly kind: 'project' } & ProjectReportFile)
  | { readonly kind: 'session'; readonly key: string; readonly reason: Exclude<Availability, 'project' | 'deferred'> }
);
export type ReportSave = { kind: 'saved' | 'session'; id: string } | { kind: 'failed' | 'withdrawn' };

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
  }
}
