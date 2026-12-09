/**
 * An image as a message attachment (ADR 2026-12-09 D1, D6). Pure.
 *
 * Its label is the constant `Image`; it has no text body (`words` 0, and an
 * empty `content` wherever a body is kept) and no file provenance. Its meta
 * is a reference to the stored file, never its bytes, a name or a path. One
 * validator reads that meta on a pending attachment, a turn's attachment
 * reference and a thread artifact, so the three cannot drift.
 */

import type { WorkshopImageAttachmentMeta } from '@messages';
import {
  WORKSHOP_IMAGE_ATTACHMENT_LABEL,
  isWorkshopImageAssetId,
  isWorkshopImageFormat
} from '@shared/constants/workshopImages';
import { exactObject, shapeError } from './persistedValidation';
import type { WorkshopMessageAttachmentInput } from './WorkshopSessionRecords';

/** What an image attachment never carries: another kind's meta, or a file's provenance. */
const NOT_ON_AN_IMAGE = ['lightboxTile', 'selectedText', 'pastedText', 'sourceUri', 'relativePath', 'configuredResource', 'truncation'];

/** The staged input for an image already in the store. */
export function workshopImageAttachmentInput(image: WorkshopImageAttachmentMeta): WorkshopMessageAttachmentInput {
  return { label: WORKSHOP_IMAGE_ATTACHMENT_LABEL, words: 0, content: '', image: cloneWorkshopImageMeta(image) };
}

export function cloneWorkshopImageMeta(meta: WorkshopImageAttachmentMeta): WorkshopImageAttachmentMeta {
  return { ...meta, ...(meta.scaledFrom ? { scaledFrom: { ...meta.scaledFrom } } : {}) };
}

/** Whether two image metas name the same stored picture with the same facts. */
export function sameWorkshopImageMeta(left: WorkshopImageAttachmentMeta, right: WorkshopImageAttachmentMeta): boolean {
  return left.asset === right.asset && left.format === right.format && left.width === right.width
    && left.height === right.height && left.bytes === right.bytes
    && left.scaledFrom?.width === right.scaledFrom?.width && left.scaledFrom?.height === right.scaledFrom?.height;
}

function positiveDimension(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/**
 * The image meta alone, exact. Its sizes are whole and positive; a scaled
 * image was scaled down, never up. Bounds that may change between releases
 * (the long edge, the bytes) are the stage's to enforce, never the codec's:
 * a session saved under one release's bounds keeps reading under another's.
 */
export function assertOptionalWorkshopImageMeta(value: unknown, path: string): void {
  if (value === undefined) {
    return;
  }
  const meta = exactObject(value, path, ['asset', 'format', 'width', 'height', 'bytes'], ['scaledFrom']);
  if (!isWorkshopImageAssetId(meta.asset)) {
    shapeError(`${path}.asset`, 'a SHA-256 digest, 64 lower-case hex');
  }
  if (!isWorkshopImageFormat(meta.format)) {
    shapeError(`${path}.format`, 'png, jpeg, webp or gif');
  }
  if (!positiveDimension(meta.width) || !positiveDimension(meta.height) || !positiveDimension(meta.bytes)) {
    shapeError(path, 'a whole, positive width, height and byte count');
  }
  if (meta.scaledFrom !== undefined) {
    const from = exactObject(meta.scaledFrom, `${path}.scaledFrom`, ['width', 'height']);
    if (!positiveDimension(from.width) || !positiveDimension(from.height)
      || from.width < meta.width || from.height < meta.height || (from.width === meta.width && from.height === meta.height)) {
      shapeError(`${path}.scaledFrom`, 'the larger size the image was scaled down from');
    }
  }
}

/** An attachment or reference that carries `image`: the meta, the constant label, no body and no provenance. */
export function assertWorkshopImageRecord(ref: Record<string, unknown>, path: string): void {
  if (ref.image === undefined) {
    return;
  }
  assertOptionalWorkshopImageMeta(ref.image, `${path}.image`);
  if (ref.label !== WORKSHOP_IMAGE_ATTACHMENT_LABEL || ref.words !== 0
    || (ref.content !== undefined && ref.content !== '') || NOT_ON_AN_IMAGE.some((key) => ref[key] !== undefined)) {
    shapeError(path, 'an image attachment labelled Image, with no body and no file provenance');
  }
}
