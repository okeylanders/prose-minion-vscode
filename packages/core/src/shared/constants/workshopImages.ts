/**
 * The image formats a Workshop message may carry (ADR 2026-12-09 D2), a
 * closed table: each format's id, media type, the extensions the host's
 * picker offers, and the leading bytes that prove a file is one. The asset
 * store names a file only from an id in this table, and the header reader
 * proves a file's format only from these bytes, never from a name.
 */

export const WORKSHOP_IMAGE_FORMATS = ['png', 'jpeg', 'webp', 'gif'] as const;

export type WorkshopImageFormat = (typeof WORKSHOP_IMAGE_FORMATS)[number];

export interface WorkshopImageFormatEntry {
  /** What the format is called in the writer's words: `PNG`. */
  label: string;
  mediaType: string;
  /** The stored file's extension, and the first of the picker's. */
  extension: string;
  pickerExtensions: readonly string[];
  /** Each signature is its byte offset and the bytes that must stand there; every one must match. */
  signature: readonly { offset: number; bytes: readonly number[] }[];
}

const ascii = (text: string): number[] => [...text].map((character) => character.charCodeAt(0));

export const WORKSHOP_IMAGE_FORMAT_TABLE: Readonly<Record<WorkshopImageFormat, WorkshopImageFormatEntry>> = {
  png: {
    label: 'PNG',
    mediaType: 'image/png',
    extension: 'png',
    pickerExtensions: ['png'],
    signature: [{ offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }]
  },
  jpeg: {
    label: 'JPEG',
    mediaType: 'image/jpeg',
    extension: 'jpg',
    pickerExtensions: ['jpg', 'jpeg'],
    signature: [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }]
  },
  webp: {
    label: 'WebP',
    mediaType: 'image/webp',
    extension: 'webp',
    pickerExtensions: ['webp'],
    signature: [{ offset: 0, bytes: ascii('RIFF') }, { offset: 8, bytes: ascii('WEBP') }]
  },
  gif: {
    label: 'GIF',
    mediaType: 'image/gif',
    extension: 'gif',
    pickerExtensions: ['gif'],
    // GIF87a or GIF89a: the common five bytes here, the version letter checked by the header reader.
    signature: [{ offset: 0, bytes: ascii('GIF8') }]
  }
};

export function isWorkshopImageFormat(value: unknown): value is WorkshopImageFormat {
  return WORKSHOP_IMAGE_FORMATS.some((format) => format === value);
}

/** The label every image attachment carries (ADR 2026-12-09 D1): never a file name. */
export const WORKSHOP_IMAGE_ATTACHMENT_LABEL = 'Image';

/** An asset's name: the SHA-256 of the stored image, 64 lower-case hex. */
export const WORKSHOP_IMAGE_ASSET_ID = /^[0-9a-f]{64}$/;

export function isWorkshopImageAssetId(value: unknown): value is string {
  return typeof value === 'string' && WORKSHOP_IMAGE_ASSET_ID.test(value);
}

/**
 * A byte count in the writer's words (ADR 2026-12-09 D2): mebibytes shown as
 * "MB", to one decimal, so the bound (10 MiB) reads "10 MB" and a file reads
 * the same way. Under a tenth of a megabyte reads in kilobytes, whole.
 */
export function workshopImageByteWords(bytes: number): string {
  const megabytes = bytes / (1024 * 1024);
  if (megabytes >= 0.1) {
    const rounded = Math.round(megabytes * 10) / 10;
    return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** The marker's tag, in `RESERVED_PERSONA_FRAME`: only the host writes one. */
export const WORKSHOP_IMAGE_MARKER_TAG = 'workshop-image';

/**
 * The one marker an image's frame holds where a text attachment's body goes
 * (ADR 2026-12-09 D6): `<workshop-image ref="ta-3"/>`. It names the
 * artifact, never the file; retained history holds this and nothing else of
 * the image, and the run's resolver swaps it for the picture at each request.
 */
export function workshopImageMarker(artifactId: string): string {
  if (!/^ta-\d+$/.test(artifactId)) {
    throw new Error('An image marker names a thread artifact (ta-<n>)');
  }
  return `<${WORKSHOP_IMAGE_MARKER_TAG} ref="${artifactId}"/>`;
}

/** Every marker the host wrote, exactly as it writes them; anything else of the tag was neutralized before it entered a message. */
export const WORKSHOP_IMAGE_MARKER_PATTERN = /<workshop-image ref="(ta-\d+)"\/>/g;
