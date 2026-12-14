/**
 * The `FileWatcher` port's test double (ADR 2026-12-09 D1): a test fires
 * changes by hand into every live watch whose directory holds the path and
 * whose one-segment pattern matches its name.
 */

import * as path from 'path';
import type { FileChange, FileChangeKind, FileWatcher, FileWatchSubscription } from '@/platform';

interface Watch { directory: string; pattern: RegExp; listener: (change: FileChange) => void; live: boolean }

const segmentPattern = (glob: string): RegExp =>
  new RegExp(`^${glob.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/\\\\]*')}$`);

export class FakeFileWatcher implements FileWatcher {
  private readonly watches: Watch[] = [];

  watch(directory: string, pattern: string, listener: (change: FileChange) => void): FileWatchSubscription {
    const watch: Watch = { directory: path.normalize(directory), pattern: segmentPattern(pattern), listener, live: true };
    this.watches.push(watch);
    return { dispose: () => { watch.live = false; } };
  }

  /** Watches still live, for asserting a subscription was released. */
  get liveWatches(): number {
    return this.watches.filter((watch) => watch.live).length;
  }

  fire(kind: FileChangeKind, filePath: string): void {
    const directory = path.dirname(path.normalize(filePath));
    const name = path.basename(filePath);
    for (const watch of this.watches) {
      if (watch.live && watch.directory === directory && watch.pattern.test(name)) {
        watch.listener({ kind, path: filePath });
      }
    }
  }
}
