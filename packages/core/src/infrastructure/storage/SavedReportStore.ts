/** One instance in the host. All file versions, including session-only results, share its ordered queue. */
import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import type { FileSystem, LogSink, Workspace } from '@/platform';
import { hostFileIdentity } from '@/infrastructure/context/ContextGroupFiles';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import { isPathWithinRoot } from './pathContainment';
import { isSavedReport, reportDigest, type SavedReportDraft } from './SavedReportCodec';
import { SavedReportFiles, reportSummary, type ProjectReportFile, type ReportListing, type ReportVersion } from './SavedReportFiles';

export type SavedReportAddress = { readonly workspace: string } & (
  | ({ readonly kind: 'project' } & ProjectReportFile)
  | { readonly kind: 'session'; readonly key: string }
);
export type ReportSave = { kind: 'saved' | 'session'; id: string } | { kind: 'failed' | 'withdrawn' };

export class SavedReportStore {
  private queue = Promise.resolve();
  private closed = false;
  private generation = 0;
  private readonly files: SavedReportFiles;
  private readonly keys = new Map<string, string>();
  private readonly memory = new Map<string, Map<string, ReportVersion>>();

  constructor(
    fs: FileSystem,
    private readonly workspace: Pick<Workspace, 'workspaceFolders'>,
    private readonly log: Pick<LogSink, 'appendLine'>,
    private readonly mintId: () => string = randomUUID
  ) {
    this.files = new SavedReportFiles(fs);
  }

  /** Distinguish a return to the same folder set from an uninterrupted run. */
  workspaceChanged(): void { this.generation++; }
  get workspaceVersion(): number { return this.generation; }

  /** Called with a trusted host file only. The returned address and the key map stay in this process. */
  address(absolutePath: string): SavedReportAddress | undefined {
    if (this.closed || !path.isAbsolute(absolutePath)) { return undefined; }
    const roots = this.workspace.workspaceFolders();
    const workspace = JSON.stringify([this.generation, roots.map(folder => [folder.path, folder.nonLocal])]);
    const folder = roots.find(item => !item.nonLocal && isPathWithinRoot(item.path, absolutePath));
    if (roots.length && !folder) { return undefined; }
    if (roots.length === 1 && folder) {
      const relativePath = path.relative(folder.path, absolutePath).split(path.sep).join('/');
      return isSafeConfiguredResourcePath(relativePath)
        ? { kind: 'project', workspace, root: folder.path, relativePath } : undefined;
    }
    const identity = JSON.stringify([roots.map(root => root.path), hostFileIdentity(absolutePath)]);
    const key = this.keys.get(identity) ?? randomUUID();
    this.keys.set(identity, key);
    return { kind: 'session', workspace, key };
  }

  current(address: SavedReportAddress): boolean {
    const roots = this.workspace.workspaceFolders();
    if (address.workspace !== JSON.stringify([this.generation, roots.map(folder => [folder.path, folder.nonLocal])])) { return false; }
    return address.kind === 'project'
      ? roots.length === 1 && !roots[0].nonLocal && roots[0].path === address.root && isSafeConfiguredResourcePath(address.relativePath)
      : roots.length !== 1;
  }

  save(target: SavedReportAddress, draft: SavedReportDraft, consent: () => boolean = () => true): Promise<ReportSave> {
    const address = { ...target };
    const frozen = structuredClone(draft);
    const permitted = () => this.current(address) && consent();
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
    await this.queue;
    this.memory.clear();
    this.keys.clear();
  }
}
