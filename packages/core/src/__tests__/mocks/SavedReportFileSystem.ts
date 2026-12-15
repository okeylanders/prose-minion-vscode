import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import { FileType, type PrivateFileOperation } from '@/platform';
import { MemoryFileSystem } from './MemoryFileSystem';

/** Real-file identity and uncertain native operations are exercised against the VS Code adapter. */
export class SavedReportFileSystem extends MemoryFileSystem {
  readonly dirs = new Set<string>(['/novel']);
  link?: string;
  reportStorage(): 'project' { return 'project'; }
  async createDirectory(name?: string): Promise<void> { if (name) { this.dirs.add(name); } }
  async stat(name: string) {
    return this.dirs.has(name)
      ? { type: name === this.link ? FileType.SymbolicLink : FileType.Directory, size: 0, mtime: 0, ctime: 0 }
      : super.stat(name);
  }
  async readDirectory(name: string): Promise<Array<[string, FileType]>> {
    return this.dirs.has(name) && ![...this.files.keys()].some(f => f.startsWith(name + path.sep))
      ? [] : super.readDirectory(name);
  }
  readonly publishExclusive = (source: string, target: string): void => {
    const entry = this.files.get(source);
    if (!entry) { throw Object.assign(new Error('Missing stage'), { code: 'ENOENT' }); }
    if (this.files.has(target)) { throw Object.assign(new Error('Alice collision'), { code: 'EEXIST' }); }
    this.files.set(target, entry);
  };
  async preparePrivateFile(name: string, bytes: Uint8Array, action: 'publish' | 'delete'): Promise<PrivateFileOperation> {
    const publishing = action === 'publish';
    const source = publishing ? path.join(path.dirname(name), '.stage-' + randomUUID()) : name;
    if (publishing) { await this.writeFile(source, bytes); }
    const pinned = this.files.get(source);
    const owned = () => pinned && this.files.get(source) === pinned && Buffer.from(bytes).equals(pinned);
    return {
      commit: () => {
        if (!owned()) { throw new Error('changed'); }
        if (publishing) {
          this.publishExclusive(source, name);
        } else {
          this.files.delete(name);
        }
      },
      release: async () => { if (publishing && owned()) { this.files.delete(source); } }
    };
  }
}
