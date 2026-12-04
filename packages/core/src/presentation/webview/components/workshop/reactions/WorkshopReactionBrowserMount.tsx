/**
 * The Reactions tab as WorkshopApp mounts it (ADR 2026-12-04 D10): the
 * transport hook's state handed to the presentational
 * `WorkshopReactionBrowserModal`, and each row's action routed to what
 * already does it.
 *
 * - **Preview** opens the turn-preview sheet over the screen from the message
 *   the row already holds, saved or this conversation's, with who reacted and
 *   which part under the heading.
 * - **Open session** closes the screen and goes through the existing Open,
 *   its confirmation included.
 * - **Open at message** asks the tab that has the session open to show the
 *   message, or the part reacted to; when no tab has it, the screen closes
 *   and the session opens here, then lands on the message (or part) through
 *   the Open-at controller.
 * - **Show in thread** (this conversation) closes the screen and jumps through
 *   the thread's wrapped jump to the part, loading earlier turns back to an
 *   undrawn turn first (which lands on the turn: the stated limit).
 */

import * as React from 'react';
import type { WorkshopTurnPreview } from '@messages';
import type { UseWorkshopReactionBrowserReturn } from '@hooks/domain/workshop/useWorkshopReactionBrowser';
import {
  reactionMessageLabel,
  reactedRowText,
  reactionOpening,
  reactionPartWords,
  type WorkshopReactionBrowserItem
} from '@hooks/domain/workshop/reactionBrowser/workshopReactionBrowserView';
import type { WorkshopBookmarkOpenTarget } from '@hooks/domain/workshop/controllers/useWorkshopBookmarkOpenAt';
import type { WorkshopTurnPreviewReacted } from '@hooks/domain/workshop/controllers/useWorkshopContextSheet';
import type { WorkshopSavedScreenRevealTarget } from '@hooks/domain/workshop/useWorkshopSavedScreenReveal';
import { useWorkshopTurnJump } from '@hooks/domain/workshop/controllers/useWorkshopTurnJump';
import { workshopReaction } from '@shared/constants/workshopReactions';
import { WorkshopReactionBrowserModal } from './WorkshopReactionBrowserModal';

interface WorkshopReactionBrowserMountProps {
  browser: UseWorkshopReactionBrowserReturn;
  openDisabled: boolean;
  tabs?: React.ReactNode;
  openStoredSession: (session: { sessionId: string; title: string }) => void;
  /** Open a saved session here and land on a turn (or part) once it is on screen. */
  openAtMessage: (target: WorkshopBookmarkOpenTarget) => void;
  revealAt: (target: WorkshopSavedScreenRevealTarget, otherwise: () => void) => void;
  openGivenTurnPreviewSheet: (turnId: string, turn: WorkshopTurnPreview, label: string, reacted?: WorkshopTurnPreviewReacted) => void;
  /** Loads the earlier turns back through a turn the thread has not drawn, then shows it. */
  loadEarlierThrough?: (turnId: string, label?: string) => void;
  cancelEarlierJump?: () => void;
}

/** What the preview says under its heading. */
export function reactedPreviewContext(item: WorkshopReactionBrowserItem): WorkshopTurnPreviewReacted {
  const { row } = item;
  const partWords = reactionPartWords(row);
  return {
    ...(item.source.kind === 'saved' ? { sessionTitle: item.source.sessionTitle } : {}),
    reactedBy: row.reactions.map((reaction) => `${workshopReaction(reaction.reaction).glyph} ${reaction.label}`).join(' · '),
    ...(partWords ? { partNote: row.wholeReply ? 'Reacted to the whole reply.' : `${partWords} is the part reacted to.` } : {})
  };
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopReactionBrowserMount: React.FC<WorkshopReactionBrowserMountProps> = ({
  browser,
  openDisabled,
  tabs,
  openStoredSession,
  openAtMessage,
  revealAt,
  openGivenTurnPreviewSheet,
  loadEarlierThrough,
  cancelEarlierJump
}) => {
  const { closeBrowser, liveMessages } = browser;
  const previewLive = React.useCallback((turnId: string) => {
    const row = liveMessages.find((candidate) => candidate.turnId === turnId);
    if (row) {
      openGivenTurnPreviewSheet(row.turnId, row.message, reactionMessageLabel(row), reactedPreviewContext({ key: '', source: { kind: 'live' }, row }));
    }
  }, [liveMessages, openGivenTurnPreviewSheet]);
  const showUndrawn = React.useCallback((turnId: string) => {
    if (!loadEarlierThrough) {
      previewLive(turnId);
      return;
    }
    closeBrowser();
    loadEarlierThrough(turnId);
  }, [closeBrowser, loadEarlierThrough, previewLive]);
  const { jumpAfterClosing } = useWorkshopTurnJump({ closeOverlay: closeBrowser, onOutsideWindow: showUndrawn });

  const onPreview = (item: WorkshopReactionBrowserItem) => {
    openGivenTurnPreviewSheet(item.row.turnId, item.row.message, reactionMessageLabel(item.row), reactedPreviewContext(item));
  };
  const onOpenSession = (item: WorkshopReactionBrowserItem) => {
    if (item.source.kind !== 'saved') {
      return;
    }
    closeBrowser();
    openStoredSession({ sessionId: item.source.sessionId, title: item.source.sessionTitle });
  };
  const onOpenAtMessage = (item: WorkshopReactionBrowserItem) => {
    const { source, row } = item;
    if (source.kind !== 'saved') {
      return;
    }
    const part = row.part !== undefined ? { part: row.part } : {};
    const openHere = () => {
      closeBrowser();
      openAtMessage({ sessionId: source.sessionId, title: source.sessionTitle, turnId: row.turnId, label: reactionOpening(reactedRowText(row)), ...part });
    };
    if (source.openInTab) {
      revealAt({ sessionId: source.sessionId, turnId: row.turnId, ...part }, openHere);
    } else {
      openHere();
    }
  };

  return (
    <WorkshopReactionBrowserModal
      browser={browser}
      openDisabled={openDisabled}
      tabs={tabs}
      onPreview={onPreview}
      onOpenSession={onOpenSession}
      onOpenAtMessage={onOpenAtMessage}
      onShowInThread={(item) => {
        cancelEarlierJump?.();
        jumpAfterClosing(item.row.turnId, item.row.part);
      }}
    />
  );
};
