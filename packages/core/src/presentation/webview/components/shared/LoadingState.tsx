/**
 * LoadingState — the one way a screen or panel says it is waiting on a read
 * (2.19 design patches, item 4): centered, in the accent colour, with a small
 * spinner beside the existing words. A screen that shows it hides its empty
 * state and the counts that only mean something once the read is done.
 *
 * Inline, in-progress lines (a status ticker, a button's "Analyzing…") are not
 * this: they keep their own place. Styles: styles/loadingState.css, drawn in
 * the sidebar and in the full tabs alike.
 */
import * as React from 'react';

export interface LoadingStateProps {
  children: React.ReactNode;
  /** Extra class(es) beside pm-loading-state, for a screen's own spacing. */
  className?: string;
  id?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({ children, className, id }) => (
  <div id={id} className={`pm-loading-state${className ? ` ${className}` : ''}`} role="status">
    <span className="pm-loading-spinner" aria-hidden="true" />
    <span className="pm-loading-text">{children}</span>
  </div>
);
