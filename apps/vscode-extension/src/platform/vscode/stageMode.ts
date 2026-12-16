/**
 * A private stage that a hard link publishes. The link shares the stage's inode, so the public name carries
 * whatever mode the stage holds at that instant (ADR 2026-12-15, amendment 2026-12-16).
 *
 * Create the stage with `STAGE_CREATION_MODE`: the kernel then gives it the mode an ordinary new file gets
 * in that folder (0o666 less the umask, or a default ACL's). `holdPrivate` records that mode and narrows the
 * still-empty stage to 0o600 before a byte is written; `restoreForPublication` puts the recorded mode back
 * just before the link. Never read the umask with `process.umask()`: without an argument it sets the
 * process-wide umask and restores it, and another thread can create a file in between (Node DEP0139).
 *
 * Windows has no such modes. There the stage opens as before and no mode call is made.
 */
import * as fs from 'node:fs';

const modes = process.platform !== 'win32';

export const STAGE_CREATION_MODE = modes ? 0o666 : 0o600;

/** The mode the public name should get. `undefined` means leave the file alone. */
export type PublishedMode = number | undefined;

/** Call on the descriptor just created with `STAGE_CREATION_MODE`, while the stage is still empty. */
export function holdPrivate(fd: number): PublishedMode {
  if (!modes) { return undefined; }
  const published = fs.fstatSync(fd).mode & 0o777;
  fs.fchmodSync(fd, 0o600);
  return published;
}

/** Call after the bytes are verified, immediately before the owner's last check and the link. */
export function restoreForPublication(fd: number, published: PublishedMode): void {
  if (published !== undefined) { fs.fchmodSync(fd, published); }
}
