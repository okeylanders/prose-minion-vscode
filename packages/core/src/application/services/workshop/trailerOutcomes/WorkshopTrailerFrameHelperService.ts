/**
 * The host's help for one kept frame (ADR 2026-12-04 D7, D8): the nearest
 * configured names, and the helper's corrected request once the production
 * code accepts it. Built per room in the slice composition; `prepare` in
 * `WorkshopTrailerRetryAid` asks it frame by frame.
 *
 * - **Names** are host code's (`workshopTrailerNearNames`), asked whatever
 *   the setting says.
 * - **A correction is asked only** when `proseMinion.workshop.toolCallRepair`
 *   is `auto`, the kind's check exists (`WORKSHOP_CHECKED_SUGGESTION_TAGS`),
 *   a reason is one the form can fix (not a stopped listing, a missing
 *   excerpt, an extra or a misplaced frame), the frame was kept whole, and it
 *   parses into a skeleton within the helper's `attemptCharacters` (an
 *   attempt sent cut could be "corrected" without its later fields).
 * - **The helper sees the skeleton,** the host's reason phrase, the shipped
 *   grammar and the names: never a value, a file, the conversation or the
 *   writer's text.
 * - **H2, then H3.** The answer is refilled (`refillWorkshopRepairSkeleton`)
 *   and checked (`checkWorkshopTrailerSuggestion`); only a refilled request
 *   that passes is returned, as evidence for the persona. Nothing here sends
 *   or stages anything.
 * - **"What changed"** is the helper's line, with each placeholder written
 *   as "your value", so the persona never reads a placeholder.
 * - **Logs:** the kind and one closed outcome (`suggested`, `not-decodable`,
 *   `not-checked`, `off`, `failed`), with counts. Never the frame, the
 *   suggestion, the names or "What changed".
 */

import type { SettingsStore } from '@/platform';
import { WORKSHOP_TOOL_CALL_REPAIR_SETTING, coerceWorkshopToolCallRepair } from '@messages';
import type { WorkshopTrailerDropReason } from '@shared/types/workshopTrailerOutcomes';
import { WORKSHOP_TRAILER_DROP_REASON_WORDS } from '@shared/constants/workshopTrailerOutcomeWords';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { HelperRunResult } from '@services/helper/HelperAgentService';
import type { ToolCallRepairInput, ToolCallRepairSuggestion } from '@services/helper/tasks/ToolCallRepairTask';
import type { WorkshopTrailerRetryFramePart } from '@/utils/workshopTrailerRetryFrame';
import type { WorkshopTrailerFrameHelp, WorkshopTrailerFrameHelper } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerRetryAid';
import { workshopTrailerNearNames, type WorkshopTrailerNameListing } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerNearNames';
import {
  buildWorkshopRepairSkeleton,
  refillWorkshopRepairSkeleton,
  workshopTrailerRepairSlots
} from '@/application/services/workshop/trailerOutcomes/WorkshopRepairSkeleton';
import { workshopRepairGrammarSection, workshopRepairTrailerMarker } from '@/application/services/workshop/trailerOutcomes/WorkshopRepairGrammar';
import {
  checkWorkshopTrailerSuggestion,
  WORKSHOP_CHECKED_SUGGESTION_TAGS,
  type WorkshopTrailerSuggestionSettlers
} from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerSuggestionCheck';

/** The helper's one task this service asks for. */
export interface WorkshopToolCallRepairHelper {
  run(task: 'tool-call-repair', input: ToolCallRepairInput, options?: { signal?: AbortSignal }): Promise<HelperRunResult<ToolCallRepairSuggestion>>;
}

export interface WorkshopTrailerFrameHelperPorts {
  readonly helper: WorkshopToolCallRepairHelper;
  readonly settings: Pick<SettingsStore, 'get'>;
  /** The authoritative listing names are read from; absent, a frame gets group names only. */
  readonly listing: () => WorkshopTrailerNameListing | undefined;
  readonly settlers: WorkshopTrailerSuggestionSettlers;
  /** The shipped persona prompt file that teaches a tag, by path under `system-prompts/`. */
  readonly readPrompt: (path: string) => Promise<string>;
  readonly log: (line: string) => void;
}

/**
 * Reasons a corrected form cannot fix: asking the helper about them spends a call for nothing. A `cut-off` request
 * is missing its own text, which no correction can restore (amendment 2026-12-17b).
 */
const NOT_FORM: ReadonlySet<WorkshopTrailerDropReason> = new Set<WorkshopTrailerDropReason>([
  'catalog-unreadable', 'no-excerpt', 'extra', 'misplaced', 'cut-off'
]);

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the warning's kebab-case kinds. */
const GRAMMAR_FILES: Readonly<Partial<Record<WorkshopTrailerRetryFramePart['kind'], string>>> = Object.freeze({
  'passage-search': 'workshop-personas/passage-search-request.md',
  'category-search': 'workshop-personas/category-search-request.md'
});
/* eslint-enable @typescript-eslint/naming-convention */

type Outcome = 'suggested' | 'not-decodable' | 'not-checked' | 'off' | 'failed';

export class WorkshopTrailerFrameHelperService implements WorkshopTrailerFrameHelper {
  constructor(private readonly ports: WorkshopTrailerFrameHelperPorts) {}

  async help(part: WorkshopTrailerRetryFramePart, reasons: readonly WorkshopTrailerDropReason[], signal: AbortSignal): Promise<WorkshopTrailerFrameHelp> {
    const names = await workshopTrailerNearNames(part, reasons, this.ports.listing(), signal);
    const correction = await this.correction(part, reasons, names, signal);
    return { ...(names.length > 0 ? { names } : {}), ...(correction ? { correction } : {}) };
  }

  private async correction(
    part: WorkshopTrailerRetryFramePart,
    reasons: readonly WorkshopTrailerDropReason[],
    names: readonly string[],
    signal: AbortSignal
  ): Promise<WorkshopTrailerFrameHelp['correction']> {
    const tag = WORKSHOP_CHECKED_SUGGESTION_TAGS[part.kind];
    // Checked slots (PR #417 Astra P2): a group from the closed list, a closed word, or one of the host's nearest names.
    const slots = workshopTrailerRepairSlots(part.kind, names);
    const grammarFile = GRAMMAR_FILES[part.kind];
    const fixable = reasons.filter((reason) => !NOT_FORM.has(reason));
    if (!tag || !slots || !grammarFile || fixable.length === 0 || signal.aborted) {
      return undefined;
    }
    const mode = coerceWorkshopToolCallRepair(this.ports.settings.get<unknown>(WORKSHOP_TOOL_CALL_REPAIR_SETTING.section, WORKSHOP_TOOL_CALL_REPAIR_SETTING.key));
    if (mode === 'off') {
      return this.done(part, 'off');
    }
    const attempt = part.cut ? undefined : buildWorkshopRepairSkeleton(part.text, slots);
    if (!attempt || attempt.skeleton.length > PROMPT_BUDGETS.helper['tool-call-repair'].attemptCharacters) {
      return this.done(part, 'not-decodable');
    }
    let grammar: string;
    try {
      // The trailer's own section of its prompt file (P2-3), never the file's opening alone.
      grammar = workshopRepairGrammarSection(await this.ports.readPrompt(grammarFile), workshopRepairTrailerMarker(tag),
        PROMPT_BUDGETS.helper['tool-call-repair'].grammarCharacters);
    } catch {
      return this.done(part, 'failed');
    }
    const result = await this.ports.helper.run('tool-call-repair', {
      form: 'trailer',
      name: tag,
      attempt: attempt.skeleton,
      reason: fixable.map((reason) => WORKSHOP_TRAILER_DROP_REASON_WORDS[reason]).join('; '),
      grammar,
      names
    }, { signal });
    if (result.kind !== 'drafted') {
      return this.done(part, result.kind === 'rejected' ? 'not-checked' : 'failed');
    }
    const refilled = refillWorkshopRepairSkeleton(result.value.corrected, attempt, slots, names);
    if (refilled === undefined || !(await checkWorkshopTrailerSuggestion(part.kind, refilled, this.ports.settlers, signal))) {
      return this.done(part, 'not-checked');
    }
    this.done(part, 'suggested', attempt.values.length);
    return { corrected: refilled.trim(), whatChanged: result.value.whatChanged.replace(/⟦[0-9]+⟧/g, 'your value') };
  }

  private done(part: WorkshopTrailerRetryFramePart, outcome: Outcome, placeholders?: number): undefined {
    this.ports.log(`[WorkshopTrailerRepair] tool-call-repair ${outcome} (kind=${part.kind}${placeholders === undefined ? '' : `, placeholders=${placeholders}`})`);
    return undefined;
  }
}
