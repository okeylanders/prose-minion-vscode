/**
 * Drawings in persona replies (ADR 2026-12-09): the fence languages that
 * draw, the setting that teaches them, and the one closed SVG allowlist the
 * webview (DOMPurify) and the HTML export (`saxes`) both sanitize to.
 */

/** Fence languages a settled persona reply draws (D1). Slice 2 adds `mermaid`. */
export const WORKSHOP_DRAWING_FENCE_LANGUAGES = ['svg'] as const;
export type WorkshopDrawingFenceLanguage = (typeof WORKSHOP_DRAWING_FENCE_LANGUAGES)[number];

/**
 * `proseMinion.workshop.drawings` (D4): whether persona prompts teach
 * drawing. The default lives here only; the manifest repeats it, and
 * `workshopDrawingsSettingSync.test.ts` holds the two equal. The renderer
 * reads no setting: a block draws either way (D5).
 */
export const WORKSHOP_DRAWINGS_SETTING = Object.freeze({
  section: 'proseMinion',
  key: 'workshop.drawings',
  default: true
});

/** A boolean is the writer's choice; anything else (unset, malformed) reads as the default. */
export function coerceWorkshopDrawings(raw: unknown): boolean {
  return typeof raw === 'boolean' ? raw : WORKSHOP_DRAWINGS_SETTING.default;
}

export const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/**
 * Elements a drawing may hold, lowercased as DOMPurify compares them. A
 * strict subset of DOMPurify's SVG profile: nothing that runs (`script`),
 * embeds another document (`foreignObject`), fetches (`image`, `use`, filter
 * images, fonts), links (`a`) or animates an attribute (`animate`, `set`).
 * Anything else is removed with its content.
 */
export const WORKSHOP_DRAWING_SVG_ELEMENTS: ReadonlySet<string> = new Set([
  'svg', 'g', 'defs', 'title', 'desc',
  'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textpath',
  'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'pattern', 'marker',
  'style'
]);

/**
 * Attributes a drawing may carry, lowercased. Geometry and presentation
 * only: no event handler, no `data-`, nothing that names a resource but a
 * same-document `#fragment` (`href`), and `style` only when it loads nothing
 * (the policy's value checks).
 */
export const WORKSHOP_DRAWING_SVG_ATTRIBUTES: ReadonlySet<string> = new Set([
  'id', 'class', 'viewbox', 'preserveaspectratio', 'width', 'height', 'version',
  'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'fr', 'd', 'points', 'pathlength',
  'transform', 'opacity', 'visibility', 'display', 'overflow', 'color',
  'fill', 'fill-opacity', 'fill-rule',
  'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
  'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit',
  'paint-order', 'vector-effect', 'shape-rendering', 'text-rendering',
  'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant',
  'text-anchor', 'dominant-baseline', 'alignment-baseline', 'baseline-shift',
  'letter-spacing', 'word-spacing', 'text-decoration', 'writing-mode',
  'dx', 'dy', 'rotate', 'textlength', 'lengthadjust', 'startoffset', 'method', 'spacing', 'side',
  'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'spreadmethod',
  'patternunits', 'patterncontentunits', 'patterntransform',
  'clip-path', 'clip-rule', 'clippathunits', 'mask', 'maskunits', 'maskcontentunits',
  'marker-start', 'marker-mid', 'marker-end', 'markerwidth', 'markerheight', 'markerunits',
  'refx', 'refy', 'orient',
  'href', 'xlink:href',
  'style'
]);
