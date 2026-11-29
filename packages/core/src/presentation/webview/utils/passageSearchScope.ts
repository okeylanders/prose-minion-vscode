/**
 * What the Passage Search panel's scope box means (ADR 2026-11-20 D15). Pure.
 *
 * The panel draws the shared `ScopeBox`: one scope at a time, with a Path /
 * Pattern field, as Category Search does. The route's contract is unchanged:
 * `passageSearchScopeChoicesOf` turns the one choice into the
 * `PassageSearchScopeChoices` the panel has always sent.
 *
 * | Scope box                                   | Sent                   | The engine's scope      |
 * | ------------------------------------------- | ---------------------- | ----------------------- |
 * | Selection                                   | `selection: true`      | `selection`             |
 * | Active File, path as the host filled it     | `activeFile: true`     | `active-file`           |
 * | Manuscripts, patterns as the host filled it | `groups: ['manuscript']` | `group` (manuscript)  |
 * | Chapters, patterns as the host filled it    | `groups: ['chapters']` | `group` (chapters)      |
 * | Any of the three, path typed by the writer  | `pattern: <the field>` | a `pattern` per entry   |
 *
 * `typed` is what tells the last row from the others: the writer edited the
 * field, so what it says is searched, as Category Search searches it. A
 * field the writer emptied falls back to the mode's own scope, as Category
 * Search falls back to the active file or the group's setting.
 */

import type { PassageSearchScopeChoices } from '@messages';
import type { TextSourceMode } from '@shared/types';

export interface PassageSearchScopeChoice {
  mode: TextSourceMode;
  /** The Path / Pattern field as shown. */
  pathText: string;
  /** Whether the writer edited the field since the host last filled it. */
  typed: boolean;
}

export const PASSAGE_SEARCH_SELECTION_TOKEN = '[selected text]';

export const PASSAGE_SEARCH_DEFAULT_SCOPE: PassageSearchScopeChoice = { mode: 'activeFile', pathText: '', typed: false };

const MODES: readonly TextSourceMode[] = ['activeFile', 'manuscript', 'chapters', 'selection'];

/** A persisted scope choice, read defensively: anything but this shape is the default. */
export function passageSearchScopeFrom(persisted: unknown): PassageSearchScopeChoice {
  const value = (typeof persisted === 'object' && persisted !== null ? persisted : {}) as Partial<Record<keyof PassageSearchScopeChoice, unknown>>;
  const mode = MODES.find((known) => known === value.mode);
  if (!mode) {
    return PASSAGE_SEARCH_DEFAULT_SCOPE;
  }
  if (mode === 'selection') {
    return { mode, pathText: PASSAGE_SEARCH_SELECTION_TOKEN, typed: false };
  }
  return {
    mode,
    pathText: typeof value.pathText === 'string' ? value.pathText : '',
    typed: value.typed === true
  };
}

/** The scope a mode starts with, before the host fills its field. */
export function passageSearchScopeForMode(mode: TextSourceMode): PassageSearchScopeChoice {
  return { mode, pathText: mode === 'selection' ? PASSAGE_SEARCH_SELECTION_TOKEN : '', typed: false };
}

/** Whether the field shows what the host filled in (or nothing), so the mode's own scope is what is searched. */
export function passageSearchScopeFollowsHost(scope: PassageSearchScopeChoice): boolean {
  return scope.mode !== 'selection' && !(scope.typed && scope.pathText.trim().length > 0);
}

/** The choices the plan request sends for the scope box's one choice. */
export function passageSearchScopeChoicesOf(scope: PassageSearchScopeChoice): PassageSearchScopeChoices {
  const none: PassageSearchScopeChoices = { activeFile: false, selection: false, groups: [], pattern: '' };
  if (scope.mode === 'selection') {
    return { ...none, selection: true };
  }
  if (!passageSearchScopeFollowsHost(scope)) {
    return { ...none, pattern: scope.pathText };
  }
  switch (scope.mode) {
    case 'activeFile':
      return { ...none, activeFile: true };
    case 'manuscript':
      return { ...none, groups: ['manuscript'] };
    case 'chapters':
      return { ...none, groups: ['chapters'] };
  }
}
