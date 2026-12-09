/**
 * A writer's image, drawn only from bytes the host supplied (ADR 2026-12-09
 * D10): a `data:` URL of one of the four raster formats, never SVG, never a
 * remote address. Only `writerImageSource` builds a `WriterImageSource`, and
 * only `WorkshopWriterImage` draws one.
 *
 * Slice 3 draws the pill's thumbnail here. When lane D's `HostSuppliedImage`
 * lands (its D3), this builder joins its `hostImageSource.ts` as the writer
 * kind and the drawing moves to `HostSuppliedImage`; nothing else changes.
 */

declare const writerImageSourceBrand: unique symbol;

export interface WriterImageSource {
  readonly kind: 'writer';
  /** A `data:` URL of a PNG, JPEG, WebP or GIF. */
  readonly uri: string;
  readonly [writerImageSourceBrand]: true;
}

const WRITER_IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]*={0,2}$/;

/** The host's thumbnail or image as a drawable source, or nothing when it is anything but a raster `data:` URL. */
export function writerImageSource(dataUrl: string): WriterImageSource | undefined {
  return WRITER_IMAGE_DATA_URL.test(dataUrl) ? ({ kind: 'writer', uri: dataUrl } as WriterImageSource) : undefined;
}
