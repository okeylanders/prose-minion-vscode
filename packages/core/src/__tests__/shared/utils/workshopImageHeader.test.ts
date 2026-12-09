import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_IMAGE_FORMATS, workshopImageByteWords } from '@shared/constants/workshopImages';
import {
  checkWorkshopImageThumbnail,
  checkWorkshopStoredImage,
  readWorkshopImageHeader,
  workshopImageFormatOf,
  workshopImagePixelFault
} from '@shared/utils/workshopImageHeader';
import { gifBytes, jpegBytes, pngBytes, webpBytes } from '../../mocks/workshopImageBytes';

const bounds = PROMPT_BUDGETS.workshopImages;

describe('readWorkshopImageHeader (ADR 2026-12-09 D4)', () => {
  it.each([
    ['png', pngBytes(1200, 800)],
    ['jpeg', jpegBytes(1200, 800)],
    ['gif', gifBytes(1200, 800)],
    ['webp', webpBytes(1200, 800, 'lossless')],
    ['webp', webpBytes(1200, 800, 'lossy')],
    ['webp', webpBytes(1200, 800, 'extended')]
  ])('reads a %s file\'s format and size from its own bytes', (format, bytes) => {
    expect(readWorkshopImageHeader(bytes)).toEqual({ format, width: 1200, height: 800 });
  });

  it('walks a JPEG\'s segments, fill bytes and standalone markers to its first frame header', () => {
    const plain = jpegBytes(640, 480);
    // Fill bytes and a restart marker before the APP0 segment.
    const padded = new Uint8Array([0xff, 0xd8, 0xff, 0xff, 0xd0, ...plain.slice(2)]);
    expect(readWorkshopImageHeader(padded)).toEqual({ format: 'jpeg', width: 640, height: 480 });
  });

  it('reads a progressive JPEG\'s frame header, and never a DHT segment as one', () => {
    const progressive = jpegBytes(300, 200);
    progressive[progressive.indexOf(0xc0, 20)] = 0xc2;
    expect(readWorkshopImageHeader(progressive)).toEqual({ format: 'jpeg', width: 300, height: 200 });
    const huffmanFirst = new Uint8Array([0xff, 0xd8, 0xff, 0xc4, 0x00, 0x06, 0x00, 0x01, 0x02, 0x03, ...jpegBytes(30, 20).slice(2)]);
    expect(readWorkshopImageHeader(huffmanFirst)).toEqual({ format: 'jpeg', width: 30, height: 20 });
  });

  it('is no image when the bytes prove no format, or the header is cut off or empty', () => {
    expect(workshopImageFormatOf(new TextEncoder().encode('Alice was beginning to get very tired.'))).toBeUndefined();
    expect(readWorkshopImageHeader(new Uint8Array())).toBeUndefined();
    expect(readWorkshopImageHeader(pngBytes(10, 10).slice(0, 20))).toBeUndefined();
    expect(readWorkshopImageHeader(pngBytes(0, 10))).toBeUndefined();
    expect(readWorkshopImageHeader(gifBytes(10, 0))).toBeUndefined();
    // A JPEG whose scan starts before any frame header.
    expect(readWorkshopImageHeader(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x08, 0, 0, 0, 0, 0, 0]))).toBeUndefined();
    // A WebP whose RIFF length says more than the file holds: cut off.
    const webp = webpBytes(10, 10);
    expect(readWorkshopImageHeader(webp.slice(0, webp.length - 4))).toBeUndefined();
    // A GIF of an unknown version.
    const gif = gifBytes(10, 10);
    gif[4] = 0x38;
    gif[5] = 0x41;
    expect(readWorkshopImageHeader(gif)).toBeUndefined();
  });

  it('proves a format by its leading bytes, never by what a caller claims', () => {
    expect(WORKSHOP_IMAGE_FORMATS.map((format) => workshopImageFormatOf({
      png: pngBytes(4, 4), jpeg: jpegBytes(4, 4), webp: webpBytes(4, 4), gif: gifBytes(4, 4)
    }[format]))).toEqual([...WORKSHOP_IMAGE_FORMATS]);
  });
});

describe('the host\'s checks of a staged image and its thumbnail (ADR 2026-12-09 D4)', () => {
  it('accepts an image whose header equals its claim and is within the long edge and the bytes', () => {
    expect(checkWorkshopStoredImage(pngBytes(1568, 1018), { format: 'png', width: 1568, height: 1018 }, bounds))
      .toEqual({ ok: true, header: { format: 'png', width: 1568, height: 1018 } });
  });

  it('refuses a claim its bytes do not bear out, and a long edge past the bound', () => {
    expect(checkWorkshopStoredImage(pngBytes(1200, 800), { format: 'jpeg', width: 1200, height: 800 }, bounds))
      .toEqual({ ok: false, fault: 'unreadable' });
    expect(checkWorkshopStoredImage(pngBytes(1200, 800), { format: 'png', width: 1200, height: 801 }, bounds))
      .toEqual({ ok: false, fault: 'unreadable' });
    expect(checkWorkshopStoredImage(jpegBytes(1569, 800), { format: 'jpeg', width: 1569, height: 800 }, bounds))
      .toEqual({ ok: false, fault: 'unreadable' });
  });

  it('never scales a GIF, so its long edge is not held to the bound; its bytes still are', () => {
    expect(checkWorkshopStoredImage(gifBytes(3000, 200), { format: 'gif', width: 3000, height: 200 }, bounds).ok).toBe(true);
    expect(checkWorkshopStoredImage(gifBytes(30, 20), { format: 'gif', width: 30, height: 20 }, { ...bounds, storedBytes: 10 }))
      .toEqual({ ok: false, fault: 'too-large' });
  });

  it('holds a GIF, sent as it is, to a scaled still\'s pixels (PR #449 P3-3)', () => {
    expect(checkWorkshopStoredImage(gifBytes(1568, 1568), { format: 'gif', width: 1568, height: 1568 }, bounds).ok).toBe(true);
    expect(checkWorkshopStoredImage(gifBytes(1569, 1568), { format: 'gif', width: 1569, height: 1568 }, bounds))
      .toEqual({ ok: false, fault: 'gif-too-many-pixels' });
    expect(checkWorkshopStoredImage(gifBytes(65_535, 65_535), { format: 'gif', width: 65_535, height: 65_535 }, bounds))
      .toEqual({ ok: false, fault: 'gif-too-many-pixels' });
  });

  it('says from the header alone when a picture holds too many pixels to decode (PR #449 P3-3)', () => {
    expect(workshopImagePixelFault({ format: 'jpeg', width: 8064, height: 6048 }, bounds)).toBeUndefined();
    expect(workshopImagePixelFault({ format: 'png', width: 10_000, height: 5_001 }, bounds)).toBe('too-many-pixels');
    expect(workshopImagePixelFault({ format: 'gif', width: 1568, height: 1568 }, bounds)).toBeUndefined();
    expect(workshopImagePixelFault({ format: 'gif', width: 2000, height: 1300 }, bounds)).toBe('gif-too-many-pixels');
  });

  it('takes a thumbnail only as WebP within its edge and bytes', () => {
    expect(checkWorkshopImageThumbnail(webpBytes(256, 166), bounds).ok).toBe(true);
    expect(checkWorkshopImageThumbnail(webpBytes(257, 100), bounds)).toEqual({ ok: false, fault: 'unreadable' });
    expect(checkWorkshopImageThumbnail(pngBytes(100, 100), bounds)).toEqual({ ok: false, fault: 'unreadable' });
    expect(checkWorkshopImageThumbnail(webpBytes(100, 100, 'lossless', 1, bounds.thumbnailBytes), bounds))
      .toEqual({ ok: false, fault: 'too-large' });
  });
});

describe('workshopImageByteWords (ADR 2026-12-09 D2)', () => {
  it('says the bound and a file the same way: mebibytes as MB, to one decimal', () => {
    expect(workshopImageByteWords(bounds.intakeBytes)).toBe('10 MB');
    expect(workshopImageByteWords(Math.round(14.2 * 1024 * 1024))).toBe('14.2 MB');
    expect(workshopImageByteWords(412 * 1024)).toBe('0.4 MB');
    expect(workshopImageByteWords(40 * 1024)).toBe('40 KB');
    expect(workshopImageByteWords(10)).toBe('1 KB');
  });
});
