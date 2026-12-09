/** Verify a held search's missing chunks and fold a paid recovery into its original coverage. */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type {
  PassageSearchChunkOutcome, PassageSearchPlan, PassageSearchPlanChunk, PassageSearchPlanFile,
  PassageSearchResult, PassageSearchRetry, PassageSearchSourceFile
} from '@services/search/passage/PassageSearchContracts';
import { passageChunks } from '@services/search/passage/passageChunks';

function sameRanges(original: readonly PassageSearchPlanChunk[], file: PassageSearchSourceFile, budget: number): boolean {
  const split = passageChunks(file.text, budget, PROMPT_BUDGETS.passageSearch.overlapWords);
  return split.kind === 'chunks' && split.chunks.length === original.length && split.chunks.every((chunk, index) => {
    const prior = original[index];
    return chunk.start === prior.start && chunk.bodyStart === prior.bodyStart && chunk.end === prior.end;
  });
}

/** Equality of the whole text and line origin protects every old anchor, including those outside the retry. */
export function passageSearchRetry(
  original: PassageSearchPlan, previous: PassageSearchResult, files: readonly PassageSearchSourceFile[],
  safeLabel: (file: PassageSearchPlanFile) => string
): PassageSearchRetry {
  const current = new Map(files.map(file => [file.identity, file]));
  const eligible = new Set<number>();
  const changedFiles: string[] = [];
  const missing = original.chunks.flatMap((_, index) => previous.reads![index].outcome === 'answered' ? [] : [index]);
  for (const index of new Set(missing.map(i => original.chunks[i].file))) {
    const old = original.files[index];
    const now = current.get(old.identity);
    if (now && now.text === old.text && now.lineOffset === old.lineOffset && now.lines === old.lines
        && sameRanges(original.chunks.filter(chunk => chunk.file === index), now, original.chunkWords)) {
      eligible.add(index);
    } else {
      changedFiles.push(safeLabel(old));
    }
  }
  return { original, previous, changedFiles, indices: missing.filter(i => eligible.has(original.chunks[i].file)) };
}

/** Replace each retried original chunk's terminal outcome, retaining admission from either pass. */
export function passageSearchRecoveredReads(retry: PassageSearchRetry, latest: readonly PassageSearchChunkOutcome[]): PassageSearchChunkOutcome[] {
  const previous = retry.previous.reads;
  if (!previous || latest.length !== retry.indices.length) {
    throw new Error('Missing recovery read outcomes.');
  }
  const reads = [...previous];
  retry.indices.forEach((index, retryIndex) => {
    const next = latest[retryIndex];
    reads[index] = { ...next, admitted: next.admitted || previous[index].admitted };
  });
  return reads;
}
