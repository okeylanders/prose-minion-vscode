/**
 * The To-dos tab's rows of a saved session (ADR 2026-12-04 D3): the writer's
 * to-dos whole (text, finding, original wording, who closed one), each with
 * `stale` against the excerpt version the session ended on, the rail's rule.
 * Recall's documents strip the finding, which is why the screen reads the
 * session itself. Pure.
 */

import type { WorkshopTodoItem } from '@messages';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopSavedScreenRows } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';

export function workshopTodoScreenItems(session: WorkshopPersistedSessionV2): WorkshopTodoItem[] {
  const excerptVersion = session.workshop.revisions.excerpt;
  return session.workshop.todos.map((todo) => ({ ...todo, stale: todo.source.excerptVersion !== excerptVersion }));
}

export const WORKSHOP_TODO_SCREEN_ROWS: WorkshopSavedScreenRows<WorkshopTodoItem> = Object.freeze({
  screen: 'todo',
  rowsOf: workshopTodoScreenItems
});
