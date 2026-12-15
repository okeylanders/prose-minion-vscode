import type { ConfiguredResourceRef, WorkshopToolId } from '@messages';
import type { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { isContextPathGroup } from '@shared/types/context';
import { assistantSourceDisplayPath } from '@/utils/assistantSourceDisplayPath';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import { countWords } from '@/utils/textUtils';

export type WorkshopAnalysisFiles = Pick<ProjectScopeFiles, 'resolve'>;

type AnalysisFileRead =
  | { kind: 'file'; text: string; file: ConfiguredResourceRef; displayPath: string; absolutePath?: string }
  | { kind: 'refused'; reason: 'invalid-path' | 'unavailable-file' | 'ambiguous-file' | 'oversized-input' };

/** One whole configured file per analysis. The host path stays outside prompt inputs. */
export async function readWorkshopAnalysisPath(toolId: WorkshopToolId, path: ConfiguredResourceRef, files?: WorkshopAnalysisFiles): Promise<AnalysisFileRead> {
  if (!path || !isContextPathGroup(path.group) || typeof path.path !== 'string'
    || path.path.length > PROMPT_BUDGETS.workshopResource.pathCharacters || !isSafeConfiguredResourcePath(path.path)) {
    return { kind: 'refused', reason: 'invalid-path' };
  }
  if (!files) {
    return { kind: 'refused', reason: 'unavailable-file' };
  }
  const scansion = toolId === 'scansion';
  const fileBytes = scansion ? PROMPT_BUDGETS.workshopMeasure.cadenceBytes : PROMPT_BUDGETS.fileExcerpt.bytes;
  try {
    const read = await files.resolve([{ kind: 'file', file: path }], { editor: undefined }, { scopes: 1, files: 1, fileBytes });
    if (read.kind === 'refused') {
      const reason = read.refusal.reason === 'file-too-large' ? 'oversized-input'
        : read.refusal.reason === 'ambiguous-file' ? 'ambiguous-file' : 'unavailable-file';
      return { kind: 'refused', reason };
    }
    const file = read.files[0];
    if (read.files.length !== 1 || read.leftOut.length || !file.text.trim()) {
      return { kind: 'refused', reason: 'unavailable-file' };
    }
    const displayPath = assistantSourceDisplayPath(file.displayPath);
    if (!displayPath) {
      return { kind: 'refused', reason: 'unavailable-file' };
    }
    const bounds = PROMPT_BUDGETS.personaExcerpt;
    const maxWords = scansion ? Math.min(bounds.words, PROMPT_BUDGETS.cadence.scansion.passageWords) : bounds.words;
    if (Buffer.byteLength(file.text, 'utf8') > fileBytes || file.text.length > bounds.characters || countWords(file.text) > maxWords) {
      return { kind: 'refused', reason: 'oversized-input' };
    }
    return { kind: 'file', text: file.text, file: { ...path }, displayPath, absolutePath: file.absolutePath };
  } catch {
    return { kind: 'refused', reason: 'unavailable-file' };
  }
}
