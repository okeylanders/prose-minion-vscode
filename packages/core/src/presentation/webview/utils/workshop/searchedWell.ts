/**
 * The Searched well in words (ADR 2026-11-03 D11): each row's kind and what
 * it found. Pure: no React, no transport. The ask is the host's, already one
 * line.
 */

import type { WorkshopSearchedFound, WorkshopSearchedKind } from '@messages';

export const WORKSHOP_SEARCHED_KIND_LABELS: Record<WorkshopSearchedKind, string> = {
  // eslint-disable-next-line @typescript-eslint/naming-convention -- WorkshopSearchedKind ids are kebab-case protocol literals.
  'passage-search': 'Passage Search',
  // eslint-disable-next-line @typescript-eslint/naming-convention -- WorkshopSearchedKind ids are kebab-case protocol literals.
  'category-search': 'Category Search',
  // eslint-disable-next-line @typescript-eslint/naming-convention -- WorkshopSearchedKind ids are kebab-case protocol literals.
  'session-search': 'Session search'
};

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/**
 * "3 instances in 1 file", "5 words, 12 occurrences in 2 files"; a session
 * search by where it looked: "4 hits in 2 sessions", "4 hits in this
 * conversation", "6 hits in this conversation and 1 saved session".
 */
export function workshopSearchedFoundLine(found: WorkshopSearchedFound): string {
  switch (found.kind) {
    case 'passage-search':
      return found.instances === 0
        ? 'nothing found'
        : `${counted(found.instances, 'instance', 'instances')} in ${counted(found.files, 'file', 'files')}`;
    case 'category-search':
      return found.words === 0
        ? 'nothing found'
        : `${counted(found.words, 'word', 'words')}, ${counted(found.occurrences, 'occurrence', 'occurrences')} in ${counted(found.files, 'file', 'files')}`;
    case 'session-search': {
      if (found.hits === 0) {
        return 'nothing found';
      }
      const hits = counted(found.hits, 'hit', 'hits');
      switch (found.scope) {
        case 'current':
          return `${hits} in this conversation`;
        case 'all':
          return `${hits} in this conversation and ${counted(found.sessions, 'saved session', 'saved sessions')}`;
        case 'saved':
          return `${hits} in ${counted(found.sessions, 'session', 'sessions')}`;
        default: {
          const unhandled: never = found.scope;
          throw new Error(`Unhandled session search scope: ${String(unhandled)}`);
        }
      }
    }
    default: {
      const unhandled: never = found;
      throw new Error(`Unhandled searched kind: ${String(unhandled)}`);
    }
  }
}

/** "12 earlier searches aren't shown." */
export function workshopSearchedOmittedLine(omitted: number): string {
  return `${counted(omitted, "earlier search isn't", "earlier searches aren't")} shown.`;
}
