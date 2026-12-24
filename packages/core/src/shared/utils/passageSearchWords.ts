/**
 * Passage Search in words (ADR 2026-11-20 D11, D12a, D14, D15): the lines a
 * view writes from an estimate or a display-safe result. One table, so the
 * sidebar panel and the Markdown report say the same thing. Pure; shared by
 * the host and the webview.
 *
 * A price is approximate, never a cap: "≈ $0.42", never "up to". Every
 * count here is the host's.
 */

import type {
  PassageSearchEstimateView,
  PassageSearchInstanceView,
  PassageSearchOrganizeEstimateView,
  PassageSearchResultView,
  PassageSearchUnsearchedFileView
} from '@messages';
import { PASSAGE_SEARCH_UNSEARCHED_REASONS } from '@shared/types/messages/passageSearch';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { formatApproximateUsd, THINKING_PRICE_NOTE } from '@shared/utils/approximateUsd';

const number = (value: number): string => value.toLocaleString('en-US');
const plural = (count: number, one: string, many = `${one}s`): string => `${number(count)} ${count === 1 ? one : many}`;

const priceOf = (usd: number | undefined): string => (usd === undefined ? 'price unavailable' : formatApproximateUsd(usd));

/** "23 calls · ≈ $0.42 · <model>"; with no live price, "23 calls · price unavailable · <model>". */
export function passageSearchEstimateLine(estimate: Pick<PassageSearchEstimateView, 'calls' | 'usd' | 'model'>): string {
  return `${plural(estimate.calls, 'call')} · ${priceOf(estimate.usd)} · ${estimate.model}`;
}

export const PASSAGE_SEARCH_RETRY_COST_NOTE = 'Failed reads may be retried and add to the cost.';

export function passageSearchRetryLabel(missingReads: number, estimate?: Pick<PassageSearchEstimateView, 'calls' | 'usd'>): string {
  return estimate
    ? `Retry failed reads: ${plural(estimate.calls, 'read')} · ${priceOf(estimate.usd)}`
    : `Retry failed reads: estimate the price for ${plural(missingReads, 'missing read')}`;
}

export function passageSearchChangedFilesLine(files?: readonly string[]): string | undefined {
  if (!files?.length) {
    return undefined;
  }
  const shown = files.slice(0, PROMPT_BUDGETS.passageSearch.unsearchedFilesShown);
  const extra = files.length - shown.length;
  return `Changed since the search and excluded from this retry: ${shown.join(', ')}${extra ? ` and ${number(extra)} more` : ''}.`;
}

/** What stands under the estimate line: what will be read, the allowance when there is one, and files left out. */
export function passageSearchEstimateDetails(estimate: PassageSearchEstimateView): string[] {
  const changed = passageSearchChangedFilesLine(estimate.changedFiles);
  return [
    `${plural(estimate.files, 'file')} to read. The price is an estimate, not a limit.`,
    THINKING_PRICE_NOTE,
    PASSAGE_SEARCH_RETRY_COST_NOTE,
    ...(changed ? [changed] : []),
    ...(estimate.organizeAllowance ? ['It includes an allowance for organizing the results.'] : []),
    ...(estimate.leftOutMessage ? [estimate.leftOutMessage] : [])
  ];
}

/** "1 call · ≈ $0.03 · <model>" for organizing a result that exists. */
export function passageSearchOrganizeEstimateLine(estimate: PassageSearchOrganizeEstimateView): string {
  return passageSearchEstimateLine(estimate);
}

/** Said beside an organizing estimate when the pass would not read every instance. */
export function passageSearchOrganizeSample(instances: { read: number; of: number }): string | undefined {
  return instances.read < instances.of ? `It would read ${number(instances.read)} of ${plural(instances.of, 'instance')}.` : undefined;
}

/** "Reading 7 of 23 · 5 found". */
export function passageSearchProgressLine(progress: { calls: { planned: number; done: number }; found: number }): string {
  return `Reading ${number(progress.calls.done)} of ${number(progress.calls.planned)} · ${number(progress.found)} found`;
}

/** Files a call answered for, whole or in part. */
const filesSearched = (files: PassageSearchResultView['files']): number => files.searched.full + files.searched.partial;

/** The host's own headline: "14 instances in 6 files", or that nothing was found. */
export function passageSearchSummary(result: Pick<PassageSearchResultView, 'instances' | 'files'>): string {
  return result.instances.length === 0
    ? `No instances found in ${plural(filesSearched(result.files), 'file')}.`
    : `${plural(result.instances.length, 'instance')} in ${plural(result.files.withInstances, 'file')}`;
}

/** "alice-ch1.md · line 12"; a line counted within the searched text alone says so. */
export function passageSearchLocation(instance: Pick<PassageSearchInstanceView, 'file' | 'line' | 'lines'>): string {
  return `${instance.file} · line ${number(instance.line)}${instance.lines === 'text' ? ' of the searched text' : ''}`;
}

/** "[#4, #12]". */
export function passageSearchCites(cites: readonly number[]): string {
  return `[${cites.map((cite) => `#${cite}`).join(', ')}]`;
}

/** More attempts went out than chunks with a dispatched final outcome (automatic or explicit retries). */
function hadEarlierAttempts(calls: PassageSearchResultView['calls']): boolean {
  return calls.dispatched > calls.answered + calls.failed + calls.cancelled;
}

/** What the reads covered: "Read 23 files in 23 calls." or how many of the planned calls were answered. */
export function passageSearchReadLine(result: Pick<PassageSearchResultView, 'calls' | 'files'>): string {
  const { calls } = result;
  return calls.answered === calls.planned
    ? `Read ${plural(result.files.planned, 'file')} in ${plural(calls.dispatched, 'call')}.`
    : `${number(calls.answered)} of ${plural(calls.planned, hadEarlierAttempts(calls) ? 'planned read' : 'call')} answered, over ${number(filesSearched(result.files))} of ${plural(result.files.planned, 'file')}.`;
}

/** Why a started organizing pass left no analysis, or how much of the list an analysis read; undefined when neither applies. */
export function passageSearchAnalysisNote(result: Pick<PassageSearchResultView, 'analysis' | 'analysisMissing'>): string | undefined {
  if (result.analysis) {
    const { read } = result.analysis;
    return read.instances < read.of ? `The analysis read ${number(read.instances)} of ${plural(read.of, 'instance')}.` : undefined;
  }
  switch (result.analysisMissing) {
    case 'failed':
      return 'The results were not organized: the organizing call failed. The list below is whole.';
    case 'malformed':
      return 'The results were not organized: the organizing reply could not be read. The list below is whole.';
    case 'cut':
      return 'The results were not organized: the organizing reply was cut off. The list below is whole.';
    case 'no-room':
      return 'The results were not organized: the model has no room to read them. The list below is whole.';
    case 'nothing-kept':
      return 'The results were not organized: nothing the organizing reply said could be checked against the instances. The list below is whole.';
    case 'stopped':
      return 'The results were not organized: organizing was stopped. The list below is whole.';
    case 'key-changed':
      return 'The results were not organized: the API key changed before organizing finished. The list below is whole.';
    default:
      return undefined;
  }
}

/** "1 call did not fit the model's window and was not sent, so the text it covers was not searched." */
export function passageSearchTooLargeLine(tooLarge: number): string {
  return `${plural(tooLarge, 'call')} did not fit the model's window and ${tooLarge === 1 ? 'was' : 'were'} not sent, so the text ${tooLarge === 1 ? 'it covers' : 'they cover'} was not searched.`;
}

/** What the reads left unsearched, one line each, in the order the missing lines give them; empty when the coverage is whole. */
export function passageSearchCoverageLines(result: Pick<PassageSearchResultView, 'calls' | 'files'>): string[] {
  const { calls } = result;
  const { searched, planned } = result.files;
  return ([
    [searched.none, `${number(searched.none)} of ${plural(planned, 'file')} ${searched.none === 1 ? 'was' : 'were'} not searched.`],
    [searched.partial, `${number(searched.partial)} of ${plural(planned, 'file')} ${searched.partial === 1 ? 'was' : 'were'} searched only in part.`],
    [calls.cancelled, `${plural(calls.cancelled, 'call was', 'calls were')} stopped in flight, so the text they cover was not searched; they may still have been charged.`],
    [calls.unsent, hadEarlierAttempts(calls)
      ? `${plural(calls.unsent, 'read')} ended before the next attempt could be sent.`
      : `${plural(calls.unsent, 'call was', 'calls were')} not made, so the text they cover was not searched.`],
    [calls.tooLarge, passageSearchTooLargeLine(calls.tooLarge)],
    [calls.failed, `${plural(calls.failed, 'call')} failed, so the text ${calls.failed === 1 ? 'it covers' : 'they cover'} was not searched.`],
    [calls.cut, `${plural(calls.cut, 'reply was', 'replies were')} cut off at the length limit; the instances finished before the cut are kept.`]
  ] as const).flatMap(([count, line]) => (count > 0 ? [line] : []));
}

/** Name incomplete files in reading order and preserve the number of reads lost to each reason. */
export function passageSearchUnsearchedLines(files: readonly PassageSearchUnsearchedFileView[] = []): string[] {
  const shown = files.slice(0, PROMPT_BUDGETS.passageSearch.unsearchedFilesShown);
  const lines = shown.map(({ label, searched, chunks, reasons }) => {
    const coverage = searched === 'none' ? 'Not searched' : 'Searched in part';
    const reads = searched === 'partial' ? `, ${number(chunks.answered)} of ${plural(chunks.planned, 'read')}` : '';
    const why = PASSAGE_SEARCH_UNSEARCHED_REASONS.flatMap(reason => {
      const count = reasons[reason] ?? 0;
      return count > 0 ? [`${count > 1 ? number(count) + ' ' : ''}${reason.replace(/-/g, ' ')}`] : [];
    });
    return `${coverage}: ${label.replace(/\s+/g, ' ').trim()}${reads}${why.length ? ` (${why.join(', ')})` : ''}.`;
  });
  if (files.length > shown.length) {
    lines.push(`… and ${number(files.length - shown.length)} more.`);
  }
  return lines;
}

/** What is missing from the result and why, one line each; empty when nothing is. */
export function passageSearchMissingLines(result: PassageSearchResultView): string[] {
  const { dropped } = result;
  const lines = [...passageSearchCoverageLines(result), ...passageSearchUnsearchedLines(result.files.unsearched)];
  const add = (count: number, line: string) => {
    if (count > 0) {
      lines.push(line);
    }
  };
  add(result.overLimit, `${plural(result.overLimit, 'instance')} past the most a search keeps ${result.overLimit === 1 ? 'was' : 'were'} not kept.`);
  add(dropped['quote-not-found'], `${plural(dropped['quote-not-found'], 'quote')} could not be found in the text as quoted, so ${dropped['quote-not-found'] === 1 ? 'it is' : 'they are'} not listed.`);
  add(dropped['quote-ambiguous'], `${plural(dropped['quote-ambiguous'], 'quote')} matched more than one place, so ${dropped['quote-ambiguous'] === 1 ? 'it is' : 'they are'} not listed.`);
  add(dropped.malformed, `${plural(dropped.malformed, 'instance')} in a reply could not be read.`);
  add(dropped.duplicate, `${plural(dropped.duplicate, 'repeat')} of a moment already listed ${dropped.duplicate === 1 ? 'was' : 'were'} merged into it.`);
  if (result.analysis) {
    const { dropped, replaced, clipped } = result.analysis;
    const were = (count: number): string => (count === 1 ? 'was' : 'were');
    const they = (count: number): string => (count === 1 ? 'it' : 'they');
    add(dropped.uncited, `${plural(dropped.uncited, 'claim')} in the analysis ${were(dropped.uncited)} left out: ${they(dropped.uncited)} cited no instance the analysis read.`);
    add(dropped.misquoted, `${plural(dropped.misquoted, 'claim')} in the analysis ${were(dropped.misquoted)} left out: ${they(dropped.misquoted)} quoted words the cited instances do not hold.`);
    add(dropped.malformed, `${plural(dropped.malformed, 'claim')} in the analysis could not be read, and ${were(dropped.malformed)} left out.`);
    add(dropped.sections, `${plural(dropped.sections, 'section')} of the analysis ${were(dropped.sections)} left with no claim, and left out.`);
    add(dropped.cites, `${plural(dropped.cites, 'citation')} in the analysis named no instance it read, and ${were(dropped.cites)} removed.`);
    if (replaced.headline) {
      lines.push('The headline is Prose Minion\'s count: the analysis gave none that could be checked.');
    }
    add(replaced.titles, `${plural(replaced.titles, 'section title')} in the analysis ${were(replaced.titles)} replaced with a plain one.`);
    add(clipped, `${plural(clipped, 'part')} of the analysis ${were(clipped)} shortened.`);
  }
  if (result.leftOutMessage) {
    lines.push(result.leftOutMessage);
  }
  return lines;
}
