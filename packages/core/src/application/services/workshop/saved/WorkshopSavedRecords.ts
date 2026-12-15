/** Resolve every configured source anew for this operation. A record id can never supply a path. */
import { DEFAULT_CONTEXT_GROUPS } from '@/domain/models/ContextGeneration';
import type { ContextPathGroup } from '@shared/types/context';
import type { WorkshopSavedRequest } from '@shared/types/workshopCapabilities';
import type { WorkspaceFolderInfo } from '@/platform';
import { isPathWithinRoot } from '@/infrastructure/storage/pathContainment';
import type { DictionaryHistoryStore } from '@/infrastructure/storage/DictionaryHistoryStore';
import { DICTIONARY_HISTORY_SEARCH_QUERY_CHARS } from '@shared/constants/dictionaryHistory';
import { foldSearchQuery, foldSearchText } from '@shared/utils/foldedTextSearch';
import { isSafeConfiguredResourcePath } from '../WorkshopConfiguredResourceLookup';
import { configuredGroupFilesOnce, resolveConfiguredResource } from '../../ConfiguredResourceLookup';
import type { SavedReports, ReportStandings } from '../../savedReports/SavedReports';
import type { WorkshopResourceSources } from '../WorkshopResourceCapability';
import { isDictionaryReference, parseSavedReportReference, savedReportReference } from './WorkshopSavedXmlCodec';
import type { SavedItem } from './WorkshopSavedEvidence';

type Request<Name> = Extract<WorkshopSavedRequest, { capability: Name }>;
type ReportFiles = Pick<SavedReports, 'list' | 'open' | 'count'>;
export type ReportReads = ReportFiles & Pick<SavedReports, 'workspaceVersion'>;
export type DictionaryReads = Pick<DictionaryHistoryStore, 'snapshot' | 'searchDefinitions' | 'get'>;
type Row = NonNullable<Awaited<ReturnType<ReportReads['list']>>>['entries'][number];

const standingLabel: Record<Row['standing'], string> = {
  current: 'current', earlier: 'from an earlier version', unsaved: 'from unsaved text', unavailable: 'source unavailable'
};

function describe(row: Pick<Row, 'origin' | 'createdAt' | 'standing' | 'selection' | 'toolId'>): string {
  const span = row.selection ? 'lines ' + row.selection.startLine + '–' + row.selection.endLine : 'whole file';
  return [row.toolId, row.createdAt, row.origin, span, standingLabel[row.standing]].join(' · ');
}

const unavailable = () => new Error('Saved record unavailable.');

export class WorkshopReportRecords {
  private readonly groups;
  private readonly browse;
  private readonly roots: string;
  private readonly selected = new Map<ContextPathGroup, Map<string, string>>();

  constructor(private readonly reports: ReportFiles, private readonly sources: WorkshopResourceSources,
    private readonly signal: AbortSignal) {
    this.groups = configuredGroupFilesOnce(sources);
    this.roots = this.currentRoots();
    this.browse = sources.createProvider(DEFAULT_CONTEXT_GROUPS, 'counts').then(provider => provider.listResources());
  }

  private currentRoots(): string {
    const folders: readonly WorkspaceFolderInfo[] = this.sources.openWorkspaceFolders();
    if (!folders.some(folder => !folder.nonLocal) || this.signal.aborted) { throw unavailable(); }
    return JSON.stringify(folders.map(folder => [folder.path, !!folder.nonLocal]));
  }

  private async authorize(group: ContextPathGroup, path: string): Promise<string> {
    if (!isSafeConfiguredResourcePath(path) || this.currentRoots() !== this.roots) { throw unavailable(); }
    const result = await resolveConfiguredResource(await this.browse, group, path, this.groups);
    if (result.kind !== 'found') { throw unavailable(); }
    const file = result.resource.absolutePath;
    // A configured result has only an absolute path. The writer's browser
    // can carry a verified provider URI, but this path cannot establish one.
    const folders: readonly WorkspaceFolderInfo[] = this.sources.openWorkspaceFolders();
    const owners = folders.filter(folder => isPathWithinRoot(folder.path, file));
    if (!owners.length || owners.some(folder => folder.nonLocal)) { throw unavailable(); }
    const verified = this.selected.get(group) ?? new Map<string, string>();
    verified.set(path, file);
    this.selected.set(group, verified);
    return file;
  }

  /** Recheck live group membership after reading. The root-aware listing is shared within the operation. */
  private async verify(): Promise<void> {
    // A browse catalog can merge namesakes in different folders. Recheck the
    // authoritative inventory once per group when a new namesake could be hidden.
    const authority = this.sources.openWorkspaceFolders().length > 1 ? configuredGroupFilesOnce(this.sources) : this.groups;
    for (const [group, files] of this.selected) {
      const provider = await this.sources.createProvider([group], 'counts');
      const current = provider.listResources();
      for (const [path, file] of files) {
        const result = await resolveConfiguredResource(current, group, path, authority);
        if (result.kind !== 'found' || result.resource.absolutePath !== file) { throw unavailable(); }
      }
    }
    if (this.currentRoots() !== this.roots) { throw unavailable(); }
  }

  async catalog(request: Request<'reports.catalog'>): Promise<string[]> {
    const { group, path } = request;
    const rows: string[] = [];
    await this.browse;
    const files = (await this.groups.listGroupFiles([group])).filter(file => file.group === group);
    if (path !== undefined && !files.some(file => file.relativePath === path)) { throw unavailable(); }
    for (const { relativePath } of files) {
      if (path !== undefined && relativePath !== path) { continue; }
      const absolute = await this.authorize(group, relativePath);
      if (path === undefined) {
        const total = await this.reports.count(absolute);
        if (total === undefined) { throw unavailable(); }
        if (total) { rows.push(relativePath + ' · ' + total + (total === 1 ? ' report' : ' reports')); }
        continue;
      }
      const listing = await this.reports.list(absolute, request.versions === 'all');
      if (!listing) { throw unavailable(); }
      for (const row of listing.entries) {
        rows.push(savedReportReference(group, relativePath, row.id) + ' · ' + describe(row));
      }
    }
    await this.verify();
    return rows;
  }

  async read(ids: readonly string[]): Promise<SavedItem[]> {
    const result: SavedItem[] = [];
    const standings: ReportStandings = new Map();
    await this.browse;
    for (const id of ids) {
      const ref = parseSavedReportReference(id);
      if (!ref) { throw unavailable(); }
      const files = await this.groups.listGroupFiles([ref.group]);
      const matches = files.filter(candidate => candidate.group === ref.group
        && savedReportReference(ref.group, candidate.relativePath, ref.id) === id);
      if (matches.length !== 1) { throw unavailable(); }
      const path = matches[0].relativePath;
      const absolute = await this.authorize(ref.group, path);
      const found = await this.reports.open(absolute, ref.id, standings);
      if (!found || found.report.id !== ref.id) { result.push({ id }); continue; }
      const label = describe({ ...found.report, standing: found.standing });
      result.push({ id, text: [id, path + ' · ' + label, found.report.markdown].join('\n') });
    }
    await this.verify();
    return result;
  }
}

export async function dictionaryRows(history: DictionaryReads, request: Request<'dictionary.history'>): Promise<string[]> {
  const query = foldSearchQuery(request.query ?? '', DICTIONARY_HISTORY_SEARCH_QUERY_CHARS);
  if (request.query && !query) { throw unavailable(); }
  const search = query ? await history.searchDefinitions(request.query!, 'inspect') : undefined;
  const definitions = new Set(search?.matches.map(hit => hit.id));
  const listing = await history.snapshot('inspect');
  const rows: string[] = [];
  for (const entry of listing.entries) {
    if (!isDictionaryReference(entry.id)) { continue; }
    if (request.file && request.file !== entry.relativePath) { continue; }
    if (query && !foldSearchText(entry.word).includes(query) && !definitions.has(entry.id)) { continue; }
    const file = entry.relativePath && isSafeConfiguredResourcePath(entry.relativePath) ? ' · ' + entry.relativePath : '';
    rows.push([entry.id, entry.word, entry.createdAt, entry.origin === 'workshop' ? 'Workshop' : 'Dictionary'].join(' · ') + file);
  }
  return rows;
}

export async function dictionaryItems(history: DictionaryReads, ids: readonly string[]): Promise<SavedItem[]> {
  const result: SavedItem[] = [];
  for (const id of ids) {
    if (!isDictionaryReference(id)) { throw unavailable(); }
    const entry = await history.get(id, 'inspect');
    if (!entry) { result.push({ id }); continue; }
    result.push({ id, text: [id, entry.request.word + ' · ' + entry.createdAt, entry.result].join('\n') });
  }
  const current = new Set((await history.snapshot('inspect')).entries.map(row => row.id));
  return result.map(item => current.has(item.id) ? item : { id: item.id });
}
