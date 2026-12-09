/**
 * The HTML export's diagrams (ADR 2026-12-09 D7): the service asks for each
 * distinct ` ```mermaid ` source of an HTML export only; the page draws each
 * answer through the host sanitizer, and a diagram not answered stays code.
 */

import { WorkshopTranscriptExportService } from '@/application/services/workshop/export/WorkshopTranscriptExportService';
import { renderWorkshopTranscriptDrawing, workshopTranscriptDiagramSources } from '@/application/services/workshop/export/WorkshopTranscriptDrawings';
import { renderWorkshopTranscriptMarkdownHtml } from '@/application/services/workshop/export/WorkshopTranscriptHtml';
import { FIXTURE_EPOCH, fixtureTurn, writerTurn } from '@/__tests__/application/services/workshop/transcript/workshopTranscriptFixtures';
import type { WorkshopExportDiagram } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const FLOW = 'flowchart LR\n  A --> B';
const RENDERED = '<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 90 30"><script>x</script><rect width="9" height="3"/></svg>';
const fence = (body: string): string => '```mermaid\n' + body + '\n```';

const service = (turns: ReturnType<typeof fixtureTurn>[]) => {
  const writeNew = jest.fn(async (stem: string, extension: string, _content: string) => ({
    absolutePath: `/w/${stem}.${extension}`, relativePath: `${stem}.${extension}`
  }));
  return {
    writeNew,
    service: new WorkshopTranscriptExportService(
      { readRoomLedger: () => turns, readBookmarkedTurnIds: () => new Set<string>(), readTurnReactionSummaries: () => [] },
      { writeNew }, () => FIXTURE_EPOCH
    )
  };
};

describe('the export service and diagrams', () => {
  const turns = [
    writerTurn('u-1', { content: 'Draw it.' }),
    fixtureTurn('a-1', { content: `One:\n\n${fence(FLOW)}\n\nAgain:\n\n${fence(FLOW)}` }),
    fixtureTurn('a-2', { content: `- nested\n\n  ${'```'}mermaid\n  sequenceDiagram\n  ${'```'}` })
  ];

  it('asks once per distinct top-level diagram, for HTML, and draws what comes back', async () => {
    const { service: exporter, writeNew } = service(turns);
    const renderDiagrams = jest.fn(async (sources: string[]) => new Map<string, WorkshopExportDiagram>([[sources[0], { svg: RENDERED }]]));
    await exporter.export({ format: 'html', title: 'Dock', renderDiagrams });
    expect(renderDiagrams).toHaveBeenCalledWith([FLOW]);
    const html = writeNew.mock.calls[0][2];
    expect(html.match(/<figure class="pm-ws-drawing" data-pm-drawing="mermaid"><img src="data:image\/svg\+xml/g)).toHaveLength(2);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('viewBox="0 0 90 30"');
  });

  it('never asks for Markdown or JSON, which keep the code', async () => {
    const renderDiagrams = jest.fn();
    for (const format of ['markdown', 'json'] as const) {
      const { service: exporter, writeNew } = service(turns);
      await exporter.export({ format, title: 'Dock', renderDiagrams });
      expect(writeNew.mock.calls[0][2]).toContain('flowchart LR');
    }
    expect(renderDiagrams).not.toHaveBeenCalled();
  });

  it('keeps every diagram code when the renderer fails', async () => {
    const { service: exporter, writeNew } = service(turns);
    await exporter.export({ format: 'html', title: 'Dock', renderDiagrams: jest.fn().mockRejectedValue(new Error('gone')) });
    expect(writeNew.mock.calls[0][2]).toContain("Not drawn: this diagram couldn't be drawn.");
  });

  it('asks for at most exportDiagrams diagrams', async () => {
    const many = Array.from({ length: PROMPT_BUDGETS.workshopDrawings.exportDiagrams + 3 }, (_, index) => fence(`flowchart LR\n  A${index} --> B`));
    const { service: exporter } = service([writerTurn('u-1', { content: 'Many.' }), fixtureTurn('a-1', { content: many.join('\n\n') })]);
    const renderDiagrams = jest.fn(async (_sources: string[]) => new Map<string, WorkshopExportDiagram>());
    await exporter.export({ format: 'html', title: 'Dock', renderDiagrams });
    expect(renderDiagrams.mock.calls[0][0]).toHaveLength(PROMPT_BUDGETS.workshopDrawings.exportDiagrams);
  });
});

describe('renderWorkshopTranscriptDrawing for a diagram', () => {
  it('sanitizes a rendered diagram on the host, sized from its viewBox', () => {
    const html = renderWorkshopTranscriptDrawing(FLOW, 'mermaid', new Map([[FLOW, { svg: RENDERED }]]));
    const svg = decodeURIComponent(/src="data:image\/svg\+xml;charset=utf-8,([^"]+)"/.exec(html)![1]);
    expect(svg).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 30" width="90" height="30"><rect width="9" height="3"></rect></svg>');
  });

  it("says the webview's reason, or that it wasn't drawn", () => {
    expect(renderWorkshopTranscriptDrawing(FLOW, 'mermaid', new Map([[FLOW, { reason: 'unsupported-diagram' }]])))
      .toContain('Not drawn: Prose Minion draws flowcharts');
    expect(renderWorkshopTranscriptDrawing(FLOW, 'mermaid')).toContain('<code class="language-mermaid">flowchart LR');
    expect(renderWorkshopTranscriptDrawing('x'.repeat(PROMPT_BUDGETS.workshopDrawings.mermaidCharacters + 1), 'mermaid'))
      .toContain('Not drawn: this diagram is longer than the 6,000 characters Prose Minion draws.');
  });

  it('leaves an SVG fence to the SVG path', () => {
    expect(renderWorkshopTranscriptMarkdownHtml('```svg\n<svg xmlns="http://www.w3.org/2000/svg"/>\n```')).toContain('data-pm-drawing="svg"');
  });
});

describe('the diagram sources an export asks for', () => {
  it('reads a drawing fence\'s remainder again, so a diagram after a missed closing delimiter is asked for (release review P3-7)', () => {
    const { Marked } = jest.requireActual('marked') as typeof import('marked');
    const text = '```svg\n<svg xmlns="http://www.w3.org/2000/svg"/>\n## Next\n\n```mermaid\nflowchart LR\n  A --> B\n```';
    expect(workshopTranscriptDiagramSources(new Marked(), [text])).toEqual([FLOW]);
  });
});
