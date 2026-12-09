/**
 * Images on a Workshop message (ADR 2026-12-09). The meta an image
 * attachment carries on a staged attachment, a turn's attachment reference
 * and its thread artifact (D1, D6): the stored file's content address, its
 * format and size as stored and sent, and the size it was scaled from. Never
 * a file name, a path or pixels: a session file holds this reference, and
 * the bytes live in the project's assets folder.
 */

import type { WorkshopImageFormat } from '@shared/constants/workshopImages';

export interface WorkshopImageAttachmentMeta {
  /** SHA-256 of the stored bytes, 64 lower-case hex: the asset's name in the store. */
  asset: string;
  format: WorkshopImageFormat;
  /** As stored and sent. */
  width: number;
  height: number;
  /** The stored file's size. */
  bytes: number;
  /** The original's size, when the long edge was scaled down for sending. */
  scaledFrom?: { width: number; height: number };
}
