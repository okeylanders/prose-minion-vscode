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

/** How much of the file's name always shows: enough for its last words and its extension. */
export const KEPT_NAME_END = 16;

/**
 * Splits a path for middle truncation: the head (folders, then the start of a
 * long file name) ellipsizes, and the tail (the name's last characters,
 * extension included) always shows.
 */
export function middleTruncatedPathParts(displayPath: string): { head: string; tail: string } {
  const name = displayPath.slice(displayPath.lastIndexOf('/') + 1);
  const cut = displayPath.length - Math.min(name.length, KEPT_NAME_END);
  return { head: displayPath.slice(0, cut), tail: displayPath.slice(cut) };
}

export interface AssistantExcerptFileOverlayProps {
  source: AssistantExcerptSource;
  onClear: () => void;
  reports?: React.ReactNode;
}

export function AssistantExcerptFileOverlay({ source, onClear, reports }: AssistantExcerptFileOverlayProps): JSX.Element {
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
      {reports}
    </div>
  );
}
