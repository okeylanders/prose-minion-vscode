/**
 * The whole composer is the drop target for images (ADR 2026-12-09 D3;
 * design C7). While a drag holding files is over it, its edge is dashed and
 * the hint line says what a drop does; a drop hands every file to the image
 * intake, which stages the images and refuses the rest in words.
 */

import * as React from 'react';
import { workshopDragHoldsFiles } from '@utils/workshop/workshopImageIntake';

export function useWorkshopComposerImageDrop(addFiles: ((files: File[]) => void) | undefined, enabled: boolean) {
  const [over, setOver] = React.useState(false);
  const depth = React.useRef(0);
  const active = !!addFiles && enabled;
  React.useEffect(() => {
    if (!active) {
      depth.current = 0;
      setOver(false);
    }
  }, [active]);
  const accepts = (event: React.DragEvent) => active && workshopDragHoldsFiles(event.dataTransfer);
  const handlers = {
    onDragEnter: (event: React.DragEvent<HTMLDivElement>) => {
      if (!accepts(event)) {
        return;
      }
      event.preventDefault();
      depth.current += 1;
      setOver(true);
    },
    onDragOver: (event: React.DragEvent<HTMLDivElement>) => {
      if (!accepts(event)) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave: (event: React.DragEvent<HTMLDivElement>) => {
      if (!accepts(event)) {
        return;
      }
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) {
        setOver(false);
      }
    },
    onDrop: (event: React.DragEvent<HTMLDivElement>) => {
      if (!accepts(event)) {
        return;
      }
      event.preventDefault();
      depth.current = 0;
      setOver(false);
      const files = Array.from(event.dataTransfer.files ?? []);
      if (files.length > 0) {
        addFiles?.(files);
      }
    }
  };
  return { over, handlers };
}
