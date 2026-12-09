/**
 * A drawing in a settled persona reply (ADR 2026-12-09 D1, D2, D7): the
 * picture, or the block as the code it was with the host's line saying why
 * not. An SVG is drawn at once; a diagram once Mermaid has rendered it.
 */

import * as React from 'react';
import { HostSuppliedImage } from '@components/shared/HostSuppliedImage';
import type { WorkshopDrawingFenceLanguage } from '@shared/constants/workshopDrawings';
import { workshopDrawingNotDrawnLine } from '@shared/utils/workshopDrawingPolicy';
import { drawWorkshopSvg, type WorkshopSvgDrawing } from './workshopSvgDrawing';
import { drawWorkshopMermaid } from './workshopMermaidDrawing';

interface DrawingProps {
  language: WorkshopDrawingFenceLanguage;
  source: string;
  drawing: WorkshopSvgDrawing;
}

const Drawing: React.FC<DrawingProps> = ({ language, source, drawing }) => (
  drawing.kind === 'drawn' ? (
    <figure className="pm-ws-drawing" data-pm-drawing={language}>
      <HostSuppliedImage source={drawing.image} alt={drawing.alt} />
    </figure>
  ) : (
    <div className="pm-ws-drawing-fallback">
      <pre><code className={`language-${language}`}>{source}</code></pre>
      <p className="pm-ws-drawing-note">{workshopDrawingNotDrawnLine(drawing.reason)}</p>
    </div>
  )
);

interface SourceProps {
  source: string;
}

export const WorkshopSvgDrawingBlock: React.FC<SourceProps> = ({ source }) => {
  const drawing = React.useMemo(() => drawWorkshopSvg(source), [source]);
  return <Drawing language="svg" source={source} drawing={drawing} />;
};

export const WorkshopMermaidDrawingBlock: React.FC<SourceProps> = ({ source }) => {
  const [drawn, setDrawn] = React.useState<{ source: string; drawing: WorkshopSvgDrawing }>();
  React.useEffect(() => {
    let current = true;
    void drawWorkshopMermaid(source).then((drawing) => {
      if (current) setDrawn({ source, drawing });
    });
    return () => { current = false; };
  }, [source]);
  if (drawn?.source !== source) {
    return (
      <figure className="pm-ws-drawing pm-ws-drawing-pending" aria-busy="true">
        <span className="pm-ws-drawing-note">Drawing the diagram…</span>
      </figure>
    );
  }
  return <Drawing language="mermaid" source={source} drawing={drawn.drawing} />;
};
