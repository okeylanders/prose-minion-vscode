/**
 * Changes performed (ADR 2026-12-04 D3; design Q1): what a session changed,
 * counted by the host from its own records, never worded by a model.
 *
 * - **File edits** in `applied` or `partial`, with up to three distinct
 *   workspace-relative paths and a count of the rest.
 * - **To-dos** in the session's list: added since the room started (a
 *   carried to-do was added earlier); completed and dismissed by status.
 * - **Project memory** saved and updated through this room (its receipts).
 * - **Searches run:** passage and category searches whose results reached
 *   the room.
 *
 * Pure, over the room's turns and to-dos, so the host's save, the search
 * index and the sheet all read one rule. Words are `workshopSessionChangesLines`.
 */

import type { WorkshopSessionChanges, WorkshopTodoStatus, WorkshopTurn } from '@messages';

/** File names a change list keeps; the rest are counted (design: "and 2 more"). */
export const WORKSHOP_SESSION_CHANGES_FILE_NAMES = 3;

export interface WorkshopSessionChangeRecords {
  readonly turns: readonly WorkshopTurn[];
  readonly todos: readonly { readonly status: WorkshopTodoStatus; readonly createdAt: number }[];
  /** The room's start, epoch ms: a to-do created before it was carried in, not added here. */
  readonly startedAt: number;
}

export function workshopSessionChanges(records: WorkshopSessionChangeRecords): WorkshopSessionChanges {
  const files: string[] = [];
  let fileEdits = 0;
  let saved = 0;
  let updated = 0;
  let passage = 0;
  let category = 0;
  for (const turn of records.turns) {
    for (const proposal of turn.fileEditProposals ?? []) {
      if (proposal.state !== 'applied' && proposal.state !== 'partial') {
        continue;
      }
      fileEdits += 1;
      const path = proposal.target?.relativePath;
      if (path && !files.includes(path)) {
        files.push(path);
      }
    }
    if (turn.projectMemoryReceipt?.action === 'saved') { saved += 1; }
    if (turn.projectMemoryReceipt?.action === 'updated') { updated += 1; }
    if (turn.passageSearchResults) { passage += 1; }
    if (turn.categorySearchResults) { category += 1; }
  }
  return {
    fileEdits: {
      count: fileEdits,
      files: files.slice(0, WORKSHOP_SESSION_CHANGES_FILE_NAMES),
      moreFiles: Math.max(0, files.length - WORKSHOP_SESSION_CHANGES_FILE_NAMES)
    },
    todos: {
      added: records.todos.filter((todo) => todo.createdAt >= records.startedAt).length,
      completed: records.todos.filter((todo) => todo.status === 'completed').length,
      dismissed: records.todos.filter((todo) => todo.status === 'dismissed').length
    },
    memory: { saved, updated },
    searches: { passage, category }
  };
}

const counted = (count: number, singular: string, plural = `${singular}s`): string =>
  `${count.toLocaleString('en-US')} ${count === 1 ? singular : plural}`;

const listed = (parts: string[]): string => parts.join(', ');

function fileNames(files: readonly string[], more: number): string {
  const names = [...files];
  if (more > 0) {
    return `${names.join(', ')} and ${more} more`;
  }
  if (names.length <= 1) {
    return names.join('');
  }
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** One kind's line, and whether a line names files (the sheet draws them as code). */
export interface WorkshopSessionChangeLine {
  readonly kind: 'fileEdits' | 'todos' | 'memory' | 'searches';
  readonly text: string;
  /** The file names the line ends with, for the sheet to mark; the row leaves them out. */
  readonly files?: readonly string[];
  readonly moreFiles?: number;
}

/**
 * The sheet's lines (design table), in order, a kind left out when its count
 * is zero; none at all is the empty list, which the sheet says as
 * "No changes yet." With `names: false` (the row, design Q13), file edits
 * name no file.
 */
export function workshopSessionChangesLines(
  changes: WorkshopSessionChanges,
  options: { readonly names: boolean } = { names: true }
): WorkshopSessionChangeLine[] {
  const lines: WorkshopSessionChangeLine[] = [];
  const { fileEdits, todos, memory, searches } = changes;
  if (fileEdits.count > 0) {
    const named = options.names && fileEdits.files.length > 0;
    lines.push({
      kind: 'fileEdits',
      text: `${counted(fileEdits.count, 'file edit')} applied${named ? ` to ${fileNames(fileEdits.files, fileEdits.moreFiles)}` : ''}`,
      ...(named ? { files: fileEdits.files, moreFiles: fileEdits.moreFiles } : {})
    });
  }
  const todoParts = [
    ...(todos.added > 0 ? [`${todos.added.toLocaleString('en-US')} added`] : []),
    ...(todos.completed > 0 ? [`${todos.completed.toLocaleString('en-US')} completed`] : []),
    ...(todos.dismissed > 0 ? [`${todos.dismissed.toLocaleString('en-US')} dismissed`] : [])
  ];
  if (todoParts.length > 0) {
    lines.push({ kind: 'todos', text: options.names ? `To-dos: ${listed(todoParts)}` : todoRowText(todos) });
  }
  const memoryParts = [
    ...(memory.saved > 0 ? [`${counted(memory.saved, 'note')} saved`] : []),
    ...(memory.updated > 0 ? [`${memory.updated.toLocaleString('en-US')} updated`] : [])
  ];
  if (memoryParts.length > 0) {
    lines.push({ kind: 'memory', text: options.names ? `Project memory: ${listed(memoryParts)}` : listed(memoryParts) });
  }
  const searchParts = [
    ...(searches.passage > 0 ? [`${counted(searches.passage, 'passage search', 'passage searches')}${options.names ? ' run' : ''}`] : []),
    ...(searches.category > 0 ? [`${counted(searches.category, 'category search', 'category searches')}${options.names ? ' run' : ''}`] : [])
  ];
  if (searchParts.length > 0) {
    lines.push({ kind: 'searches', text: searchParts.join(' · ') });
  }
  return lines;
}

/** The row names its to-dos with the noun on its first part, since it has no "To-dos:" label (design rows 1, 2). */
function todoRowText(todos: WorkshopSessionChanges['todos']): string {
  const parts: Array<[number, string]> = [
    [todos.added, 'added'],
    [todos.completed, 'completed'],
    [todos.dismissed, 'dismissed']
  ];
  return parts
    .filter(([count]) => count > 0)
    .map(([count, verb], index) => index === 0 ? `${counted(count, 'to-do')} ${verb}` : `${count.toLocaleString('en-US')} ${verb}`)
    .join(', ');
}

/** The row's one line (design Q13): counts only, joined by " · "; "No changes" when there are none. */
export function workshopSessionChangesRowText(changes: WorkshopSessionChanges): string {
  const lines = workshopSessionChangesLines(changes, { names: false });
  return lines.length === 0 ? 'No changes' : lines.map((line) => line.text).join(' · ');
}

/** The sheet's line when nothing changed (design table, last row). */
export const WORKSHOP_SESSION_NO_CHANGES_YET =
  'No changes yet. This session hasn’t applied an edit, changed a to-do, saved a note or run a search.';
