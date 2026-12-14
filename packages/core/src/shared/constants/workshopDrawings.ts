/**
 * Drawings in persona replies (ADR 2026-12-09): the fence languages that
 * draw and the one closed SVG allowlist the webview (DOMPurify) and the HTML
 * export (`saxes`) both sanitize to. Whether personas are taught to draw is
 * the `drawings` entry of the optional instructions (`workshopOptionalInstructions`).
 */

/** Fence languages a settled persona reply draws (D1, D7). */
export const WORKSHOP_DRAWING_FENCE_LANGUAGES = ['svg', 'mermaid'] as const;
export type WorkshopDrawingFenceLanguage = (typeof WORKSHOP_DRAWING_FENCE_LANGUAGES)[number];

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

/**
 * The Mermaid diagram types a persona may draw (D7, trimmed to a writer's
 * work): Mermaid's own type ids, as `detectType` names them. The webview
 * build ships only these types' code (`apps/vscode-extension/scripts/
 * mermaidDiagrams.js`, held to this list by `mermaidBuildSync.test.ts`);
 * any other type stays the code it was, with a host line.
 */
export const WORKSHOP_MERMAID_DIAGRAM_TYPES: ReadonlySet<string> = new Set([
  'flowchart', 'flowchart-v2', 'graph',
  'sequence',
  'timeline',
  'mindmap',
  'quadrantChart',
  'state', 'stateDiagram',
  'journey'
]);
