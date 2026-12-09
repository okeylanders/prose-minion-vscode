/*
 * Writes the styled-HTML export of a room holding drawings, diagrams (as the
 * webview rendered them, from diagrams-rendered.json) and ones not drawn,
 * through the production renderer, for the slice 1 export screenshots.
 *
 *   npx jest --roots '<rootDir>/docs/pr-reviews/evidence/workshop-drawings' \
 *     --testMatch '**' + '/export-page.evidence.ts' --testPathIgnorePatterns '/node_modules/'
 *
 * EVIDENCE_OUT names the file (default: this folder's export.html).
 */
import * as fs from 'fs';
import * as path from 'path';
import { projectWorkshopTranscript } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { renderWorkshopTranscriptHtml } from '@/application/services/workshop/export/WorkshopTranscriptHtml';
import type { WorkshopExportDiagram } from '@messages';
import { FIXTURE_EPOCH, fixtureTurn, writerTurn } from '@/__tests__/application/services/workshop/transcript/workshopTranscriptFixtures';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ARC, BROKEN } = require('./drawings.fixture');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DIAGRAMS, UNSUPPORTED } = require('./diagrams.fixture');
// Written by slice-2-harness.js: each diagram as the webview rendered it.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const RENDERED = require('./diagrams-rendered.json') as Record<string, string>;

const fence = (body: string, language = 'svg'): string => '```' + language + '\n' + body + '\n```';

it('writes the export page', () => {
  const turns = [
    writerTurn('turn-1', { content: 'Can you show me the shape of the first five chapters?' }),
    fixtureTurn('turn-2', { content: `Here's the arc as I read it:\n\n${fence(ARC)}\n\nIt climbs late and peaks at the dock.` }),
    writerTurn('turn-3', { content: 'And the dock scene itself?' }),
    fixtureTurn('turn-4', { content: `A rough map:\n\n${fence(BROKEN)}\n\nThe Rabbit is on the far pilings.` }),
    writerTurn('turn-5', { content: 'Now the beats as diagrams.' }),
    fixtureTurn('turn-6', { content: `The choice:\n\n${fence(DIAGRAMS.flowchart, 'mermaid')}\n\nThe first five chapters:\n\n${fence(DIAGRAMS.timeline, 'mermaid')}` }),
    fixtureTurn('turn-7', { content: `And a pie, which isn't drawn:\n\n${fence(UNSUPPORTED, 'mermaid')}` })
  ];
  const diagrams = new Map<string, WorkshopExportDiagram>(Object.entries(RENDERED).map(([source, svg]) => [source, { svg }]));
  diagrams.set(UNSUPPORTED, { reason: 'unsupported-diagram' });
  const html = renderWorkshopTranscriptHtml(
    projectWorkshopTranscript(turns, { title: 'Alice at the dock', exportedAt: FIXTURE_EPOCH }),
    { diagrams }
  );
  fs.writeFileSync(process.env.EVIDENCE_OUT ?? path.join(__dirname, 'export.html'), html);
});
