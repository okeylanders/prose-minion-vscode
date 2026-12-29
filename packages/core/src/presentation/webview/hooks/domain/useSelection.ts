/**
 * useSelection - editor selections, pasted excerpts and dictionary injection.
 */

import * as React from 'react';
import { useAssistantExcerptFile } from './useAssistantExcerptFile';
import { useAssistantExcerptReload, type ExcerptRun, type ExcerptRunKind } from './useAssistantExcerptReload';
import { useVSCodeApi } from '../useVSCodeApi';
import { usePersistedState } from '../usePersistence';
import { MessageType, SelectionTarget, TabId } from '@shared/types';
import { countWords } from '@/utils/textUtils';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { AssistantExcerptFileReplyMessage, AssistantExcerptSourceResultMessage, AssistantExcerptSource, SelectionDataMessage, SelectionUpdatedMessage } from '@messages';

export interface DictionaryInjection {
  word?: string;
  context?: string;
  sourceUri?: string;
  relativePath?: string;
  autoRun?: boolean;
  timestamp: number;
}

export interface SelectionPersistence {
  selectedText: string;
  excerptSource?: AssistantExcerptSource;
  sourceFound?: boolean;
}

export interface SelectionState extends SelectionPersistence {
  filePicker: ReturnType<typeof useAssistantExcerptFile>;
  /** The runs waiting for the chosen file's current text, and what became of the last reload. */
  reload: Pick<ReturnType<typeof useAssistantExcerptReload>, 'waiting' | 'slow' | 'notice' | 'noticeFor' | 'stop'>;
  dictionaryInjection: DictionaryInjection | null;
  findingSource: boolean;
  /** The excerpt is a whole file chosen through Choose file, unedited. Read from its source, so it survives a restart. */
  excerptIsWholeFile: boolean;
  reportSourceRef?: string;
  sourceChoices?: AssistantExcerptSourceResultMessage['payload'];
}

export interface SelectionActions {
  handleSelectionUpdated: (message: SelectionUpdatedMessage, onTabChange: (tab: TabId) => void) => void;
  handleSelectionData: (message: SelectionDataMessage, onTabChange: (tab: TabId) => void, onContextSet?: (context: string) => void) => void;
  requestSelection: (target: SelectionTarget) => void;
  requestSelectionVerify: (completeExcerpt: string) => void;
  handleDictionaryInjectionHandled: () => void;
  setSelectedText: (text: string) => void;
  clearExcerptSource: () => void;
  /** Sends a run on the excerpt. A chosen file is read again first, and the run gets that text (ADR 2026-12-15 D4b). */
  runOnExcerpt: (kind: ExcerptRunKind, run: ExcerptRun) => void;
  handleFoundSource: (message: AssistantExcerptSourceResultMessage) => void;
  chooseFoundSource: (place?: AssistantExcerptSource) => void;
}

export type UseSelectionReturn = SelectionState & SelectionActions & { persistedState: SelectionPersistence };

function sourceFromSelection({
  sourceUri: uri, relativePath: displayPath, startLine, endLine, reportSourceRef
}: Pick<SelectionDataMessage['payload'], 'sourceUri' | 'relativePath' | 'startLine' | 'endLine' | 'reportSourceRef'>): AssistantExcerptSource | undefined {
  if (!uri || !displayPath) { return undefined; }
  return { uri, displayPath, startLine, endLine, ...(reportSourceRef && { reportSourceRef }) };
}

export const useSelection = (): UseSelectionReturn => {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<Partial<SelectionPersistence> & {
    selectedSourceUri?: string;
    selectedRelativePath?: string;
  }>();
  const [selectedText, setText] = React.useState(persisted?.selectedText ?? '');
  const [selectedSource, setExcerptSource] = React.useState(() => {
    const saved = persisted?.excerptSource;
    if (saved && persisted.sourceFound && saved.lineLayoutVerified === undefined) {
      return { ...saved, lineLayoutVerified: false };
    }
    return saved ?? sourceFromSelection({
      sourceUri: persisted?.selectedSourceUri, relativePath: persisted?.selectedRelativePath
    });
  });
  // A report reference belongs to sidebar state only. Do not send it into a prompt, chat or saved session.
  const excerptSource = React.useMemo(() => {
    if (!selectedSource?.reportSourceRef) { return selectedSource; }
    const { reportSourceRef: _, ...source } = selectedSource;
    return source;
  }, [selectedSource]);
  const [dictionaryInjection, setDictionaryInjection] = React.useState<DictionaryInjection | null>(null);
  const nextRequest = React.useRef(0);
  const pending = React.useRef<{ requestId: string; completeExcerpt?: string }>();

  const searchId = React.useRef<string>();
  const [findingSource, setFindingSource] = React.useState(false);
  const [sourceChoices, setSourceChoices] = React.useState<AssistantExcerptSourceResultMessage['payload']>();
  const [sourceFound, setSourceFound] = React.useState(!!persisted?.sourceFound && !!excerptSource);
  // An edit unverifies the source's lines, which is what ends the whole-file view.
  const excerptIsWholeFile = !!excerptSource?.wholeFile && excerptSource.lineLayoutVerified !== false;
  const cancelHostSearch = React.useCallback(() => {
    if (searchId.current) {
      vscode.postMessage({type: MessageType.CANCEL_ASSISTANT_EXCERPT_SEARCH, source: 'webview.selection',
        timestamp: Date.now(), payload: {requestId: searchId.current}});
    }
  }, [vscode]);
  React.useEffect(() => () => { cancelHostSearch(); }, [cancelHostSearch]);
  const resetSearch = React.useCallback((cancelHost = true) => {
    if (cancelHost) { cancelHostSearch(); }
    searchId.current = undefined;
    setFindingSource(false);
    setSourceChoices(undefined);
  }, [cancelHostSearch]);

  const startSearch = React.useCallback((excerpt: string, requestId: string) => {
    resetSearch();
    const { minimumWords, excerptCharacters } = PROMPT_BUDGETS.assistantExcerptFind;
    if (excerpt.length > excerptCharacters || countWords(excerpt) < minimumWords) { return; }
    searchId.current = requestId;
    setFindingSource(true);
    vscode.postMessage({ type: MessageType.FIND_ASSISTANT_EXCERPT_SOURCE, source: 'webview.selection',
      timestamp: Date.now(), payload: { requestId, excerpt } });
  }, [resetSearch, vscode]);

  const adopt = React.useCallback((requestId: string, place: AssistantExcerptSource | undefined, outcome: 'applied' | 'chosen' | 'none') => {
    if (requestId !== searchId.current) { return; }
    setExcerptSource(place);
    setSourceFound(!!place);
    resetSearch(false);
    vscode.postMessage({ type: MessageType.ASSISTANT_EXCERPT_SOURCE_ADOPTED, source: 'webview.selection',
      timestamp: Date.now(), payload: { requestId, outcome } });
  }, [resetSearch, vscode]);

  const handleFoundSource = React.useCallback(({ payload }: AssistantExcerptSourceResultMessage) => {
    if (payload.requestId !== searchId.current) { return; }
    setFindingSource(false);
    if (payload.complete && payload.totalPlaces === 1 && payload.places.length === 1) {
      adopt(payload.requestId, payload.places[0], 'applied');
    } else if (payload.places.length) {
      setSourceChoices(payload);
    } else {
      resetSearch(false);
    }
  }, [adopt, resetSearch]);

  const chooseFoundSource = (place?: AssistantExcerptSource) => {
    if (sourceChoices) { adopt(sourceChoices.requestId, place, place ? 'chosen' : 'none'); }
  };

  const reload = useAssistantExcerptReload(selectedText, (text, source) => {
    setText(text);
    // The same file keeps its report reference, so its saved reports don't rebind at every run.
    setExcerptSource(held => ({ ...source, ...(held?.reportSourceRef && { reportSourceRef: held.reportSourceRef }) }));
  });
  const { drop: dropRuns } = reload;
  const filePicker = useAssistantExcerptFile(() => {
    dropRuns();
    pending.current = undefined;
    resetSearch();
  }, (text, source) => {
    // The writer's choice wins over a run pressed while its file was still being read.
    dropRuns();
    setText(text);
    setExcerptSource(source);
    setSourceFound(false);
  });
  const { invalidateRead } = filePicker;

  const clearExcerptSource = React.useCallback(() => {
    invalidateRead();
    dropRuns();
    pending.current = undefined;
    setExcerptSource(undefined);
    setSourceFound(false);
    resetSearch();
  }, [resetSearch, invalidateRead, dropRuns]);

  const setSelectedText = React.useCallback((text: string) => {
    invalidateRead();
    setText(text);
    if (searchId.current) { resetSearch(); }
    if (pending.current?.completeExcerpt !== undefined && pending.current.completeExcerpt !== text) {
      pending.current = undefined;
    }
    if (!text.trim()) { clearExcerptSource(); }
    else if (text !== selectedText) {
      dropRuns();
      setExcerptSource(source => source?.startLine !== undefined && source.lineLayoutVerified !== false
        ? { ...source, lineLayoutVerified: false } : source);
    }
  }, [clearExcerptSource, resetSearch, invalidateRead, dropRuns, selectedText]);

  const handleSelectionUpdated = React.useCallback(
    ({ payload }: SelectionUpdatedMessage, onTabChange: (tab: TabId) => void) => {
      const { text, sourceUri, relativePath, target = 'assistant', autoRun } = payload;
      if (target === 'assistant' || target === 'both') {
        onTabChange(TabId.ANALYSIS);
        clearExcerptSource();
        setText(text);
        setExcerptSource(text.trim() ? sourceFromSelection(payload) : undefined);
      }
      if (target === 'dictionary' || target === 'both') {
        onTabChange(TabId.UTILITIES);
        setDictionaryInjection({ word: text, sourceUri, relativePath, autoRun, timestamp: Date.now() });
      }
    }, [clearExcerptSource]);

  const handleSelectionData = React.useCallback(
    ({ payload }: SelectionDataMessage, onTabChange: (tab: TabId) => void, onContextSet?: (context: string) => void) => {
      const { content, target, sourceUri, relativePath, requestId } = payload;
      switch (target) {
        case 'assistant_excerpt':
          if (requestId && requestId !== pending.current?.requestId) { return; }
          clearExcerptSource();
          onTabChange(TabId.ANALYSIS);
          setText(content);
          setExcerptSource(content.trim() ? sourceFromSelection(payload) : undefined);
          if (requestId && payload.clipboardFallback && !sourceUri) { startSearch(content, requestId); }
          break;
        case 'assistant_excerpt_verify': {
          if (!pending.current || requestId !== pending.current.requestId) { return; }
          const completeExcerpt = pending.current.completeExcerpt ?? '';
          const verified = content.replace(/\r\n?/g, '\n') === completeExcerpt ? sourceFromSelection(payload) : undefined;
          setExcerptSource(verified);
          if (!verified && requestId) { startSearch(completeExcerpt, requestId); }
          pending.current = undefined;
          break;
        }
        case 'assistant_context':
          onTabChange(TabId.ANALYSIS);
          onContextSet?.(content);
          break;
        case 'dictionary_word':
        case 'dictionary_context':
          onTabChange(TabId.UTILITIES);
          setDictionaryInjection({
            [target === 'dictionary_word' ? 'word' : 'context']: content,
            sourceUri, relativePath, timestamp: Date.now()
          });
          break;
      }
    }, [clearExcerptSource, startSearch]);

  const askForSelection = React.useCallback(
    (target: SelectionTarget, completeExcerpt?: string) => {
      let requestId: string | undefined;
      if (target === 'assistant_excerpt' || target === 'assistant_excerpt_verify') {
        invalidateRead();
        resetSearch();
        requestId = `assistant-excerpt-${Date.now()}-${++nextRequest.current}`;
        pending.current = { requestId, completeExcerpt };
      }
      vscode.postMessage({
        type: MessageType.REQUEST_SELECTION,
        source: 'webview.selection',
        payload: { target, ...(requestId ? { requestId } : {}) },
        timestamp: Date.now()
      });
    }, [vscode, resetSearch, invalidateRead]);

  const requestSelection = React.useCallback((target: SelectionTarget) => {
    if (target === 'assistant_excerpt') { dropRuns(); }
    askForSelection(target);
  }, [askForSelection, dropRuns]);

  const requestSelectionVerify = React.useCallback((completeExcerpt: string) => {
    clearExcerptSource();
    askForSelection('assistant_excerpt_verify', completeExcerpt);
  }, [clearExcerptSource, askForSelection]);

  const handleDictionaryInjectionHandled = React.useCallback(() => setDictionaryInjection(null), []);

  const runOnExcerpt = (kind: ExcerptRunKind, run: ExcerptRun) => {
    if (reload.waiting[kind]) { return; }
    // What either door said of an earlier read isn't about this run.
    filePicker.clearNotice();
    reload.clearNotice();
    if (excerptIsWholeFile && excerptSource) { reload.start(kind, excerptSource.uri, run); return; }
    run(selectedText, excerptSource);
  };
  // Choose file and the reload share one route. A waiting run's answer is never the picker's.
  const handleFileReply = (message: AssistantExcerptFileReplyMessage) => {
    if (!reload.handleReply(message)) { filePicker.handleReply(message); }
  };

  return {
    filePicker: { ...filePicker, handleReply: handleFileReply }, reload, runOnExcerpt, selectedText, excerptSource, reportSourceRef: selectedSource?.reportSourceRef, sourceFound, excerptIsWholeFile, sourceChoices, findingSource, chooseFoundSource, handleFoundSource, dictionaryInjection,
    handleSelectionUpdated, handleSelectionData, requestSelection, requestSelectionVerify,
    handleDictionaryInjectionHandled, setSelectedText, clearExcerptSource,
    persistedState: { selectedText, excerptSource: selectedSource, ...(sourceFound && { sourceFound }) }
  };
};
