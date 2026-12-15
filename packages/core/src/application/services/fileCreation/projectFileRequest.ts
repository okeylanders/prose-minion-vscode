import { isContextPathGroup } from '@shared/types/context';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { isContextResourceFile } from '@/infrastructure/context/ContextResourcePaths';
import type { ProjectFileFault } from './ProjectFileCreate';

const device = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:\.|$)/iu;
const roundTrips = (text: string): boolean => Buffer.from(text, 'utf8').toString('utf8') === text;

/** Read the raw trailer before any trim, join, URI parsing, normalization or path resolution. */
export function projectFileFault(input: { group: string; path: string; text: string }): ProjectFileFault | undefined {
  if (!input || typeof input.group !== 'string' || !isContextPathGroup(input.group) || 'excerpt' in input) {
    return 'unsafe-path';
  }
  const { path, text } = input;
  if (typeof path !== 'string' || !path) { return 'unsafe-path'; }
  if (path.length > PROMPT_BUDGETS.workshopResource.pathCharacters) { return 'too-long'; }
  if (!roundTrips(path) || /[\p{Cc}\u2028\u2029\\:~*?"<>|]/u.test(path) ||
    path.split('/').some(s => !s || s.trim() !== s || s.endsWith('.') || device.test(s))) {
    return 'unsafe-path';
  }
  if (!isContextResourceFile(path)) { return 'wrong-type'; }
  if (typeof text !== 'string' || !text) { return 'empty'; }
  if (text.length > PROMPT_BUDGETS.workshopFileEdits.createCharacters) { return 'too-long'; }
  if (!text.trim()) { return 'empty'; }
  return roundTrips(text) ? undefined : 'wrong-type';
}
