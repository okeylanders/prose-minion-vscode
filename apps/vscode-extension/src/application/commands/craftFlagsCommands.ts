/**
 * Craft Flags commands (Draft Edit Slice 3c; ADR 2026-10-21, Amendment
 * 2026-10-26: Slice 3c).
 *
 * **Craft Flags** reads the active editor's document, whole, and flags line
 * notes in it: clichés, register shifts and gesture strain, one call each. It
 * never changes the text.
 * - The categories are read at the gesture from
 *   `proseMinion.craftFlags.categories` (`craftFlagCategoriesOf`); with none
 *   on, the run is refused before anything is read (Slice 3c part 2).
 * - The target is captured at the gesture, in one synchronous read (D5), as
 *   Proofread's is, and the gesture is taken at once (`begin`): its document
 *   is watched from that read through the pricing and the confirmation, so
 *   a close, a reopen or a language change on the way sends nothing (PR #177
 *   F-02). A selection narrows the flags shown; the chapter is still read for
 *   context, unless it is over the word ceiling, when the selection is read
 *   alone. A whole file over the ceiling is refused.
 * - Every run confirms first, naming the words read, the requests, the model
 *   and the price ("≈ $0.06"), an estimate, never a cap. Cancel sends
 *   nothing. The run goes to the model the confirmation named (F-01). The
 *   gesture is released however the command ends.
 * - The run is cancellable from its progress notification. Its outcome is
 *   one notification, offering Open Settings when there is no key and Show
 *   Problems when flags were shown.
 *
 * **Clear Craft Flags** clears the active document's Craft Flags, or every
 * document's when no editor is active. The **Dismiss** code action clears
 * one. Neither touches Proofread's flags.
 *
 * This module never imports `vscode`: the composition root passes the same
 * host port Proofread's commands use. Messages name paths, never the text.
 */

import {
  DRAFT_EDIT_LANGUAGE_IDS,
  craftFlagCategoriesOf,
  craftFlagsReasoningLevelOf,
  describeCraftFlagsOutcome,
  describeCraftFlagsPlan,
  type CraftFlagsApproval,
  type CraftFlagsBegin,
  type CraftFlagsGesture,
  type CraftFlagsOutcome,
  type CraftFlagsPass,
  type CraftFlagsRunPlan,
  type DraftEditTarget
} from '@prose-minion/core';
import { draftEditTarget, type ProofreadEditorSnapshot, OPEN_SETTINGS_COMMAND, SHOW_PROBLEMS_COMMAND, type ProofreadCommandHost } from './proofreadCommands';

export const CRAFT_FLAGS_COMMAND = 'prose-minion.craftFlags';
export const CRAFT_FLAGS_CLEAR_COMMAND = 'prose-minion.clearCraftFlags';
/** Internal: the Dismiss code action's command. Not contributed, so it never appears in the Command Palette. */
export const CRAFT_FLAGS_DISMISS_COMMAND = 'prose-minion.dismissCraftFlag';

const OPEN_SETTINGS = 'Open Settings';
const SHOW_PROBLEMS = 'Show Problems';
const RUN = 'Run Craft Flags';

/** The parts of the host Craft Flags uses: the same editor and window as Proofread's, and its own setting. */
export type CraftFlagsCommandHost = Pick<
  ProofreadCommandHost,
  'activeEditor' | 'confirm' | 'withProgress' | 'showInformation' | 'showWarning' | 'executeCommand'
> & {
  /** `proseMinion.craftFlags.categories`, as the writer set it: anything, until normalized. */
  craftFlagCategories(): unknown;
  /** `proseMinion.craftFlags.reasoning`, as the writer set it: anything, until normalized. */
  craftFlagsReasoning(): unknown;
};

/** The parts of `CraftFlagsUseCase` the commands use. */
export interface CraftFlagsRunner {
  begin(target: DraftEditTarget, pass: CraftFlagsPass): CraftFlagsBegin;
  plan(gesture: CraftFlagsGesture): Promise<CraftFlagsRunPlan>;
  run(gesture: CraftFlagsGesture, approval: CraftFlagsApproval, signal?: AbortSignal): Promise<CraftFlagsOutcome>;
  release(gesture: CraftFlagsGesture): void;
  dismiss(uri: string, issueId: string): void;
  clear(uri?: string): void;
}

export type CraftFlagsCommandOutcome =
  | { readonly kind: 'refused'; readonly message: string }
  | { readonly kind: 'declined' }
  | { readonly kind: 'ran'; readonly outcome: CraftFlagsOutcome };

export async function runCraftFlags(host: CraftFlagsCommandHost, runner: CraftFlagsRunner): Promise<CraftFlagsCommandOutcome> {
  const editor = host.activeEditor();
  if (!editor) {
    return refuse(host, 'Open a Markdown or plain-text file for Craft Flags.');
  }
  if (!DRAFT_EDIT_LANGUAGE_IDS.includes(editor.languageId)) {
    return refuse(host, 'Craft Flags reads Markdown and plain-text files.');
  }
  const pass = craftFlagsPass(host);
  if (pass.categories.length === 0) {
    return refuse(host, 'No Craft Flags category is on. Choose one in the setting Prose Minion › Craft Flags: Categories.');
  }
  const result = await withCraftFlagsGesture<CraftFlagsOutcome | undefined>(editor, pass, runner, async (plan, run) => {
    if (!(await host.confirm(describeCraftFlagsPlan(plan, editor.label), RUN))) {
      return undefined;
    }
    return host.withProgress(
      `Craft Flags: reading ${editor.label}${editor.selection ? ' (selection)' : ''}…`,
      signal => run(signal)
    );
  });
  if (!result) {
    return { kind: 'declined' };
  }
  present(host, result, editor.label);
  return { kind: 'ran', outcome: result };
}

export type CraftPassSettings = Pick<CraftFlagsCommandHost, 'craftFlagCategories' | 'craftFlagsReasoning'>;

export function craftFlagsPass(host: CraftPassSettings): CraftFlagsPass {
  return {
    kind: 'craft',
    categories: craftFlagCategoriesOf(host.craftFlagCategories()),
    reasoning: craftFlagsReasoningLevelOf(host.craftFlagsReasoning())
  };
}

/** Keep the priced route beside the gesture until the writer's decision. */
export async function withCraftFlagsGesture<T>(
  editor: ProofreadEditorSnapshot, pass: CraftFlagsPass, runner: CraftFlagsRunner,
  ready: (plan: Extract<CraftFlagsRunPlan, { kind: 'ready' }>, run: (signal: AbortSignal, source?: 'card') => Promise<CraftFlagsOutcome>) => Promise<T>
): Promise<T | Exclude<CraftFlagsBegin, { kind: 'gesture' }> | Exclude<CraftFlagsRunPlan, { kind: 'ready' }>> {
  const begun = runner.begin(draftEditTarget(editor), pass);
  if (begun.kind !== 'gesture') {
    return begun;
  }
  const { gesture } = begun;
  try {
    const plan = await runner.plan(gesture);
    if (plan.kind !== 'ready') {
      return plan;
    }
    const { model, reasoningBudgeted, ask, serviceTier, requestedServiceTier } = plan.estimate;
    const approval: CraftFlagsApproval = { model, reasoningBudgeted, ask, serviceTier, requestedServiceTier };
    return await ready(plan, (signal, source) =>
      runner.run(gesture, source === 'card' ? { ...approval, approvedCard: true } : approval, signal));
  } finally {
    runner.release(gesture);
  }
}

/** Clear the active document's Craft Flags, or every document's when no editor is active. */
export function clearCraftFlags(host: CraftFlagsCommandHost, runner: CraftFlagsRunner, uri?: unknown): void {
  runner.clear(typeof uri === 'string' ? uri : host.activeEditor()?.uri);
}

/** The Dismiss code action: `(uri, issueId)`. */
export function dismissCraftFlag(runner: CraftFlagsRunner, uri: unknown, issueId: unknown): void {
  if (typeof uri === 'string' && typeof issueId === 'string') {
    runner.dismiss(uri, issueId);
  }
}

function present(host: CraftFlagsCommandHost, outcome: CraftFlagsOutcome, label: string): void {
  const summary = describeCraftFlagsOutcome(outcome, label);
  if (outcome.kind === 'unconfigured') {
    void host.showWarning(summary.message, OPEN_SETTINGS).then((choice) => {
      if (choice === OPEN_SETTINGS) {
        host.executeCommand(OPEN_SETTINGS_COMMAND);
      }
    });
    return;
  }
  const actions = summary.hasFlags ? [SHOW_PROBLEMS] : [];
  const shown = summary.level === 'warning'
    ? host.showWarning(summary.message, ...actions)
    : host.showInformation(summary.message, ...actions);
  void shown.then((choice) => {
    if (choice === SHOW_PROBLEMS) {
      host.executeCommand(SHOW_PROBLEMS_COMMAND);
    }
  });
}

function refuse(host: CraftFlagsCommandHost, message: string): CraftFlagsCommandOutcome {
  void host.showWarning(message);
  return { kind: 'refused', message };
}
