/**
 * What a writer is told when a saved file holds something this build doesn't
 * know: a newer Prose Minion may have written it, and updating is what helps.
 * Always a possibility, since a hand-edited or damaged file can look the same.
 */
export const NEWER_VERSION_CAUSE = 'may have been saved by a newer version of Prose Minion. Update Prose Minion to open it.';

/** Beside a count of files that couldn't be read, whose causes aren't told apart. */
export function newerVersionHint(count: number): string {
  return count === 1
    ? 'It may have been saved by a newer version of Prose Minion. If so, update to open it.'
    : 'They may have been saved by a newer version of Prose Minion. If so, update to open them.';
}
