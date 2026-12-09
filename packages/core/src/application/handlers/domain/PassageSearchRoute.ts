/**
 * Passage Search's sidebar routes (ADR 2026-11-20 D15). Owned by
 * `SearchHandler`, which registers it; split out so the handler holds only
 * the registration.
 *
 * The newest estimate has a host-minted planId. Run spends it once. A retry
 * also names the held resultId. The host rechecks its missing chunks and price
 * under the run slot, then dispatches only if the plan key still matches.
 *
 * Report export, open-instance, retries and organizing use the host's held
 * result. Only ids and the instance number come from the webview. A new result
 * replaces its predecessor. Stop returns partial work and disposal aborts the
 * run without posting a result.
 *
 * Logs carry ids, counts and fault kinds only (D22): never the question, a
 * quote, a note, a label, a path or a pattern. A thrown error's message is
 * not logged, since it could quote what it was reading.
 */

import {
  MessageType,
  PassageSearchExtensionToWebviewMessage,
  PassageSearchOpenInstanceMessage,
  PassageSearchOrganizePlanRequestMessage,
  PassageSearchOrganizeRunMessage,
  PassageSearchCopyReportMessage,
  PassageSearchSaveReportMessage,
  PassageSearchPlanRequestMessage,
  PassageSearchResultView,
  PassageSearchRunMessage,
  PassageSearchStopMessage
} from '@messages';
import type { FileSystem, LogSink, ShellService, Workspace } from '@/platform';
import type { PassageSearchRequest } from '@/application/services/passageSearch/PassageSearchRequest';
import type { PassageSearchEngine } from '@/application/services/passageSearch/PassageSearchEngine';
import type { PassageSearchPlan, PassageSearchResult } from '@services/search/passage/PassageSearchContracts';
import type { PassageSearchOrganizePlan } from '@services/search/passage/PassageSearchOrganizer';
import { MessageTransport } from '@handlers/MessageHandlerContracts';
import { MessageRouter } from '../MessageRouter';
import { PassageSearchReportExport, type PassageSearchReportOutcome } from './PassageSearchReportExport';
import {
  passageSearchEstimateView,
  passageSearchOrganizeEstimateView,
  passageSearchReadsCutShort,
  passageSearchRequestOf,
  passageSearchResultView
} from './PassageSearchViews';

const LOG = '[PassageSearchRoute]';
const SOURCE = 'extension.search.passage';
/** The longest id read from the webview; its own are far shorter. */
const ID_CHARACTERS = 200;

/** The route's own refusals, in host words. A plan the engine refuses carries the engine's words. */
export const PASSAGE_SEARCH_ROUTE_WORDS = {
  malformed: 'That search request could not be read. Try again.',
  superseded: 'A newer estimate replaced this one.',
  'plan-failed': 'The search could not be estimated. Try again.',
  'plan-expired': 'That estimate is no longer current, so nothing was sent. Estimate again, then run.',
  busy: 'A passage search is already running. Stop it, or wait for it to finish.',
  'run-failed': 'The search failed before it could finish, and nothing was kept. Try again.',
  'price-changed': 'The retry estimate changed, so nothing was sent. Estimate the failed reads again.',
  'retry-failed': 'The retry could not finish. Your earlier results are still available.',
  'retry-stopped': 'Stopped before retrying. Your earlier results are still available.',
  'result-expired': 'These results are no longer held. Run the search again.',
  'cannot-organize': 'These results cannot be organized.',
  'organize-failed': 'The results could not be organized. They are as they were.',
  'no-instance': 'That instance is not in these results.',
  'nothing-to-open': 'This instance is in text that has no saved file to open.',
  'open-failed': 'The file could not be opened.',
  'copy-failed': 'The report could not be copied.',
  'no-workspace': 'Open a workspace folder before saving a report.',
  'save-failed': 'The report could not be saved.'
} as const;

type RouteRefusal = keyof typeof PASSAGE_SEARCH_ROUTE_WORDS;

export interface PassageSearchRouteDeps {
  readonly engine: PassageSearchEngine;
  readonly shell: Pick<ShellService, 'openFileInEditor' | 'copyToClipboard'>;
  readonly fileSystem: Pick<FileSystem, 'createDirectory' | 'writeFile'>;
  readonly workspace: Pick<Workspace, 'workspaceFolders'>;
  /** The clock a saved report is named by; a test fixes it. */
  readonly now?: () => Date;
}

interface HeldResult {
  readonly request: PassageSearchRequest;
  readonly resultId: string;
  readonly result: PassageSearchResult;
  /** The display-safe snapshot the webview was sent, and the one a report is written from. */
  readonly view: PassageSearchResultView;
  readonly canOrganize: boolean;
}

const idOf = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 && value.length <= ID_CHARACTERS ? value : undefined;

const payloadOf = (message: { payload?: unknown }): Record<string, unknown> =>
  (typeof message.payload === 'object' && message.payload !== null ? message.payload : {}) as Record<string, unknown>;

/** A thrown value's kind, for a log: never its message. */
const faultKindOf = (error: unknown): string => (error instanceof Error ? error.name : typeof error);

export class PassageSearchRoute {
  private readonly idPrefix = Math.random().toString(36).slice(2, 10);
  private minted = 0;
  /** Counts plan requests, so only the newest one's plan is held. */
  private planRequests = 0;
  private plan?: { readonly planId: string; readonly plan: PassageSearchPlan; readonly request: PassageSearchRequest; readonly resultId?: string };
  private running?: { readonly requestId: string; readonly controller: AbortController };
  private held?: HeldResult;
  private organizePlan?: { readonly organizePlanId: string; readonly resultId: string; readonly plan: PassageSearchOrganizePlan };
  private disposed = false;
  private readonly reports: PassageSearchReportExport;

  constructor(
    private readonly deps: PassageSearchRouteDeps,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink
  ) {
    this.reports = new PassageSearchReportExport(deps, outputChannel);
  }

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.PASSAGE_SEARCH_PLAN_REQUEST, this.handlePlanRequest.bind(this));
    router.register(MessageType.PASSAGE_SEARCH_RUN, this.handleRun.bind(this));
    router.register(MessageType.PASSAGE_SEARCH_STOP, this.handleStop.bind(this));
    router.register(MessageType.PASSAGE_SEARCH_OPEN_INSTANCE, this.handleOpenInstance.bind(this));
    router.register(MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN_REQUEST, this.handleOrganizePlanRequest.bind(this));
    router.register(MessageType.PASSAGE_SEARCH_ORGANIZE_RUN, this.handleOrganizeRun.bind(this));
    router.register(MessageType.PASSAGE_SEARCH_COPY_REPORT, this.handleCopyReport.bind(this));
    router.register(MessageType.PASSAGE_SEARCH_SAVE_REPORT, this.handleSaveReport.bind(this));
  }

  /** The webview is gone: stop a running search, and hold nothing. */
  dispose(): void {
    this.disposed = true;
    if (this.running) {
      this.outputChannel.appendLine(`${LOG} Stopped a running search: the view closed.`);
      this.running.controller.abort();
    }
    this.plan = undefined;
    this.held = undefined;
    this.organizePlan = undefined;
  }

  async handlePlanRequest(message: PassageSearchPlanRequestMessage): Promise<void> {
    const payload = payloadOf(message);
    const requestId = idOf(payload.requestId);
    if (!requestId) {
      this.outputChannel.appendLine(`${LOG} Ignored a plan request with no request id.`);
      return;
    }
    if (this.running) {
      this.refusePlan(requestId, 'busy');
      return;
    }
    // A new plan request drops the old plan, before anything awaits.
    const order = ++this.planRequests;
    this.plan = undefined;
    // A retry names only the host-held result. Ignore any question or scopes sent alongside it.
    const retry = 'resultId' in payload ? this.held : undefined;
    if ('resultId' in payload && (!retry || retry.resultId !== payload.resultId)) {
      this.refusePlan(requestId, 'result-expired');
      return;
    }
    const request = retry ? retry.request : passageSearchRequestOf(payload);
    if (!request) {
      this.refusePlan(requestId, 'malformed');
      return;
    }
    let outcome;
    try {
      outcome = retry ? await this.deps.engine.planRetry(retry.result, request) : await this.deps.engine.plan(request);
    } catch (error) {
      this.outputChannel.appendLine(`${LOG} Planning failed (${faultKindOf(error)}).`);
      this.refusePlan(requestId, 'plan-failed');
      return;
    }
    if (order !== this.planRequests) {
      this.refusePlan(requestId, 'superseded');
      return;
    }
    if (retry && this.held !== retry) {
      this.refusePlan(requestId, 'result-expired');
      return;
    }
    if (outcome.kind === 'refused') {
      this.outputChannel.appendLine(`${LOG} Plan refused (${outcome.refusal.reason}).`);
      this.send({
        type: MessageType.PASSAGE_SEARCH_PLAN,
        payload: { requestId, status: 'refused', reason: outcome.refusal.reason, message: outcome.refusal.message }
      });
      return;
    }
    if (this.disposed) {
      return;
    }
    const planId = this.mint('plan');
    this.plan = { planId, plan: outcome.plan, request, resultId: retry?.resultId };
    const { estimate } = outcome.plan;
    this.outputChannel.appendLine(`${LOG} Plan ${planId} held: ${estimate.files} file(s), ${estimate.calls} call(s).`);
    this.send({
      type: MessageType.PASSAGE_SEARCH_PLAN,
      payload: { requestId, status: 'planned', planId, estimate: passageSearchEstimateView(estimate) }
    });
  }

  async handleRun(message: PassageSearchRunMessage): Promise<void> {
    const payload = payloadOf(message);
    const requestId = idOf(payload.requestId);
    if (!requestId) {
      this.outputChannel.appendLine(`${LOG} Ignored a run with no request id.`);
      return;
    }
    if (this.running) {
      this.refuseRun(requestId, 'busy');
      return;
    }
    const held = this.plan;
    const retry = this.held;
    if (!held || held.planId !== payload.planId || held.resultId !== payload.resultId || (held.resultId && held.resultId !== retry?.resultId)) {
      this.refuseRun(requestId, 'plan-expired');
      return;
    }
    // The plan is spent whether the run finishes or is stopped, and an estimate still being made is not this run's.
    this.plan = undefined;
    this.planRequests += 1;
    if (!held.resultId) {
      this.held = undefined;
    }
    this.organizePlan = undefined;
    const controller = new AbortController();
    this.running = { requestId, controller };
    this.outputChannel.appendLine(`${LOG} Run of plan ${held.planId} started: ${held.plan.estimate.calls} call(s).`);
    try {
      let plan = held.plan;
      if (held.resultId && retry) {
        // Own the run slot while rechecking the sources and price. Stop may arrive during either.
        const current = await this.deps.engine.planRetry(retry.result, held.request);
        if (controller.signal.aborted) {
          this.refuseRun(requestId, 'retry-stopped');
          return;
        }
        if (current.kind === 'refused') {
          this.send({ type: MessageType.PASSAGE_SEARCH_RESULT, payload: { requestId, status: 'refused', ...current.refusal } });
          return;
        }
        if (current.plan.planKey !== plan.planKey) {
          this.refuseRun(requestId, 'price-changed');
          return;
        }
        plan = current.plan;
      }
      const result = await this.deps.engine.run(plan, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (this.disposed) {
            return;
          }
          this.send({
            type: MessageType.PASSAGE_SEARCH_PROGRESS,
            payload: { requestId, calls: { planned: progress.calls.planned, done: progress.calls.done }, found: progress.found }
          });
        }
      });
      this.finish(requestId, result, held.request, !!held.resultId);
    } catch (error) {
      this.outputChannel.appendLine(`${LOG} Run failed (${faultKindOf(error)}).`);
      this.refuseRun(requestId, held.resultId ? 'retry-failed' : 'run-failed');
    } finally {
      this.running = undefined;
    }
  }

  async handleStop(message: PassageSearchStopMessage): Promise<void> {
    const requestId = idOf(payloadOf(message).requestId);
    if (!requestId || this.running?.requestId !== requestId) {
      return;
    }
    this.outputChannel.appendLine(`${LOG} Stop asked.`);
    this.running.controller.abort();
  }

  async handleOpenInstance(message: PassageSearchOpenInstanceMessage): Promise<void> {
    const payload = payloadOf(message);
    const requestId = idOf(payload.requestId);
    if (!requestId) {
      this.outputChannel.appendLine(`${LOG} Ignored an open with no request id.`);
      return;
    }
    const held = this.held;
    if (!held || held.resultId !== payload.resultId) {
      this.refuseOpen(requestId, 'result-expired');
      return;
    }
    // The instance is named by its number alone; a path the webview sent would never be read.
    const instance = typeof payload.instance === 'number' ? held.result.instances.find((found) => found.number === payload.instance) : undefined;
    if (!instance) {
      this.refuseOpen(requestId, 'no-instance');
      return;
    }
    const file = held.result.files.planned.find((planned) => planned.key === instance.file);
    if (!file?.absolutePath) {
      this.refuseOpen(requestId, 'nothing-to-open');
      return;
    }
    try {
      // A line counted within a selection alone is not the document's, so the file opens without one.
      await this.deps.shell.openFileInEditor(file.absolutePath, file.lines === 'document' ? { line: instance.line } : {});
    } catch (error) {
      this.outputChannel.appendLine(`${LOG} Open failed (${faultKindOf(error)}).`);
      this.refuseOpen(requestId, 'open-failed');
      return;
    }
    this.send({ type: MessageType.PASSAGE_SEARCH_OPEN_INSTANCE_RESULT, payload: { requestId, status: 'opened' } });
  }

  async handleOrganizePlanRequest(message: PassageSearchOrganizePlanRequestMessage): Promise<void> {
    const payload = payloadOf(message);
    const requestId = idOf(payload.requestId);
    if (!requestId) {
      this.outputChannel.appendLine(`${LOG} Ignored an organize plan request with no request id.`);
      return;
    }
    if (this.running) {
      this.refuseOrganizePlan(requestId, 'busy');
      return;
    }
    const held = this.held;
    if (!held || held.resultId !== payload.resultId) {
      this.refuseOrganizePlan(requestId, 'result-expired');
      return;
    }
    if (!held.canOrganize) {
      this.refuseOrganizePlan(requestId, 'cannot-organize');
      return;
    }
    this.organizePlan = undefined;
    let outcome;
    try {
      outcome = await this.deps.engine.planOrganize(held.result);
    } catch (error) {
      this.outputChannel.appendLine(`${LOG} Organize planning failed (${faultKindOf(error)}).`);
      this.refuseOrganizePlan(requestId, 'plan-failed');
      return;
    }
    if (this.held !== held) {
      this.refuseOrganizePlan(requestId, 'result-expired');
      return;
    }
    if (outcome.kind === 'unavailable') {
      this.outputChannel.appendLine(`${LOG} Organize plan unavailable.`);
      this.send({
        type: MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN,
        payload: { requestId, status: 'refused', reason: 'unavailable', message: outcome.message }
      });
      return;
    }
    const organizePlanId = this.mint('organize');
    this.organizePlan = { organizePlanId, resultId: held.resultId, plan: outcome.plan };
    this.outputChannel.appendLine(`${LOG} Organize plan ${organizePlanId} held: ${outcome.plan.instances.read} of ${outcome.plan.instances.of} instance(s).`);
    this.send({
      type: MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN,
      payload: { requestId, status: 'planned', resultId: held.resultId, organizePlanId, estimate: passageSearchOrganizeEstimateView(outcome.plan) }
    });
  }

  async handleOrganizeRun(message: PassageSearchOrganizeRunMessage): Promise<void> {
    const payload = payloadOf(message);
    const requestId = idOf(payload.requestId);
    if (!requestId) {
      this.outputChannel.appendLine(`${LOG} Ignored an organize run with no request id.`);
      return;
    }
    if (this.running) {
      this.refuseRun(requestId, 'busy');
      return;
    }
    const held = this.held;
    const priced = this.organizePlan;
    if (!held || !priced || held.resultId !== payload.resultId || priced.resultId !== held.resultId || priced.organizePlanId !== payload.organizePlanId) {
      this.refuseRun(requestId, 'plan-expired');
      return;
    }
    this.organizePlan = undefined;
    const controller = new AbortController();
    this.running = { requestId, controller };
    this.outputChannel.appendLine(`${LOG} Organizing pass ${priced.organizePlanId} started.`);
    try {
      const organized = await this.deps.engine.organize(held.result, priced.plan, { signal: controller.signal });
      this.finish(requestId, organized, held.request, held.canOrganize);
    } catch (error) {
      this.outputChannel.appendLine(`${LOG} Organizing failed (${faultKindOf(error)}).`);
      this.refuseRun(requestId, 'organize-failed');
    } finally {
      this.running = undefined;
    }
  }

  async handleCopyReport(message: PassageSearchCopyReportMessage): Promise<void> {
    await this.exportReport(message, (view) => this.reports.copy(view));
  }

  async handleSaveReport(message: PassageSearchSaveReportMessage): Promise<void> {
    await this.exportReport(message, (view) => this.reports.save(view));
  }

  /** A report is written from the held snapshot the id names, or not at all: nothing the webview sends is its text. */
  private async exportReport(
    message: { payload?: unknown },
    write: (view: PassageSearchResultView) => Promise<PassageSearchReportOutcome>
  ): Promise<void> {
    const payload = payloadOf(message);
    const requestId = idOf(payload.requestId);
    if (!requestId) {
      this.outputChannel.appendLine(`${LOG} Ignored a report request with no request id.`);
      return;
    }
    const held = this.held;
    if (!held || held.resultId !== payload.resultId) {
      this.refuseReport(requestId, 'result-expired');
      return;
    }
    const outcome = await write(held.view);
    if (outcome.status === 'failed') {
      this.refuseReport(requestId, outcome.reason);
      return;
    }
    this.send({ type: MessageType.PASSAGE_SEARCH_REPORT_RESULT, payload: { requestId, ...outcome } });
  }

  /** Hold the result as the newest, and post it. Nothing is held or posted for a view that is gone. */
  private finish(requestId: string, result: PassageSearchResult, request: PassageSearchRequest, offerOrganize = false): void {
    if (this.disposed) {
      return;
    }
    // A merge invalidates any earlier analysis. Offer a fresh pass even if all reads now answered.
    const canOrganize = (offerOrganize || passageSearchReadsCutShort(result)) && result.instances.length > 0
      && !result.analysis && this.deps.engine.organizerAvailable();
    const resultId = this.mint('result');
    const view = passageSearchResultView(result, resultId, canOrganize);
    this.held = { resultId, result, view, canOrganize, request };
    this.outputChannel.appendLine(
      `${LOG} Result ${resultId} held (${result.ended}): ${result.instances.length} instance(s), ` +
      `${result.calls.answered} of ${result.calls.planned} call(s) answered, ${result.calls.unsent} unsent, ${result.calls.tooLarge} too large, ${result.requests} request(s), ` +
      `analysis ${result.analysis ? 'present' : 'absent'}.`
    );
    this.send({
      type: MessageType.PASSAGE_SEARCH_RESULT,
      payload: { requestId, status: 'finished', result: view }
    });
  }

  private mint(kind: string): string {
    this.minted += 1;
    return `${kind}-${this.idPrefix}-${this.minted}`;
  }

  private refusePlan(requestId: string, reason: RouteRefusal): void {
    this.outputChannel.appendLine(`${LOG} Plan request refused (${reason}).`);
    this.send({ type: MessageType.PASSAGE_SEARCH_PLAN, payload: { requestId, status: 'refused', reason, message: PASSAGE_SEARCH_ROUTE_WORDS[reason] } });
  }

  private refuseRun(requestId: string, reason: RouteRefusal): void {
    this.outputChannel.appendLine(`${LOG} Run refused (${reason}).`);
    this.send({ type: MessageType.PASSAGE_SEARCH_RESULT, payload: { requestId, status: 'refused', reason, message: PASSAGE_SEARCH_ROUTE_WORDS[reason] } });
  }

  private refuseOrganizePlan(requestId: string, reason: RouteRefusal): void {
    this.outputChannel.appendLine(`${LOG} Organize plan refused (${reason}).`);
    this.send({ type: MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN, payload: { requestId, status: 'refused', reason, message: PASSAGE_SEARCH_ROUTE_WORDS[reason] } });
  }

  private refuseReport(requestId: string, reason: RouteRefusal): void {
    this.outputChannel.appendLine(`${LOG} Report refused (${reason}).`);
    this.send({ type: MessageType.PASSAGE_SEARCH_REPORT_RESULT, payload: { requestId, status: 'refused', message: PASSAGE_SEARCH_ROUTE_WORDS[reason] } });
  }

  private refuseOpen(requestId: string, reason: RouteRefusal): void {
    this.outputChannel.appendLine(`${LOG} Open refused (${reason}).`);
    this.send({ type: MessageType.PASSAGE_SEARCH_OPEN_INSTANCE_RESULT, payload: { requestId, status: 'refused', message: PASSAGE_SEARCH_ROUTE_WORDS[reason] } });
  }

  private send(message: Pick<PassageSearchExtensionToWebviewMessage, 'type' | 'payload'>): void {
    if (this.disposed) {
      return;
    }
    void this.postMessage({ ...message, source: SOURCE, timestamp: Date.now() } as PassageSearchExtensionToWebviewMessage);
  }
}
