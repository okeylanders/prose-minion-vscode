import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TextDecoder } from 'node:util';
import { FileType, type FileSystem, type Workspace, type ShellService } from '@/platform';
import type { AssistantExcerptFileResult, AssistantExcerptFileAction } from '@messages';
import type { WorkshopContextIntakeService } from '@/application/services/workshop/WorkshopContextIntakeService';
import { searchConfiguredResourceContent } from '@/application/services/ConfiguredResourceContentSearch';
import { inspectWorkspaceResource } from '@/infrastructure/context/inspectWorkspaceResource';
import { isContextResourceFile } from '@/infrastructure/context/ContextResourcePaths';
import { isPathWithinRoot } from '@/infrastructure/storage/pathContainment';
import { lightboxFileKey } from '@/infrastructure/lightbox/LightboxFileKey';
import { assistantSourceDisplayPath } from '@/utils/assistantSourceDisplayPath';
import { countWords } from '@/utils/textUtils';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const unavailable = 'Could not read this file as workspace text. Choose another file.';
const outside = 'Choose a text file inside an open workspace folder.';
const tooLong = 'This file holds more text than the excerpt can fit. Select a scene and use Paste.';
const refused = (message: string): AssistantExcerptFileResult => ({ kind: 'refused', message });

/** Why the shared read has no text. Each door says it in its own words. */
type ReadFault = { fault: 'outside' | 'unreadable' | 'changing' | 'not-text' | 'too-large' } | { fault: 'too-long'; words: number };

const wordCount = (words: number) => `about ${words.toLocaleString('en-US')} ${words === 1 ? 'word' : 'words'}`;

function chooseRefusal(fault: ReadFault): string {
  switch (fault.fault) {
    case 'outside': return outside;
    case 'too-large': return tooLong;
    case 'too-long': return `This file is ${wordCount(fault.words)}, more than the excerpt holds. Select a scene and use Paste.`;
    default: return unavailable;
  }
}

function reloadRefusal(name: string, fault: ReadFault | { fault: 'empty' }): string {
  const why = () => {
    switch (fault.fault) {
      case 'outside': return 'It isn’t in an open workspace folder.';
      case 'unreadable': return 'It may have been moved, renamed or deleted.';
      case 'changing': return 'It was changing while it was read. Try again.';
      case 'not-text': return 'It isn’t plain text now.';
      case 'too-large': return 'It holds more text than the excerpt can fit now.';
      case 'too-long': return `It’s ${wordCount(fault.words)} now, more than the excerpt holds.`;
      case 'empty': return 'It’s empty now.';
    }
  };
  return `Couldn’t reload ${name}, so nothing was sent. ${why()} To run on the text shown here, clear the file with ×.`;
}

/** Both picker doors meet at the same checked, whole-file read. */
export class AssistantExcerptFiles {
  constructor(
    private readonly catalogs: Pick<WorkshopContextIntakeService, 'openCatalog'>,
    private readonly workspace: Workspace,
    private readonly fs: FileSystem,
    private readonly shell: ShellService,
    /** A yes or no, so this class never holds the port that can edit a document. */
    private readonly hasUnsavedChanges: (uri: string) => boolean = () => false
  ) {}

  async answer(request: AssistantExcerptFileAction): Promise<AssistantExcerptFileResult> {
    if (request.action === 'reload') { return this.reload(request.uri); }
    try {
      if (request.action === 'explore') {
        const root = this.workspace.workspaceFolders().find(folder => !folder.nonLocal);
        if (!root) { return refused(outside); }
        const picked = await this.shell.pickFile({ title: 'Choose a file for the excerpt', openLabel: 'Use file', defaultPath: root.path });
        if (!picked) { return { kind: 'cancelled' }; }
        const url = new URL(picked.uri);
        if (url.protocol !== 'file:' || url.host || url.search || url.hash || fileURLToPath(url) !== picked.fsPath) {
          return refused(outside);
        }
        return await this.choose(picked.fsPath);
      }

      const catalog = await this.catalogs.openCatalog('counts');
      const rows = catalog.entries().filter(row => isContextResourceFile(row.path) && this.containingFolder(row.absolutePath));
      switch (request.action) {
        case 'catalog':
          return { kind: 'catalog', entries: rows.map(({group, path: display, label, sizeBytes, absolutePath}) =>
            ({group, path: display, label, sizeBytes, fileKey: lightboxFileKey(absolutePath)})) };
        case 'search': {
          if (typeof request.query !== 'string' || !request.query.trim()) { return refused('Enter a search term.'); }
          const results = await searchConfiguredResourceContent(catalog, rows, request.query, async (row, limit) => {
            try {
              const file = await this.read(row.absolutePath, limit);
              return 'fault' in file ? undefined : file.text;
            } catch { return undefined; }
          });
          if (results) { return {kind: 'search', results}; }
          return refused('Could not search the configured files.');
        }
        case 'pick': {
          const selected = rows.find(row => lightboxFileKey(row.absolutePath) === request.fileKey);
          return selected ? await this.choose(selected.absolutePath) : refused('That file is no longer in your configured project folders.');
        }
        default:
          return refused(unavailable);
      }
    } catch {
      if (request.action === 'catalog') { return {kind: 'catalog', entries: [], unreadable: true}; }
      return refused(unavailable);
    }
  }

  private async choose(candidate: string): Promise<AssistantExcerptFileResult> {
    const file = await this.read(candidate);
    return 'fault' in file ? refused(chooseRefusal(file)) : file;
  }

  /**
   * The chosen file as it's saved now, for the run that asked (ADR 2026-12-15 D4b). After a restart the remembered URI
   * is all there is. It's a claim: only the exact URI this class issues for a path is read, by the same checked read.
   */
  private async reload(uri: unknown): Promise<AssistantExcerptFileResult> {
    let name = 'the chosen file';
    try {
      const candidate = typeof uri === 'string' ? fileURLToPath(uri) : '';
      if (!candidate || pathToFileURL(candidate).href !== uri) { return refused(reloadRefusal(name, { fault: 'outside' })); }
      name = assistantSourceDisplayPath(path.basename(candidate)) ?? name;
      const file = await this.read(candidate);
      if ('fault' in file) { return refused(reloadRefusal(name, file)); }
      return file.text.trim() ? file : refused(reloadRefusal(name, { fault: 'empty' }));
    } catch {
      return refused(reloadRefusal(name, { fault: 'unreadable' }));
    }
  }

  private containingFolder(candidate: string) {
    if (!path.isAbsolute(candidate) || path.normalize(candidate) !== candidate) { return undefined; }
    return this.workspace.workspaceFolders().filter(folder => !folder.nonLocal && isPathWithinRoot(folder.path, candidate))
      .sort((a, b) => b.path.length - a.path.length)[0];
  }

  private async read(candidate: string, searchByteLimit?: number): Promise<ReadFault | Extract<AssistantExcerptFileResult, { kind: 'file' }>> {
    const root = this.containingFolder(candidate);
    if (!root) { return { fault: 'outside' }; }
    const relative = path.relative(root.path, candidate).split(path.sep).join('/');
    const displayPath = assistantSourceDisplayPath(this.workspace.workspaceFolders().length > 1 ? root.name + '/' + relative : relative);
    if (!displayPath) { return { fault: 'unreadable' }; }

    const inspected = await inspectWorkspaceResource(this.fs, root.path, candidate);
    if (inspected.kind !== 'ok' || inspected.fileType !== FileType.File ||
      !Number.isSafeInteger(inspected.sizeBytes) || inspected.sizeBytes < 0) { return { fault: 'unreadable' }; }
    const byteLimit = searchByteLimit ?? PROMPT_BUDGETS.sourceDocument.bytes;
    if (inspected.sizeBytes > byteLimit) { return { fault: 'too-large' }; }
    if (this.containingFolder(candidate)?.path !== root.path) { return { fault: 'outside' }; }
    const bytes = await (this.fs.readFileBounded?.(candidate, byteLimit) ?? this.fs.readFile(candidate));
    if (bytes === 'too-large' || bytes.byteLength > byteLimit) { return { fault: 'too-large' }; }
    if (bytes.byteLength !== inspected.sizeBytes || this.containingFolder(candidate)?.path !== root.path) { return { fault: 'changing' }; }
    let text: string;
    try { text = new TextDecoder('utf-8', {fatal: true}).decode(bytes); } catch { return { fault: 'not-text' }; }
    if (/[\u0000-\u0008\u000b\u000e-\u001f\u007f]/u.test(text)) { return { fault: 'not-text' }; }
    if (searchByteLimit === undefined && text.length > PROMPT_BUDGETS.assistantExcerptFind.excerptCharacters) {
      return { fault: 'too-long', words: countWords(text) };
    }
    const { href: uri } = pathToFileURL(candidate);
    return {kind: 'file', text, source: {uri, displayPath, wholeFile: true, startLine: 1,
      endLine: 1 + (text.match(/\r\n|[\r\n]/gu)?.length ?? 0)}, ...(this.hasUnsavedChanges(uri) && { unsaved: true as const })};
  }
}
