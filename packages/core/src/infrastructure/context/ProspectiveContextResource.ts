/** A prospective member of the catalog. No probe, directory walk or partial search (File Edits D15). */
import * as path from 'path';
import type { WorkspaceFolderInfo } from '@/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { isContextResourceFile, normalizeContextPattern } from './ContextResourcePaths';

const excludedDirectories = ['node_modules', '.git', '.svn', '.hg', 'dist', 'out'];
export const CONTEXT_EXCLUDE_PATTERN = '{' + excludedDirectories.map(name => '**/' + name + '/**').join(',') + '}';

export type ProspectiveMembership =
  | { readonly kind: 'matched'; readonly root: string }
  | { readonly kind: 'unmatched' | 'ambiguous' | 'incomplete' };

/**
 * Bounded dynamic programming, once for whole path segments and once
 * within a segment. No regex backtracking over a writer's glob.
 */
function matches(tokens: string[], parts: string[], star: string, accepts: (token: string, part: string) => boolean): boolean {
  const row: boolean[] = [true, ...parts.map(() => false)];
  for (const token of tokens) {
    if (token === star) {
      for (let i = 1; i <= parts.length; i++) {
        row[i] = row[i] || row[i - 1];
      }
    } else {
      for (let i = parts.length; i > 0; i--) {
        row[i] = row[i - 1] && accepts(token, parts[i - 1]);
      }
      row[0] = false;
    }
  }
  return row[parts.length];
}

function member(pattern: string, segments: string[]): boolean | undefined {
  if (!pattern) { return false; }
  const tokens = pattern.split('/');
  if (pattern.length > PROMPT_BUDGETS.workshopResource.pathCharacters || /[\[\]{}\\]/u.test(pattern) ||
    tokens.some(token => !token || token === '.' || token === '..' || (token !== '**' && token.includes('**')))) {
    return undefined;
  }
  // A terminal folder/** covers descendants only. A leading **/ may consume zero segments.
  if (tokens[tokens.length - 1] === '**') { tokens.push('*'); }
  // The local search backend and JS disagree on '?' over non-ASCII names.
  if (pattern.includes('?') && segments.some(s => /[^\u0000-\u007f]/u.test(s))) { return undefined; }
  return matches(tokens, segments, '**', (token, name) =>
    matches([...token], [...name], '*', (letter, value) => letter === '?' || letter === value));
}

export function prospectiveContextResource(
  folders: readonly WorkspaceFolderInfo[], configured: readonly string[], relative: string
): ProspectiveMembership {
  if (!folders.length || folders.some(folder => folder.nonLocal || !path.isAbsolute(folder.path))) {
    return { kind: 'incomplete' };
  }
  const parts = relative.split('/');
  if (relative.length > PROMPT_BUDGETS.workshopResource.pathCharacters || relative.includes('\\') ||
    parts.some(segment => !segment || segment === '.' || segment === '..')) { return { kind: 'incomplete' }; }
  if (!isContextResourceFile(relative) || parts.slice(0, -1).some(s => excludedDirectories.includes(s))) {
    return { kind: 'unmatched' };
  }
  let incomplete = false;
  for (const glob of configured) {
    const found = member(normalizeContextPattern(glob), parts);
    if (found === undefined) { incomplete = true; }
    // The resolver uses the same setting for every root. An absent folder in a second root is still eligible.
    if (found) { return folders.length === 1 ? { kind: 'matched', root: folders[0].path } : { kind: 'ambiguous' }; }
  }
  return { kind: incomplete ? 'incomplete' : 'unmatched' };
}
