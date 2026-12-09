/**
 * Only host-supplied images draw (ADR 2026-12-09 D3). A reply's content
 * draws an `<img>` only through `HostSuppliedImage`, and only from a
 * `HostImageSource`: a value built here, by a named builder, from something
 * Prose Minion's own code produced. Markdown images stay stripped
 * (`sanitizeMarkdownHtml`).
 *
 * A new kind of image (lane E's writer images) adds its kind and its builder
 * here, and nowhere else.
 */

import { workshopDrawingDataUri } from '@shared/utils/workshopDrawingPolicy';

declare const hostImageSourceBrand: unique symbol;

/** A persona's drawing (lane D), or an image the writer attached (lane E, ADR 2026-12-09 D10). */
export type HostImageKind = 'drawing' | 'writer';

export interface HostImageSource {
  readonly kind: HostImageKind;
  /** A `data:` URI, never a network address: SVG for a drawing, a raster format for a writer's image. */
  readonly uri: string;
  readonly [hostImageSourceBrand]: true;
}

/** A drawing the drawing sanitizer produced (`workshopSvgDrawing`), as an SVG image. */
export function drawingImageSource(sanitizedSvg: string): HostImageSource {
  return { kind: 'drawing', uri: workshopDrawingDataUri(sanitizedSvg) } as HostImageSource;
}

const WRITER_IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]*={0,2}$/;

/**
 * An image the writer attached, as the host answered it (ADR 2026-12-09
 * D10): a `data:` URL of one of the four raster formats, a thumbnail or the
 * stored file, never SVG and never a remote address. Anything else is no
 * source, and nothing draws.
 */
export function writerImageSource(dataUrl: string): HostImageSource | undefined {
  return WRITER_IMAGE_DATA_URL.test(dataUrl) ? ({ kind: 'writer', uri: dataUrl } as HostImageSource) : undefined;
}
