/**
 * An opened report's text in the sidebar: the Assistant result's own box, its
 * Markdown through the shared sanitized renderer, with Copy and Save in the
 * corner (ADR 2026-12-15 D5c).
 *
 * The two buttons stay put while the report scrolls. The dialog covers the
 * sidebar's status and error lines, so what became of a press is said here.
 *
 * Presentational: the report and every action come in as props.
 */
import * as React from 'react';
import { ErrorBoundary } from '@components/shared/ErrorBoundary';
import { Icon } from '@components/shared/Icon';
import { MarkdownRenderer } from '@components/shared/MarkdownRenderer';
import { formatAnalysisAsMarkdown } from '@formatters';

export interface SavedReportReaderProps {
  /** The tool's label, which names the scrolling region. */
  tool: string;
  markdown: string;
  /** What became of the last Copy or Save, or empty. */
  note: string;
  onCopy: () => void;
  onSave: () => void;
  onRenderError: (message: string) => void;
}

export const SavedReportReader: React.FC<SavedReportReaderProps> = ({ tool, markdown, note, onCopy, onSave, onRenderError }) => (
  <div className="result-box report-reader">
    <div className="result-action-bar">
      <span className="report-reader-note" role="status">{note}</span>
      <button className="icon-button" type="button" onClick={onCopy} title="Copy report to clipboard" aria-label="Copy report">
        <Icon name="copy" size={14} />
      </button>
      <button className="icon-button" type="button" onClick={onSave} title="Save a copy to workspace" aria-label="Save a copy">
        <Icon name="save" size={14} />
      </button>
    </div>
    <div className="report-reader-body" role="region" tabIndex={0} aria-label={tool + ' report'}>
      <ErrorBoundary fallback={<pre className="markdown-fallback">{markdown}</pre>} onError={error => onRenderError(error.message)}>
        <MarkdownRenderer content={formatAnalysisAsMarkdown(markdown)} />
      </ErrorBoundary>
    </div>
  </div>
);
