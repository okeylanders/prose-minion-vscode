/** The store's side of the index backfill (ADR 2026-10-05, amendment 2026-12-09 B5): named files, their index states, whole reads. */
import * as path from 'path';
import { FileType, type FileSystem } from '@/platform';
import { isNamedSessionFileName } from '@/application/services/workshop/WorkshopRoomSlot';
import { isMissingFileSystemPathError } from '@/infrastructure/storage/fileSystemErrors';
import type {
  WorkshopSessionIndexBackfillPort,
  WorkshopSessionIndexFile,
  WorkshopSessionIndexState
} from '@/infrastructure/storage/WorkshopSessionIndexBackfill';

export function createWorkshopSessionIndexBackfillPort(options: {
  fileSystem: FileSystem;
  folder(): string | undefined;
  /** No session file larger than this is read: it stays unindexable. */
  maximumFileBytes: number;
  state(directory: string, fileName: string): Promise<{ state: WorkshopSessionIndexState; sha256?: string }>;
  rebuild(fileName: string, bytes: Uint8Array): Promise<'written' | 'undecodable'>;
}): WorkshopSessionIndexBackfillPort {
  const { fileSystem } = options;
  const directory = (): string => {
    const folder = options.folder();
    if (!folder) { throw new Error('Workshop sessions are unavailable.'); }
    return folder;
  };
  const stat = async (fileName: string) => {
    const found = await fileSystem.stat(path.join(directory(), fileName)).catch(() => undefined);
    return found && found.type === FileType.File && Number.isSafeInteger(found.size) ? { size: found.size, mtime: found.mtime } : undefined;
  };
  return {
    folder: options.folder,
    async files() {
      const folder = directory();
      let entries: Array<[string, FileType]>;
      try {
        entries = await fileSystem.readDirectory(folder);
      } catch (error) {
        if (isMissingFileSystemPathError(error)) { return []; }
        throw error;
      }
      const names = entries.filter(([name, type]) => type === FileType.File && isNamedSessionFileName(name) && !/[/\\]/.test(name))
        .map(([name]) => name).sort((a, b) => b.localeCompare(a));
      const files: WorkshopSessionIndexFile[] = [];
      for (const fileName of names) {
        const found = await stat(fileName);
        if (!found) { continue; }
        const { state, sha256 } = await options.state(folder, fileName);
        files.push({ fileName, state, size: found.size, mtime: found.mtime, ...(sha256 ? { sha256 } : {}) });
      }
      return files;
    },
    async read(fileName) {
      const found = await stat(fileName);
      if (!found) { return { kind: 'gone' }; }
      if (found.size > options.maximumFileBytes) { return { kind: 'unreadable' }; }
      let bytes: Uint8Array;
      try {
        bytes = await fileSystem.readFile(path.join(directory(), fileName));
      } catch (error) {
        return isMissingFileSystemPathError(error) ? { kind: 'gone' } : { kind: 'unreadable' };
      }
      if (bytes.byteLength > options.maximumFileBytes) { return { kind: 'unreadable' }; }
      return { kind: 'read', bytes, size: bytes.byteLength, mtime: found.mtime };
    },
    stat,
    rebuild: options.rebuild
  };
}
