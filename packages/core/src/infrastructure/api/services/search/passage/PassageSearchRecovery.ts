/** Verify a held search's missing chunks and fold a paid recovery into its original coverage. */
import { passageSearchReadCounts, passageSearchReadCoverage } from '@services/search/passage/PassageSearchReadRun';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { sumTokenUsage } from '@/utils/tokenUsage';
import type {
  PassageSearchPlan, PassageSearchPlanChunk, PassageSearchPlanFile,
  PassageSearchResult, PassageSearchRetry, PassageSearchSourceFile
} from '@services/search/passage/PassageSearchContracts';
import { mergePassageSearchInstances, type PassageSearchFound } from '@services/search/passage/PassageSearchInstances';
import { passageSearchPriorUsages } from '@services/search/passage/PassageSearchPassUsage';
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

export function passageSearchHeldMoments(result: PassageSearchResult, plan: PassageSearchPlan, tie = 0): PassageSearchFound[] {
  const keys = new Map(plan.files.map((file, index) => [file.key, index]));
  const labels = new Map(result.labels.map(row => [row.key, row.label]));
  return result.instances.map((instance, item) => ({
    file: keys.get(instance.file)!, start: instance.start, end: instance.end,
    note: instance.note, label: labels.get(instance.label) ?? instance.label, chunk: tie, item
  }));
}

/** Rebuild the per-chunk partitions. A chunk reached by either pass counts as admitted once. */
export function mergePassageSearchRecovery(retry: PassageSearchRetry, latest: PassageSearchResult): PassageSearchResult {
  const { previous, original } = retry;
  if (!previous.reads || !latest.reads || latest.reads.length !== retry.indices.length) {
    throw new Error('Missing recovery read outcomes.');
  }
  const reads = [...previous.reads];
  retry.indices.forEach((index, retryIndex) => {
    const next = latest.reads![retryIndex];
    reads[index] = { ...next, admitted: next.admitted || reads[index].admitted };
  });
  const bounds = PROMPT_BUDGETS.passageSearch;
  const found = [...passageSearchHeldMoments(previous, original), ...passageSearchHeldMoments(latest, original, 1)];
  const merged = mergePassageSearchInstances(original.files, found, bounds.instances, bounds.contextCharacters);
  const calls = passageSearchReadCounts(reads, previous.calls.dispatched + latest.calls.dispatched);
  const searched = { full: 0, partial: 0, none: 0 };
  const planned = passageSearchReadCoverage(original, merged.files, reads);
  for (const file of planned) {
    searched[file.searched] += 1;
  }
  const dropped = { ...previous.dropped };
  for (const reason of Object.keys(dropped) as Array<keyof typeof dropped>) {
    dropped[reason] += latest.dropped[reason];
  }
  dropped.duplicate += merged.duplicates;
  const overLimit = previous.overLimit + latest.overLimit + merged.overLimit;
  const usage = sumTokenUsage([...passageSearchPriorUsages(previous), ...passageSearchPriorUsages(latest)]);
  return {
    question: previous.question, model: previous.model,
    instances: merged.instances, labels: merged.labels, overLimit, dropped,
    calls, reads, files: { planned, searched, leftOut: previous.files.leftOut },
    ended: latest.ended === 'complete' && overLimit > 0 ? 'instance-limit' : latest.ended,
    requests: previous.requests + latest.requests,
    ...(usage ? { usage } : {}), ...(calls.answered < calls.planned ? { sourcePlan: original } : {})
  };
}
