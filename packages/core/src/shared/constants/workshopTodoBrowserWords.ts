/**
 * The To-dos screen's host words (ADR 2026-12-04 D4, D6): one phrase per
 * outcome, shared by the host's answers and the screen's rows, so the two
 * never drift. The design's words, as Okey approved them on 2026-12-03.
 */

import type { WorkshopTodoScreenOutcome, WorkshopTodoStatus } from '@messages';

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the outcomes' kebab-case words. */
export const WORKSHOP_TODO_SCREEN_WORDS: Readonly<Record<WorkshopTodoScreenOutcome, string>> = {
  changed: 'Changed.',
  undone: 'Undone.',
  revealed: 'Shown in the Workshop tab that has this session open.',
  'not-open': 'That session isn’t open in another tab.',
  'changed-elsewhere': 'This session changed while this screen was open, so nothing was changed. Try again.',
  busy: 'This session is being saved in another window. Its to-dos can change once that’s done.',
  'recovery-required': 'This session was left mid-save and needs recovery before its to-dos can change. Recover it from Browse all sessions.',
  'unknown-session': 'That saved session is no longer there.',
  'unknown-todo': 'That to-do is no longer in its session.',
  'room-changed': 'The room changed before the to-do could change. Try again.',
  'room-busy': 'Wait for this room’s save to finish, then try again.',
  expired: 'That change can’t be undone from here any more.',
  unavailable: 'Saved sessions can’t be changed just now.',
  'invalid-request': 'That request could not be read.',
  failed: 'The to-do couldn’t be changed just now.'
};
/* eslint-enable @typescript-eslint/naming-convention */

/** What a just-changed row says, by the status it now holds. */
export const WORKSHOP_TODO_SCREEN_LANDED_WORDS: Readonly<Record<WorkshopTodoStatus, string>> = {
  completed: 'Completed.',
  dismissed: 'Dismissed.',
  open: 'Reopened.'
};
