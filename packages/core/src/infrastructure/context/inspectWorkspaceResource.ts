import * as path from 'path';
import { FileType, type FileSystem } from '@/platform';
import { isPathWithinRoot } from '@/infrastructure/storage/pathContainment';

type ResourceInspection =
  | { kind: 'ok'; sizeBytes: number; fileType: FileType }
  | { kind: 'outside' | 'link' | 'unreadable' };

/** The shared metadata check for configured resources and an Assistant excerpt's source.
 * Check containment first, then reject a link in any workspace-relative path component.
 */
export async function inspectWorkspaceResource(
  fileSystem: Pick<FileSystem, 'stat'>, root: string, candidate: string
): Promise<ResourceInspection> {
  if (!isPathWithinRoot(root, candidate)) { return { kind: 'outside' }; }
  let currentPath = root;
  let sizeBytes = 0;
  let fileType = FileType.Unknown;
  for (const segment of path.relative(root, candidate).split(path.sep).filter(Boolean)) {
    currentPath = path.join(currentPath, segment);
    try {
      const stat = await fileSystem.stat(currentPath);
      if ((stat.type & FileType.SymbolicLink) !== 0) { return { kind: 'link' }; }
      sizeBytes = stat.size;
      fileType = stat.type;
    } catch {
      return { kind: 'unreadable' };
    }
  }
  return { kind: 'ok', sizeBytes, fileType };
}
