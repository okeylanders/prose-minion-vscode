/**
 * One row of the Reactions tab (ADR 2026-12-04 D10; #69's design, "A row"):
 * one reacted message, or one part of a split reply.
 *
 * - **Tile:** the first reaction's glyph, with a small count when there are more.
 * - **Title:** the message's opening, two lines at most.
 * - **Badges:** "Part 2 of 3" or "Whole reply"; "Open in another tab"; "Shared session id".
 * - **Meta:** who said it · the session · when the newest reaction was made.
 * - **Pills:** a read-only pill per reaction, named "You reacted: fire".
 * - **Buttons:** Preview, Open session, Open at message; in this conversation,
 *   Preview and Show in thread. A click on the row previews the message.
 *
 * Drawn with the shared `SavedItemRow` (`readOnly`). Every glyph comes from the
 * registry. The message is writer or persona text: shown, never logged.
 */

import * as React from 'react';
import { SavedItemRow, type SavedItemRowControls } from '@components/fulltab/SavedItemRow';
import {
  reactionMessageLabel,
  reactedRowText,
  reactionOpening,
  reactionPartWords,
  reactionPillName,
  reactionSessionLabel,
  type WorkshopReactionBrowserItem
} from '@hooks/domain/workshop/reactionBrowser/workshopReactionBrowserView';
import { workshopReaction } from '@shared/constants/workshopReactions';
import { relativeSessionTime } from '@utils/relativeSessionTime';

export interface WorkshopReactionBrowserRowActions {
  onPreview: (item: WorkshopReactionBrowserItem) => void;
  onOpenSession: (item: WorkshopReactionBrowserItem) => void;
  onOpenAtMessage: (item: WorkshopReactionBrowserItem) => void;
  onShowInThread: (item: WorkshopReactionBrowserItem) => void;
}

interface WorkshopReactionBrowserRowProps extends WorkshopReactionBrowserRowActions {
  item: WorkshopReactionBrowserItem;
  /** Room-changing actions (Open session, Open at message) are off. */
  openDisabled: boolean;
  controls: SavedItemRowControls;
}

const AMBIGUOUS_ROW = 'Another saved session file uses this session’s id, so it can’t be opened from here. Keep one of the files in prose-minion/sessions.';

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopReactionBrowserRow: React.FC<WorkshopReactionBrowserRowProps> = ({
  item,
  openDisabled,
  controls,
  onPreview,
  onOpenSession,
  onOpenAtMessage,
  onShowInThread
}) => {
  const { row, source } = item;
  const opening = reactionOpening(reactedRowText(row));
  const first = workshopReaction(row.reactions[0].reaction);
  const partWords = reactionPartWords(row);
  const sessionLabel = reactionSessionLabel(item);
  const messageLabel = reactionMessageLabel(row);
  const live = source.kind === 'live';
  const cannotOpen = openDisabled || item.ambiguous === true;

  return (
    <SavedItemRow
      title={opening}
      disabled={false}
      readOnly
      glyph={
        <span className="pm-ws-reactscreen-mark" role="img" aria-label={first.label}>
          {first.glyph}
          {row.reactions.length > 1 && <small aria-hidden="true">{row.reactions.length}</small>}
        </span>
      }
      badges={
        <>
          {partWords && <span className="pm-ws-session-badge">{partWords}</span>}
          {source.kind === 'saved' && source.openInTab && <span className="pm-ws-session-badge">Open in another tab</span>}
          {item.ambiguous && <span className="pm-ws-session-badge" title={AMBIGUOUS_ROW}>Shared session id</span>}
        </>
      }
      metaTitle={[row.speaker, sessionLabel, new Date(row.newestAt).toLocaleString()].join(' · ')}
      meta={
        <>
          <span className="pm-ws-session-host-name">{row.speaker}</span>
          <span>·</span>
          <span>{sessionLabel}</span>
          <span>·</span>
          <span>{relativeSessionTime(row.newestAt)}</span>
        </>
      }
      extra={
        <div className="pm-ws-reactscreen-who">
          {row.reactions.map((reaction) => (
            <span
              key={`${reaction.reaction}:${reaction.label}:${reaction.createdAt}`}
              className={reaction.author.kind === 'writer' ? 'pm-ws-reactscreen-who-writer' : undefined}
              role="img"
              aria-label={reactionPillName(reaction)}
            >
              <i aria-hidden="true">{workshopReaction(reaction.reaction).glyph}</i>
              <span aria-hidden="true">{reaction.label}</span>
            </span>
          ))}
        </div>
      }
      renameLabel="Rename"
      primary={
        <div className="pm-ws-reactscreen-actions">
          <button className="pm-ws-session-secondary" type="button" aria-label={`Preview ${messageLabel}: ${opening}`} onClick={() => onPreview(item)}>
            Preview
          </button>
          {live ? (
            <button className="pm-ws-session-secondary" type="button" aria-label={`Show in thread: ${messageLabel}: ${opening}`} onClick={() => onShowInThread(item)}>
              Show in thread
            </button>
          ) : (
            <>
              <button
                className="pm-ws-session-secondary"
                type="button"
                aria-label={`Open session ${sessionLabel}`}
                disabled={cannotOpen}
                title={item.ambiguous ? AMBIGUOUS_ROW : undefined}
                onClick={() => onOpenSession(item)}
              >
                Open session
              </button>
              <button
                className="pm-ws-session-secondary"
                type="button"
                aria-label={`Open ${sessionLabel} at ${messageLabel}: ${opening}`}
                disabled={cannotOpen}
                title={item.ambiguous ? AMBIGUOUS_ROW : undefined}
                onClick={() => onOpenAtMessage(item)}
              >
                Open at message
              </button>
            </>
          )}
        </div>
      }
      controls={controls}
      onOpen={() => onPreview(item)}
    />
  );
};
