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

export type HostImageKind = 'drawing';

export interface HostImageSource {
  readonly kind: HostImageKind;
  /** A `data:` URI, never a network address. */
  readonly uri: string;
  readonly [hostImageSourceBrand]: true;
}

/** A drawing the drawing sanitizer produced (`workshopSvgDrawing`), as an SVG image. */
export function drawingImageSource(sanitizedSvg: string): HostImageSource {
  return { kind: 'drawing', uri: workshopDrawingDataUri(sanitizedSvg) } as HostImageSource;
}
