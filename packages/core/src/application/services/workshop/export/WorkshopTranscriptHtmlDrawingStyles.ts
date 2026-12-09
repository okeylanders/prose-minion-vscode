/**
 * The drawing rules the styled-HTML transcript mirrors (ADR 2026-12-09 D6),
 * kept beside the thread's other mirrored layers. Verbatim from
 * `styles/workshop/drawings.css`; `workshopTranscriptHtmlStyles.test.ts`
 * pins each rule to its source.
 */

import type { WorkshopTranscriptMirroredStyles } from './WorkshopTranscriptHtmlStyles';

export const WORKSHOP_TRANSCRIPT_DRAWING_STYLES: WorkshopTranscriptMirroredStyles = {
  source: 'styles/workshop/drawings.css',
  css: `
[data-pm-surface="workshop"] .pm-ws-drawing {
  margin: 10px 0;
  padding: 10px;
  border: 1px solid var(--pm-border-soft);
  border-radius: var(--pm-r-tile);
  background: #fbf8f2;
}
[data-pm-surface="workshop"] .pm-ws-drawing img {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0 auto;
}
[data-pm-surface="workshop"] .pm-ws-drawing-fallback {
  margin: 10px 0;
}
[data-pm-surface="workshop"] .pm-ws-drawing-note {
  margin: 4px 0 0;
  color: var(--pm-muted);
  font: 11.5px/1.45 var(--pm-sans);
}
`
};
