/** The card confirms the very gesture the commands would run (ADR 2026-10-21, 2026-12-15). */
import { createHash } from 'crypto';
import {
  DRAFT_EDIT_LANGUAGE_IDS, type DraftEditModelEstimate, type DraftEditRunApproval, type DraftEditRunEstimate,
  type DraftEditRunRefusal, type DraftEditRunRequest, type DraftEditRunResult, type DraftEditRunStarter,
  type DraftEditUseCase
} from '@prose-minion/core';
import {
  proofreadFlagPass, withProofreadGesture, type ProofreadPassSettings, type ProofreadEditorSnapshot, type ProofreadCommandHost
} from './proofreadCommands';
import { craftFlagsPass, withCraftFlagsGesture, type CraftPassSettings, type CraftFlagsRunner } from './craftFlagsCommands';

export interface DraftEditBuffer {
  /** One open document lifetime, even when the URI and version are reused. */
  readonly lifetime: string;
  read(): ProofreadEditorSnapshot | undefined;
}

export interface PricedDraftEditHost extends ProofreadPassSettings, CraftPassSettings, Pick<ProofreadCommandHost, 'withProgress'> {
  canonicalUri(uri: string): string;
  openBuffer(uri: string, beside: boolean): Promise<DraftEditBuffer | undefined>;
  priceCurrent(scope: 'proofread' | 'craft', quote: DraftEditModelEstimate): boolean;
}

type Visit = DraftEditRunEstimate | DraftEditRunResult;

function withdrawn(approval?: DraftEditRunApproval): boolean {
  return !!approval && (approval.signal.aborted || !approval.stillAuthorized());
}

/** The key stays opaque to the webview. Include even changes which cancel each other out in the USD total. */
function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/** Convert one-based inclusive excerpt lines to an exact, unambiguous selection in the opened buffer. */
function verifiedRange(text: string, source: NonNullable<DraftEditRunRequest['selection']>) {
  if ('start' in source) {
    const { start, end } = source;
    return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && start < end && end <= text.length
      && text.slice(start, end) === source.text ? { start, end } : undefined;
  }
  const { startLine, endLine } = source;
  if (!source.text.trim() || !Number.isSafeInteger(startLine) || !Number.isSafeInteger(endLine) || startLine < 1 || endLine < startLine) {
    return undefined;
  }
  let first = 0;
  for (let line = 1; line < startLine; line++) {
    first = text.indexOf('\n', first) + 1;
    if (!first) {
      return undefined;
    }
  }
  let last = first;
  for (let line = startLine; line < endLine; line++) {
    last = text.indexOf('\n', last) + 1;
    if (!last) {
      return undefined;
    }
  }
  const newline = text.indexOf('\n', last);
  const lines = text.slice(first, newline < 0 ? text.length : newline + 1);
  const offset = lines.indexOf(source.text);
  const start = first + offset;
  const end = start + source.text.length;
  const firstEnd = text.indexOf('\n', first);
  return offset < 0 || (firstEnd >= 0 && start > firstEnd) || end <= last || lines.indexOf(source.text, offset + 1) >= 0
    ? undefined : { start, end };
}

export class PricedDraftEditRuns implements DraftEditRunStarter {
  constructor(
    private readonly host: PricedDraftEditHost,
    private readonly proofread: DraftEditUseCase,
    private readonly craft: CraftFlagsRunner
  ) {}

  async estimate(request: DraftEditRunRequest): Promise<DraftEditRunEstimate | DraftEditRunRefusal> {
    const result = await this.visit(request);
    if (result.kind === 'ran' || result.kind === 'price-changed') {
      throw new Error('Estimate cannot dispatch a Draft Edit run');
    }
    return result;
  }

  async run(request: DraftEditRunRequest, approval: DraftEditRunApproval): Promise<DraftEditRunResult> {
    const result = await this.visit(request, approval);
    if (result.kind === 'changed' && !withdrawn(approval)) {
      // An edit during pricing invalidated our own snapshot. Release first, then offer one new estimate.
      const fresh = await this.estimate(request);
      return fresh.kind === 'ready' ? { kind: 'price-changed', estimate: fresh } : fresh;
    }
    return result.kind === 'ready' ? { kind: 'price-changed', estimate: result } : result;
  }

  private async visit(request: DraftEditRunRequest, approval?: DraftEditRunApproval): Promise<Visit> {
    if (withdrawn(approval)) {
      return { kind: 'withdrawn' };
    }
    if (request.pass !== 'proofread' && request.pass !== 'craft-flags') {
      return { kind: 'unsupported' };
    }
    const uri = this.host.canonicalUri(request.uri);
    const buffer = await this.host.openBuffer(uri, !!approval);
    if (withdrawn(approval)) {
      return { kind: 'withdrawn' };
    }
    // From this read through begin, stay in the same synchronous turn. Never query activeEditor here.
    const live = buffer?.read();
    if (!buffer || !live || live.uri !== uri) {
      return { kind: 'unavailable' };
    }
    if (!DRAFT_EDIT_LANGUAGE_IDS.includes(live.languageId)) {
      return { kind: 'unsupported' };
    }
    const range = request.selection && verifiedRange(live.text, request.selection);
    if (request.selection && !range) {
      return { kind: 'selection-changed' };
    }
    const editor: ProofreadEditorSnapshot = {
      ...live, label: 'Workshop', selection: range ? { start: range.start, end: range.end } : undefined
    };
    const settings = () => request.pass === 'proofread' ? proofreadFlagPass(this.host) : craftFlagsPass(this.host);
    const pass = settings();
    const wanted = request.pass === 'craft-flags' ? request.categories : undefined;
    const categories = pass.kind === 'craft' ? pass.categories.filter(id => !wanted || wanted.includes(id)) : undefined;
    const excluded = wanted && categories ? wanted.length - categories.length : 0;

    const decide = async (
      quote: DraftEditModelEstimate, words: number, reads: DraftEditRunEstimate['reads'],
      start: (signal: AbortSignal) => Promise<DraftEditRunResult>
    ): Promise<Visit> => {
      // The catalog or excerpt can change while pricing. Re-authorize before the final synchronous checks.
      if (withdrawn(approval) || (approval && !await approval.revalidate()) || withdrawn(approval)) {
        return { kind: 'withdrawn' };
      }
      if (quote.usd === undefined || !Number.isFinite(quote.usd) || quote.usd < 0 || !quote.rates) {
        return { kind: 'price-unavailable' };
      }
      const now = buffer.read();
      if (!now || now.uri !== editor.uri || now.version !== editor.version || now.languageId !== editor.languageId
          || now.text !== editor.text || digest(pass) !== digest(settings()) || !this.host.priceCurrent(pass.kind, quote)) {
        return { kind: 'changed' };
      }
      const planKey = digest([buffer.lifetime, editor.uri, editor.version, editor.languageId, editor.text,
        editor.selection, pass, wanted, categories, words, reads, quote]);
      if (!approval || approval.planKey !== planKey) {
        return { kind: 'ready', planKey, words, reads, model: quote.model, calls: quote.calls, usd: quote.usd, categories, excluded };
      }
      // No await between the last ownership check and handing the gesture to the document.
      const running = start(approval.signal);
      approval.dispatched();
      const action = pass.kind === 'proofread' ? 'Proofreading' : 'Craft Flags: reading';
      const title = `${action} ${live.label}${range ? ' (selection)' : ''}…`;
      return this.follow(title, running, approval);
    };

    if (pass.kind === 'proofread') {
      return withProofreadGesture<Visit>(editor, pass, this.proofread, async ({ plan, gesture }, run) => {
        const priced = await this.proofread.plan(gesture);
        if (priced.kind !== 'ready') {
          return priced;
        }
        const { model, ask, serviceTier, requestedServiceTier } = priced.estimate;
        return decide(priced.estimate, plan.words, plan.wholeFile ? 'document' : 'selection', async signal => ({
          kind: 'ran', pass: 'proofread', outcome: await run(signal, { approval: { model, ask, serviceTier, requestedServiceTier } })
        }));
      });
    }
    if (!categories?.length) {
      return { kind: 'no-categories', excluded };
    }
    return withCraftFlagsGesture<Visit>(editor, { ...pass, categories }, this.craft, async (plan, run) =>
      decide(plan.estimate, plan.words, plan.reads, async signal => ({
        kind: 'ran', pass: 'craft-flags', outcome: await run(signal, 'card')
      })));
  }

  /** Observe the dispatched promise. Even a missing notification cannot start it twice or release the watch early. */
  private async follow(title: string, running: Promise<DraftEditRunResult>, approval: DraftEditRunApproval): Promise<DraftEditRunResult> {
    let active = true;
    const cancel = () => {
      if (active) {
        approval.stop();
      }
    };
    const notify = async () => this.host.withProgress(title, async signal => {
      if (signal.aborted) {
        cancel();
      }
      signal.addEventListener('abort', cancel, { once: true });
      try {
        await running;
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    });
    // The caller handles the pass outcome. A failed progress UI must not replace it.
    void notify().catch(() => undefined);
    try {
      return await running;
    } finally {
      active = false;
    }
  }
}
