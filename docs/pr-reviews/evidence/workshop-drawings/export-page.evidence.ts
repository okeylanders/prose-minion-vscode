/*
 * Writes the styled-HTML export of a room holding a drawing and a broken one,
 * through the production renderer, for the slice 1 export screenshots.
 *
 *   npx jest --roots '<rootDir>/docs/pr-reviews/evidence/workshop-drawings' \
 *     --testMatch '**' + '/export-page.evidence.ts' --testPathIgnorePatterns '/node_modules/'
 *
 * EVIDENCE_OUT names the file (default: this folder's slice-1-export.html).
 */
import * as fs from 'fs';
import * as path from 'path';
import { projectWorkshopTranscript } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { renderWorkshopTranscriptHtml } from '@/application/services/workshop/export/WorkshopTranscriptHtml';
import { FIXTURE_EPOCH, fixtureTurn, writerTurn } from '@/__tests__/application/services/workshop/transcript/workshopTranscriptFixtures';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ARC, BROKEN } = require('./drawings.fixture');

const fence = (body: string): string => '```svg\n' + body + '\n```';

it('writes the export page', () => {
  const turns = [
    writerTurn('turn-1', { content: 'Can you show me the shape of the first five chapters?' }),
    fixtureTurn('turn-2', { content: `Here's the arc as I read it:\n\n${fence(ARC)}\n\nIt climbs late and peaks at the dock.` }),
    writerTurn('turn-3', { content: 'And the dock scene itself?' }),
    fixtureTurn('turn-4', { content: `A rough map:\n\n${fence(BROKEN)}\n\nThe Rabbit is on the far pilings.` })
  ];
  const html = renderWorkshopTranscriptHtml(projectWorkshopTranscript(turns, { title: 'Alice at the dock', exportedAt: FIXTURE_EPOCH }));
  fs.writeFileSync(process.env.EVIDENCE_OUT ?? path.join(__dirname, 'slice-1-export.html'), html);
});
