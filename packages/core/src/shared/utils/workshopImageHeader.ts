/**
 * What an image file's own bytes say it is (ADR 2026-12-09 D4). Pure.
 *
 * The host trusts nothing it is handed: a pasted, dropped or picked image,
 * and the webview's scaled copy and thumbnail of it, are proved here from
 * their leading bytes and header, never from a name or a claim. A file this
 * reader cannot read is no image (`undefined`); the caller refuses it as
 * unreadable.
 *
 * Reads the format's signature (`WORKSHOP_IMAGE_FORMAT_TABLE`) and the
 * width and height its header records. A JPEG's size is read from its first
 * frame header, walking marker segments in one pass; nothing is decoded.
 */

import {
  WORKSHOP_IMAGE_FORMAT_TABLE,
  WORKSHOP_IMAGE_FORMATS,
  type WorkshopImageFormat
} from '@shared/constants/workshopImages';

export interface WorkshopImageHeader {
  format: WorkshopImageFormat;
  width: number;
  height: number;
}

/** The format whose signature `bytes` open with, or undefined. */
export function workshopImageFormatOf(bytes: Uint8Array): WorkshopImageFormat | undefined {
  return WORKSHOP_IMAGE_FORMATS.find((format) => WORKSHOP_IMAGE_FORMAT_TABLE[format].signature.every(({ offset, bytes: expected }) =>
    offset + expected.length <= bytes.length && expected.every((byte, index) => bytes[offset + index] === byte)));
}

/** The format and size `bytes` record, or undefined when they are no image this reader knows. */
export function readWorkshopImageHeader(bytes: Uint8Array): WorkshopImageHeader | undefined {
  const format = workshopImageFormatOf(bytes);
  const size = format === undefined ? undefined : SIZE_READERS[format](bytes);
  if (format === undefined || size === undefined || !isPositiveDimension(size.width) || !isPositiveDimension(size.height)) {
    return undefined;
  }
  return { format, width: size.width, height: size.height };
}

type Size = { width: number; height: number };

const SIZE_READERS: Readonly<Record<WorkshopImageFormat, (bytes: Uint8Array) => Size | undefined>> = {
  png: readPngSize,
  jpeg: readJpegSize,
  webp: readWebpSize,
  gif: readGifSize
};

function isPositiveDimension(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function uint16BigEndian(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function uint16LittleEndian(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function uint24LittleEndian(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function uint32BigEndian(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 24) >>> 0) + ((bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]);
}

function uint32LittleEndian(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset + 3] << 24) >>> 0) + ((bytes[offset + 2] << 16) | (bytes[offset + 1] << 8) | bytes[offset]);
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  return offset + text.length <= bytes.length && [...text].every((character, index) => bytes[offset + index] === character.charCodeAt(0));
}

/** PNG: the first chunk is IHDR, 13 bytes, width and height big-endian. */
function readPngSize(bytes: Uint8Array): Size | undefined {
  if (bytes.length < 24 || uint32BigEndian(bytes, 8) !== 13 || !asciiAt(bytes, 12, 'IHDR')) {
    return undefined;
  }
  return { width: uint32BigEndian(bytes, 16), height: uint32BigEndian(bytes, 20) };
}

/** GIF87a or GIF89a: the logical screen's width and height, little-endian. */
function readGifSize(bytes: Uint8Array): Size | undefined {
  if (bytes.length < 10 || !(asciiAt(bytes, 0, 'GIF87a') || asciiAt(bytes, 0, 'GIF89a'))) {
    return undefined;
  }
  return { width: uint16LittleEndian(bytes, 6), height: uint16LittleEndian(bytes, 8) };
}

/** WebP: a RIFF container no longer than the file, then a VP8, VP8L or VP8X chunk. */
function readWebpSize(bytes: Uint8Array): Size | undefined {
  if (bytes.length < 30 || uint32LittleEndian(bytes, 4) + 8 > bytes.length) {
    return undefined;
  }
  if (asciiAt(bytes, 12, 'VP8X')) {
    // The canvas's width and height minus one, 24 bits each.
    return { width: uint24LittleEndian(bytes, 24) + 1, height: uint24LittleEndian(bytes, 27) + 1 };
  }
  if (asciiAt(bytes, 12, 'VP8L')) {
    if (bytes[20] !== 0x2f) {
      return undefined;
    }
    // Fourteen bits of width minus one, then fourteen of height minus one.
    const bits = uint32LittleEndian(bytes, 21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (asciiAt(bytes, 12, 'VP8 ')) {
    // A key frame's start code, then fourteen bits each of width and height.
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) {
      return undefined;
    }
    return { width: uint16LittleEndian(bytes, 26) & 0x3fff, height: uint16LittleEndian(bytes, 28) & 0x3fff };
  }
  return undefined;
}

/** A start-of-frame marker: C0–CF but for DHT (C4), JPG (C8) and DAC (CC). */
function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/** JPEG: the first frame header's height and width, big-endian; markers are walked by their lengths. */
function readJpegSize(bytes: Uint8Array): Size | undefined {
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      return undefined;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xff) {
      // A fill byte before a marker.
      offset += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      // A marker that stands alone, with no length.
      offset += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) {
      // The end of the image, or the scan, came before any frame header.
      return undefined;
    }
    const length = uint16BigEndian(bytes, offset + 2);
    if (length < 2) {
      return undefined;
    }
    if (isStartOfFrame(marker)) {
      if (length < 7 || offset + 9 > bytes.length) {
        return undefined;
      }
      return { width: uint16BigEndian(bytes, offset + 7), height: uint16BigEndian(bytes, offset + 5) };
    }
    offset += 2 + length;
  }
  return undefined;
}

/** Why a stored image or thumbnail fails the host's check. */
export type WorkshopImageCheckFault = 'unreadable' | 'too-large' | 'gif-too-many-pixels';

export type WorkshopImageCheck = { ok: true; header: WorkshopImageHeader } | { ok: false; fault: WorkshopImageCheckFault };

export interface WorkshopImageCheckBounds {
  storedBytes: number;
  longEdge: number;
  thumbnailEdge: number;
  thumbnailBytes: number;
  gifPixels: number;
}

/** A picture's size against its pixel bounds, from its header alone (PR #449 P3-3): before any decode, and for a GIF, what is sent. */
export function workshopImagePixelFault(
  header: Pick<WorkshopImageHeader, 'format' | 'width' | 'height'>,
  bounds: { decodePixels: number; gifPixels: number }
): 'too-many-pixels' | 'gif-too-many-pixels' | undefined {
  const pixels = header.width * header.height;
  if (header.format === 'gif' && pixels > bounds.gifPixels) {
    return 'gif-too-many-pixels';
  }
  return pixels > bounds.decodePixels ? 'too-many-pixels' : undefined;
}

/**
 * An image as it will be stored and sent (ADR 2026-12-09 D4): its leading
 * bytes prove the claimed format, its header's size equals the claim, its
 * long edge is within `longEdge` (a GIF is never scaled, so it is exempt,
 * and is held to `gifPixels` instead), and its bytes fit `storedBytes`.
 */
export function checkWorkshopStoredImage(
  bytes: Uint8Array,
  claim: { format: WorkshopImageFormat; width: number; height: number },
  bounds: WorkshopImageCheckBounds
): WorkshopImageCheck {
  if (bytes.length > bounds.storedBytes) {
    return { ok: false, fault: 'too-large' };
  }
  const header = readWorkshopImageHeader(bytes);
  if (!header || header.format !== claim.format || header.width !== claim.width || header.height !== claim.height
    || (header.format !== 'gif' && Math.max(header.width, header.height) > bounds.longEdge)) {
    return { ok: false, fault: 'unreadable' };
  }
  if (header.format === 'gif' && header.width * header.height > bounds.gifPixels) {
    return { ok: false, fault: 'gif-too-many-pixels' };
  }
  return { ok: true, header };
}

/** A thumbnail: WebP, its long edge within `thumbnailEdge`, its bytes within `thumbnailBytes`. */
export function checkWorkshopImageThumbnail(bytes: Uint8Array, bounds: WorkshopImageCheckBounds): WorkshopImageCheck {
  if (bytes.length > bounds.thumbnailBytes) {
    return { ok: false, fault: 'too-large' };
  }
  const header = readWorkshopImageHeader(bytes);
  if (!header || header.format !== 'webp' || Math.max(header.width, header.height) > bounds.thumbnailEdge) {
    return { ok: false, fault: 'unreadable' };
  }
  return { ok: true, header };
}
