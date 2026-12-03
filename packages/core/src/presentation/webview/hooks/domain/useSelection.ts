/**
 * useSelection - editor selections, pasted excerpts and dictionary injection.
 */

import * as React from 'react';
import { useVSCodeApi } from '../useVSCodeApi';
import { usePersistedState } from '../usePersistence';
import { MessageType, SelectionTarget, TabId } from '@shared/types';
import type { AssistantExcerptSource, SelectionDataMessage, SelectionUpdatedMessage } from '@messages';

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
}

export interface SelectionState extends SelectionPersistence {
  dictionaryInjection: DictionaryInjection | null;
}

export interface SelectionActions {
  handleSelectionUpdated: (message: SelectionUpdatedMessage, onTabChange: (tab: TabId) => void) => void;
  handleSelectionData: (message: SelectionDataMessage, onTabChange: (tab: TabId) => void, onContextSet?: (context: string) => void) => void;
  requestSelection: (target: SelectionTarget) => void;
  requestSelectionVerify: (completeExcerpt: string) => void;
  handleDictionaryInjectionHandled: () => void;
  setSelectedText: (text: string) => void;
  clearExcerptSource: () => void;
}

export type UseSelectionReturn = SelectionState & SelectionActions & { persistedState: SelectionPersistence };

function sourceFromSelection({
  sourceUri: uri, relativePath: displayPath, startLine, endLine
}: Pick<SelectionDataMessage['payload'], 'sourceUri' | 'relativePath' | 'startLine' | 'endLine'>): AssistantExcerptSource | undefined {
  if (!uri || !displayPath) { return undefined; }
  return { uri, displayPath, startLine, endLine };
}

export const useSelection = (): UseSelectionReturn => {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<Partial<SelectionPersistence> & {
    selectedSourceUri?: string;
    selectedRelativePath?: string;
  }>();
  const [selectedText, setText] = React.useState(persisted?.selectedText ?? '');
  const [excerptSource, setExcerptSource] = React.useState(() => persisted?.excerptSource ?? sourceFromSelection({
    sourceUri: persisted?.selectedSourceUri, relativePath: persisted?.selectedRelativePath
  }));
  const [dictionaryInjection, setDictionaryInjection] = React.useState<DictionaryInjection | null>(null);
  const nextRequest = React.useRef(0);
  const pending = React.useRef<{ requestId: string; completeExcerpt?: string }>();

  const clearExcerptSource = React.useCallback(() => {
    pending.current = undefined;
    setExcerptSource(undefined);
  }, []);

  const setSelectedText = React.useCallback((text: string) => {
    setText(text);
    if (pending.current?.completeExcerpt !== undefined && pending.current.completeExcerpt !== text) {
      pending.current = undefined;
    }
    if (!text.trim()) { clearExcerptSource(); }
  }, [clearExcerptSource]);

  const handleSelectionUpdated = React.useCallback(
    ({ payload }: SelectionUpdatedMessage, onTabChange: (tab: TabId) => void) => {
      const { text, sourceUri, relativePath, target = 'assistant', autoRun } = payload;
      if (target === 'assistant' || target === 'both') {
        onTabChange(TabId.ANALYSIS);
        pending.current = undefined;
        setText(text);
        setExcerptSource(text.trim() ? sourceFromSelection(payload) : undefined);
      }
      if (target === 'dictionary' || target === 'both') {
        onTabChange(TabId.UTILITIES);
        setDictionaryInjection({ word: text, sourceUri, relativePath, autoRun, timestamp: Date.now() });
      }
    }, []);

  const handleSelectionData = React.useCallback(
    ({ payload }: SelectionDataMessage, onTabChange: (tab: TabId) => void, onContextSet?: (context: string) => void) => {
      const { content, target, sourceUri, relativePath, requestId } = payload;
      switch (target) {
        case 'assistant_excerpt':
          if (requestId && requestId !== pending.current?.requestId) { return; }
          pending.current = undefined;
          onTabChange(TabId.ANALYSIS);
          setText(content);
          setExcerptSource(content.trim() ? sourceFromSelection(payload) : undefined);
          break;
        case 'assistant_excerpt_verify':
          if (!pending.current || requestId !== pending.current.requestId) { return; }
          setExcerptSource(content.replace(/\r\n?/g, '\n') === pending.current.completeExcerpt ? sourceFromSelection(payload) : undefined);
          pending.current = undefined;
          break;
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
    }, []);

  const requestSelection = React.useCallback(
    (target: SelectionTarget, completeExcerpt?: string) => {
      let requestId: string | undefined;
      if (target === 'assistant_excerpt' || target === 'assistant_excerpt_verify') {
        requestId = `assistant-excerpt-${++nextRequest.current}`;
        pending.current = { requestId, completeExcerpt };
      }
      vscode.postMessage({
        type: MessageType.REQUEST_SELECTION,
        source: 'webview.selection',
        payload: { target, ...(requestId ? { requestId } : {}) },
        timestamp: Date.now()
      });
    }, [vscode]);

  const requestSelectionVerify = React.useCallback((completeExcerpt: string) => {
    setExcerptSource(undefined);
    requestSelection('assistant_excerpt_verify', completeExcerpt);
  }, [requestSelection]);

  const handleDictionaryInjectionHandled = React.useCallback(() => setDictionaryInjection(null), []);

  return {
    selectedText, excerptSource, dictionaryInjection,
    handleSelectionUpdated, handleSelectionData, requestSelection, requestSelectionVerify,
    handleDictionaryInjectionHandled, setSelectedText, clearExcerptSource,
    persistedState: { selectedText, excerptSource }
  };
};
