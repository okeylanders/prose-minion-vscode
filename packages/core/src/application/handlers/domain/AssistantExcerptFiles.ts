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

/** Both picker doors meet at the same checked, whole-file read. */
export class AssistantExcerptFiles {
  constructor(
    private readonly catalogs: Pick<WorkshopContextIntakeService, 'openCatalog'>,
    private readonly workspace: Workspace,
    private readonly fs: FileSystem,
    private readonly shell: ShellService
  ) {}

  async answer(request: AssistantExcerptFileAction): Promise<AssistantExcerptFileResult> {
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
        return await this.read(picked.fsPath);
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
              return file.kind === 'file' ? file.text : undefined;
            } catch { return undefined; }
          });
          if (results) { return {kind: 'search', results}; }
          return refused('Could not search the configured files.');
        }
        case 'pick': {
          const selected = rows.find(row => lightboxFileKey(row.absolutePath) === request.fileKey);
          return selected ? await this.read(selected.absolutePath) : refused('That file is no longer in your configured project folders.');
        }
        default:
          return refused(unavailable);
      }
    } catch {
      if (request.action === 'catalog') { return {kind: 'catalog', entries: [], unreadable: true}; }
      return refused(unavailable);
    }
  }

  private containingFolder(candidate: string) {
    if (!path.isAbsolute(candidate) || path.normalize(candidate) !== candidate) { return undefined; }
    return this.workspace.workspaceFolders().filter(folder => !folder.nonLocal && isPathWithinRoot(folder.path, candidate))
      .sort((a, b) => b.path.length - a.path.length)[0];
  }

  private async read(candidate: string, searchByteLimit?: number): Promise<AssistantExcerptFileResult> {
    const root = this.containingFolder(candidate);
    if (!root) { return refused(outside); }
    const relative = path.relative(root.path, candidate).split(path.sep).join('/');
    const displayPath = assistantSourceDisplayPath(this.workspace.workspaceFolders().length > 1 ? root.name + '/' + relative : relative);
    if (!displayPath) { return refused(unavailable); }

    const inspected = await inspectWorkspaceResource(this.fs, root.path, candidate);
    if (inspected.kind !== 'ok' || inspected.fileType !== FileType.File ||
      !Number.isSafeInteger(inspected.sizeBytes) || inspected.sizeBytes < 0) { return refused(unavailable); }
    const byteLimit = searchByteLimit ?? PROMPT_BUDGETS.sourceDocument.bytes;
    if (inspected.sizeBytes > byteLimit) { return refused(tooLong); }
    if (this.containingFolder(candidate)?.path !== root.path) { return refused(outside); }
    const bytes = await (this.fs.readFileBounded?.(candidate, byteLimit) ?? this.fs.readFile(candidate));
    if (bytes === 'too-large' || bytes.byteLength > byteLimit) { return refused(tooLong); }
    if (bytes.byteLength !== inspected.sizeBytes || this.containingFolder(candidate)?.path !== root.path) { return refused(unavailable); }
    const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
    if (/[\u0000-\u0008\u000b\u000e-\u001f\u007f]/u.test(text)) { return refused(unavailable); }
    if (searchByteLimit === undefined && text.length > PROMPT_BUDGETS.assistantExcerptFind.excerptCharacters) {
      const words = countWords(text);
      return refused(`This file is about ${words.toLocaleString('en-US')} ${words === 1 ? 'word' : 'words'}, more than the excerpt holds. Select a scene and use Paste.`);
    }
    return {kind: 'file', text, source: {uri: pathToFileURL(candidate).href, displayPath, wholeFile: true, startLine: 1,
      endLine: 1 + (text.match(/\r\n|[\r\n]/gu)?.length ?? 0)}};
  }
}
