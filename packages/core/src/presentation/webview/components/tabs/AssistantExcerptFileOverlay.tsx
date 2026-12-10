/**
 * The chosen file, drawn over the Assistant's dimmed excerpt box (2.19 design
 * patches, item 1). Shown only while the excerpt is a whole file chosen through
 * Choose file and unedited; a selection or a found source keeps its source line.
 *
 * The overlay lets pointer events through to the box, so typing in it still
 * edits the excerpt (which ends the whole-file state) as it always did.
 */
import * as React from 'react';
import type { AssistantExcerptSource } from '@messages';

/** Splits a path so the head can ellipsize and the file's own name stays whole. */
export function middleTruncatedPathParts(displayPath: string): { head: string; tail: string } {
  const cut = displayPath.lastIndexOf('/') + 1;
  return { head: displayPath.slice(0, cut), tail: displayPath.slice(cut) };
}

export interface AssistantExcerptFileOverlayProps {
  source: AssistantExcerptSource;
  onClear: () => void;
}

export function AssistantExcerptFileOverlay({ source, onClear }: AssistantExcerptFileOverlayProps): JSX.Element {
  const { head, tail } = middleTruncatedPathParts(source.displayPath);
  return (
    <div className="assistant-excerpt-file-overlay">
      <div className="assistant-excerpt-file-pill" title={source.displayPath}>
        <span className="assistant-excerpt-file-name">
          {head && <span className="assistant-excerpt-file-head">{head}</span>}
          <span className="assistant-excerpt-file-tail">{tail}</span>
        </span>
        <button type="button" className="assistant-excerpt-file-clear" aria-label={`Clear ${source.displayPath}`}
          title="Clear excerpt source" onClick={onClear}>×</button>
      </div>
    </div>
  );
}
