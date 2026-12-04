/**
 * The To-dos screen as WorkshopApp mounts it (ADR 2026-12-04 D1, D4, D6): the
 * transport hook's state handed to the presentational
 * `WorkshopTodoBrowserModal`, and each row's action routed to what already
 * does it.
 *
 * - **Preview** opens the turn-preview sheet over the screen: a saved turn by
 *   its own route, this conversation's by the room's preview.
 * - **Open session** closes the screen and goes through the existing Open,
 *   its confirmation included (a session another tab has open reveals it).
 * - **Open at message** asks the tab that has the session open to show the
 *   source turn; when no tab has it, the screen closes and the session opens
 *   here, then lands on the turn through the Earlier Turns jump.
 * - **Show in thread** (this conversation) closes the screen and jumps through
 *   the thread's wrapped jump, loading earlier turns back to an undrawn turn.
 */

import * as React from 'react';
import type { UseWorkshopTodoBrowserReturn } from '@hooks/domain/workshop/useWorkshopTodoBrowser';
import type { WorkshopTodoBrowserItem } from '@hooks/domain/workshop/todoBrowser/workshopTodoBrowserView';
import type { WorkshopBookmarkOpenTarget } from '@hooks/domain/workshop/controllers/useWorkshopBookmarkOpenAt';
import { useWorkshopTurnJump } from '@hooks/domain/workshop/controllers/useWorkshopTurnJump';
import { WorkshopTodoBrowserModal } from './WorkshopTodoBrowserModal';

interface WorkshopTodoBrowserMountProps {
  browser: UseWorkshopTodoBrowserReturn;
  /** The saved-item screen's tab row. */
  tabs?: React.ReactNode;
  openDisabled: boolean;
  openStoredSession: (session: { sessionId: string; title: string }) => void;
  /** Open a saved session here and land on a turn once it is on screen. */
  openAtMessage: (target: WorkshopBookmarkOpenTarget) => void;
  /** Ask the tab that has a saved session open to show a turn; `otherwise` runs when no tab does. */
  revealAt: (target: { sessionId: string; turnId: string; part?: number }, otherwise: () => void) => void;
  openTurnPreviewSheet: (turnId: string, label?: string) => void;
  openSavedTurnPreviewSheet: (sessionId: string, turnId: string, label: string, sessionTitle: string) => void;
  /** Loads the earlier turns back through a turn the thread has not drawn, then shows it. */
  loadEarlierThrough?: (turnId: string, label?: string) => void;
  cancelEarlierJump?: () => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopTodoBrowserMount: React.FC<WorkshopTodoBrowserMountProps> = ({
  browser,
  tabs,
  openDisabled,
  openStoredSession,
  openAtMessage,
  revealAt,
  openTurnPreviewSheet,
  openSavedTurnPreviewSheet,
  loadEarlierThrough,
  cancelEarlierJump
}) => {
  const { closeBrowser } = browser;
  const showUndrawn = React.useCallback((turnId: string) => {
    if (!loadEarlierThrough) {
      openTurnPreviewSheet(turnId);
      return;
    }
    closeBrowser();
    loadEarlierThrough(turnId);
  }, [closeBrowser, loadEarlierThrough, openTurnPreviewSheet]);
  const { jumpAfterClosing } = useWorkshopTurnJump({ closeOverlay: closeBrowser, onOutsideWindow: showUndrawn });

  const onPreview = (item: WorkshopTodoBrowserItem) => {
    if (item.source.kind === 'saved') {
      openSavedTurnPreviewSheet(item.source.sessionId, item.todo.source.turnId, item.todo.text, item.source.sessionTitle);
    } else {
      openTurnPreviewSheet(item.todo.source.turnId, item.todo.text);
    }
  };
  const onOpenSession = (item: WorkshopTodoBrowserItem) => {
    if (item.source.kind !== 'saved') {
      return;
    }
    closeBrowser();
    openStoredSession({ sessionId: item.source.sessionId, title: item.source.sessionTitle });
  };
  const onOpenAtMessage = (item: WorkshopTodoBrowserItem) => {
    const { source } = item;
    if (source.kind !== 'saved') {
      return;
    }
    const openHere = () => {
      closeBrowser();
      openAtMessage({ sessionId: source.sessionId, title: source.sessionTitle, turnId: item.todo.source.turnId, label: item.todo.text });
    };
    if (source.openInTab) {
      revealAt({ sessionId: source.sessionId, turnId: item.todo.source.turnId }, openHere);
    } else {
      openHere();
    }
  };

  return (
    <WorkshopTodoBrowserModal
      browser={browser}
      tabs={tabs}
      openDisabled={openDisabled}
      onChange={browser.change}
      onUndo={browser.undo}
      onRetry={browser.retry}
      onPreview={onPreview}
      onOpenSession={onOpenSession}
      onOpenAtMessage={onOpenAtMessage}
      onShowInThread={(item) => {
        cancelEarlierJump?.();
        jumpAfterClosing(item.todo.source.turnId);
      }}
    />
  );
};
