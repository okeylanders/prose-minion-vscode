/**
 * The pixel work for an image on a Workshop message (ADR 2026-12-09 D4, P7):
 * the Workshop webview's own Chromium decodes, scales and re-encodes, so the
 * bundle carries no image library; the host verifies the result from its
 * header and trusts nothing else.
 *
 * 1. decode with `createImageBitmap`, which applies the file's orientation;
 * 2. scale so the long edge is at most `longEdge`;
 * 3. re-encode in the original's format (PNG lossless; JPEG and WebP at one
 *    fixed quality), so no EXIF, location or text chunk is kept (P8);
 * 4. make a WebP thumbnail within `thumbnailEdge` and `thumbnailBytes`.
 *
 * A GIF is stored as given, never scaled (P9); its thumbnail is its first
 * frame. Behind a port, so tests replace it: the arithmetic is Jest's, the
 * canvas calls the Playwright evidence harness's.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_IMAGE_FORMAT_TABLE, type WorkshopImageFormat } from '@shared/constants/workshopImages';
import { readWorkshopImageHeader, workshopImagePixelFault } from '@shared/utils/workshopImageHeader';
import type { WorkshopStageImageItem } from '@messages';

/** JPEG's and WebP's re-encoding quality: high enough that a page of text stays legible. */
export const WORKSHOP_IMAGE_ENCODE_QUALITY = 0.9;
/** The thumbnail's qualities, tried in turn until one fits `thumbnailBytes`. */
export const WORKSHOP_THUMBNAIL_QUALITIES = [0.8, 0.6, 0.4, 0.25] as const;

export type WorkshopImagePrepareFault = 'unreadable' | 'too-large' | 'too-many-pixels' | 'gif-too-many-pixels';

export type WorkshopImagePrepared = { ok: true; image: WorkshopStageImageItem } | { ok: false; fault: WorkshopImagePrepareFault };

/** The port: the bytes as the writer gave them, and the format their leading bytes prove. */
export interface WorkshopImagePixels {
  prepare(bytes: Uint8Array, format: WorkshopImageFormat): Promise<WorkshopImagePrepared>;
}

/** The size a picture is drawn at so its long edge is at most `edge`; never larger than it was. */
export function workshopImageFittedSize(width: number, height: number, edge: number): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= edge) {
    return { width, height };
  }
  const scale = edge / long;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

interface PixelBounds {
  storedBytes: number;
  longEdge: number;
  thumbnailEdge: number;
  thumbnailBytes: number;
  decodePixels: number;
  gifPixels: number;
}

async function encode(source: ImageBitmap, size: { width: number; height: number }, type: string, quality?: number): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('no 2d context');
  }
  context.drawImage(source, 0, 0, size.width, size.height);
  const blob = await canvas.convertToBlob(quality === undefined ? { type } : { type, quality });
  if (blob.type !== type) {
    throw new Error('encoder refused the type');
  }
  return new Uint8Array(await blob.arrayBuffer());
}

async function thumbnailOf(bitmap: ImageBitmap, bounds: PixelBounds): Promise<Uint8Array | undefined> {
  const size = workshopImageFittedSize(bitmap.width, bitmap.height, bounds.thumbnailEdge);
  for (const quality of WORKSHOP_THUMBNAIL_QUALITIES) {
    const bytes = await encode(bitmap, size, 'image/webp', quality);
    if (bytes.length <= bounds.thumbnailBytes) {
      return bytes;
    }
  }
  return undefined;
}

/** The webview's canvas, as the Workshop's Chromium has it. */
export function browserWorkshopImagePixels(bounds: PixelBounds = PROMPT_BUDGETS.workshopImages): WorkshopImagePixels {
  return {
    async prepare(bytes, format) {
      const mediaType = WORKSHOP_IMAGE_FORMAT_TABLE[format].mediaType;
      // Nothing decodes a picture its header says is too large to hold (PR #449 P3-3).
      const header = readWorkshopImageHeader(bytes);
      if (!header || header.format !== format) {
        return { ok: false, fault: 'unreadable' };
      }
      const tooMany = workshopImagePixelFault(header, bounds);
      if (tooMany) {
        return { ok: false, fault: tooMany };
      }
      let bitmap: ImageBitmap;
      try {
        bitmap = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mediaType }));
      } catch {
        return { ok: false, fault: 'unreadable' };
      }
      try {
        const original = { width: bitmap.width, height: bitmap.height };
        let stored = bytes;
        let size = original;
        if (format === 'gif') {
          // Stored as given (P9): the size is its header's, the one the host checks.
          size = { width: header.width, height: header.height };
        } else {
          size = workshopImageFittedSize(original.width, original.height, bounds.longEdge);
          stored = await encode(bitmap, size, mediaType, format === 'png' ? undefined : WORKSHOP_IMAGE_ENCODE_QUALITY);
        }
        if (stored.length > bounds.storedBytes) {
          return { ok: false, fault: 'too-large' };
        }
        const thumbnail = await thumbnailOf(bitmap, bounds);
        if (!thumbnail) {
          return { ok: false, fault: 'unreadable' };
        }
        return {
          ok: true,
          image: { format, bytes: stored, thumbnail, width: size.width, height: size.height, original: format === 'gif' ? size : original }
        };
      } catch {
        return { ok: false, fault: 'unreadable' };
      } finally {
        bitmap.close();
      }
    }
  };
}
