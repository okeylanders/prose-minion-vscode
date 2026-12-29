/**
 * AnalysisTab component - Presentation layer
 * Handles dialogue and prose analysis ( Prose Excerpt Assistant )
 */

import * as React from 'react';
import { SelectionTarget, MessageType, DialogueFocus, WritingToolsFocus } from '@shared/types';
import { MarkdownRenderer } from '../shared/MarkdownRenderer';
import { ErrorBoundary } from '../shared/ErrorBoundary';
import { LoadingIndicator } from '../shared/LoadingIndicator';
import { WordCounter } from '../shared/WordCounter';
import { StreamingContent } from '../shared/StreamingContent';
import { Icon } from '../shared/Icon';
import { ProjectResourcePickerModal } from '@components/fulltab/ProjectResourcePickerModal';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { reportNotSavedLine } from '@shared/constants/reportNotSavedWords';
import { WorkshopLauncher } from './WorkshopLauncher';
import type { SavedReportsController } from '@hooks/domain/useSavedReports';
import { ActiveFileReports, SavedReportsBrowser, SavedReportsButton } from './SavedReportsBrowser';
import { AssistantExcerptFileOverlay } from './AssistantExcerptFileOverlay';
import type { RecentWorkshopSessions, UnsavedWorkshopSessions } from '../../hooks/domain/useWorkshopSessions';
import { AllToolsModal } from './AllToolsModal';
import { formatAnalysisAsMarkdown } from '../../utils/formatters';
import { VSCodeAPI } from '../../types/vscode';
import { UseAnalysisReturn } from '../../hooks/domain/useAnalysis';
import { UseContextReturn } from '../../hooks/domain/useContext';
import { UseSelectionReturn } from '../../hooks/domain/useSelection';
import type { ExcerptRunKind } from '../../hooks/domain/useAssistantExcerptReload';
import { UseModelsSettingsReturn } from '../../hooks/domain/useModelsSettings';
import { UseSettingsReturn } from '../../hooks/domain/useSettings';
import { createCancelRequestMessage } from '@shared/streamingCancelMessages';

interface AnalysisTabProps {
  vscode: VSCodeAPI;
  analysis: UseAnalysisReturn;
  savedReports?: SavedReportsController;
  context: UseContextReturn;
  selection: UseSelectionReturn;
  modelsSettings: UseModelsSettingsReturn;
  settings: UseSettingsReturn;
  recentSessions: RecentWorkshopSessions;
  unsavedSessions: UnsavedWorkshopSessions;
  onManageUnsavedSessions: () => void;
  /** A run another tab started (the Cadence tab's Scansion Report), recorded for Copy and Save. */
  externalSubmission?: { toolName: string; excerpt: string; context: string; relativePath?: string; external: true };
  /** This tab started a run of its own, so an external submission no longer describes the result. */
  onOwnSubmission?: () => void;
}

export const AnalysisTab = React.memo<AnalysisTabProps>(({
  vscode,
  analysis,
  savedReports,
  context,
  selection,
  modelsSettings,
  settings,
  recentSessions,
  unsavedSessions,
  onManageUnsavedSessions,
  externalSubmission,
  onOwnSubmission
}) => {
  const { selectedText: text, excerptSource, sourceChoices, reload } = selection;
  const wholeFileSource = selection.excerptIsWholeFile ? excerptSource : undefined;
  const reportButton = savedReports && <SavedReportsButton reports={savedReports} />;
  const picker = selection.filePicker;
  const closeFilePicker = picker?.close;
  const invalidateFileRead = picker?.invalidateRead;
  React.useEffect(() => () => { closeFilePicker?.(); invalidateFileRead?.(); }, [closeFilePicker, invalidateFileRead]);
  const [showContextPreview, setShowContextPreview] = React.useState(false);
  const [contextFlash, setContextFlash] = React.useState(false);
  const [showAllTools, setShowAllTools] = React.useState(false);
  const wasStreamingRef = React.useRef(false);

  // Flash context box when streaming completes
  React.useEffect(() => {
    if (wasStreamingRef.current && !context.isStreaming && !context.loading) {
      setContextFlash(true);
      const timeout = setTimeout(() => setContextFlash(false), 600);
      return () => clearTimeout(timeout);
    }
    wasStreamingRef.current = context.isStreaming;
  }, [context.isStreaming, context.loading]);

  const { submission, setSubmission } = analysis;
  React.useEffect(() => {
    if (externalSubmission) { setSubmission(externalSubmission); }
  }, [externalSubmission, setSubmission]);

  const analysisBusy = analysis.loading || analysis.isStreaming || reload.waiting.analysis;
  const contextBusy = context.loading || context.isStreaming || reload.waiting.context;
  const canCopyAnalysis = Boolean(analysis.result && analysis.result.trim().length > 0);
  const canSaveAnalysis = Boolean(
    analysis.result && analysis.result.trim().length > 0 && (analysis.toolName || submission?.toolName)
  );

  const handleAnalyzeDialogue = (focus: DialogueFocus = 'both') => {
    if (!text.trim()) {
      return;
    }

    selection.runOnExcerpt('analysis', (excerpt, source) => {
      analysis.setLoading(true);
      onOwnSubmission?.();

      setSubmission({
        toolName: 'dialogue_analysis',
        excerpt,
        context: context.contextText,
        excerptSource: source
      });

      vscode.postMessage({
        type: MessageType.ANALYZE_DIALOGUE,
        source: 'webview.analysis.tab',
        payload: {
          text: excerpt,
          contextText: context.contextText && context.contextText.trim().length > 0 ? context.contextText : undefined,
          excerptSource: source,
          focus
        },
        timestamp: Date.now()
      });
    });
  };

  const handleAnalyzeWritingTools = (focus: WritingToolsFocus) => {
    if (!text.trim()) {
      return;
    }

    selection.runOnExcerpt('analysis', (excerpt, source) => {
      analysis.setLoading(true);
      onOwnSubmission?.();

      setSubmission({
        toolName: `writing_tools_${focus}`,
        excerpt,
        context: context.contextText,
        excerptSource: source
      });

      vscode.postMessage({
        type: MessageType.ANALYZE_WRITING_TOOLS,
        source: 'webview.analysis.tab',
        payload: {
          text: excerpt,
          contextText: context.contextText && context.contextText.trim().length > 0 ? context.contextText : undefined,
          excerptSource: source,
          focus
        },
        timestamp: Date.now()
      });
    });
  };

  const handleAnalyzeProse = () => {
    if (!text.trim()) {
      return;
    }

    selection.runOnExcerpt('analysis', (excerpt, source) => {
      analysis.setLoading(true);
      onOwnSubmission?.();

      setSubmission({
        toolName: 'prose_analysis',
        excerpt,
        context: context.contextText,
        excerptSource: source
      });

      vscode.postMessage({
        type: MessageType.ANALYZE_PROSE,
        source: 'webview.analysis.tab',
        payload: {
          text: excerpt,
          contextText: context.contextText && context.contextText.trim().length > 0 ? context.contextText : undefined,
          excerptSource: source
        },
        timestamp: Date.now()
      });
    });
  };

  const handleOpenWorkshop = (newTab = false) => {
    vscode.postMessage({
      type: MessageType.OPEN_WORKSHOP,
      source: 'webview.analysis.tab',
      payload: newTab ? { newTab: true } : {},
      timestamp: Date.now()
    });
  };

  const handleOpenLightbox = () => {
    vscode.postMessage({
      type: MessageType.OPEN_LIGHTBOX,
      source: 'webview.analysis.tab',
      payload: {},
      timestamp: Date.now()
    });
  };

  const handleGenerateContext = () => {
    if (!text.trim() || context.loading) {
      return;
    }

    selection.runOnExcerpt('context', (excerpt, source) => context.requestContext({
      excerpt,
      existingContext: context.contextText,
      excerptSource: source
    }));
  };

  const handlePasteExcerpt = React.useCallback(() => {
    selection.requestSelection('assistant_excerpt');
  }, [selection]);

  const handlePasteContext = React.useCallback(() => {
    selection.requestSelection('assistant_context');
  }, [selection]);

  // Native paste replaces only the selected range. Verify the complete resulting
  // excerpt, so inserting a fragment from another file cannot claim its source.
  const handleExcerptNativePaste = React.useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const { value, selectionStart, selectionEnd } = e.currentTarget;
    const pastedText = e.clipboardData.getData('text').replace(/\r\n?/g, '\n');
    const completeExcerpt = value.slice(0, selectionStart) + pastedText + value.slice(selectionEnd);
    if (!pastedText.trim() || completeExcerpt.length > PROMPT_BUDGETS.assistantExcerptFind.excerptCharacters) {
      selection.clearExcerptSource();
      return;
    }
    selection.requestSelectionVerify(completeExcerpt);
  }, [selection]);

  const handleCancelAnalysisStreaming = React.useCallback(() => {
    if (analysis.currentRequestId) {
      vscode.postMessage(createCancelRequestMessage('analysis', analysis.currentRequestId, 'webview.analysis.tab'));
    }
    analysis.cancelStreaming();
  }, [analysis, vscode]);

  const handleCancelContextStreaming = React.useCallback(() => {
    if (context.currentRequestId) {
      vscode.postMessage(createCancelRequestMessage('context', context.currentRequestId, 'webview.analysis.tab'));
    }
    context.cancelStreaming();
  }, [context, vscode]);

  const handleCopyAnalysisResult = () => {
    if (!analysis.result) {
      return;
    }

    const clipboardPayload = [
      '# Excerpt',
      '',
      (submission?.excerpt ?? text) || '(No excerpt captured.)',
      '',
      '# Context',
      '',
      (submission?.context ?? context.contextText) || '(No context provided.)',
      '',
      '---',
      '',
      analysis.result
    ].join('\n');

    vscode.postMessage({
      type: MessageType.COPY_RESULT,
      source: 'webview.analysis.tab',
      payload: {
        toolName: analysis.toolName ?? (submission?.toolName ?? 'analysis_result'),
        content: clipboardPayload
      },
      timestamp: Date.now()
    });
  };

  const handleSaveAnalysisResult = () => {
    if (!analysis.result) {
      return;
    }


    vscode.postMessage({
      type: MessageType.SAVE_RESULT,
      source: 'webview.analysis.tab',
      payload: {
        toolName: analysis.toolName ?? submission?.toolName ?? 'analysis_result',
        content: analysis.result,
        metadata: {
          excerpt: submission?.excerpt ?? text,
          context: submission?.context ?? context.contextText,
          // A report on a measured passage records that passage's source, or none.
          sourceFileUri: submission?.excerptSource?.uri,
          relativePath: submission?.excerptSource?.displayPath ?? submission?.relativePath,
          timestamp: Date.now()
        }
      },
      timestamp: Date.now()
    });
  };

  const markdownContent = React.useMemo(() => {
    if (!analysis.result) return '';
    return formatAnalysisAsMarkdown(analysis.result);
  }, [analysis.result]);

  // A new line can land just past the edge, so it's brought into view. One already there when the tab opens is left alone.
  const reloadLineRef = React.useRef<HTMLParagraphElement>(null);
  const reloadLineSeen = React.useRef(reload.notice);
  React.useEffect(() => {
    if (reload.notice && reload.notice !== reloadLineSeen.current) { reloadLineRef.current?.scrollIntoView?.({ block: 'nearest' }); }
    reloadLineSeen.current = reload.notice;
  }, [reload.notice]);
  /** What a reload has to say, beside the button it answers. With no kind: at the excerpt. */
  const reloadLine = (kind?: ExcerptRunKind) => <>
    {reload.notice && reload.noticeFor === kind && <p ref={reloadLineRef} role="status" className="excerpt-meta reload-line">{reload.notice}</p>}
    {kind && reload.slow && reload.waiting[kind] && <div className="excerpt-meta assistant-excerpt-source reload-line">
      <span role="status">Reloading the file…</span>
      <button type="button" className="icon-button" aria-label="Stop reloading the file" title="Stop" onClick={() => reload.stop(kind)}>×</button>
    </div>}
  </>;

  return (
    <div className="tab-content">
      {savedReports?.open && <SavedReportsBrowser reports={savedReports} />}
      <div className="assistant-title-row">
        <h2 className="text-lg font-semibold mb-4">Prose Excerpt Assistant</h2>
        <div className="surface-launch-buttons">
          <WorkshopLauncher recentSessions={recentSessions} unsavedSessions={unsavedSessions} launch={handleOpenWorkshop} manage={onManageUnsavedSessions} />
          <button
            className="btn btn-secondary surface-launch-button"
            onClick={handleOpenLightbox}
            title="Open the Lightbox editor tab"
          >
            <Icon name="grid" size={14} /> Lightbox
          </button>
        </div>
      </div>

      <div className="input-container">
        <div className="input-header">
          <label className="text-sm font-medium">
            Excerpt For Assistance &amp; Analysis
          </label>
          <div className="input-header-actions">
            <button type="button" className="btn btn-secondary choose-excerpt-file" aria-label="Choose file for the excerpt"
              title="Choose a file for the excerpt" onClick={() => picker.open()}>Choose file</button>
            <button
              className="icon-button"
              onClick={handlePasteExcerpt}
              title="Paste excerpt from selection"
              aria-label="Paste excerpt"
            >
              <Icon name="clipboard" size={16} />
            </button>
          </div>
        </div>
        {picker?.isOpen && <div className="assistant-file-picker">
          <ProjectResourcePickerModal open selection="single" closeLabel="Close project picker"
            copy={{eyebrow: 'Choose an excerpt', description: 'Use a whole text file as the Assistant excerpt.',
              exploreNote: 'opens the workspace file dialog'}}
            pickHint="Choose a file for the excerpt" catalog={picker.catalog} catalogUnreadable={picker.unreadable}
            searchResults={picker.results} onSearch={picker.search} onClearSearch={picker.clearSearch}
            onPick={picker.pick} onExplore={picker.explore} onClose={picker.close} />
        </div>}
        {picker?.notice && <p role="status" className="excerpt-meta">{picker.notice}</p>}
        {reloadLine()}
        {savedReports && !excerptSource && <ActiveFileReports reports={savedReports} />}
        {savedReports?.notice && !savedReports.open && <p role="status" className="excerpt-meta">{savedReports.notice}</p>}
        {excerptSource && !wholeFileSource && (
          <div className="excerpt-meta assistant-excerpt-source reports-entry">
            <span>Source: {excerptSource.displayPath}{excerptSource.startLine !== undefined && (
              excerptSource.endLine !== undefined && excerptSource.endLine !== excerptSource.startLine
                ? ` · lines ${excerptSource.startLine}–${excerptSource.endLine}`
                : ` · line ${excerptSource.startLine}`
            )}{selection.sourceFound && ' · found'}</span>
            <button type="button" className="icon-button" aria-label="Clear excerpt source"
              title="Clear excerpt source" onClick={selection.clearExcerptSource}>×</button>
            {reportButton}
          </div>
        )}
        {selection.findingSource && <div className="excerpt-meta assistant-excerpt-source">
          <span role="status">Finding source…</span>
          <button type="button" className="icon-button" aria-label="Cancel source search" onClick={selection.clearExcerptSource}>×</button>
        </div>}
        {sourceChoices && <details className="excerpt-meta assistant-excerpt-choices" key={sourceChoices.requestId}>
          <summary>Found in {sourceChoices.totalPlaces} {sourceChoices.totalPlaces === 1 ? 'place' : 'places'} · Choose…</summary>
          <ul>{sourceChoices.places.map((place, index) => <li key={index}>
            <button type="button" onClick={() => selection.chooseFoundSource(place)}>
              {place.displayPath} · {place.startLine === place.endLine ? `line ${place.startLine}` : `lines ${place.startLine}–${place.endLine}`}
            </button>
          </li>)}</ul>
          {sourceChoices.totalPlaces > sourceChoices.places.length && <p>and {sourceChoices.totalPlaces - sourceChoices.places.length} more</p>}
          <button type="button" onClick={() => selection.chooseFoundSource()}>None</button>
        </details>}
        <div className={`assistant-excerpt-box${wholeFileSource ? ' is-whole-file' : ''}`}>
          <textarea
            className="w-full h-32 resize-none"
            value={text}
            onChange={e => selection.setSelectedText(e.target.value)}
            onPaste={handleExcerptNativePaste}
            placeholder="Select text in your editor or paste text here..."
          />
          {wholeFileSource && <AssistantExcerptFileOverlay source={wholeFileSource} onClear={selection.clearExcerptSource} reports={reportButton} />}
        </div>
        <WordCounter
          text={text}
          maxWords={2000}
          warningMessage="Large excerpt"
        />
      </div>

      <div className="input-container">
        <div className="input-header context-assist-header">
          <label className="text-sm font-medium">
            Context Brief (optional)
          </label>
          <div className="input-header-actions">
            <button
              className="context-assist-button"
              onClick={handleGenerateContext}
              disabled={contextBusy || !text.trim()}
              title="Let the context assistant build a briefing"
              aria-label="Generate context with assistant"
            >
              {contextBusy ? (
                <div className="spinner spinner-small"></div>
              ) : (
                <Icon name="bot" size={16} />
              )}
            </button>
            <button
              className="icon-button"
              onClick={handlePasteContext}
              title="Paste context from selection"
              aria-label="Paste context"
            >
              <Icon name="clipboard" size={16} />
            </button>
          </div>
        </div>
        {reloadLine('context')}
        <textarea
          className={`w-full h-28 resize-none${contextFlash ? ' context-flash' : ''}`}
          value={context.contextText}
          onChange={(e) => context.setContextText(e.target.value)}
          placeholder="Summaries, goals, tone targets, or notes that help the AI stay grounded..."
        />
        {showContextPreview && context.contextText.trim() && (
          <div className="context-preview">
            <MarkdownRenderer content={context.contextText} />
          </div>
        )}
        <div className="context-meta-row">
          <WordCounter
            text={context.contextText}
            maxWords={5000}
            warningWords={1000}
            warningMessage="Large Context"
            showMax={false}
          />
          {context.contextText.trim() && (
            <button
              type="button"
              className="context-preview-toggle"
              onClick={() => setShowContextPreview(prev => !prev)}
              title={showContextPreview ? 'Hide formatted preview' : 'Show formatted preview'}
              aria-label="Toggle context preview"
            >
              <span className="preview-toggle-chevron">{showContextPreview ? '▼' : '▲'}</span>
              <span className="preview-toggle-text">{showContextPreview ? 'hide' : 'show'} formatted</span>
            </button>
          )}
          {modelsSettings.modelSelections.context && (
            <span className="model-indicator">
              <span className="model-label">Context Model:</span>
              <span className="model-name">{modelsSettings.modelSelections.context}</span>
              <span
                className="model-settings-link"
                onClick={settings.open}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    settings.open();
                  }
                }}
                title="Change context model in Settings"
              >
                ⚙️
              </span>
            </span>
          )}
        </div>
        {context.isStreaming && (
          <StreamingContent
            content={context.streamingContent}
            isStreaming={context.isStreaming}
            isBuffering={context.isBuffering}
            chunkCount={context.streamingChunkCount}
            elapsedMs={context.streamingElapsedMs}
            initialLatencyMs={context.streamingInitialLatencyMs}
            chunksPerSecond={context.streamingChunksPerSecond}
            onCancel={context.currentRequestId ? handleCancelContextStreaming : undefined}
            cancelDisabled={!context.currentRequestId}
            className="context-streaming"
          />
        )}
        {(context.statusMessage && context.loading && !context.isStreaming) && (
          <div className="context-status">{context.statusMessage}</div>
        )}
        {context.requestedResources && context.requestedResources.length > 0 && (
          <div className="context-resource-summary">
            <div className="context-resource-title">Resources referenced:</div>
            <div className="context-resource-list">
              {context.requestedResources.map((path: string, index: number) => {
                const handleResourceClick = () => {
                  vscode.postMessage({
                    type: MessageType.OPEN_RESOURCE,
                    source: 'webview.analysis.tab',
                    payload: { path },
                    timestamp: Date.now()
                  });
                };

                return (
                  <button
                    key={`${path}-${index}`}
                    className="context-resource-chip clickable"
                    onClick={handleResourceClick}
                    title={`Click to open ${path}`}
                  >
                    {path}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="analysis-buttons-section">
        <div className="analysis-buttons-head">
          <h4 className="analysis-section-header">Analyze &amp; Suggest Improvements</h4>
          <div className="analysis-buttons-head-actions">
            <button
              className="btn ghost all-tools-button"
              onClick={() => setShowAllTools(true)}
              disabled={!text.trim() || analysisBusy}
              title="Browse every writing tool"
            >
              <Icon name="grid" size={14} /> All tools
            </button>
          </div>
        </div>
        <div className="primary-buttons">
          <button
            className="action-button primary"
            onClick={() => handleAnalyzeDialogue('both')}
            disabled={!text.trim() || analysisBusy}
          >
            <Icon name="dialogue" size={15} /> Dialogue &amp; Beats
          </button>
          <button
            className="action-button primary"
            onClick={handleAnalyzeProse}
            disabled={!text.trim() || analysisBusy}
          >
            <Icon name="pen" size={15} /> Prose
          </button>
          <button
            className="action-button primary"
            onClick={() => handleAnalyzeWritingTools('gestures')}
            disabled={!text.trim() || analysisBusy}
          >
            <Icon name="hand" size={15} /> Gestures
          </button>
          <button
            className="action-button more-tools-wide"
            onClick={() => setShowAllTools(true)}
            disabled={!text.trim() || analysisBusy}
            title="Browse every writing tool"
          >
            <Icon name="grid" size={15} /> More Tools
          </button>
        </div>
        {reloadLine('analysis')}
      </div>

      <AllToolsModal
        open={showAllTools}
        disabled={!text.trim() || analysisBusy}
        onClose={() => setShowAllTools(false)}
        onDialogue={handleAnalyzeDialogue}
        onProse={handleAnalyzeProse}
        onWritingTool={handleAnalyzeWritingTools}
      />

      {analysis.isStreaming && (
        <StreamingContent
          content={analysis.streamingContent}
          isStreaming={analysis.isStreaming}
          isBuffering={analysis.isBuffering}
          chunkCount={analysis.streamingChunkCount}
          elapsedMs={analysis.streamingElapsedMs}
          initialLatencyMs={analysis.streamingInitialLatencyMs}
          chunksPerSecond={analysis.streamingChunksPerSecond}
          onCancel={analysis.currentRequestId ? handleCancelAnalysisStreaming : undefined}
          cancelDisabled={!analysis.currentRequestId}
        />
      )}

      {analysis.loading && !analysis.isStreaming && (
        <LoadingIndicator
          isLoading={analysis.loading}
          statusMessage={analysis.statusMessage}
          defaultMessage="Analyzing..."
          tickerMessage={analysis.tickerMessage}
        />
      )}

      {analysis.result && !analysis.isStreaming && (
        <div className="result-box">
          <div className="result-action-bar">
            <button
              className="icon-button"
              onClick={handleCopyAnalysisResult}
              disabled={!canCopyAnalysis}
              title="Copy analysis to clipboard"
              aria-label="Copy analysis"
            >
              <Icon name="copy" size={14} />
            </button>
            <button
              className="icon-button"
              onClick={handleSaveAnalysisResult}
              disabled={!canSaveAnalysis}
              title="Save analysis to workspace"
              aria-label="Save analysis"
            >
              <Icon name="save" size={14} />
            </button>
          </div>
          {analysis.reportNotSaved && <p role="status" className="report-not-saved">{reportNotSavedLine(analysis.reportNotSaved)}</p>}
          <ErrorBoundary
            fallback={<pre className="markdown-fallback">{markdownContent}</pre>}
            onError={(error) => {
              vscode.postMessage({
                type: MessageType.WEBVIEW_ERROR,
                source: 'webview.markdown_renderer',
                payload: { message: error.message },
                timestamp: Date.now()
              });
            }}
          >
            <MarkdownRenderer content={markdownContent} />
          </ErrorBoundary>
          {analysis.usedGuides && analysis.usedGuides.length > 0 && (
            <div className="guides-footer">
              <div className="guides-footer-title">📚 Guides Used:</div>
              <div className="guides-footer-list">
                {analysis.usedGuides.map((guide: string, index: number) => {
                  const displayName = guide
                    .split('/')
                    .pop()
                    ?.replace(/\.md$/i, '')
                    .split('-')
                    .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
                    .join(' ');

                  const handleGuideClick = () => {
                    vscode.postMessage({
                      type: MessageType.OPEN_GUIDE_FILE,
                      source: 'webview.analysis.tab',
                      payload: {
                        guidePath: guide
                      },
                      timestamp: Date.now()
                    });
                  };

                  return (
                    <button
                      key={index}
                      className="guide-tag"
                      onClick={handleGuideClick}
                      title={`Click to open ${guide}`}
                    >
                      {displayName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

AnalysisTab.displayName = 'AnalysisTab';
