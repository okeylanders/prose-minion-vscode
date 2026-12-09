/** Host scope grammar (ADR 2026-11-20 D3, S43). Callers restrict which kinds they accept. */
import type { ConfiguredResourceRef } from '@messages';
import { isContextPathGroup, type ContextPathGroup } from '@shared/types/context';
import { contextPathPatternRefusal } from '@/application/services/contextPaths/ContextPathPatternSafety';
import { contextGroupMatchRefused } from '@/application/services/ContextGroupNarrowing';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';

export type ProjectScope =
  /** The active editor's document. */
  | { readonly kind: 'active-file' }
  /** The editor's selection. */
  | { readonly kind: 'selection' }
  /**
   * Every file in a context group; with `match` (the patterns, already
   * split), only the group's files at least one pattern finds (S43). It can
   * never reach a file outside the group.
   */
  | { readonly kind: 'group'; readonly group: ContextPathGroup; readonly match?: readonly string[] }
  /** One configured file, by catalog key. */
  | { readonly kind: 'file'; readonly file: ConfiguredResourceRef }
  /** A path or glob the writer typed. Never built from a model's words. */
  | { readonly kind: 'pattern'; readonly pattern: string; readonly writerTyped: true }
  /** A text by value, with the label a result shows for it. Its instances have a line within it and nothing to open. */
  | { readonly kind: 'text'; readonly label: string; readonly text: string };

export type ProjectScopeFaultReason =
  | 'no-scope' | 'too-many-scopes' | 'unknown-group' | 'unknown-file' | 'ambiguous-file'
  | 'unsafe-pattern' | 'no-selection' | 'no-active-file' | 'catalog-unreadable'
  | 'match-found-nothing' | 'too-many-files' | 'file-too-large';

/** Counts and byte sizes may cross into a measure's refusal. Project names and paths stay with the reader. */
export type ProjectScopeFault =
  | { readonly reason: 'too-many-scopes' | 'too-many-files'; readonly count: number; readonly limit: number }
  | { readonly reason: 'file-too-large'; readonly count: number; readonly limit: number; readonly largestBytes: number }
  | { readonly reason: Exclude<ProjectScopeFaultReason, 'too-many-scopes' | 'too-many-files' | 'file-too-large'>; readonly count?: number };

/** Check raw scope form before any host read. A group narrowing is checked regardless of its origin. */
export function projectScopeRefusal(scopes: readonly ProjectScope[], maxScopes: number): ProjectScopeFault | undefined {
  if (scopes.length === 0) {
    return { reason: 'no-scope' };
  }
  if (scopes.length > maxScopes) {
    return { reason: 'too-many-scopes', count: scopes.length, limit: maxScopes };
  }
  for (const scope of scopes) {
    switch (scope.kind) {
      case 'group':
        if (!isContextPathGroup(scope.group)) {
          return { reason: 'unknown-group' };
        }
        // A narrowing is held to the context-path rules whoever sends it (S43).
        if (scope.match !== undefined && contextGroupMatchRefused(scope.match)) {
          return { reason: 'unsafe-pattern' };
        }
        break;
      case 'file':
        if (!isContextPathGroup(scope.file.group)) {
          return { reason: 'unknown-group' };
        }
        // A path the catalog could never hold names no file in it.
        if (!isSafeConfiguredResourcePath(scope.file.path)) {
          return { reason: 'unknown-file' };
        }
        break;
      case 'pattern':
        // Refused before anything normalizes it, as a context path is (ADR 2026-11-19 D22).
        if (scope.writerTyped !== true || contextPathPatternRefusal(scope.pattern) !== undefined) {
          return { reason: 'unsafe-pattern' };
        }
        break;
      default:
        break;
    }
  }
  return undefined;
}
