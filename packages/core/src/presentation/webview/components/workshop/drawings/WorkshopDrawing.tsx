/**
 * A drawing in a settled persona reply (ADR 2026-12-09 D1, D2): the picture,
 * or the block as the code it was with the host's line saying why not.
 */

import * as React from 'react';
import { HostSuppliedImage } from '@components/shared/HostSuppliedImage';
import { workshopDrawingNotDrawnLine } from '@shared/utils/workshopDrawingPolicy';
import { drawWorkshopSvg } from './workshopSvgDrawing';

interface WorkshopSvgDrawingBlockProps {
  source: string;
}

export const WorkshopSvgDrawingBlock: React.FC<WorkshopSvgDrawingBlockProps> = ({ source }) => {
  const drawing = React.useMemo(() => drawWorkshopSvg(source), [source]);
  if (drawing.kind === 'drawn') {
    return (
      <figure className="pm-ws-drawing">
        <HostSuppliedImage source={drawing.image} alt={drawing.alt} />
      </figure>
    );
  }
  return (
    <div className="pm-ws-drawing-fallback">
      <pre><code className="language-svg">{source}</code></pre>
      <p className="pm-ws-drawing-note">{workshopDrawingNotDrawnLine(drawing.reason)}</p>
    </div>
  );
};
