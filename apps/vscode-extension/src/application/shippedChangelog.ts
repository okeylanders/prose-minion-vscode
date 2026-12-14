import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Where the changelog the personas read ships (ADR 2026-11-17, addendum
 * 2026-12-10, C1).
 *
 * `vsce` writes the manifest's changelog into the VSIX as `changelog.md`,
 * lower case, whatever the repository calls it; the Extension Development
 * Host runs from the repository, where it is `CHANGELOG.md`. On a
 * case-sensitive file system (Linux) only one spelling exists, so a fixed
 * `CHANGELOG.md` left every Linux install without a changelog area. Prefer
 * the packaged name, fall back to the repository's, and name the packaged one
 * when neither exists so the reader reports it unavailable as before.
 */
export const SHIPPED_CHANGELOG_NAMES = ['changelog.md', 'CHANGELOG.md'] as const;

export function shippedChangelogPath(
  extensionPath: string,
  exists: (candidate: string) => boolean = fs.existsSync
): string {
  const found = SHIPPED_CHANGELOG_NAMES
    .map((name) => path.join(extensionPath, name))
    .find((candidate) => exists(candidate));
  return found ?? path.join(extensionPath, SHIPPED_CHANGELOG_NAMES[0]);
}
