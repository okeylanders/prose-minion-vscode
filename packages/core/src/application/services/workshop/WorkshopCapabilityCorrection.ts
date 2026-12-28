/**
 * The words of a Workshop persona's correction turn (ADR 2026-12-04 D9, D10),
 * asked by the engine after a rejected capability request.
 *
 * - **Today's words first**, unchanged: the closed reason, the field, the
 *   multiple-call note, and "Do not claim that the capability ran". A saved
 *   record's field is named only when its grammar has it, and a report
 *   listing with no group is told where the group goes: the helper cannot
 *   supply a value the persona never wrote.
 * - **A trailer written as a call** (D10, `workshopTrailerWrittenAsCall`): an
 *   unknown operation that folds to a trailer's tag gets that trailer's form
 *   from a fixed table, in host words. No model is asked, and the name the
 *   persona wrote is never echoed.
 * - **A checked corrected call** (D8, D9): with `proseMinion.workshop.toolCallRepair`
 *   at `auto` and a rejection naming a known operation, the helper is given
 *   the rejected call's skeleton (values as `⟦n⟧` placeholders but for the
 *   operation's own name, configured group names and counts, each checked:
 *   PR #417 Astra P2), the host's reason, and that operation's own section
 *   of its family's grammar (P2-3): its prompt file's blocks that teach it,
 *   or, for the dictionary and resource families, the capability contract
 *   in code, built with every configured group so each resource form is in
 *   it. Its answer is refilled with the persona's own values, every one
 *   (P3-4), and kept only when `WorkshopCapabilityXmlCodec.inspect` reads it
 *   as a request of the same operation (H2). It is quoted as evidence;
 *   nothing here runs it, and the engine reads only the persona's next reply
 *   (H3).
 * - **Never throws, never waits unbounded:** the helper's own timeout and the
 *   turn's signal bound the call; any failure keeps today's words.
 * - **Logs** carry the operation (a closed word), the outcome and counts:
 *   never the call, the suggestion or "What changed".
 */

import type { SettingsStore } from '@/platform';
import { WORKSHOP_TOOL_CALL_REPAIR_SETTING, coerceWorkshopToolCallRepair } from '@messages';
import {
  isWorkshopCapabilityOperation,
  workshopCapabilityFamily,
  type WorkshopCapabilityFamily,
  type WorkshopCapabilityOperation
} from '@shared/types/workshopCapabilities';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { CONTEXT_PATH_GROUPS } from '@shared/types/context';
import { WORKSHOP_TRAILER_FORMS, workshopTrailerWrittenAsCall } from '@shared/constants/workshopTrailerForms';
import {
  createWorkshopCapabilityInstruction,
  type WorkshopCapabilityInspection,
  type WorkshopCapabilityXmlCodec
} from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { WORKSHOP_REPORTS_GROUP_REQUIRED, isWorkshopSavedField } from '@/application/services/workshop/saved/WorkshopSavedXmlCodec';
import { WORKSHOP_CADENCE_SENTENCES_REQUIRED } from '@/application/services/workshop/measure/WorkshopMeasureCopy';
import {
  buildWorkshopRepairSkeleton,
  refillWorkshopRepairSkeleton,
  workshopRepairCount,
  workshopRepairGroupName,
  workshopRepairGroupOrExcerpt,
  type WorkshopRepairVisibleSlots
} from '@/application/services/workshop/trailerOutcomes/WorkshopRepairSkeleton';
import { workshopRepairCallMarker, workshopRepairGrammarSection } from '@/application/services/workshop/trailerOutcomes/WorkshopRepairGrammar';
import type { WorkshopToolCallRepairHelper } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerFrameHelperService';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';

type Rejection = Extract<WorkshopCapabilityInspection, { kind: 'invalid' }>;

/** What the composition root hands the capability for D9's corrected call: the helper, its switch, the shipped prompts. */
export interface WorkshopCapabilityRepairPorts {
  readonly helper: WorkshopToolCallRepairHelper;
  readonly settings: Pick<SettingsStore, 'get'>;
  /** A shipped persona prompt file, by its path under `system-prompts/`. */
  readonly readPrompt: (path: string) => Promise<string>;
}

/**
 * The call's slots that stay visible to the helper, each value checked
 * before it is shown (PR #417 Astra P2): the operation's own name, a
 * configured group (or `excerpt`) and a page, line or count. Anything else,
 * a path, an id, a query, a question, a word, a context or a purpose, is a
 * placeholder, whatever element the persona wrote it in.
 */
/* eslint-disable @typescript-eslint/naming-convention -- keyed by XML element and attribute names. */
export function workshopCallRepairSlots(operation: WorkshopCapabilityOperation): WorkshopRepairVisibleSlots {
  return {
    text: {
      group: workshopRepairGroupOrExcerpt,
      page: workshopRepairCount,
      startline: workshopRepairCount,
      endline: workshopRepairCount,
      recent: workshopRepairCount,
      startchange: workshopRepairCount
    },
    attributes: {
      'prose-minion-tool-call@name': (value) => value === operation,
      'path@group': workshopRepairGroupName
    }
  };
}
/* eslint-enable @typescript-eslint/naming-convention */

/** The contract in code with every configured group, so each resource form is in it: only the forms are sent. */
const CONTRACT_GROUPS = CONTEXT_PATH_GROUPS.map((group) => ({ group, fileCount: 1 }));

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the closed family names. */
/** Each family's grammar: its persona prompt file, or `undefined` where the grammar is the capability contract in code. */
const GRAMMAR_FILES: Readonly<Record<WorkshopCapabilityFamily, string | undefined>> = Object.freeze({
  dictionary: undefined,
  saved: 'workshop-personas/saved-capability.md',
  resource: undefined,
  analysis: 'workshop-personas/analysis-capability.md',
  transcript: 'workshop-personas/transcript-recall-capability.md',
  memory: 'workshop-personas/project-memory-capability.md',
  lens: 'workshop-personas/lens-capability.md',
  help: 'workshop-personas/help-capability.md',
  history: 'workshop-personas/history-capability.md',
  locations: 'workshop-personas/locations-capability.md',
  problems: 'workshop-personas/problems-capability.md',
  measure: 'workshop-personas/measure-capability.md'
});
/* eslint-enable @typescript-eslint/naming-convention */

/** Rejections no form can fix, or that hold more than one call: the helper is not asked. */
const NOT_FORM = new Set<Rejection['reason']>(['oversized-input', 'mixed-content', 'malformed-xml']);

const CALL_OPEN = '<prose-minion-tool-call';
const CALL_CLOSE = '</prose-minion-tool-call>';

/** The field a rejection may name to the persona and on its card. A measure's is never named, a saved record's only when its grammar has it. */
export function workshopRejectionField(rejection: Rejection): string | undefined {
  const { operation, field } = rejection;
  if (!field || !isWorkshopCapabilityOperation(operation)) {
    return field;
  }
  switch (workshopCapabilityFamily(operation)) {
    case 'measure':
      return undefined;
    case 'saved':
      return isWorkshopSavedField(operation, field) ? field : undefined;
    default:
      return field;
  }
}

/** Today's words (moved from `WorkshopPersonaCapability`). */
export function workshopCapabilityCorrectionWords(rejection: Rejection): string {
  const named = workshopRejectionField(rejection);
  const field = named ? ` Field: ${named}.` : '';
  const multipleCalls = rejection.callMarkerCount !== undefined
    ? `Your response contained ${rejection.callMarkerCount} tool-call opening tags. ` +
      'None of those requests ran. Send exactly one bare XML tool call with no other calls or prose, ' +
      'then wait for its result before requesting another.'
    : undefined;
  return [
    `Your Workshop capability request was rejected (${rejection.reason}).${field}`,
    ...(rejection.reason === 'missing-cadence-sentences' ? [WORKSHOP_CADENCE_SENTENCES_REQUIRED] : []),
    ...(rejection.operation === 'reports.catalog' && rejection.reason === 'missing-field' ? [WORKSHOP_REPORTS_GROUP_REQUIRED] : []),
    ...(multipleCalls ? [multipleCalls] : []),
    'Do not claim that the capability ran. Either send one corrected bare XML call using the documented closed schema, or answer honestly without it.'
  ].join(' ');
}

/** D10's words for a trailer written as a call: the trailer's form, in host words, the name as written never echoed. */
export function workshopTrailerAsCallWords(rejection: Rejection): string | undefined {
  const kind = rejection.reason === 'unknown-capability' ? workshopTrailerWrittenAsCall(rejection.operation) : undefined;
  if (!kind) {
    return undefined;
  }
  const { noun, form } = WORKSHOP_TRAILER_FORMS[kind];
  return [
    `Your Workshop capability request was rejected (unknown-capability). It named a ${noun}, which is not a capability call:`,
    'it is a trailer, written at the very end of your reply, after everything else, never inside <prose-minion-tool-call>. Its form:',
    '',
    form,
    '',
    'Do not claim that it ran. End your reply with the trailer in that form if you still mean it, or answer without it.'
  ].join('\n');
}

/** The one call in a rejected reply, from its opening to its closing marker; undefined when it is not there whole. */
function rejectedEnvelope(candidate: string): string | undefined {
  const lower = candidate.toLowerCase();
  const start = lower.indexOf(CALL_OPEN);
  const end = lower.lastIndexOf(CALL_CLOSE);
  return start < 0 || end < start ? undefined : candidate.slice(start, end + CALL_CLOSE.length);
}

type Outcome = 'suggested' | 'not-decodable' | 'not-checked' | 'off' | 'failed';

export class WorkshopCapabilityCorrection {
  constructor(
    private readonly repair: WorkshopCapabilityRepairPorts | undefined,
    private readonly codec: WorkshopCapabilityXmlCodec,
    private readonly signal: AbortSignal,
    private readonly log: (line: string) => void
  ) {}

  /** The correction's words for `rejection`; `candidate` is the rejected reply as the persona wrote it. */
  async instruction(rejection: Rejection, candidate: string | undefined): Promise<string> {
    const trailer = workshopTrailerAsCallWords(rejection);
    if (trailer) {
      return trailer;
    }
    const words = workshopCapabilityCorrectionWords(rejection);
    const operation = rejection.operation;
    if (!this.repair || !isWorkshopCapabilityOperation(operation) || NOT_FORM.has(rejection.reason)
      || rejection.callMarkerCount !== undefined || candidate === undefined || this.signal.aborted) {
      return words;
    }
    try {
      const checked = await this.checkedCall(operation, rejection, candidate);
      return checked ? `${words}\n\n${checked}` : words;
    } catch {
      this.done(operation, 'failed');
      return words;
    }
  }

  private async checkedCall(operation: WorkshopCapabilityOperation, rejection: Rejection, candidate: string): Promise<string | undefined> {
    const repair = this.repair!;
    if (coerceWorkshopToolCallRepair(repair.settings.get<unknown>(WORKSHOP_TOOL_CALL_REPAIR_SETTING.section, WORKSHOP_TOOL_CALL_REPAIR_SETTING.key)) === 'off') {
      return this.done(operation, 'off');
    }
    const slots = workshopCallRepairSlots(operation);
    const envelope = rejectedEnvelope(candidate);
    const attempt = envelope === undefined ? undefined : buildWorkshopRepairSkeleton(envelope, slots);
    if (!attempt || attempt.skeleton.length > PROMPT_BUDGETS.helper['tool-call-repair'].attemptCharacters) {
      return this.done(operation, 'not-decodable');
    }
    const grammar = await this.grammar(operation);
    const result = await repair.helper.run('tool-call-repair', {
      form: 'call',
      name: operation,
      attempt: attempt.skeleton,
      reason: rejection.field ? `rejected (${rejection.reason}), field ${rejection.field}` : `rejected (${rejection.reason})`,
      grammar,
      names: []
    }, { signal: this.signal });
    if (result.kind !== 'drafted') {
      return this.done(operation, result.kind === 'rejected' ? 'not-checked' : 'failed');
    }
    const refilled = refillWorkshopRepairSkeleton(result.value.corrected, attempt, slots)?.trim();
    const inspected = refilled === undefined ? undefined : this.codec.inspect(refilled);
    if (!refilled || inspected?.kind !== 'request' || inspected.request.capability !== operation) {
      return this.done(operation, 'not-checked');
    }
    this.done(operation, 'suggested', attempt.values.length);
    // Evidence for the persona, never run: the engine reads only the persona's next reply (H3).
    return [
      'A corrected request, checked by the host (send it yourself if it is what you meant; the host sends nothing):',
      refilled,
      `What changed: ${neutralizeReservedPersonaPromptDelimiters(result.value.whatChanged.replace(/⟦[0-9]+⟧/g, 'your value'))}`
    ].join('\n');
  }

  /** The operation's own section of its family's grammar (P2-3). */
  private async grammar(operation: WorkshopCapabilityOperation): Promise<string> {
    const file = GRAMMAR_FILES[workshopCapabilityFamily(operation)];
    const text = file ? await this.repair!.readPrompt(file) : createWorkshopCapabilityInstruction(CONTRACT_GROUPS);
    return workshopRepairGrammarSection(text, workshopRepairCallMarker(operation), PROMPT_BUDGETS.helper['tool-call-repair'].grammarCharacters);
  }

  private done(operation: WorkshopCapabilityOperation, outcome: Outcome, placeholders?: number): undefined {
    this.log(`[WorkshopCapabilityCorrection] tool-call-repair ${outcome} (operation=${operation}${placeholders === undefined ? '' : `, placeholders=${placeholders}`})`);
    return undefined;
  }
}
