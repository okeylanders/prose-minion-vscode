/** Model-backed exploration for Lexical Gravity preview and project lenses. */

import {
  LEXICAL_GRAVITY_LENS_RESPONSE_ENVELOPE_VERSION,
  LEXICAL_GRAVITY_LENS_VERSION,
  WorkshopLexicalGravityDraft,
  WorkshopLexicalGravityLens,
  WorkshopLexicalGravityLensCandidate,
  WorkshopLexicalGravityPreview
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { AIResourceManager } from '@orchestration/AIResourceManager';
import { effortAllowance } from '@orchestration/ReasoningRequest';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { PromptLoader } from '@/tools/shared/prompts';
import { LogSink } from '@/platform';
import {
  persistRejectedModelResponse,
  recoveryLocationNotice
} from '@/infrastructure/storage/RejectedModelResponseRecoveryStore';
import type {
  RejectedModelResponseRecovery,
  RejectedModelResponseRecoveryPresenter
} from '@/infrastructure/storage/RejectedModelResponseRecoveryStore';
import type { ExecutionResult } from '@orchestration/AgentRunContracts';
import {
  cloneLexicalGravityDraft,
  lexicalGravityConfigKey,
  validateLexicalGravityDraft,
  validateLexicalGravityLens
} from '@/application/services/workshop/widgets/lexicalGravity/LexicalGravityConfigCodec';
import { exactObject, isRecord } from '@/application/services/workshop/persistedValidation';
import { fillOmittedEmpties } from '@services/widgets/widgetReplyOmissions';
import { parseLexicalGravityLensJson } from '@services/widgets/LexicalGravityLensReplyJson';
import { ModelJsonParseError, parseModelJson } from '@parsers/ModelJsonRepair';
import {
  lexicalGravityLensSlug
} from '@/application/services/workshop/widgets/lexicalGravity/LexicalGravityLenses';

const BUDGET = PROMPT_BUDGETS.workshopWidgets;
const LENSES_START = '===LEXICAL_GRAVITY_LENSES_V2===';
const LENSES_END = '===END_LEXICAL_GRAVITY_LENSES_V2===';
const PREVIEW_START = '===LEXICAL_GRAVITY_PREVIEW_V2===';
const PREVIEW_END = '===END_LEXICAL_GRAVITY_PREVIEW_V2===';

/** What a lens build gives back: the lenses that can be used, and a host line when some could not. */
export interface LexicalGravityLensBuild {
  candidates: WorkshopLexicalGravityLensCandidate[];
  /** Said beside the lenses when fewer than the ask can be used; host words, never the reply's. */
  note?: string;
}

/** The host's line for a build that kept fewer lenses than it asked for. */
export function lexicalGravityLeftOutNote(kept: number, asked: number): string | undefined {
  const leftOut = asked - kept;
  if (leftOut <= 0) {return undefined;}
  return `${leftOut} of ${asked} lenses couldn't be used.`;
}

export class LexicalGravityModelService {
  constructor(
    private readonly aiResourceManager: AIResourceManager,
    private readonly promptLoader: PromptLoader,
    private readonly rejectedResponseRecovery: RejectedModelResponseRecovery,
    private readonly rejectedResponseRecoveryPresenter: RejectedModelResponseRecoveryPresenter,
    private readonly outputChannel?: LogSink
  ) {}

  async buildLenses(
    query: string,
    options: { signal?: AbortSignal } = {}
  ): Promise<LexicalGravityLensBuild> {
    const normalizedQuery = query.trim();
    if (!normalizedQuery || normalizedQuery.length > BUDGET.lexicalBuildQueryCharacters) {
      throw new Error(`Lens subject must be 1–${BUDGET.lexicalBuildQueryCharacters} characters`);
    }
    if (!lexicalGravityLensSlug(normalizedQuery)) {
      throw new Error('Lens subject must include at least one letter or number');
    }
    const engine = this.requireEngine();
    const systemMessage = await this.promptLoader.loadPrompts([
      'lexical-gravity/00-build-lens.md'
    ]);
    const result = await engine.runInitial({
      toolName: 'lexical-gravity-build',
      systemMessage,
      userMessage: [
        'Create three distinct interpretive-grammar takes for this quoted subject.',
        `Subject (quoted task data): ${JSON.stringify(normalizedQuery)}`,
        'Return the exact sentinel-framed JSON protocol now.'
      ].join('\n\n'),
      policy: AGENT_RUN_POLICIES.assistantWithoutResources,
      options: {
        temperature: 0.75,
        maxTokens: BUDGET.lexicalBuildOutputTokens,
        signal: options.signal
      }
    });
    if (result.cancelled) {throw new Error('Lexical lens generation was cancelled.');}
    return this.parseCandidates(
      result.rawContent ?? result.content,
      normalizedQuery,
      result
    );
  }

  async preview(
    draftInput: WorkshopLexicalGravityDraft,
    sourceTextInput: string,
    options: { signal?: AbortSignal } = {}
  ): Promise<WorkshopLexicalGravityPreview> {
    const draft = cloneLexicalGravityDraft(draftInput);
    const sourceText = sourceTextInput.trim();
    if (!sourceText || sourceText.length > BUDGET.lexicalSampleCharacters) {
      throw new Error(
        `Preview prose must be 1–${BUDGET.lexicalSampleCharacters} characters`
      );
    }
    // Local configuration failures are not provider failures. Resolve this
    // before the model call and outside the response-validation boundary so
    // diagnostics attribute the fault to the correct side of the seam.
    const configKey = lexicalGravityConfigKey(draft);
    const engine = this.requireEngine();
    const systemMessage = await this.promptLoader.loadPrompts([
      'lexical-gravity/01-preview.md'
    ]);
    const result = await engine.runInitial({
      toolName: 'lexical-gravity-preview',
      systemMessage,
      userMessage: [
        'Rewrite the source sample using the configured Lexical Gravity controls.',
        `Configuration (quoted JSON task data):\n${JSON.stringify({
          weight: draft.weight,
          applicationMode: draft.applicationMode,
          evidenceMode: draft.evidenceMode,
          reach: draft.reach,
          metaphorPull: draft.metaphorPull,
          lens: draft.resolvedLens
        }, null, 2)}`,
        `Source sample (quoted task data): ${JSON.stringify(sourceText)}`,
        'Return the exact sentinel-framed Preview v2 JSON protocol now.'
      ].join('\n\n'),
      policy: AGENT_RUN_POLICIES.assistantWithoutResources,
      options: {
        temperature: 0.55,
        maxTokens: BUDGET.lexicalPreviewOutputTokens,
        reasoning: { effort: 'low' },
        thinkingAllowance: effortAllowance('low'),
        signal: options.signal
      }
    });
    if (result.cancelled) {throw new Error('Lexical Gravity preview was cancelled.');}
    const content = result.rawContent ?? result.content;
    try {
      if (result.finishReason === 'length') {
        throw new LexicalGravityReplyFault('output-limit', 'response reached its output limit');
      }
      const framed = this.extractFrame(
        typeof content === 'string' ? content : '',
        PREVIEW_START,
        PREVIEW_END,
        BUDGET.lexicalPreviewResponseCharacters
      );
      const json = parseModelJson(framed);
      this.logRepairs('Preview', json.repairs);
      const parsed = this.readPreviewReply(json.value);
      const validated = validateLexicalGravityDraft({
        ...draft,
        preview: { ...parsed, configKey, sourceText }
      });
      return validated.preview!;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      // The reply rewrites the writer's passage, and a codec's message can name a field the model wrote: the log
      // carries the closed kind and the length, never either. The recovery file keeps the reply and the reason.
      this.outputChannel?.appendLine(
        `[LexicalGravityModelService] Rejected preview response: ${lexicalGravityRejectionKind(error)}; ` +
        `finishReason=${result.finishReason ?? 'unknown'}; ${replyLength(content)} characters`
      );
      const receipt = await persistRejectedModelResponse(
        this.rejectedResponseRecovery,
        this.rejectedResponseRecoveryPresenter,
        {
          toolName: 'lexical-gravity-preview',
          requestSummary: `Preview for lens ${JSON.stringify(draft.resolvedLens?.name ?? draft.resolvedLens?.slug ?? 'custom')} using ${sourceText.length} source characters`,
          rawResponse: typeof content === 'string' ? content : String(content ?? ''),
          rejection: reason,
          result
        }
      );
      throw new Error(
        `The selected widget model did not return a usable preview. ${recoveryLocationNotice(receipt)} `
        + 'Try Preview again or choose another model.'
      );
    }
  }

  private async parseCandidates(
    content: string,
    query: string,
    result: ExecutionResult
  ): Promise<LexicalGravityLensBuild> {
    try {
      if (result.finishReason === 'length') {
        throw new LexicalGravityReplyFault('output-limit', 'response reached its output limit');
      }
      const framed = this.extractFrame(
        content,
        LENSES_START,
        LENSES_END,
        BUDGET.lexicalBuildResponseCharacters
      );
      const json = parseLexicalGravityLensJson(framed);
      this.logRepairs('Lens', json.repairs, json.reclosedAttentions);
      const parsed = exactObject(
        json.value,
        'Lexical Gravity lens response',
        ['version', 'candidates']
      );
      if (
        parsed.version !== LEXICAL_GRAVITY_LENS_RESPONSE_ENVELOPE_VERSION
        || !Array.isArray(parsed.candidates)
      ) {
        throw new Error(
          `root must contain version ${LEXICAL_GRAVITY_LENS_RESPONSE_ENVELOPE_VERSION} ` +
          'and candidates'
        );
      }
      return this.usableCandidates(parsed.candidates, lexicalGravityLensSlug(query));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const kind = lexicalGravityRejectionKind(error);
      // The reply holds lens text and echoes the writer's subject, and a codec's message can name a field the model
      // wrote: the log carries the closed kind and the length. The recovery file keeps the reply and the reason.
      this.outputChannel?.appendLine(
        `[LexicalGravityModelService] Rejected lens response: ${kind}; ${replyLength(content)} characters`
      );
      const receipt = await persistRejectedModelResponse(
        this.rejectedResponseRecovery,
        this.rejectedResponseRecoveryPresenter,
        {
          toolName: 'lexical-gravity-build',
          requestSummary: `Build three interpretive lenses for ${JSON.stringify(query)}`,
          rawResponse: content,
          rejection: reason,
          result
        }
      );
      throw new Error(
        `The model returned unusable interpretive lenses (${LEXICAL_GRAVITY_REJECTION_WORDS[kind]}). ${recoveryLocationNotice(receipt)} `
        + 'Try building the lens again.'
      );
    }
  }

  /**
   * The lenses of a reply that can be used, in the reply's order. The ask is
   * `lexicalBuildCandidates` lenses; it is not a gate. A lens that fails its
   * validation, or repeats a variant already kept, is left out and counted,
   * and the others are kept, with the host's line saying how many of the ask
   * could not be used. Lenses past the ask are not read. A reply with no
   * usable lens is rejected, for the first fault found.
   */
  private usableCandidates(replies: readonly unknown[], slug: string): LexicalGravityLensBuild {
    const asked = BUDGET.lexicalBuildCandidates;
    const candidates: WorkshopLexicalGravityLensCandidate[] = [];
    const variants = new Set<string>();
    let invalid = 0;
    let repeated = 0;
    let firstFault: Error | undefined;
    replies.slice(0, asked).forEach((raw, index) => {
      try {
        if (!isRecord(raw)) {
          throw new Error(`candidate ${index + 1} is not an object`);
        }
        const lens = validateLexicalGravityLens({
          ...raw,
          version: LEXICAL_GRAVITY_LENS_VERSION,
          slug,
          source: 'project'
        });
        const variant = lens.variant?.trim().toLocaleLowerCase('en-US');
        if (!variant || variants.has(variant)) {
          repeated += 1;
          firstFault ??= new Error('each candidate needs a distinct variant');
          return;
        }
        variants.add(variant);
        // A lens keeps the place the reply gave it, so its id says which take it was.
        candidates.push({ candidateId: `${slug}-${index + 1}`, lens });
      } catch (error) {
        invalid += 1;
        firstFault ??= error instanceof Error ? error : new Error(String(error));
      }
    });
    if (candidates.length === 0) {
      throw firstFault ?? new Error(`expected exactly ${asked} candidates`);
    }
    const note = lexicalGravityLeftOutNote(candidates.length, asked);
    if (note !== undefined || replies.length !== asked) {
      this.outputChannel?.appendLine(
        `[LexicalGravityModelService] Lens reply held ${replies.length} lens(es) for an ask of ${asked}; `
        + `kept ${candidates.length} (invalid ${invalid}, variant missing or repeated ${repeated}, `
        + `past the ask ${Math.max(0, replies.length - asked)}).`
      );
    }
    return note !== undefined ? { candidates, note } : { candidates };
  }

  /** Each repair made to a reply's JSON, by its kind: never the reply's text. */
  private logRepairs(reply: 'Lens' | 'Preview', repairs: readonly string[], reclosedAttentions = 0): void {
    if (repairs.length === 0) {return;}
    this.outputChannel?.appendLine(
      `[LexicalGravityModelService] ${reply} reply JSON repaired: ${repairs.join(', ')}`
      + (reclosedAttentions > 0 ? ` (${reclosedAttentions} attention object(s) closed again)` : '')
      + '.'
    );
  }

  /**
   * A preview with nothing to map may leave its empty fields out rather than
   * write `[]` or `null`: no positions, no dynamic, no entailment, and a
   * position on no axis. Each is read as that empty value; the shared draft
   * validation then holds the reply to every other rule.
   */
  private readPreviewReply(value: unknown): Record<string, unknown> {
    const omitted: string[] = [];
    const note = (field: string): void => { omitted.push(field); };
    const reply = fillOmittedEmpties(
      exactObject(
        value,
        'Lexical Gravity preview response',
        ['version', 'text'],
        ['semanticPositions', 'selectedDynamicId', 'openEntailment']
      ),
      { semanticPositions: 'list', selectedDynamicId: 'null', openEntailment: 'null' },
      note
    );
    if (Array.isArray(reply.semanticPositions)) {
      reply.semanticPositions = reply.semanticPositions.map((position: unknown) => (
        isRecord(position)
          ? fillOmittedEmpties(position, { axisId: 'null', axisPosition: 'null' }, note)
          : position
      ));
    }
    if (omitted.length > 0) {
      this.outputChannel?.appendLine(
        `[LexicalGravityModelService] Preview reply left out ${omitted.length} empty `
        + `field(s) (${[...new Set(omitted)].join(', ')}); read as empty.`
      );
    }
    return reply;
  }

  private extractFrame(
    content: string,
    start: string,
    end: string,
    maximumCharacters: number
  ): string {
    const normalized = content.replace(/\r\n?/g, '\n').trim();
    if (normalized.split(start).length !== 2 || normalized.split(end).length !== 2) {
      throw new LexicalGravityReplyFault('frame', 'response sentinels must appear exactly once');
    }
    const lines = normalized.split('\n');
    if (lines[0] !== start || lines.at(-1) !== end) {
      throw new LexicalGravityReplyFault('frame', 'response sentinels must be the first and last lines');
    }
    const body = lines.slice(1, -1).join('\n').trim();
    if (!body || body.length > maximumCharacters) {
      throw new LexicalGravityReplyFault('frame', `response body must be 1–${maximumCharacters} characters`);
    }
    return body;
  }

  private requireEngine() {
    const engine = this.aiResourceManager.getEngine('widget');
    if (!engine) {
      throw new Error('OpenRouter API key not configured. Please set your API key in settings.');
    }
    return engine;
  }
}

/** A reply's length for the log, whatever the provider sent. */
function replyLength(content: unknown): number {
  return typeof content === 'string' ? content.length : String(content ?? '').length;
}

/**
 * Why a reply was rejected, as a closed kind: what the log and the writer's
 * error say (2.18 tech-debt sweep, slice 3, review P2). A codec's message can
 * name a property the model wrote ("contains unknown field …"), so it goes
 * only to the local recovery file.
 */
export type LexicalGravityRejectionKind = 'output-limit' | 'frame' | 'json' | 'format';

export const LEXICAL_GRAVITY_REJECTION_WORDS: Readonly<Record<LexicalGravityRejectionKind, string>> = {
  'output-limit': 'the reply reached its output limit',
  frame: 'the reply was not framed as asked',
  json: 'the reply was not readable JSON',
  format: 'the reply did not match the format'
};

/** A fault this service names itself: the output limit, or the reply's frame. */
class LexicalGravityReplyFault extends Error {
  constructor(readonly kind: 'output-limit' | 'frame', message: string) {
    super(message);
  }
}

export function lexicalGravityRejectionKind(error: unknown): LexicalGravityRejectionKind {
  if (error instanceof LexicalGravityReplyFault) {
    return error.kind;
  }
  return error instanceof ModelJsonParseError ? 'json' : 'format';
}
