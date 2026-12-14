/**
 * Images on a Workshop message (ADR 2026-12-09). The meta an image
 * attachment carries on a staged attachment, a turn's attachment reference
 * and its thread artifact (D1, D6): the stored file's content address, its
 * format and size as stored and sent, and the size it was scaled from. Never
 * a file name, a path or pixels: a session file holds this reference, and
 * the bytes live in the project's assets folder.
 */

import type { MessageEnvelope, MessageType } from '../base';
import type { WorkshopImageFormat } from '@shared/constants/workshopImages';
import type { WorkshopImageIntakeRefusal } from '@shared/constants/workshopImageWords';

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

/** How many images each reason refused (`WORKSHOP_IMAGE_INTAKE_REFUSALS`). */
export type WorkshopImageRefusalCounts = Partial<Record<WorkshopImageIntakeRefusal, number>>;

/** Attach image… (D3): the host's picker, bound to the room that asked. */
export interface WorkshopPickImagePayload {
  requestId: string;
  roomRevision: number;
}

export interface WorkshopPickImageMessage extends MessageEnvelope<WorkshopPickImagePayload> {
  type: MessageType.WORKSHOP_PICK_IMAGE;
}

/**
 * The picked file, read and checked on the host, handed to the asking
 * webview for the pixel work (D3, D4); or why it was not, or nothing when
 * the picker was dismissed.
 */
export interface WorkshopPrepareImagePayload {
  requestId: string;
  roomRevision: number;
  image?: { format: WorkshopImageFormat; bytes: Uint8Array };
  refused?: WorkshopImageRefusalCounts;
  /** The picked file's size, when it was refused as too large: the line says it. */
  size?: number;
}

export interface WorkshopPrepareImageMessage extends MessageEnvelope<WorkshopPrepareImagePayload> {
  type: MessageType.WORKSHOP_PREPARE_IMAGE;
}

/** One image as the webview prepared it: the bytes to store and send, its WebP thumbnail, and the original's size. */
export interface WorkshopStageImageItem {
  format: WorkshopImageFormat;
  bytes: Uint8Array;
  thumbnail: Uint8Array;
  width: number;
  height: number;
  original: { width: number; height: number };
}

/**
 * The one stage message (D3): every image of one paste, drop or pick, in
 * order, with what the webview already refused, so one answer counts both.
 */
export interface WorkshopStageImagePayload {
  requestId: string;
  roomRevision: number;
  images: WorkshopStageImageItem[];
  /** Refused in the webview, before anything was posted. */
  refused?: WorkshopImageRefusalCounts;
}

export interface WorkshopStageImageMessage extends MessageEnvelope<WorkshopStageImagePayload> {
  type: MessageType.WORKSHOP_STAGE_IMAGE;
}

/** What one stage came to: how many were staged, and each refusal counted (the webview's included). */
export interface WorkshopImageResultPayload {
  requestId: string;
  roomRevision: number;
  staged: number;
  refused: WorkshopImageRefusalCounts;
}

export interface WorkshopImageResultMessage extends MessageEnvelope<WorkshopImageResultPayload> {
  type: MessageType.WORKSHOP_IMAGE_RESULT;
}

/** An image this room holds (D10): a staged attachment, or a sent one by its turn and artifact. Never a file. */
export type WorkshopImageRef =
  | { attachmentId: string }
  | { turnId: string; artifactId: string };

export interface WorkshopRequestImageThumbnailsPayload {
  requestId: string;
  roomRevision: number;
  images: WorkshopImageRef[];
}

export interface WorkshopRequestImageThumbnailsMessage extends MessageEnvelope<WorkshopRequestImageThumbnailsPayload> {
  type: MessageType.WORKSHOP_REQUEST_IMAGE_THUMBNAILS;
}

/** A thumbnail as a `data:image/webp;base64,…` URL, or `missing` when its file does not read. */
export interface WorkshopImageThumbnail {
  ref: WorkshopImageRef;
  dataUrl?: string;
  missing?: true;
}

export interface WorkshopImageThumbnailsPayload {
  requestId: string;
  roomRevision: number;
  thumbnails: WorkshopImageThumbnail[];
}

export interface WorkshopImageThumbnailsMessage extends MessageEnvelope<WorkshopImageThumbnailsPayload> {
  type: MessageType.WORKSHOP_IMAGE_THUMBNAILS;
}

/** The viewer's image (D10): one image a request, by reference, answered as a `data:` URL or `missing`. */
export interface WorkshopRequestImagePayload {
  requestId: string;
  roomRevision: number;
  image: WorkshopImageRef;
}

export interface WorkshopRequestImageMessage extends MessageEnvelope<WorkshopRequestImagePayload> {
  type: MessageType.WORKSHOP_REQUEST_IMAGE;
}

export interface WorkshopImageContentPayload {
  requestId: string;
  roomRevision: number;
  dataUrl?: string;
  missing?: true;
}

export interface WorkshopImageContentMessage extends MessageEnvelope<WorkshopImageContentPayload> {
  type: MessageType.WORKSHOP_IMAGE_CONTENT;
}

/** Open in editor tab (D11, P3): the stored file in VS Code's image preview, by reference. */
export interface WorkshopOpenImageFilePayload {
  requestId: string;
  roomRevision: number;
  image: WorkshopImageRef;
}

export interface WorkshopOpenImageFileMessage extends MessageEnvelope<WorkshopOpenImageFilePayload> {
  type: MessageType.WORKSHOP_OPEN_IMAGE_FILE;
}

export interface WorkshopImageFileOpenedPayload {
  requestId: string;
  roomRevision: number;
  opened: boolean;
}

export interface WorkshopImageFileOpenedMessage extends MessageEnvelope<WorkshopImageFileOpenedPayload> {
  type: MessageType.WORKSHOP_IMAGE_FILE_OPENED;
}
