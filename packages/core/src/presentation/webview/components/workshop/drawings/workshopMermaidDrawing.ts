/**
 * A ` ```mermaid ` block, drawn in the webview (ADR 2026-12-09 D7). Mermaid
 * loads only when a settled reply holds a diagram, as its own chunk, at the
 * strict security level with plain-text labels (no `foreignObject`). It may
 * draw only the writer diagram types (`WORKSHOP_MERMAID_DIAGRAM_TYPES`; the
 * build ships no other type's code). The SVG it returns is never inserted:
 * it goes through the drawing sanitizer and is shown as a `data:` image.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_MERMAID_DIAGRAM_TYPES } from '@shared/constants/workshopDrawings';
import { workshopDrawingTooLarge, workshopMermaidTooLarge, type WorkshopDrawingRefusal } from '@shared/utils/workshopDrawingPolicy';
import { drawWorkshopSvg, type WorkshopSvgDrawing } from './workshopSvgDrawing';

type MermaidApi = typeof import('mermaid')['default'];

/**
 * Mermaid's own keys a diagram's `%%{init}%%` directive may never change:
 * its security settings, its label sanitizer's config, the look, and every
 * writer type's own block (where a per-type `htmlLabels` lives).
 */
export const WORKSHOP_MERMAID_LOCKED_KEYS = [
  'secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'maxEdges', 'suppressErrorRendering', 'dompurifyConfig',
  'htmlLabels', 'theme', 'themeCSS', 'themeVariables', 'fontFamily', 'darkMode',
  'flowchart', 'sequence', 'state', 'timeline', 'mindmap', 'quadrantChart', 'journey'
];

let loading: Promise<MermaidApi> | undefined;

/** Loaded once, on the first diagram; a failed load is tried again next time. */
function loadMermaid(): Promise<MermaidApi> {
  loading ??= import(/* webpackChunkName: "mermaid" */ 'mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'neutral',
      htmlLabels: false,
      flowchart: { htmlLabels: false },
      // Journey and timeline write their labels in a foreignObject by default, which the sanitizer removes.
      journey: { textPlacement: 'tspan' },
      timeline: { textPlacement: 'tspan' },
      // As plain text, journey's labels carry `fill="#fff"`, meant for a dark box; on the paper card they need ink.
      themeCSS: 'text.task, text.journey-section { fill: #2a2018; }',
      fontFamily: 'ui-sans-serif, system-ui, sans-serif',
      maxTextSize: PROMPT_BUDGETS.workshopDrawings.mermaidCharacters,
      maxEdges: 200,
      suppressErrorRendering: true,
      secure: WORKSHOP_MERMAID_LOCKED_KEYS
    });
    return mermaid;
  }).catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

let renders = 0;

export type WorkshopMermaidRender =
  | { readonly kind: 'rendered'; readonly svg: string }
  | { readonly kind: 'not-drawn'; readonly reason: WorkshopDrawingRefusal };

/** Mermaid's raw SVG for a block, or why not. The caller sanitizes it; nothing here inserts it. */
export async function renderWorkshopMermaid(source: string): Promise<WorkshopMermaidRender> {
  if (workshopMermaidTooLarge(source)) {
    return { kind: 'not-drawn', reason: 'too-long-diagram' };
  }
  let mermaid: MermaidApi;
  try {
    mermaid = await loadMermaid();
  } catch {
    return { kind: 'not-drawn', reason: 'not-rendered' };
  }
  let type: string;
  try {
    type = mermaid.detectType(source);
  } catch {
    return { kind: 'not-drawn', reason: 'unreadable' };
  }
  if (!WORKSHOP_MERMAID_DIAGRAM_TYPES.has(type)) {
    return { kind: 'not-drawn', reason: 'unsupported-diagram' };
  }
  try {
    renders += 1;
    const rendered = await withinRenderWait(mermaid.render(`pm-ws-mermaid-${renders}`, source));
    if (!rendered) {
      return { kind: 'not-drawn', reason: 'not-rendered' };
    }
    // Mermaid serializes through innerHTML, which writes a non-breaking space as `&nbsp;`: no entity XML knows.
    const svg = rendered.svg.replace(/&nbsp;/g, '&#160;');
    return workshopDrawingTooLarge(svg, PROMPT_BUDGETS.workshopDrawings.mermaidSvgBytes)
      ? { kind: 'not-drawn', reason: 'not-rendered' }
      : { kind: 'rendered', svg };
  } catch {
    return { kind: 'not-drawn', reason: 'not-rendered' };
  }
}

/** A render that never settles falls back to the code block after `renderWaitMs`, in the bubble and the export alike. */
function withinRenderWait<T>(render: Promise<T>): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(undefined), PROMPT_BUDGETS.workshopDrawings.renderWaitMs);
    render.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error: unknown) => { clearTimeout(timer); reject(error); }
    );
  });
}

/** A block drawn for the bubble: rendered, then held to the drawing policy like any SVG. */
export async function drawWorkshopMermaid(source: string): Promise<WorkshopSvgDrawing> {
  const rendered = await renderWorkshopMermaid(source);
  if (rendered.kind === 'not-drawn') {
    return rendered;
  }
  const drawing = drawWorkshopSvg(rendered.svg, PROMPT_BUDGETS.workshopDrawings.mermaidSvgBytes);
  return drawing.kind === 'drawn' ? drawing : { kind: 'not-drawn', reason: 'not-rendered' };
}
