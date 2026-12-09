/**
 * Which image files a removed pill may take with it (ADR 2026-12-09 D5,
 * P10). One per window, built in `extension.ts`.
 *
 * A sent image is never deleted. A pill removed before it was ever sent
 * takes its file only when this window's stage created the file and no
 * other staged or sent reference in this window's open rooms holds it.
 *
 * - **Created:** a stage wrote the file (the store's `created`). A file that
 *   was already there belongs to someone else, maybe another session.
 * - **Sent:** a send carried it to a model (marked at dispatch, before any
 *   reply): from then on a session file may name it, even one this window
 *   no longer has open, so it is never deleted, here or later.
 * - **Held:** each open room registers what it holds (its staged pills and
 *   its ledger's references); a file another room holds stays.
 *
 * Asset ids only: nothing here names a file or a path.
 */

/** What one open room holds: true when a staged pill or a sent reference names `asset`. */
export type WorkshopImageHolder = (asset: string) => boolean;

export class WorkshopImageStagedFiles {
  private readonly created = new Set<string>();
  private readonly sent = new Set<string>();
  private readonly holders = new Set<WorkshopImageHolder>();

  /** A stage in this window created the file. */
  noteCreated(asset: string): void {
    if (!this.sent.has(asset)) {
      this.created.add(asset);
    }
  }

  /** A send carried these to a model: never deleted from now on. */
  noteSent(assets: Iterable<string>): void {
    for (const asset of assets) {
      this.sent.add(asset);
      this.created.delete(asset);
    }
  }

  /** An open room's holdings, until the returned closure is called (the room's handler disposes). */
  hold(holder: WorkshopImageHolder): () => void {
    this.holders.add(holder);
    return () => {
      this.holders.delete(holder);
    };
  }

  /**
   * Whether a removed pill's file may go: created here, never sent, and held
   * by no open room. The caller's own room has already let go of the pill.
   * A holder that throws counts as holding it.
   */
  removable(asset: string): boolean {
    if (!this.created.has(asset) || this.sent.has(asset)) {
      return false;
    }
    for (const holds of this.holders) {
      try {
        if (holds(asset)) {
          return false;
        }
      } catch {
        return false;
      }
    }
    return true;
  }

  /** The file is gone (or was never this window's to delete): forget it. */
  forget(asset: string): void {
    this.created.delete(asset);
  }
}
