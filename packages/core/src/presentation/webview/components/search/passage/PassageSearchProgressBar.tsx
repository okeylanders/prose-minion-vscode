/**
 * A running passage search, drawn: its line centered over a bar that fills
 * with calls read of calls planned. One drawing for the sidebar's panel and
 * the Workshop's card. Presentational: it posts nothing.
 *
 * With no share to draw (before the first count, while stopping, for the
 * organizing pass) the bar only moves. `lineAnnounced` is for a caller whose
 * own live region already says the line: the drawn line is then hidden from
 * assistive technology, so it is said once.
 */

import * as React from 'react';

interface PassageSearchProgressBarProps {
  line: string;
  /** 0 to 1; undefined when there is no count to draw. */
  share: number | undefined;
  lineAnnounced?: boolean;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const PassageSearchProgressBar: React.FC<PassageSearchProgressBarProps> = ({ line, share, lineAnnounced = false }) => (
  <div className="pm-ps-progress">
    <span className="pm-ps-progress-line" aria-hidden={lineAnnounced || undefined}>{line}</span>
    <div
      className={`pm-ps-bar${share === undefined ? ' is-indeterminate' : ''}`}
      role="progressbar"
      aria-label="Passage search progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={share === undefined ? undefined : Math.round(share * 100)}
    >
      <span className="pm-ps-bar-fill" style={share === undefined ? undefined : { width: `${share * 100}%` }} />
    </div>
  </div>
);
