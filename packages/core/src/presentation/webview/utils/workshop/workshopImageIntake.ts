/**
 * How an image gets into the composer (ADR 2026-12-09 D3), before any pixel
 * work: which files a paste or a drop offers, and the webview's own checks
 * on each (size, then the format its leading bytes prove). Pure but for the
 * file read; the host checks everything again.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_IMAGE_FORMATS, WORKSHOP_IMAGE_FORMAT_TABLE, type WorkshopImageFormat } from '@shared/constants/workshopImages';
import { readWorkshopImageHeader, workshopImageFormatOf, workshopImagePixelFault } from '@shared/utils/workshopImageHeader';

/**
 * The image files a paste offers (P6): only when the clipboard holds an
 * image file and no non-empty `text/plain`. A range copied from a
 * spreadsheet, or a page from a browser, stays a text paste.
 */
export function workshopPastedImageFiles(clipboard: Pick<DataTransfer, 'getData' | 'files'>): File[] {
  if (clipboard.getData('text/plain').trim().length > 0) {
    return [];
  }
  return Array.from(clipboard.files ?? []).filter((file) => file.type.startsWith('image/'));
}

/** Whether a drag over the composer holds files: only then is it a drop target. */
export function workshopDragHoldsFiles(transfer: Pick<DataTransfer, 'types'> | null | undefined): boolean {
  return !!transfer && Array.from(transfer.types ?? []).includes('Files');
}

const MEDIA_TYPES: ReadonlySet<string> = new Set(WORKSHOP_IMAGE_FORMATS.map((format) => WORKSHOP_IMAGE_FORMAT_TABLE[format].mediaType));

export type WorkshopImageFileCheck =
  | { ok: true; format: WorkshopImageFormat; bytes: Uint8Array }
  | { ok: false; reason: 'format' | 'unreadable' | 'too-large' | 'too-many-pixels' | 'gif-too-many-pixels'; bytes?: number };

function readBytes(file: Blob): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer().then((buffer) => new Uint8Array(buffer));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

/**
 * A file's size against the intake bound before it is read, then the format
 * its leading bytes prove, then its header's width × height against the
 * pixel bounds, so nothing decodes a picture too large to hold (PR #449
 * P3-3). One that names itself one of the four but reads as none is
 * unreadable; any other is the wrong format.
 */
export async function checkWorkshopImageFile(
  file: Blob,
  intakeBytes: number,
  pixels: { decodePixels: number; gifPixels: number } = PROMPT_BUDGETS.workshopImages
): Promise<WorkshopImageFileCheck> {
  if (file.size > intakeBytes) {
    return { ok: false, reason: 'too-large', bytes: file.size };
  }
  const claimsImage = MEDIA_TYPES.has(file.type);
  let bytes: Uint8Array;
  try {
    bytes = await readBytes(file);
  } catch {
    return { ok: false, reason: claimsImage ? 'unreadable' : 'format' };
  }
  const format = workshopImageFormatOf(bytes);
  if (!format) {
    return { ok: false, reason: claimsImage ? 'unreadable' : 'format' };
  }
  return checkWorkshopImageBytes(bytes, format, pixels);
}

/** Bytes already read (a picked file the host sent): the header, then the pixel bounds, before any decode. */
export function checkWorkshopImageBytes(
  bytes: Uint8Array,
  format: WorkshopImageFormat,
  pixels: { decodePixels: number; gifPixels: number } = PROMPT_BUDGETS.workshopImages
): WorkshopImageFileCheck {
  const header = readWorkshopImageHeader(bytes);
  if (!header || header.format !== format) {
    return { ok: false, reason: 'unreadable' };
  }
  const tooMany = workshopImagePixelFault(header, pixels);
  return tooMany ? { ok: false, reason: tooMany } : { ok: true, format, bytes };
}
