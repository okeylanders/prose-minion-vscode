/**
 * From scopes to files in hand (ADR 2026-11-20 D3, D3a, D4, D6), once per
 * plan. Nothing here is kept after the plan it serves.
 *
 * - **One listing per operation.** Every `group` and `file` scope resolves
 *   against one authoritative, root-aware listing (`listGroupFiles`). A
 *   scan that fails refuses the plan (`catalog-unreadable`): a plan never
 *   reads fewer files than its scopes name without saying so.
 * - **A `file` scope** is looked up in its own group's files: the exact
 *   relative path, else the one path equal to it but for letter case. A
 *   path two roots both hold is `ambiguous-file`, never the first root's.
 * - **A `pattern`** takes the same authoritative walk as a context path
 *   (`.md` and `.txt` only, the resolver's fixed excludes, symbolic links
 *   and escapes refused). Its unsafe forms were refused with the request.
 * - **`active-file` and `selection`** are the current editor's
 *   (`currentSelection`), never a remembered one: a selection cleared, or an
 *   editor closed, since the writer last selected something must refuse, not
 *   search another document (PR #293 F1). The caller takes one snapshot
 *   (`editorNow`), synchronously, before anything is awaited, and both
 *   scopes read that snapshot. A selection's lines are the document's when
 *   the port gives its start line, else counted within the selection.
 * - **A narrowed `group`** (S43) is the files of its own listing that at
 *   least one of its patterns finds by the context-path walk, by host file
 *   identity (`ContextGroupNarrowing`): never a file outside its group. All
 *   of a plan's narrowings are walked once; a walk that did not complete is
 *   `catalog-unreadable`, never fewer files, and a pattern that finds no
 *   file of its group is `match-found-nothing` (S53), so a plan never reads
 *   less than every pattern it was asked for.
 * - **Reading order is the host's:** scopes as given; inside a `group` or
 *   `pattern`, files in natural order of their paths.
 * - **De-duplicated by the host's file identity,** the first scope to name
 *   a file keeping it.
 * - **Bounds before reads.** More than `files` files, or a file over
 *   `fileBytes`, refuses the plan before any file is read. Each file is
 *   read once, as strict UTF-8; one that is not text is left out and
 *   counted, never a refusal.
 *
 * Host paths stay host-side. Nothing here logs.
 */

import type { ContextResourceCandidate } from '@/domain/models/ContextGeneration';
import { hostFileIdentity } from '@/infrastructure/context/ContextGroupFiles';
import type { ActiveSelectionInfo, EditorContext, FileSystem, Workspace } from '@/platform';
import { compareNaturalPaths } from '@/utils/naturalOrder';
import type { ContextPathGroup } from '@shared/types/context';
import type { ProjectScopeFile } from '@shared/types/projectScopeFile';
import { projectScopeRefusal, type ProjectScope, type ProjectScopeFault } from '@/application/services/projectScopes/ProjectScope';
import {
  narrowContextGroup,
  walkContextGroupPatterns,
  type ContextGroupMatchRequest,
  type ContextGroupPatternMatcher,
  type ContextGroupPatternWalk
} from '@/application/services/ContextGroupNarrowing';

/**
 * The resolver's authoritative reads, as a port: each listing rejects when a
 * scan fails; the pattern walk a narrowed group is checked by reports an
 * incomplete walk per pattern (S43).
 */
export interface ProjectScopeFileListing extends ContextGroupPatternMatcher {
  listGroupFiles(groups: ContextPathGroup[]): Promise<ContextResourceCandidate[]>;
  listPatternFiles(patterns: readonly string[]): Promise<ContextResourceCandidate[]>;
}

export interface ProjectScopeReadLimits {
  readonly scopes: number;
  readonly files: number;
  readonly fileBytes: number;
}

export interface ProjectScopeFilesPorts {
  readonly limits: ProjectScopeReadLimits;
  readonly listing: ProjectScopeFileListing;
  readonly fileSystem: Pick<FileSystem, 'readFile' | 'stat'>;
  readonly workspace: Pick<Workspace, 'workspaceFolders'>;
  readonly editor: Pick<EditorContext, 'currentSelection'>;
}

/** The current editor as it stood at one moment: its document and selection, or no editor at all. */
export interface ProjectScopeEditorSnapshot {
  readonly editor: ActiveSelectionInfo | undefined;
}

export type ProjectScopeFilesOutcome =
  | { readonly kind: 'files'; readonly files: readonly ProjectScopeFile[]; readonly leftOut: readonly UnreadableFile[] }
  | { readonly kind: 'refused'; readonly refusal: ProjectScopeFault };

interface UnreadableFile {
  readonly identity: string;
  readonly reason: 'unreadable';
}

/** A file named by a scope, before it is read. */
interface NamedFile {
  readonly identity: string;
  readonly displayPath: string;
  readonly absolutePath?: string;
  /** Already in hand: a selection's text, or a text given by value. */
  readonly text?: string;
  /** Known from the listing; asked of the file system when absent. */
  readonly sizeBytes?: number;
  readonly lineOffset: number;
  readonly lines: 'document' | 'text';
}

class Refused extends Error {
  constructor(readonly refusal: ProjectScopeFault) {
    super(refusal.reason);
  }
}

export class ProjectScopeFiles {
  constructor(private readonly ports: ProjectScopeFilesPorts) {}

  /** The current editor, now. Synchronous: a caller takes it before it awaits anything, and hands it to `resolve`. */
  editorNow(): ProjectScopeEditorSnapshot {
    const editor = this.ports.editor.currentSelection();
    return { editor: editor ? { ...editor } : undefined };
  }

  /** Metadata only. A report batch must classify oversized pairs independently of search. */
  async configuredFiles(scopes: readonly Extract<ProjectScope, { kind: 'file' | 'group' }>[]) {
    const refusal = projectScopeRefusal(scopes, this.ports.limits.scopes);
    if (refusal) { throw new Refused(refusal); }
    const files = await this.name(scopes, undefined);
    if (files.length > this.ports.limits.files) {
      throw new Refused({ reason: 'too-many-files', count: files.length, limit: this.ports.limits.files });
    }
    return files.map(file => ({ identity: file.identity, label: file.displayPath, file: file.absolutePath! }));
  }

  async resolve(
    scopes: readonly ProjectScope[],
    snapshot: ProjectScopeEditorSnapshot,
    limits: ProjectScopeReadLimits = this.ports.limits,
    /** Revalidate only these previously authorized identities, omitting sources that disappeared or grew. */
    onlyIdentities?: ReadonlySet<string>
  ): Promise<ProjectScopeFilesOutcome> {
    const refusal = projectScopeRefusal(scopes, limits.scopes);
    if (refusal) return { kind: 'refused', refusal };
    const maxFiles = Math.min(limits.files, this.ports.limits.files);
    const maxBytes = Math.min(limits.fileBytes, this.ports.limits.fileBytes);
    try {
      const named = await this.name(scopes, snapshot.editor, onlyIdentities);
      if (named.length > maxFiles) {
        throw new Refused({ reason: 'too-many-files', count: named.length, limit: maxFiles });
      }
      const sizes = await Promise.all(named.map(async (file) => {
        try {
          return await this.sizeOf(file);
        } catch (error) {
          if (onlyIdentities && error instanceof Refused) {
            return Infinity;
          }
          throw error;
        }
      }));
      const tooLarge = sizes.filter((size) => size > maxBytes);
      if (!onlyIdentities && tooLarge.length > 0) {
        throw new Refused({ reason: 'file-too-large', count: tooLarge.length, largestBytes: Math.max(...tooLarge), limit: maxBytes });
      }
      const files: ProjectScopeFile[] = [];
      const leftOut: UnreadableFile[] = [];
      for (const [index, file] of named.entries()) {
        // In a recovery, missing, grown and unreadable identities are reported to the caller.
        if (sizes[index] > maxBytes) {
          leftOut.push({ identity: file.identity, reason: 'unreadable' });
          continue;
        }
        const text = file.text ?? await this.read(file.absolutePath!, maxBytes, !!onlyIdentities);
        if (text === undefined) {
          leftOut.push({ identity: file.identity, reason: 'unreadable' });
          continue;
        }
        files.push({
          identity: file.identity,
          displayPath: file.displayPath,
          ...(file.absolutePath !== undefined ? { absolutePath: file.absolutePath } : {}),
          text,
          lineOffset: file.lineOffset,
          lines: file.lines
        });
      }
      return { kind: 'files', files, leftOut };
    } catch (error) {
      if (error instanceof Refused) {
        return { kind: 'refused', refusal: error.refusal };
      }
      throw error;
    }
  }

  /** Every file the scopes name, in reading order, each once. Reads no file. */
  private async name(scopes: readonly ProjectScope[], editor: ActiveSelectionInfo | undefined, only?: ReadonlySet<string>): Promise<NamedFile[]> {
    const groups = [...new Set(scopes.flatMap((scope): ContextPathGroup[] =>
      scope.kind === 'group' ? [scope.group] : scope.kind === 'file' ? [scope.file.group] : []))];
    // One listing for the plan, asked only when a scope needs it.
    const listed = groups.length > 0 ? await this.listed(() => this.ports.listing.listGroupFiles(groups)) : [];
    // One walk for every narrowed group (S43), asked only when a scope is narrowed.
    const narrowings = scopes.flatMap((scope): ContextGroupMatchRequest[] =>
      scope.kind === 'group' && scope.match !== undefined ? [{ group: scope.group, patterns: scope.match }] : []);
    const walk: ContextGroupPatternWalk | undefined = narrowings.length > 0
      ? await walkContextGroupPatterns(this.ports.listing, narrowings)
      : undefined;
    const named = new Map<string, NamedFile>();
    const add = (file: NamedFile): void => {
      if ((!only || only.has(file.identity)) && !named.has(file.identity)) {
        named.set(file.identity, file);
      }
    };
    for (const [index, scope] of scopes.entries()) {
      try {
        switch (scope.kind) {
          case 'active-file':
            add(activeFile(editor));
            break;
          case 'selection':
            add(selectedText(editor));
            break;
          case 'group':
            inReadingOrder(groupFiles(listed, scope, walk, only !== undefined)).forEach((file) => add(this.listedFile(file)));
            break;
          case 'file':
            add(this.listedFile(configuredFile(listed, scope.file.group, scope.file.path)));
            break;
          case 'pattern': {
            const matched = await this.listed(() => this.ports.listing.listPatternFiles([scope.pattern.trim()]));
            inReadingOrder(matched).forEach((file) => add(this.listedFile(file)));
            break;
          }
          case 'text':
            add({ identity: `text\u0000${index}`, displayPath: scope.label, text: scope.text, lineOffset: 0, lines: 'text' });
            break;
        }
      } catch (error) {
        // A recovery can still verify the other original identities when this scope has disappeared.
        const unavailable = error instanceof Refused
          && ['no-selection', 'no-active-file', 'unknown-file', 'ambiguous-file'].includes(error.refusal.reason);
        if (!only || !unavailable) {
          throw error;
        }
      }
    }
    return [...named.values()];
  }

  private async listed(read: () => Promise<ContextResourceCandidate[]>): Promise<ContextResourceCandidate[]> {
    try {
      return await read();
    } catch {
      throw new Refused({ reason: 'catalog-unreadable' });
    }
  }

  private listedFile(file: ContextResourceCandidate): NamedFile {
    const folders = this.ports.workspace.workspaceFolders();
    const root = folders.length > 1 ? folders.find((folder) => folder.path === file.workspaceFolderPath)?.name : undefined;
    return {
      identity: hostFileIdentity(file.absolutePath),
      displayPath: root ? `${root}/${file.relativePath}` : file.relativePath,
      absolutePath: file.absolutePath,
      sizeBytes: file.sizeBytes,
      lineOffset: 0,
      lines: 'document'
    };
  }

  private async sizeOf(file: NamedFile): Promise<number> {
    if (file.text !== undefined) {
      return Buffer.byteLength(file.text, 'utf8');
    }
    if (file.sizeBytes !== undefined) {
      return file.sizeBytes;
    }
    try {
      return (await this.ports.fileSystem.stat(file.absolutePath!)).size;
    } catch {
      // Only the active file is sized here: one that cannot be stat'ed is no file to read.
      throw new Refused({ reason: 'no-active-file' });
    }
  }

  /** The file as strict UTF-8 text, a byte-order mark set aside; undefined when it cannot be read as text. */
  private async read(absolutePath: string, maxBytes: number, omitOversize: boolean): Promise<string | undefined> {
    let bytes: Uint8Array;
    try {
      bytes = await this.ports.fileSystem.readFile(absolutePath);
    } catch {
      return undefined;
    }
    // The size was checked from the listing; a file that grew since is refused by the bound, not read past it.
    if (bytes.byteLength > maxBytes) {
      if (omitOversize) {
        return undefined;
      }
      throw new Refused({ reason: 'file-too-large', count: 1, largestBytes: bytes.byteLength, limit: maxBytes });
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return undefined;
    }
  }
}

const lastSegment = (value: string): string => value.split(/[\\/]/).filter((segment) => segment.length > 0).pop() ?? '';

/** Whether a label an editor gave could be a real place on disk: absolute, a drive, a home path, or one that climbs out. */
function isExteriorPath(label: string): boolean {
  return label.startsWith('/') || label.startsWith('\\') || label.startsWith('~') || /^[A-Za-z]:/.test(label) || /(^|[\\/])\.\.([\\/]|$)/.test(label);
}

/**
 * What a result shows for an editor's document (PR #294). A host's
 * "relative path" for a file outside the workspace, or with no workspace
 * open, can be the file's real path, which must stay on the host. Such a
 * label becomes the file's name alone, read for POSIX and Windows forms; a
 * workspace-relative label is kept as it is. The file is still opened
 * through the host-held result.
 */
export function projectScopeDisplayLabel(label: string, fsPath = ''): string {
  const given = label.trim();
  // A remote editor can supply a URI as its label. Only the last path segment is displayable.
  const uri = given || fsPath.trim();
  const drivePath = /^[a-z]:(?:\\|\/(?!\/))/i.test(uri);
  if (!drivePath && /^[a-z][a-z0-9+.-]*:/i.test(uri)) {
    try {
      const name = lastSegment(new URL(uri).pathname);
      return name || 'Untitled';
    } catch {
      return 'Untitled';
    }
  }
  if (given.length > 0 && given !== fsPath.trim() && !isExteriorPath(given)) {
    return given;
  }
  return lastSegment(fsPath) || lastSegment(given) || 'Untitled';
}

function activeFile(editor: ActiveSelectionInfo | undefined): NamedFile {
  // An untitled document has no file to read; its text can be searched as a selection.
  if (!editor || editor.uriString.startsWith('untitled:') || editor.fsPath.trim().length === 0) {
    throw new Refused({ reason: 'no-active-file' });
  }
  return {
    identity: hostFileIdentity(editor.fsPath),
    displayPath: projectScopeDisplayLabel(editor.relativePath, editor.fsPath),
    absolutePath: editor.fsPath,
    lineOffset: 0,
    lines: 'document'
  };
}

function selectedText(selection: ActiveSelectionInfo | undefined): NamedFile {
  if (!selection || selection.isEmpty || selection.text.length === 0) {
    throw new Refused({ reason: 'no-selection' });
  }
  const saved = selection.fsPath.trim().length > 0 && !selection.uriString.startsWith('untitled:');
  return {
    // Apart from its whole file: a selection is its own text, with its own lines.
    identity: `selection\u0000${selection.uriString}`,
    displayPath: projectScopeDisplayLabel(selection.relativePath, selection.fsPath),
    ...(saved ? { absolutePath: selection.fsPath } : {}),
    text: selection.text,
    lineOffset: selection.startLine !== undefined ? selection.startLine - 1 : 0,
    lines: selection.startLine !== undefined ? 'document' : 'text'
  };
}

/** A group's files, narrowed by its patterns when it has them; a walk that did not complete refuses the plan, never reading fewer files. */
function groupFiles(
  listed: readonly ContextResourceCandidate[],
  scope: Extract<ProjectScope, { kind: 'group' }>,
  walk: ContextGroupPatternWalk | undefined,
  recovering: boolean
): readonly ContextResourceCandidate[] {
  if (scope.match === undefined) {
    return listed.filter((file) => file.group === scope.group);
  }
  // Never widened: a narrowing with no walk behind it reads nothing.
  const narrowed = walk ? narrowContextGroup(listed, { group: scope.group, patterns: scope.match }, walk) : { kind: 'incomplete' as const };
  if (narrowed.kind === 'incomplete') {
    throw new Refused({ reason: 'catalog-unreadable' });
  }
  // Settlement's rule, again at every plan: a pattern that now finds nothing never quietly narrows the search (S53).
  // A fresh search must cover each named pattern. A recovery intersects the completed walk with the
  // missing identities from the original search and reports each identity that disappeared.
  if (!recovering && narrowed.patterns.some((pattern) => pattern.files === 0)) {
    throw new Refused({ reason: 'match-found-nothing' });
  }
  return narrowed.files;
}

/** Natural order of the relative paths; the same path in two roots by root. */
function inReadingOrder(files: readonly ContextResourceCandidate[]): ContextResourceCandidate[] {
  return [...files].sort((a, b) =>
    compareNaturalPaths(a.relativePath, b.relativePath) || compareNaturalPaths(a.workspaceFolderPath, b.workspaceFolderPath));
}

/** The one file `{ group, path }` names in the listing (D3a). */
function configuredFile(listed: readonly ContextResourceCandidate[], group: ContextPathGroup, resourcePath: string): ContextResourceCandidate {
  const inGroup = listed.filter((file) => file.group === group);
  const exact = inGroup.filter((file) => file.relativePath === resourcePath);
  const folded = resourcePath.toLowerCase();
  const matches = exact.length > 0 ? exact : inGroup.filter((file) => file.relativePath.toLowerCase() === folded);
  if (matches.length === 0) {
    throw new Refused({ reason: 'unknown-file' });
  }
  if (matches.length > 1) {
    throw new Refused({ reason: 'ambiguous-file' });
  }
  return matches[0];
}
