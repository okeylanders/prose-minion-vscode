/**
 * How many of a paste's, drop's or pick's images a room can take (ADR
 * 2026-12-09 D2, P13), in order. Pure, and run on both sides: the webview
 * prepares only what fits, so no pixel work or bytes go to an image the
 * room cannot take; the host checks again, and its answer is the one that
 * counts.
 *
 * - **Per conversation:** the room's sent images plus its staged ones, at
 *   most `perRoom`.
 * - **Per message:** staged images, at most `perMessage`.
 * - **Slots:** an image takes one of the message's attachment slots.
 *
 * Where several bounds stop an image, the widest one names it: a full
 * conversation, then a message full of images, then a full tray.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

export type WorkshopImageBoundRefusal = 'per-room' | 'per-message' | 'slots';

/** What the room holds now: staged attachments of every kind, staged images, and images already sent. */
export interface WorkshopImageRoomCounts {
  attachments: number;
  images: number;
  sentImages: number;
}

export interface WorkshopImageAdmissionBounds {
  perRoom: number;
  perMessage: number;
  attachmentsPerMessage: number;
}

const BOUNDS: WorkshopImageAdmissionBounds = {
  perRoom: PROMPT_BUDGETS.workshopImages.perRoom,
  perMessage: PROMPT_BUDGETS.workshopImages.perMessage,
  attachmentsPerMessage: PROMPT_BUDGETS.workshopThreadArtifacts.itemsPerMessage
};

export interface WorkshopImageAdmission {
  /** The first `admitted` candidates fit, in order; the rest do not. */
  admitted: number;
  refused: Partial<Record<WorkshopImageBoundRefusal, number>>;
}

export function workshopImageAdmission(
  candidates: number,
  room: WorkshopImageRoomCounts,
  bounds: WorkshopImageAdmissionBounds = BOUNDS
): WorkshopImageAdmission {
  const refused: Partial<Record<WorkshopImageBoundRefusal, number>> = {};
  let { attachments, images } = room;
  let admitted = 0;
  for (let index = 0; index < candidates; index += 1) {
    const reason: WorkshopImageBoundRefusal | undefined =
      room.sentImages + images >= bounds.perRoom ? 'per-room'
        : images >= bounds.perMessage ? 'per-message'
          : attachments >= bounds.attachmentsPerMessage ? 'slots'
            : undefined;
    if (reason) {
      refused[reason] = (refused[reason] ?? 0) + 1;
      continue;
    }
    admitted += 1;
    attachments += 1;
    images += 1;
  }
  return { admitted, refused };
}
