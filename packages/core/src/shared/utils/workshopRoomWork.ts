/**
 * The one rule both sides read for what a room's context holds as work
 * (ADR 2026-11-25 D6d). Pure; the host's `workshopRoomHoldsWork` and
 * `hasWorkshopRoomWork` and the webview's `workshopRoomWork` all ask it.
 *
 * A context attachment is the writer's unless the room seed marked it
 * `seeded` when it installed the project's pinned context at a room start.
 * Pinned status is never inferred from today's pinned list, which can change.
 */

export function isWorkshopWriterContextAttachment(attachment: { seeded?: true }): boolean {
  return attachment.seeded !== true;
}

/** How many of a room's context attachments the writer added. */
export function workshopWriterContextAttachmentCount(attachments: ReadonlyArray<{ seeded?: true }>): number {
  return attachments.filter(isWorkshopWriterContextAttachment).length;
}
