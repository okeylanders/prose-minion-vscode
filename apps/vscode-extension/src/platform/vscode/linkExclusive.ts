import { linkSync } from 'node:fs';

/**
 * Publish the caller's complete private file in one exclusive OS operation.
 * Run synchronously at the final authority check. The caller owns both path
 * validation and staging cleanup. A collision or unsupported volume throws
 * its native error. Never fall back to a check followed by rename.
 */
export function linkExclusive(source: string, target: string): void {
  linkSync(source, target);
}
