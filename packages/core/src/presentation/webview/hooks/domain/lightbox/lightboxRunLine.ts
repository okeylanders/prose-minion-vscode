/**
 * The run line: what its button says and does (ADR 2026-10-19 D6, D8).
 * Pure: no React, no transport.
 *
 * Before any run it states the call count and the estimated cost, warns
 * when the text is book-sized, and is disabled with the reason when a call
 * would not fit the model's window. While a run is in flight it counts the
 * calls back and offers Stop. Afterwards it counts the quotes checked and
 * withheld, and offers the next run. The writer's words (Slice 4I, epic
 * decision 41): "Run AI analyses" before any, "Finish" when a call with a
 * lens on is not back yet (stopped, failed, or never run), and "Re-analyze"
 * when every one landed; all three keep the primary style. Once a call has
 * landed, "Finish" runs only the rest, so "Re-analyze all" sits beside it, a
 * secondary press that runs every call again (Slice 4M, epic decision 53).
 * Each press carries its own cost and its own reason. It says how many
 * lenses are stale after the text changed (D4), and how many earlier
 * readings a later call did not replace (Slice 4J). Every figure comes from the
 * host's estimate and board. The Opinion (Slice 4D) is priced "up to" its
 * digest's bound, and the cost note says so; while it is the one call out,
 * the line says it is weighing the board.
 *
 * Everything is the board's own (PR #149 F-03): an estimate for another
 * board is no estimate ("Estimating the cost…", nothing to press), and Stop
 * and the groups being read come from the board's own run, never from a
 * token another board's progress carried.
 */

import type {
  LightboxActiveRun,
  LightboxBoard,
  LightboxCallEstimate,
  LightboxLensId,
  LightboxReadingGroupId,
  LightboxRunEstimate,
  LightboxRunProgress,
  LightboxRunScope
} from '@messages';
import { LIGHTBOX_BOARD_GROUP, lightboxLensLabel, lightboxRereadLenses } from '@shared/constants/lightbox';
import { lightboxQuoteTally, lightboxStaleLensCount, pluralize } from '@hooks/domain/lightbox/lightboxReadings';
import { lightboxEarlierLensCount } from '@shared/constants/lightboxProvenance';

export type LightboxRunLineStatus = 'estimating' | 'idle' | 'running' | 'done' | 'stopped' | 'none';

/** Why no other press can start while a run is in flight or starting (Slice 4I: every Analyze and Run says it too). */
export const LIGHTBOX_RUN_BUSY = 'An analysis is running. Stop it, or wait for it to finish.';
/** Why nothing can be pressed without an API key. */
export const LIGHTBOX_RUN_NO_KEY = 'Add an OpenRouter API key in Settings to run AI analyses.';

/**
 * The run line's presses: every call, the calls not back yet, every call
 * again (Slice 4I); and beside Finish, every call again (Slice 4M).
 */
export type LightboxRunLineLabel = 'Run AI analyses' | 'Finish' | 'Re-analyze' | 'Re-analyze all';

/** The id of the run line's reason, which a press that cannot run is described by. */
export const LIGHTBOX_RUN_REASON_ID = 'pm-lb-run-reason';

export interface LightboxRunLineAction {
  label: LightboxRunLineLabel;
  scope: LightboxRunScope;
  /** "3 calls · est. $0.04". */
  cost: string;
  disabled: boolean;
  reason?: string;
}

export interface LightboxRunLineView {
  status: LightboxRunLineStatus;
  note: string;
  /** The book-sized warning: the press is still allowed. */
  warning?: string;
  /** The primary press: Run AI analyses, Finish or Re-analyze. */
  action?: LightboxRunLineAction;
  /**
   * Beside Finish once a call has landed: "Re-analyze all", every call
   * again (Slice 4M, epic decision 53). Absent while nothing has landed,
   * when Finish already runs every call.
   */
  secondaryAction?: LightboxRunLineAction;
  /** The token Stop sends; absent until the host names the run. */
  stopToken?: string;
  /** A refusal or other message from the host, writer-facing. */
  notice?: string;
}

export interface LightboxRunLineInput {
  board: LightboxBoard;
  /** `undefined` until the host answers; `null` when there is nothing to estimate. */
  estimate: LightboxRunEstimate | null | undefined;
  /** The latest progress for this board: its run's, or a refusal of a press on it. */
  progress?: LightboxRunProgress | null;
  /** The board's run in flight, by its token. */
  activeRun?: LightboxActiveRun | null;
  /** The press was sent and the host has not answered yet. */
  awaitingStart: boolean;
  providerPaused: boolean;
}

/** "$0.04", or "< $0.01" for a cost that rounds to nothing. */
export function formatLightboxCost(usd: number): string {
  return usd > 0 && usd < 0.005 ? '< $0.01' : `$${usd.toFixed(2)}`;
}

/** `THINKING_PRICE_NOTE` as a part of a cost line. */
export const LIGHTBOX_THINKING_NOTE = 'thinking can cost more';

/** The cost line for some calls: their count, then the estimate or why there is none. */
export function lightboxCallsNote(calls: readonly LightboxCallEstimate[]): string {
  const count = pluralize(calls.length, 'call');
  if (calls.length === 0) {
    return 'measure only · free';
  }
  const costs = calls.map((call) => call.costUsd);
  const cost = costs.every((value) => value !== undefined)
    ? `est. ${formatLightboxCost(costs.reduce<number>((sum, value) => sum + (value as number), 0))}`
    : 'cost unavailable';
  const unknown = calls.some((call) => call.fit === 'unknown') ? ' · model window unknown' : '';
  // The Opinion's digest is built when it starts, so its call is priced at the digest's bound (Slice 4D).
  const bound = calls.some((call) => call.inputBound === 'digest')
    ? calls.length === 1 ? ' · up to its digest bound' : ' · the Opinion up to its digest bound'
    : '';
  // The price counts typical thinking only (addendum 2026-12-22 T6).
  const thinking = costs.every((value) => value !== undefined) ? ` · ${LIGHTBOX_THINKING_NOTE}` : '';
  return `${count} · ${cost}${thinking}${unknown}${bound}`;
}

/**
 * Why one call would not fit the model's window, in the call's own name
 * ("Call B would send about …"): a press that leaves out the call the host's
 * reason names says this instead (Slice 4M), as a call's Run does (Slice 4I).
 */
export function lightboxCallTooLargeReason(
  call: Pick<LightboxCallEstimate, 'group' | 'inputTokens' | 'reservedOutputTokens'>,
  estimate: Pick<LightboxRunEstimate, 'model' | 'contextLength'> | null | undefined
): string {
  const window = (estimate?.contextLength ?? 0).toLocaleString('en-US');
  return `Call ${call.group} would send about ${call.inputTokens.toLocaleString('en-US')} tokens and reserve ` +
    `${call.reservedOutputTokens.toLocaleString('en-US')} for the reply, more than ` +
    `${estimate?.model ?? 'the Lightbox model'}'s ${window}-token window allows.`;
}

/** A reason under the run line, by its id. */
export interface LightboxRunLineReason {
  id: string;
  text: string;
}

/** The reasons under the run line, each said once, and the one each press is described by. */
export interface LightboxRunLineReasons {
  shown: LightboxRunLineReason[];
  action?: string;
  secondaryAction?: string;
}

/**
 * Each press's reason, said once under the run line (Slice 4M). A reason
 * that holds for every press it stands under (one press, or no key for
 * both) is said as it is; when Finish and Re-analyze all cannot run for
 * different reasons, or only one of them cannot, each reason is led by its
 * press's label, so it never reads as the other press's.
 */
export function lightboxRunLineReasons(view: Pick<LightboxRunLineView, 'action' | 'secondaryAction'>): LightboxRunLineReasons {
  const first = view.action?.reason;
  const second = view.secondaryAction?.reason;
  if (second === undefined || second === first) {
    return first === undefined
      ? { shown: [] }
      : {
        shown: [{ id: LIGHTBOX_RUN_REASON_ID, text: first }],
        action: LIGHTBOX_RUN_REASON_ID,
        ...(second !== undefined ? { secondaryAction: LIGHTBOX_RUN_REASON_ID } : {})
      };
  }
  const secondId = `${LIGHTBOX_RUN_REASON_ID}-all`;
  const led = (action: LightboxRunLineAction | undefined, reason: string) => `${action?.label ?? ''}: ${reason}`;
  return {
    shown: [
      ...(first !== undefined ? [{ id: LIGHTBOX_RUN_REASON_ID, text: led(view.action, first) }] : []),
      { id: secondId, text: led(view.secondaryAction, second) }
    ],
    ...(first !== undefined ? { action: LIGHTBOX_RUN_REASON_ID } : {}),
    secondaryAction: secondId
  };
}

/** What a tile's "Re-analyze this tile" would cost. */
export function lightboxRereadNote(
  estimate: LightboxRunEstimate | null | undefined,
  lens: LightboxLensId,
  lensesOff: readonly LightboxLensId[] = []
): string | undefined {
  const call = rereadCall(estimate, lens, lensesOff);
  return call ? lightboxCallsNote([call]) : undefined;
}

export interface LightboxRereadInput {
  /** The current board's estimate (`undefined` while it is being asked for). */
  estimate: LightboxRunEstimate | null | undefined;
  lens: LightboxLensId;
  lensesOff: readonly LightboxLensId[];
  providerPaused: boolean;
  /** A reading of this board is in flight or being started. */
  running: boolean;
}

/**
 * Whether a tile's "Re-read" can run now (PR #149 F-08): its lens must be on,
 * and the current estimate must price a call for that lens alone that fits
 * the model's window. Otherwise the press is disabled with the reason, not
 * offered only for the host to refuse it.
 */
export function lightboxRereadAvailability(input: LightboxRereadInput): { note?: string; reason?: string } {
  const { estimate, lens } = input;
  if (input.providerPaused) {
    return { reason: LIGHTBOX_RUN_NO_KEY };
  }
  if (input.running) {
    return { reason: LIGHTBOX_RUN_BUSY };
  }
  if (input.lensesOff.includes(lens)) {
    return { reason: `The ${lightboxLensLabel(lens)} lens is off. Turn it on in the rail to re-analyze this tile.` };
  }
  if (estimate === undefined) {
    return { reason: 'Estimating the cost…' };
  }
  const call = rereadCall(estimate, lens, input.lensesOff);
  if (!call) {
    return { reason: 'This tile cannot be re-analyzed until the board is estimated.' };
  }
  if (call.fit === 'too-large') {
    const window = (estimate?.contextLength ?? 0).toLocaleString('en-US');
    return {
      reason: `Re-analyzing this tile would send about ${call.inputTokens.toLocaleString('en-US')} tokens and reserve ` +
        `${call.reservedOutputTokens.toLocaleString('en-US')} for the reply, more than ` +
        `${estimate?.model ?? 'the Lightbox model'}'s ${window}-token window allows.`
    };
  }
  return { note: lightboxCallsNote([call]) };
}

/**
 * The estimate of what "Re-read" sends for `lens`: the call the host priced
 * for exactly the lenses it reads with this one (`lightboxRereadLenses`:
 * template and summary are read together, Slice 4C).
 */
function rereadCall(
  estimate: LightboxRunEstimate | null | undefined,
  lens: LightboxLensId,
  lensesOff: readonly LightboxLensId[]
): LightboxCallEstimate | undefined {
  const lenses = lightboxRereadLenses(lens, lensesOff);
  return estimate?.rereads.find((candidate) =>
    candidate.lenses.length === lenses.length && candidate.lenses.every((entry, index) => entry === lenses[index]));
}

export function buildLightboxRunLine(input: LightboxRunLineInput): LightboxRunLineView {
  const { board, providerPaused } = input;
  const activeRun = input.activeRun?.boardId === board.boardId ? input.activeRun : null;
  const progress = input.progress?.boardId === board.boardId ? input.progress : null;
  const notice = progress?.phase === 'refused' ? progress.message : undefined;
  // Another board's estimate prices nothing here.
  const estimate = input.estimate && input.estimate.boardId !== board.boardId ? undefined : input.estimate;
  const running = board.readings.filter((group) => group.status === 'running');

  if (running.length > 0 || input.awaitingStart) {
    const groups = activeRun?.groups.length ? activeRun.groups : running.map((group) => group.group);
    const back = groups.length - running.length;
    // The Opinion runs last, once the others are back (Slice 4D), or alone, on the board as it stands (Slice 4I).
    const weighing = running.length === 1 && running[0].group === LIGHTBOX_BOARD_GROUP;
    return {
      status: 'running',
      note: running.length === 0
        ? 'Starting…'
        : `${weighing ? 'Weighing the board for the Opinion…' : 'Analyzing…'} ${back} of ${pluralize(groups.length, 'call')} back`,
      ...(activeRun && running.length > 0 ? { stopToken: activeRun.token } : {})
    };
  }

  if (estimate === undefined) {
    // The button keeps its place, disabled, until the host has priced the press.
    return {
      status: 'estimating',
      note: 'Estimating the cost…',
      action: { label: 'Run AI analyses', scope: { mode: 'all' }, cost: '', disabled: true },
      ...(notice ? { notice } : {})
    };
  }
  const planned = estimate?.groups ?? [];
  if (planned.length === 0) {
    return { status: 'none', note: 'measure only · free', ...(notice ? { notice } : {}) };
  }

  const statusOf = (group: LightboxReadingGroupId) => board.readings.find((reading) => reading.group === group)?.status;
  const ran = board.readings.some((group) => group.status !== 'not-run');
  const rest = planned.filter((call) => statusOf(call.group) !== 'ok');
  const stopped = board.readings.some((group) => group.status === 'cancelled');
  const warning = estimate?.bookSized
    ? `Book-sized: ${estimate.sourceWords.toLocaleString('en-US')} words`
    : undefined;

  // The host's reason names the largest call that does not fit. A press that makes every such call says
  // it; Finish can leave one out (a call that landed before the window shrank), and then names its own.
  const tooLargeReason = (calls: readonly LightboxCallEstimate[]): string | undefined => {
    const tooLarge = calls.find((call) => call.fit === 'too-large');
    if (!tooLarge) {
      return undefined;
    }
    const makesEvery = planned.every((call) => call.fit !== 'too-large' || calls.includes(call));
    return makesEvery
      ? estimate?.reason ?? 'A call is too large for the model\'s window.'
      : lightboxCallTooLargeReason(tooLarge, estimate);
  };
  const action = (label: LightboxRunLineAction['label'], scope: LightboxRunScope, calls: readonly LightboxCallEstimate[]): LightboxRunLineAction => {
    const reason = providerPaused ? LIGHTBOX_RUN_NO_KEY : tooLargeReason(calls);
    return { label, scope, cost: lightboxCallsNote(calls), disabled: reason !== undefined, ...(reason ? { reason } : {}) };
  };

  if (!ran) {
    return {
      status: 'idle',
      note: lightboxCallsNote(planned),
      ...(warning ? { warning } : {}),
      action: action('Run AI analyses', { mode: 'all' }, planned),
      ...(notice ? { notice } : {})
    };
  }

  const tally = lightboxQuoteTally(board);
  const parts = [
    `${pluralize(tally.checked, 'quote')} checked`,
    `${tally.withheld.toLocaleString('en-US')} withheld`,
    pluralize(tally.calls, 'call')
  ];
  if (tally.failed > 0) {
    parts.push(`${pluralize(tally.failed, 'group')} failed`);
  }
  if (stopped) {
    parts.push('stopped, finished groups kept');
  }
  const stale = lightboxStaleLensCount(board);
  if (stale > 0) {
    parts.push(`${pluralize(stale, 'lens', 'lenses')} stale`);
  }
  // Slice 4J: readings a later call did not replace stay, and the line counts them.
  const earlier = lightboxEarlierLensCount(board.readings);
  if (earlier > 0) {
    parts.push(`${pluralize(earlier, 'earlier reading')} kept`);
  }
  const note = parts.join(' · ');
  if (rest.length > 0) {
    // Slice 4M (decision 53): once a call has landed, Finish runs only the rest, so every call again sits
    // beside it. Until one lands, Finish already runs every call, and a second press would repeat it.
    const landed = rest.length < planned.length;
    return {
      status: stopped ? 'stopped' : 'done',
      note,
      ...(warning ? { warning } : {}),
      action: action('Finish', { mode: 'rest' }, rest),
      ...(landed ? { secondaryAction: action('Re-analyze all', { mode: 'all' }, planned) } : {}),
      ...(notice ? { notice } : {})
    };
  }
  return {
    status: 'done',
    note,
    ...(warning ? { warning } : {}),
    action: action('Re-analyze', { mode: 'all' }, planned),
    ...(notice ? { notice } : {})
  };
}
