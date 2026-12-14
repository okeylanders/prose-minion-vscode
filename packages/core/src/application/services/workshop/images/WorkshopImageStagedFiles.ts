/**
 * Which image files a removed pill may take with it (ADR 2026-12-09 D5,
 * P10). One per window, built in `extension.ts`.
 *
 * A sent image is never deleted. A pill removed before it was ever sent
 * takes its file only when **its own stage** created the file, it was never
 * sent, and no other staged or sent reference in this window's open rooms
 * holds it.
 *
 * - **Created, by stage** (PR #449 P2-1): a stage that wrote the file (the
 *   store's `created`) takes a claim, and only the pill that stage staged,
 *   in the room it was staged in, may present it. A stage that found the
 *   file already there takes none: it belongs to someone else, maybe a saved
 *   session this window no longer has open. A claim ends when its pill
 *   leaves the open room any way but a removal (the room is replaced or
 *   closed, so its unsent pill lives on in a saved session): the room's
 *   handler relinquishes it, and from then on the file is no one's to delete.
 * - **Sent:** a send carried it to a model (marked at dispatch, before any
 *   reply): from then on a session file may name it, even one this window
 *   no longer has open, so it is never deleted, here or later.
 * - **Held:** each open room registers what it holds (its staged pills and
 *   its ledger's references); a file another room holds stays.
 *
 * A file left behind is harmless; a file deleted under a saved pill is not.
 * Every doubt keeps the file. Asset ids only: nothing here names a file or
 * a path.
 */

/** What one open room holds: true when a staged pill or a sent reference names `asset`. */
export type WorkshopImageHolder = (asset: string) => boolean;

/** One stage's claim on the file it created. Only that stage's pill presents it. */
export interface WorkshopImageCreatedClaim {
  readonly asset: string;
}

export class WorkshopImageStagedFiles {
  private readonly created = new Map<string, WorkshopImageCreatedClaim>();
  private readonly sent = new Set<string>();
  private readonly holders = new Set<WorkshopImageHolder>();

  /** A stage in this window created the file: its claim, or none for a file already sent. */
  noteCreated(asset: string): WorkshopImageCreatedClaim | undefined {
    if (this.sent.has(asset)) {
      return undefined;
    }
    const claim: WorkshopImageCreatedClaim = Object.freeze({ asset });
    this.created.set(asset, claim);
    return claim;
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
   * Whether a removed pill's file may go: the pill's own stage created it, it
   * was never sent, and no open room holds it. The caller's own room has
   * already let go of the pill. A holder that throws counts as holding it.
   */
  removable(claim: WorkshopImageCreatedClaim): boolean {
    if (this.created.get(claim.asset) !== claim || this.sent.has(claim.asset)) {
      return false;
    }
    for (const holds of this.holders) {
      try {
        if (holds(claim.asset)) {
          return false;
        }
      } catch {
        return false;
      }
    }
    return true;
  }

  /**
   * The claim ends: its file is gone, or its pill left the open room unsent
   * and unremoved. A newer stage's claim on the same file stays.
   */
  relinquish(claim: WorkshopImageCreatedClaim): void {
    if (this.created.get(claim.asset) === claim) {
      this.created.delete(claim.asset);
    }
  }
}
