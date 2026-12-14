/**
 * The Mermaid diagram code the webview build ships (ADR 2026-12-09 D7): each
 * writer diagram type's chunk, by the name Mermaid's own build gives it. Every
 * other diagram chunk, and KaTeX (math labels), is replaced at build time by a
 * stub that refuses, so its code never ships. `mermaidBuildSync.test.ts` holds
 * this list to `WORKSHOP_MERMAID_DIAGRAM_TYPES`.
 */
const path = require('path');

const WRITER_DIAGRAM_CHUNKS = [
  'flowDiagram',
  'sequenceDiagram',
  'timeline-definition',
  'mindmap-definition',
  'quadrantDiagram',
  'stateDiagram',
  'stateDiagram-v2',
  'journeyDiagram'
];

// A diagram chunk Mermaid's build names `<name>-<8-character hash>.mjs`: a `…Diagram` (or `…Diagram-v2`),
// a `…-definition`, or a bare `diagram`. Layout chunks (dagre, cose-bilkent) are not matched.
const DIAGRAM_CHUNK = /(?:^|[\\/])([A-Za-z0-9]+(?:Diagram|-definition)(?:-v2)?|diagram)-[A-Z0-9]{8}\.mjs$/;
const STUB = path.resolve(__dirname, 'webpack', 'mermaidRefusedModule.js');

/** The request a module resolves to: the stub for a diagram or library the build leaves out. */
function trimmedMermaidRequest(request) {
  if (request === 'katex') return STUB;
  const match = DIAGRAM_CHUNK.exec(request);
  return match && !WRITER_DIAGRAM_CHUNKS.includes(match[1]) ? STUB : undefined;
}

module.exports = { WRITER_DIAGRAM_CHUNKS, trimmedMermaidRequest, STUB };
