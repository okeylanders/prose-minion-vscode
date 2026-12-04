import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { WorkshopTodoAction, WorkshopTodoItem } from '@messages';
import { workshopTodoClosedByLine } from '@shared/constants/workshopTodoStatusWords';

interface WorkshopTodoListProps {
  todos: readonly WorkshopTodoItem[];
  onAction: (action: WorkshopTodoAction) => void;
  onShowSource: (sourceTurnId: string) => void;
}

export const WorkshopTodoList: React.FC<WorkshopTodoListProps> = ({
  todos,
  onAction,
  onShowSource
}) => {
  const [editingId, setEditingId] = React.useState<string>();
  const [draft, setDraft] = React.useState('');

  // A draft belongs to its to-do: once that to-do leaves the list, drop the
  // draft rather than let it reappear on a later list (PR #184 F-01).
  const clearDraftWhenTaskGone = React.useCallback(() => {
    if (editingId !== undefined && !todos.some((todo) => todo.id === editingId)) {
      setEditingId(undefined);
      setDraft('');
    }
  }, [editingId, todos]);
  React.useEffect(clearDraftWhenTaskGone, [clearDraftWhenTaskGone]);
  const openCount = todos.filter((todo) => todo.status === 'open' && !todo.stale).length;
  const completedCount = todos.filter((todo) => todo.status === 'completed').length;

  const beginEdit = (todo: WorkshopTodoItem) => {
    setEditingId(todo.id);
    setDraft(todo.text);
  };

  const saveEdit = (todoId: string) => {
    const text = draft.trim();
    if (text) {
      onAction({ action: 'edit', todoId, text });
    }
    setEditingId(undefined);
    setDraft('');
  };

  return (
    <section className="pm-ws-block pm-ws-todos" aria-labelledby="pm-ws-todos-title">
      <div className="pm-ws-todos-head">
        <div className="pm-ws-eyebrow" id="pm-ws-todos-title">To-do List</div>
        <span>{openCount} open · {completedCount} done</span>
      </div>
      {todos.length === 0 ? (
        <p className="pm-ws-todos-empty">
          Add a concrete next step from a report or host response. Nothing is added automatically.
        </p>
      ) : (
        <ol className="pm-ws-todo-items">
          {todos.map((todo, index) => (
            <li
              className={`pm-ws-todo pm-ws-todo-${todo.status}${todo.stale ? ' pm-ws-todo-stale' : ''}`}
              key={todo.id}
            >
              <div className="pm-ws-todo-main">
                <button
                  className="pm-ws-todo-toggle"
                  type="button"
                  title={todo.status === 'open' ? 'Mark complete' : 'Reopen to-do'}
                  aria-label={todo.status === 'open' ? 'Mark to-do complete' : 'Reopen to-do'}
                  onClick={() => onAction({
                    action: todo.status === 'open' ? 'complete' : 'reopen',
                    todoId: todo.id
                  })}
                >
                  {todo.status === 'completed' && <Icon name="check" size={12} />}
                </button>
                <div className="pm-ws-todo-copy">
                  {editingId === todo.id ? (
                    <form onSubmit={(event) => { event.preventDefault(); saveEdit(todo.id); }}>
                      <input
                        value={draft}
                        maxLength={500}
                        autoFocus
                        aria-label="Edit to-do text"
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') setEditingId(undefined);
                        }}
                      />
                    </form>
                  ) : (
                    <span className="pm-ws-todo-text">
                      {todo.priority && (
                        <span className={`pm-ws-priority pm-ws-priority-${todo.priority}`}>
                          {todo.priority}
                        </span>
                      )}
                      {todo.text}
                    </span>
                  )}
                  {todo.closedBy && todo.status !== 'open' && (
                    <span className="pm-ws-todo-closed-by">
                      {workshopTodoClosedByLine(todo.status, todo.closedBy.personaLabel, todo.closedBy.sessionTitle)}
                    </span>
                  )}
                  <button
                    className="pm-ws-todo-source"
                    type="button"
                    onClick={() => onShowSource(todo.source.turnId)}
                    title={`Show source turn ${todo.source.turnId}`}
                  >
                    {todo.source.participantLabel} · excerpt v{todo.source.excerptVersion}
                    {todo.source.kind === 'host_turn' && todo.source.upstreamReportTurnId
                      ? ' · report-derived'
                      : ''}
                    {todo.stale ? ' · stale' : ''}
                    {todo.writerEdit ? ' · edited' : ''}
                  </button>
                </div>
              </div>
              <div className="pm-ws-todo-actions">
                {editingId === todo.id ? (
                  <button
                    type="button"
                    onClick={() => saveEdit(todo.id)}
                    title="Save to-do"
                    aria-label="Save to-do"
                  >
                    <Icon name="check" size={12} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => beginEdit(todo)}
                    title="Edit to-do"
                    aria-label="Edit to-do"
                  >
                    <Icon name="pen" size={12} />
                  </button>
                )}
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onAction({ action: 'reorder', todoId: todo.id, direction: 'up' })}
                  title="Move to-do up"
                  aria-label="Move to-do up"
                >
                  <Icon name="chevDown" className="pm-ws-icon-up" size={12} />
                </button>
                <button
                  type="button"
                  disabled={index === todos.length - 1}
                  onClick={() => onAction({ action: 'reorder', todoId: todo.id, direction: 'down' })}
                  title="Move to-do down"
                  aria-label="Move to-do down"
                >
                  <Icon name="chevDown" size={12} />
                </button>
                {todo.status !== 'dismissed' && (
                  <button
                    type="button"
                    onClick={() => onAction({ action: 'dismiss', todoId: todo.id })}
                    title="Dismiss to-do"
                    aria-label="Dismiss to-do"
                  >
                    <Icon name="x" size={12} />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
