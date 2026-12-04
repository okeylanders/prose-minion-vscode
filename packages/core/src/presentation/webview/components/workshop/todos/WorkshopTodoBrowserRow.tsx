/**
 * One row of the To-dos screen (ADR 2026-12-04 D4, D7; the design's "A row"):
 * the to-do's mark, text and badges, who it came from and when, a Details
 * disclosure with the finding it was promoted from, and its buttons.
 *
 * - **Open rows** have Complete, Dismiss and Open at message (Show in thread
 *   for this conversation); **closed rows** have Reopen and Open at message.
 * - **A row just changed** says so, with Undo; focus moves to Undo, and back
 *   to the row's first button after Undo. While it saves, its buttons wait.
 * - **A row whose session can't change** (a lock, a shared session id) keeps
 *   its buttons focusable, `aria-disabled`, with the note as their description.
 * - **Accessible names carry the to-do** ("Complete: …").
 *
 * Drawn with the shared `SavedItemRow` (`readOnly`); classes of its own use the
 * `pm-ws-todo-browser-` prefix, never the rail's `pm-ws-todo-` (design finding 4).
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { SavedItemRow, type SavedItemRowControls } from '@components/fulltab/SavedItemRow';
import type { WorkshopTodoRowState } from '@hooks/domain/workshop/useWorkshopTodoBrowser';
import {
  todoClosedByWords,
  todoPriorityWords,
  todoSessionLabel,
  todoSourceName,
  type WorkshopTodoBrowserItem
} from '@hooks/domain/workshop/todoBrowser/workshopTodoBrowserView';
import { WORKSHOP_TODO_SCREEN_WORDS } from '@shared/constants/workshopTodoBrowserWords';
import { relativeSessionTime } from '@utils/relativeSessionTime';
import type { WorkshopTodoStatus } from '@messages';

export interface WorkshopTodoBrowserRowActions {
  onChange: (item: WorkshopTodoBrowserItem, to: WorkshopTodoStatus) => void;
  onUndo: (item: WorkshopTodoBrowserItem) => void;
  onRetry: (item: WorkshopTodoBrowserItem) => void;
  onPreview: (item: WorkshopTodoBrowserItem) => void;
  onOpenSession: (item: WorkshopTodoBrowserItem) => void;
  onOpenAtMessage: (item: WorkshopTodoBrowserItem) => void;
  onShowInThread: (item: WorkshopTodoBrowserItem) => void;
}

interface WorkshopTodoBrowserRowProps extends WorkshopTodoBrowserRowActions {
  item: WorkshopTodoBrowserItem;
  state?: WorkshopTodoRowState;
  /** Room-changing actions (Open session, Open at message) are off. */
  openDisabled: boolean;
  controls: SavedItemRowControls;
}

const AMBIGUOUS_ROW = 'Another saved session file uses this session’s id, so it can’t be opened or changed from here. Keep one of the files in prose-minion/sessions.';
const STATUS_BADGE: Readonly<Record<WorkshopTodoStatus, string | undefined>> = {
  open: undefined,
  completed: 'Completed',
  dismissed: 'Dismissed'
};

/** Why a row's changes can't act, if they can't. */
function blockedNote(item: WorkshopTodoBrowserItem): string | undefined {
  if (item.ambiguous) {
    return AMBIGUOUS_ROW;
  }
  if (item.source.kind === 'saved' && item.source.lock) {
    return WORKSHOP_TODO_SCREEN_WORDS[item.source.lock === 'busy' ? 'busy' : 'recovery-required'];
  }
  return undefined;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopTodoBrowserRow: React.FC<WorkshopTodoBrowserRowProps> = ({
  item,
  state,
  openDisabled,
  controls,
  onChange,
  onUndo,
  onRetry,
  onPreview,
  onOpenSession,
  onOpenAtMessage,
  onShowInThread
}) => {
  const { todo, source } = item;
  const [expanded, setExpanded] = React.useState(false);
  const detailsId = React.useId();
  const noteId = React.useId();
  const undoRef = React.useRef<HTMLButtonElement>(null);
  const firstRef = React.useRef<HTMLButtonElement>(null);
  const previousPhase = React.useRef(state?.phase);
  React.useEffect(() => {
    const before = previousPhase.current;
    previousPhase.current = state?.phase;
    if (state?.phase === 'landed' && before !== 'landed') {
      undoRef.current?.focus();
    } else if (state === undefined && before === 'saving') {
      firstRef.current?.focus();
    }
  }, [state]);

  const saving = state?.phase === 'saving';
  const blocked = blockedNote(item);
  const sessionLabel = todoSessionLabel(item);
  const closedBy = todoClosedByWords(todo);
  const priority = todoPriorityWords(todo);
  const live = source.kind === 'live';
  const changeProps = (to: WorkshopTodoStatus) => ({
    disabled: saving,
    'aria-disabled': blocked ? true : undefined,
    'aria-describedby': blocked ? noteId : undefined,
    title: blocked,
    onClick: () => {
      if (!blocked) {
        onChange(item, to);
      }
    }
  });
  const openAtLabel = live ? `Show in thread: ${todo.text}` : `Open ${sessionLabel} at the message for: ${todo.text}`;
  const openAt = (
    <button
      className="pm-ws-session-secondary"
      type="button"
      aria-label={openAtLabel}
      disabled={!live && (openDisabled || item.ambiguous === true)}
      title={item.ambiguous ? AMBIGUOUS_ROW : undefined}
      onClick={() => (live ? onShowInThread(item) : onOpenAtMessage(item))}
    >
      {live ? 'Show in thread' : 'Open at message'}
    </button>
  );

  return (
    <SavedItemRow
      title={todo.text}
      disabled={false}
      readOnly
      glyph={
        <span className="pm-ws-todo-browser-glyph" data-status={todo.status} aria-hidden="true">
          {todo.status === 'completed' && <Icon name="check" size={14} />}
          {todo.status === 'dismissed' && <span className="pm-ws-todo-browser-glyph-bar" />}
        </span>
      }
      badges={
        <>
          {priority && <span className="pm-ws-session-badge">{priority}</span>}
          {STATUS_BADGE[todo.status] && <span className="pm-ws-session-badge">{STATUS_BADGE[todo.status]}</span>}
          {todo.stale && <span className="pm-ws-session-badge">Earlier excerpt</span>}
          {source.kind === 'saved' && source.lock === 'busy' && <span className="pm-ws-session-badge pm-ws-todo-browser-lock">Being saved in another window</span>}
          {source.kind === 'saved' && source.lock === 'recovery-required' && <span className="pm-ws-session-badge pm-ws-todo-browser-lock">Recovery required</span>}
          {source.kind === 'saved' && source.openInTab && <span className="pm-ws-session-badge">Open in another tab</span>}
          {item.ambiguous && <span className="pm-ws-session-badge" title={AMBIGUOUS_ROW}>Shared session id</span>}
        </>
      }
      metaTitle={[`From ${todoSourceName(todo)}`, sessionLabel, new Date(todo.createdAt).toLocaleString()].join(' · ')}
      meta={
        <>
          <span className="pm-ws-session-host-name">From {todoSourceName(todo)}</span>
          <span>·</span>
          <span>{relativeSessionTime(todo.createdAt)}</span>
          {closedBy && (<><span>·</span><span>{closedBy}</span></>)}
          <span>·</span>
          <button
            className="pm-ws-todo-browser-details-toggle"
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            aria-label={`Details: ${todo.text}`}
            onClick={() => setExpanded((open) => !open)}
          >
            Details
          </button>
        </>
      }
      extra={
        <>
          {expanded && (
            <div className="pm-ws-todo-browser-details" id={detailsId}>
            <dl>
              <dt>From</dt>
              <dd>{todoSourceName(todo)}’s {todo.source.kind === 'tool_report' ? 'report' : 'reply'}, {relativeSessionTime(todo.createdAt)}</dd>
              <dt>Finding</dt>
              <dd>{todo.source.findingText}</dd>
              <dt>Session</dt>
              <dd>{sessionLabel}</dd>
              {todo.writerEdit && (
                <>
                  <dt>Edited</dt>
                  <dd>You changed its wording. It first read: “{todo.writerEdit.originalText}”</dd>
                </>
              )}
            </dl>
              <div className="pm-ws-todo-browser-details-actions">
                <button className="pm-ws-session-quiet" type="button" onClick={() => onPreview(item)}>Preview the message</button>
                {source.kind === 'saved' && (
                  <button
                    className="pm-ws-session-quiet"
                    type="button"
                    disabled={openDisabled || item.ambiguous === true}
                    onClick={() => onOpenSession(item)}
                  >
                    Open session
                  </button>
                )}
              </div>
            </div>
          )}
          {blocked && <div className="pm-ws-todo-browser-note" id={noteId}>{blocked}</div>}
          {state?.phase === 'saving' && <div className="pm-ws-todo-browser-note" role="status">Saving…</div>}
          {state?.phase === 'landed' && (
            <div className="pm-ws-todo-browser-note">
              {state.message}{' '}
              <button ref={undoRef} className="pm-ws-todo-browser-link" type="button" aria-label={`Undo: ${todo.text}`} onClick={() => onUndo(item)}>
                Undo
              </button>
            </div>
          )}
          {state?.phase === 'refused' && (
            <div className="pm-ws-todo-browser-note pm-ws-todo-browser-refused">
              {state.message}{' '}
              {state.retry && (
                <button className="pm-ws-todo-browser-link" type="button" aria-label={`Try again: ${todo.text}`} onClick={() => onRetry(item)}>
                  Try again
                </button>
              )}
            </div>
          )}
        </>
      }
      renameLabel="Rename to-do"
      primary={
        <div className="pm-ws-todo-browser-actions">
          {todo.status === 'open' ? (
            <>
              <button ref={firstRef} className="pm-ws-session-primary" type="button" aria-label={`Complete: ${todo.text}`} {...changeProps('completed')}>
                Complete
              </button>
              <button className="pm-ws-session-secondary" type="button" aria-label={`Dismiss: ${todo.text}`} {...changeProps('dismissed')}>
                Dismiss
              </button>
            </>
          ) : (
            <button ref={firstRef} className="pm-ws-session-secondary" type="button" aria-label={`Reopen: ${todo.text}`} {...changeProps('open')}>
              Reopen
            </button>
          )}
          {openAt}
        </div>
      }
      controls={controls}
      onOpen={() => onPreview(item)}
    />
  );
};
