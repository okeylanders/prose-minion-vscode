import * as path from 'path';
import { pathToFileURL } from 'url';
import { TextDecoder } from 'util';
import type { AssistantExcerptFindResult, AssistantExcerptSource } from '@messages';
import { FileType, type FileSystem, type LogSink } from '@/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ContextResourceCandidate } from '@/domain/models/ContextGeneration';
import { assistantSourceDisplayPath } from '@/utils/assistantSourceDisplayPath';
import { countWords } from '@/utils/textUtils';
import { hostFileIdentity } from './ContextGroupFiles';
import type { ContextDiscoveryBudget, ContextResourceResolver } from './ContextResourceResolver';
import { isContextResourceFile } from './ContextResourcePaths';
import { inspectWorkspaceResource } from './inspectWorkspaceResource';
import { pastedExcerptMatcher } from './pastedExcerptMatches';

const limits = PROMPT_BUDGETS.assistantExcerptFind;
const decoder = new TextDecoder('utf-8', { fatal: true });
type SourceFileSystem = Pick<FileSystem, 'stat' | 'readFile' | 'readFileBounded'>;
type Listing = Pick<ContextResourceResolver, 'listGroupFiles' | 'openWorkspaceFolders'>;

interface FileRead {
  chargedBytes: number;
  source?: { text: string; displayPath: string; uri: string };
}

/** Ignore horizontal spacing and trailing separators. Leading and internal editor lines matter. */
function excerptLineLayout(text: string): string {
  return text.trimEnd().split(/\r\n|[\r\n]/u).map(line => line.trim().replace(/\s+/gu, ' ')).join('\n');
}

/** An unmatched paste can discover only text files in the writer's two configured prose groups. */
export class AssistantExcerptSourceFinder {
  constructor(private readonly listing: Listing, private readonly fs: SourceFileSystem, private readonly log?: Pick<LogSink, 'appendLine'>) {}

  async find(excerpt: string, signal?: AbortSignal): Promise<AssistantExcerptFindResult> {
    const places: AssistantExcerptSource[] = [];
    let filesRead = 0;
    let totalPlaces = 0;
    const finish = (complete: boolean, outcome: string): AssistantExcerptFindResult => {
      this.log?.appendLine(`[AssistantExcerptSourceFinder] filesRead=${filesRead} places=${totalPlaces} outcome=${outcome}`);
      return { complete, places, totalPlaces };
    };
    if (signal?.aborted) { throw new Error('Source search cancelled.'); }
    if (typeof excerpt !== 'string' || excerpt.length > limits.excerptCharacters || countWords(excerpt) < limits.minimumWords) {
      return finish(false, 'ineligible');
    }

    const roots = this.roots();
    const sameWorkspace = () => {
      const now = this.roots();
      return roots.size === now.size && [...roots].every(([root, name]) => now.get(root) === name);
    };
    if (!roots.size) { return finish(false, 'no-workspace'); }
    const discovery: ContextDiscoveryBudget = {
      signal, seen: new Set(), files: limits.files, remainingQueries: limits.discoveryQueries, incomplete: false
    };
    const candidates = new Map<string, ContextResourceCandidate>();
    let complete = true;
    for (const group of ['chapters', 'manuscript'] as const) {
      if (signal?.aborted) { throw new Error('Source search cancelled.'); }
      let listed;
      try {
        listed = await this.listing.listGroupFiles([group], discovery);
      } catch {
        complete = false;
        continue;
      }
      for (const candidate of listed) {
        const key = hostFileIdentity(candidate.absolutePath);
        if (candidates.has(key)) { continue; }
        if (candidates.size === limits.files) { complete = false; break; }
        candidates.set(key, candidate);
      }
    }

    complete = complete && !discovery.incomplete;
    const match = pastedExcerptMatcher(excerpt);
    const pastedLayout = excerptLineLayout(excerpt);
    let remaining = limits.totalBytes;
    for (const candidate of candidates.values()) {
      if (signal?.aborted) { throw new Error('Source search cancelled.'); }
      if (!sameWorkspace()) { break; }
      const read = await this.read(candidate, roots, Math.min(remaining, limits.fileBytes), sameWorkspace, signal);
      remaining -= read.chargedBytes;
      if (signal?.aborted) { throw new Error('Source search cancelled.'); }
      if (!read.source) { complete = false; continue; }
      filesRead++;
      const located = match(read.source.text, limits.places - places.length);
      totalPlaces += located.totalPlaces;
      for (const { start, end, startLine, endLine } of located.places) {
        const lineLayoutVerified = excerptLineLayout(read.source.text.slice(start, end)) === pastedLayout;
        places.push({ uri: read.source.uri, displayPath: read.source.displayPath, startLine, endLine, lineLayoutVerified });
      }
    }
    if (!sameWorkspace()) {
      places.length = 0;
      totalPlaces = 0;
      return finish(false, 'workspace-changed');
    }
    return finish(complete, complete ? 'complete' : 'partial');
  }

  private roots(): Map<string, string> {
    return new Map(this.listing.openWorkspaceFolders().map(folder => [hostFileIdentity(folder.path), folder.name]));
  }

  private async read(
    file: ContextResourceCandidate, roots: ReadonlyMap<string, string>, maximum: number, sameWorkspace: () => boolean, signal?: AbortSignal
  ): Promise<FileRead> {
    const skipped = { chargedBytes: 0 };
    const root = file.workspaceFolderPath;
    if (!roots.has(hostFileIdentity(root)) || !isContextResourceFile(file.absolutePath)) { return skipped; }
    const relative = path.relative(root, file.absolutePath).split(path.sep).join('/');
    const folderName = roots.get(hostFileIdentity(root));
    const label = roots.size > 1 && folderName ? folderName + '/' + relative : relative;
    const displayPath = assistantSourceDisplayPath(label);
    if (!displayPath) { return skipped; }

    // The listing's size (even zero) can be stale. Inspect the complete path again at admission.
    const checked = await inspectWorkspaceResource(this.fs, root, file.absolutePath);
    if (signal?.aborted) { throw new Error('Source search cancelled.'); }
    if (checked.kind !== 'ok' || checked.fileType !== FileType.File || !Number.isSafeInteger(checked.sizeBytes)
      || checked.sizeBytes < 0 || checked.sizeBytes > maximum || !sameWorkspace()) { return skipped; }

    let chargedBytes = maximum;
    try {
      const raw = await (this.fs.readFileBounded?.(file.absolutePath, maximum) ?? this.fs.readFile(file.absolutePath));
      if (raw === 'too-large' || raw.byteLength > maximum) { return { chargedBytes }; }
      chargedBytes = raw.byteLength;
      if (raw.byteLength !== checked.sizeBytes) { return { chargedBytes }; }
      const text = decoder.decode(raw);
      return { chargedBytes, source: { text, uri: pathToFileURL(file.absolutePath).href, displayPath } };
    } catch {
      // A failed read can have consumed its allowance. No path, excerpt, or provider error is logged.
      return { chargedBytes };
    }
  }
}
