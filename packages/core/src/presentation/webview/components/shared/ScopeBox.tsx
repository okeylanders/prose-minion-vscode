import React from 'react';
import { TextSourceMode, MessageSource } from '../../../../shared/types';
import { VSCodeAPI } from '../../types/vscode';
import { TabBar, Tab } from './TabBar';
import { noteScopeSourceRequest, scopeSourceRequestType, type ScopeSourceKind } from '@utils/scopeSourceRequests';

/**
 * Props for the ScopeBox component.
 *
 * ScopeBox is a reusable component for selecting text source scope
 * (Active File, Manuscripts, Chapters, Selection) with an associated
 * path/pattern input field.
 *
 * The component handles ALL message posting internally - simply provide the
 * vscode API and source identifier. The parent handles state updates via
 * onModeChange (and can set pathText based on mode if needed).
 */
export interface ScopeBoxProps {
  // Current state (controlled component)
  mode: TextSourceMode;
  pathText: string;

  // Event handlers
  onModeChange: (mode: TextSourceMode) => void;
  onPathTextChange: (text: string) => void;

  // Message posting (component handles internally)
  vscode: VSCodeAPI;
  source: MessageSource; // e.g., 'webview.search.tab' or 'webview.metrics.tab'

  /**
   * Told the ticket of each fill request as it is posted, for an owner that
   * keeps its own field and takes only the answer it still waits for
   * (Passage Search). The shared field's owners need none.
   */
  onSourceRequested?: (ticket: number) => void;

  // UI customization
  disabled?: boolean;
  pathInputId?: string;
  pathPlaceholder?: string; // If not provided, uses default based on mode

  // Accessibility (optional overrides)
  scopeAriaLabel?: string;
  activeFileAriaLabel?: string;
  manuscriptsAriaLabel?: string;
  chaptersAriaLabel?: string;
  selectionAriaLabel?: string;
}

/**
 * ScopeBox - Reusable scope selector component
 *
 * Displays a tab bar with 4 scope options and a path/pattern input field.
 * Handles all message posting internally - no need for click handlers!
 *
 * Used across SearchTab (Word Search, Category Search) and MetricsTab.
 *
 * @example
 * ```tsx
 * <ScopeBox
 *   mode={metrics.sourceMode}
 *   pathText={metrics.pathText}
 *   onModeChange={(mode) => {
 *     metrics.setSourceMode(mode);
 *     if (mode === 'selection') {
 *       metrics.setPathText('[selected text]');
 *     }
 *   }}
 *   onPathTextChange={(text) => metrics.setPathText(text)}
 *   vscode={vscode}
 *   source="webview.search.tab"
 *   disabled={loading}
 *   pathInputId="pm-search-path-input"
 * />
 * ```
 */
export const ScopeBox: React.FC<ScopeBoxProps> = ({
  mode,
  pathText,
  onModeChange,
  onPathTextChange,
  vscode,
  source,
  onSourceRequested,
  disabled = false,
  pathInputId = 'pm-scope-path-input',
  pathPlaceholder,
  scopeAriaLabel,
  activeFileAriaLabel = 'Search active file',
  manuscriptsAriaLabel = 'Search manuscripts',
  chaptersAriaLabel = 'Search chapters',
  selectionAriaLabel = 'Search selection',
}) => {
  // Default placeholder based on mode
  const defaultPlaceholder = mode === 'selection'
    ? 'Selected text'
    : 'e.g. prose/**/*.md';

  const placeholder = pathPlaceholder ?? defaultPlaceholder;

  // Define scope tabs
  const scopeTabs: Tab<TextSourceMode>[] = [
    { id: 'activeFile', label: 'Active File', ariaLabel: activeFileAriaLabel },
    { id: 'manuscript', label: 'Manuscripts', ariaLabel: manuscriptsAriaLabel },
    { id: 'chapters', label: 'Chapters', ariaLabel: chaptersAriaLabel },
    { id: 'selection', label: 'Selection', ariaLabel: selectionAriaLabel }
  ];

  const handleModeClick = (newMode: TextSourceMode) => {
    onModeChange(newMode);

    // Selection has no fill: the parent sets its path text in onModeChange.
    if (newMode === 'selection') {
      return;
    }
    // Each request is noted with its owner as it is posted, so its answer reaches this scope box's owner alone.
    const kind: ScopeSourceKind = newMode;
    // Noted for every scope box, whether or not its owner wants the ticket: an unnoted request's answer
    // would settle another scope box's.
    const ticket = noteScopeSourceRequest(kind, source);
    onSourceRequested?.(ticket);
    vscode.postMessage({
      type: scopeSourceRequestType(kind),
      source,
      payload: {},
      timestamp: Date.now()
    });
  };

  return (
    <div className="input-container">
      <label className="block text-sm font-medium mb-2">Scope:</label>
      <TabBar
        tabs={scopeTabs}
        activeTab={mode}
        onTabChange={handleModeClick}
        disabled={disabled}
        ariaLabel={scopeAriaLabel}
      />

      <label className="block text-sm font-medium mb-2" htmlFor={pathInputId}>
        Path / Pattern
      </label>
      <input
        id={pathInputId}
        type="text"
        className="w-full"
        value={pathText}
        onChange={(e) => onPathTextChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
      />
    </div>
  );
};
