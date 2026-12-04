/**
 * The session draft's props for each surface that asks (ADR 2026-12-04 D7):
 * the Save sheet and the Export sheet for the open room, and the browser's
 * summary editor for a saved session. Each reads only its own owner's
 * answer. Kept out of `WorkshopApp` so the app composes one value.
 */

import * as React from 'react';
import type { WorkshopSessionDraftTrigger } from '@messages';
import type {
  UseWorkshopSessionDraftReturn,
  WorkshopSessionDraftAnswer,
  WorkshopSessionDraftOwner
} from '@hooks/domain/workshop/useWorkshopSessionDraft';
import type { WorkshopSessionRowDraft } from '@components/workshop/sessionSummary/WorkshopSessionSummaryEditor';

export interface WorkshopSessionSheetDraftProps {
  askDraftOnOpen: boolean;
  draftAnswer?: WorkshopSessionDraftAnswer;
  onAskDraft: (trigger: WorkshopSessionDraftTrigger) => string;
  onStopDraft: () => void;
}

export interface WorkshopSessionDraftProps {
  save: WorkshopSessionSheetDraftProps;
  export: WorkshopSessionSheetDraftProps;
  browser: WorkshopSessionRowDraft;
}

export function useWorkshopSessionDraftProps(
  draft: UseWorkshopSessionDraftReturn,
  room: { readonly roomRevision?: number; readonly askOnOpen: { readonly save: boolean; readonly export: boolean } }
): WorkshopSessionDraftProps {
  const { answer, ask, stop } = draft;
  const revision = React.useRef(room.roomRevision);
  revision.current = room.roomRevision;
  const sheet = React.useCallback((owner: WorkshopSessionDraftOwner, askDraftOnOpen: boolean): WorkshopSessionSheetDraftProps => ({
    askDraftOnOpen,
    ...(answer?.owner === owner ? { draftAnswer: answer } : {}),
    onAskDraft: (trigger) => ask(owner, trigger, { roomRevision: revision.current }),
    onStopDraft: () => stop(owner)
  }), [answer, ask, stop]);
  const rowAnswer = answer?.owner.startsWith('row:') ? answer : undefined;
  const browser = React.useMemo<WorkshopSessionRowDraft>(() => ({
    ...(rowAnswer ? { answer: rowAnswer } : {}),
    ask: (sessionId) => ask(`row:${sessionId}`, 'press', { sessionId }),
    stop: (sessionId) => stop(`row:${sessionId}`)
  }), [ask, rowAnswer, stop]);
  const save = React.useMemo(() => sheet('save', room.askOnOpen.save), [room.askOnOpen.save, sheet]);
  const exportSheet = React.useMemo(() => sheet('export', room.askOnOpen.export), [room.askOnOpen.export, sheet]);
  return { save, export: exportSheet, browser };
}
