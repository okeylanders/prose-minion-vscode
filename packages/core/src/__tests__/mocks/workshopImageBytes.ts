/**
 * Image files for tests (ADR 2026-12-09): each format's signature and a
 * header recording the size asked for, then filler bytes. No pixel data is
 * decodable; the header reader and the asset store read headers and digests
 * only. `filler` varies the bytes so two images of one size differ.
 */

const ascii = (text: string): number[] => [...text].map((character) => character.charCodeAt(0));
const u16be = (value: number): number[] => [(value >>> 8) & 0xff, value & 0xff];
const u16le = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff];
const u24le = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff];
const u32be = (value: number): number[] => [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
const u32le = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];
const fill = (length: number, seed: number): number[] => Array.from({ length }, (_, index) => (index * 31 + seed) & 0xff);

export function pngBytes(width: number, height: number, filler = 1, extra = 32): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...u32be(13), ...ascii('IHDR'), ...u32be(width), ...u32be(height), 8, 6, 0, 0, 0,
    ...fill(extra, filler)
  ]);
}

/** A JPEG with an APP0 segment before its baseline frame header, as most files have. */
export function jpegBytes(width: number, height: number, filler = 1, extra = 32): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, ...u16be(16), ...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0,
    0xff, 0xc0, ...u16be(17), 8, ...u16be(height), ...u16be(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1,
    ...fill(extra, filler),
    0xff, 0xd9
  ]);
}

export function gifBytes(width: number, height: number, filler = 1, extra = 32): Uint8Array {
  return new Uint8Array([...ascii('GIF89a'), ...u16le(width), ...u16le(height), 0, 0, 0, ...fill(extra, filler), 0x3b]);
}

function riff(chunk: string, body: number[], filler: number, extra: number): Uint8Array {
  const payload = [...ascii('WEBP'), ...ascii(chunk), ...u32le(body.length + extra), ...body, ...fill(extra, filler)];
  return new Uint8Array([...ascii('RIFF'), ...u32le(payload.length), ...payload]);
}

export type WebpVariant = 'lossless' | 'lossy' | 'extended';

export function webpBytes(width: number, height: number, variant: WebpVariant = 'lossless', filler = 1, extra = 16): Uint8Array {
  if (variant === 'extended') {
    return riff('VP8X', [0, 0, 0, 0, ...u24le(width - 1), ...u24le(height - 1)], filler, extra);
  }
  if (variant === 'lossy') {
    return riff('VP8 ', [0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, ...u16le(width), ...u16le(height)], filler, extra);
  }
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
  return riff('VP8L', [0x2f, ...u32le(bits)], filler, extra);
}
