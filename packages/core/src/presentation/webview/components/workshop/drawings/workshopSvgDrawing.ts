/**
 * A ` ```svg ` block, drawn in the webview (ADR 2026-12-09 D2): bounded,
 * well-formed, sanitized by DOMPurify narrowed to the drawing allowlist,
 * then held to the shared policy and serialized into a `data:` image. Every
 * step fails closed: the caller shows the block as the code it was.
 */

import DOMPurify, { type DOMPurify as DOMPurifyInstance } from 'dompurify';
import {
  SVG_NAMESPACE,
  WORKSHOP_DRAWING_SVG_ATTRIBUTES,
  WORKSHOP_DRAWING_SVG_ELEMENTS
} from '@shared/constants/workshopDrawings';
import {
  isWorkshopDrawingElement,
  workshopDrawingAlt,
  workshopDrawingAttributeAllowed,
  workshopDrawingCssLoadsNothing,
  workshopDrawingIntrinsicSize,
  workshopDrawingTooLarge,
  type WorkshopDrawingRefusal
} from '@shared/utils/workshopDrawingPolicy';
import { drawingImageSource, type HostImageSource } from '@components/shared/hostImageSource';

export type WorkshopSvgDrawing =
  | { readonly kind: 'drawn'; readonly image: HostImageSource; readonly alt: string }
  | { readonly kind: 'not-drawn'; readonly reason: WorkshopDrawingRefusal };

/** A private instance: nothing configured here reaches the Markdown sanitizer. */
let purifier: DOMPurifyInstance | undefined;
const drawingPurifier = (): DOMPurifyInstance => (purifier ??= DOMPurify(window));

const notDrawn = (reason: WorkshopDrawingRefusal): WorkshopSvgDrawing => ({ kind: 'not-drawn', reason });

/** `maxBytes` is the block's bound; Mermaid's own output passes its larger one. */
export function drawWorkshopSvg(source: string, maxBytes?: number): WorkshopSvgDrawing {
  if (workshopDrawingTooLarge(source, maxBytes)) {
    return notDrawn('too-large');
  }
  if (!isWellFormedSvg(source)) {
    return notDrawn('unreadable');
  }
  const fragment = drawingPurifier().sanitize(source, {
    // Text nodes are DOMPurify's `#text`: an explicit list must name them, or a title and a label lose their words.
    ALLOWED_TAGS: [...WORKSHOP_DRAWING_SVG_ELEMENTS, '#text'],
    ALLOWED_ATTR: [...WORKSHOP_DRAWING_SVG_ATTRIBUTES],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    KEEP_CONTENT: false,
    RETURN_DOM_FRAGMENT: true
  });
  if (!fragment) {
    return notDrawn('unreadable');
  }
  const root = Array.from(fragment.children).find(
    (child) => child.localName === 'svg' && child.namespaceURI === SVG_NAMESPACE
  );
  if (!root) {
    return notDrawn('unreadable');
  }
  holdToPolicy(root);
  const size = workshopDrawingIntrinsicSize(root.getAttribute('width'), root.getAttribute('viewBox'));
  if (size) {
    root.setAttribute('width', size.width);
    root.setAttribute('height', size.height);
  }
  const title = Array.from(root.children).find((child) => child.localName === 'title');
  return {
    kind: 'drawn',
    image: drawingImageSource(new XMLSerializer().serializeToString(root)),
    alt: workshopDrawingAlt(title?.textContent)
  };
}

/** The image renderer reads XML: a file it would refuse is said in words instead. */
function isWellFormedSvg(source: string): boolean {
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
  const root = parsed.documentElement;
  return parsed.getElementsByTagName('parsererror').length === 0
    && root?.localName === 'svg'
    && (root.namespaceURI === SVG_NAMESPACE || root.namespaceURI === null);
}

/**
 * The shared policy over what DOMPurify kept: allowlisted elements only, each
 * attribute's value checked, and a `<style>` that loads anything removed.
 */
function holdToPolicy(element: Element): void {
  for (const attribute of Array.from(element.attributes)) {
    if (!workshopDrawingAttributeAllowed(attribute.name, attribute.value)) {
      element.removeAttributeNode(attribute);
    }
  }
  for (const child of Array.from(element.children)) {
    const unsafeStyle = child.localName === 'style' && !workshopDrawingCssLoadsNothing(child.textContent ?? '');
    if (!isWorkshopDrawingElement(child.localName) || child.namespaceURI !== SVG_NAMESPACE || unsafeStyle) {
      child.remove();
    } else {
      holdToPolicy(child);
    }
  }
}
