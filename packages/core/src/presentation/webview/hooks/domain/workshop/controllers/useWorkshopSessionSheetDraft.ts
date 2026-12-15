/**
 * A sheet's helper draft (ADR 2026-12-04 D7; design states 1–8): the Save
 * and Export sheets' name line and the topics field, and a browser row's
 * summary editor. It holds the pure state of `workshopSessionDraftSheet`
 * and applies the answer to its own request only.
 *
 * - **On opening** it asks once when `askOnOpen` (an unnamed room with an
 *   exchange, helper drafts not off); that answer may land the name and the
 *   topics.
 * - **A press** (Draft again, Suggest a draft, Try again) asks for the
 *   topics alone; its name is never applied.
 * - **Closing stops the draft** (design Q4), so nothing lands after.
 *
 * A controller: it posts nothing. Asking and stopping are injected.
 */

import * as React from 'react';
import type { WorkshopSessionDraftStatus, WorkshopSessionDraftTrigger, WorkshopSessionTopics } from '@messages';
import type { WorkshopSessionDraftAnswer } from '@hooks/domain/workshop/useWorkshopSessionDraft';
import {
  workshopNameDraftLanded,
  workshopNameDraftOpened,
  workshopNameDraftSettled,
  workshopNameDraftTouched,
  workshopNameDraftTyped,
  workshopNameDraftUndone,
  workshopNameDraftUsed,
  workshopTopicsDraftAsked,
  workshopTopicsDraftLanded,
  workshopTopicsDraftSettled,
  workshopTopicsOfferKept,
  workshopTopicsOfferUsed,
  workshopTopicsOpened,
  workshopTopicsTyped,
  type WorkshopNameDraftState,
  type WorkshopTopicsFieldState
} from '@utils/workshop/workshopSessionDraftSheet';

export interface UseWorkshopSessionSheetDraftOptions {
  readonly open: boolean;
  /** The default name; Undo puts it back. */
  readonly fallbackName: string;
  /** The topics the host holds for this room or session. */
  readonly heldTopics?: WorkshopSessionTopics;
  readonly draftStatus?: WorkshopSessionDraftStatus;
  /** Ask once on opening (an unnamed room with an exchange, drafts not off). */
  readonly askOnOpen: boolean;
  /** The last answer the transport took; read only when it answers this sheet's request. */
  readonly answer?: WorkshopSessionDraftAnswer;
  /** Asks the host for a draft; returns the request id. */
  readonly ask: (trigger: WorkshopSessionDraftTrigger) => string;
  /** Stops this sheet's draft still out. */
  readonly stop: () => void;
}

export interface WorkshopSessionSheetDraftState {
  readonly name: WorkshopNameDraftState;
  readonly topics: WorkshopTopicsFieldState;
}

export interface WorkshopSessionSheetDraftActions {
  typeName: (value: string) => void;
  touchName: () => void;
  undoName: () => void;
  useName: () => void;
  typeTopics: (text: string) => void;
  /** Draft again, Suggest a draft, Try again: a press, so the setting doesn't cover it (design Q6). */
  draftTopics: () => void;
  useOffer: () => void;
  keepOffer: () => void;
  /** Save pressed or the sheet closed: stop the draft, keep what is on screen. */
  stopDraft: () => void;
}

export type UseWorkshopSessionSheetDraftReturn = WorkshopSessionSheetDraftState &
  WorkshopSessionSheetDraftActions & { persistedState: Record<string, never> };

export function useWorkshopSessionSheetDraft({
  open,
  fallbackName,
  heldTopics,
  draftStatus,
  askOnOpen,
  answer,
  ask,
  stop
}: UseWorkshopSessionSheetDraftOptions): UseWorkshopSessionSheetDraftReturn {
  const [name, setName] = React.useState(() => workshopNameDraftOpened(fallbackName, false));
  const [topics, setTopics] = React.useState(() => workshopTopicsOpened(heldTopics));
  const requestRef = React.useRef<{ readonly id: string; readonly opening: boolean }>();
  const latest = React.useRef({ fallbackName, heldTopics, draftStatus, askOnOpen, ask, stop });
  latest.current = { fallbackName, heldTopics, draftStatus, askOnOpen, ask, stop };

  const openOnce = React.useCallback(() => {
    const { fallbackName: fallback, heldTopics: held, askOnOpen: asking, ask: askHost } = latest.current;
    setName(workshopNameDraftOpened(fallback, asking));
    setTopics(workshopTopicsOpened(held, asking, latest.current.draftStatus));
    requestRef.current = asking ? { id: askHost('open'), opening: true } : undefined;
  }, []);

  const stopDraft = React.useCallback(() => {
    if (requestRef.current) {
      requestRef.current = undefined;
      latest.current.stop();
      setName(workshopNameDraftSettled);
      setTopics((state) => workshopTopicsDraftSettled(state, 'stopped'));
    }
  }, []);

  // Opening starts the sheet afresh (and asks once); closing stops what is still out.
  React.useEffect(() => {
    if (open) {
      openOnce();
      return undefined;
    }
    return undefined;
  }, [open, openOnce]);
  React.useEffect(() => (open ? stopDraft : undefined), [open, stopDraft]);

  const applyAnswer = React.useCallback((taken: WorkshopSessionDraftAnswer) => {
    const request = requestRef.current;
    if (!request || taken.requestId !== request.id) {
      return;
    }
    requestRef.current = undefined;
    if (taken.outcome === 'drafted') {
      setName((state) => (request.opening && taken.name ? workshopNameDraftLanded(state, taken.name) : workshopNameDraftSettled(state)));
      setTopics((state) => (taken.topics
        ? workshopTopicsDraftLanded(state, taken.topics)
        : workshopTopicsDraftSettled(state, 'failed')));
      return;
    }
    setName(workshopNameDraftSettled);
    const { outcome, reason } = taken;
    setTopics((state) => workshopTopicsDraftSettled(state, outcome, reason));
  }, []);
  React.useEffect(() => {
    if (answer) {
      applyAnswer(answer);
    }
  }, [answer, applyAnswer]);

  const draftTopics = React.useCallback(() => {
    // A press replaces an opening still out: its name will not come.
    setName(workshopNameDraftSettled);
    setTopics(workshopTopicsDraftAsked);
    requestRef.current = { id: latest.current.ask('press'), opening: false };
  }, []);

  return {
    name,
    topics,
    typeName: React.useCallback((value: string) => setName((state) => workshopNameDraftTyped(state, value)), []),
    touchName: React.useCallback(() => setName(workshopNameDraftTouched), []),
    undoName: React.useCallback(() => setName(workshopNameDraftUndone), []),
    useName: React.useCallback(() => setName(workshopNameDraftUsed), []),
    typeTopics: React.useCallback((text: string) => setTopics((state) => workshopTopicsTyped(state, text)), []),
    draftTopics,
    useOffer: React.useCallback(() => setTopics(workshopTopicsOfferUsed), []),
    keepOffer: React.useCallback(() => setTopics(workshopTopicsOfferKept), []),
    stopDraft,
    persistedState: {}
  };
}
