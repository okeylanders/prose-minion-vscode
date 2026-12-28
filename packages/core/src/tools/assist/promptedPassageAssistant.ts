import type { AssistantExcerptSource } from '@messages';
import { assistantSourceDisplayPath } from '@/utils/assistantSourceDisplayPath';
import { LogSink } from '@/platform';
import { PromptLoader } from '../shared/prompts';
import {
  AgentCapabilityFactory,
  AgentRunOptions,
  AnyAgentCapability,
  ExecutionResult,
  StreamingTokenCallback
} from '@orchestration/AgentRunContracts';
import { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';

export interface PassageAssistantInput {
  readonly text: string;
  readonly contextText?: string;
  readonly excerptSource?: Omit<AssistantExcerptSource, 'uri'>;
  /** Host-built sections placed after the passage, each under its own heading (for example, host measurements). */
  readonly supplements?: readonly { readonly heading: string; readonly body: string }[];
}

export interface PassageAssistantOptions<Focus extends string> {
  readonly focus?: Focus;
  readonly includeCraftGuides?: boolean;
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly signal?: AbortSignal;
  readonly onToken?: StreamingTokenCallback;
  readonly onCapabilityStatus?: AgentRunOptions['onCapabilityStatus'];
  readonly retainConversation?: boolean;
  /**
   * Retained Workshop tool runs ONLY: the pre-minted composite
   * source+neighbors+guides capability (Sprint 12 Phase 6). Sidebar runs
   * never set it and keep the guide-only capability minted per run here.
   */
  readonly workshopCapability?: AnyAgentCapability;
}

/** Product-only prompt semantics; it never owns transport or lifecycle. */
export interface PromptedPassageProfile<Focus extends string> {
  readonly name: string;
  readonly defaultFocus: Focus;
  readonly toolName: (focus: Focus) => string;
  readonly promptPaths: (focus: Focus) => readonly string[];
  readonly roleDescription: (focus: Focus) => string;
  readonly taskInstruction: (focus: Focus) => string;
  readonly passageHeading: string;
  readonly contextHeading: string;
  readonly fallbackInstructions: (focus: Focus) => string;
  readonly closingInstruction?: (focus: Focus) => string;
}

export const resolvePassageRunPolicy = (
  includeCraftGuides: boolean | undefined,
  retainConversation: boolean | undefined,
  hasWorkshopCapability: boolean
) => {
  if (retainConversation) {
    // Retained runs are Workshop tool sidecars: the composite catalog rides
    // when the caller minted one; otherwise the run has no capability rounds.
    return hasWorkshopCapability
      ? AGENT_RUN_POLICIES.workshopTool
      : AGENT_RUN_POLICIES.workshopToolWithoutResources;
  }
  return includeCraftGuides !== false
    ? AGENT_RUN_POLICIES.assistant
    : AGENT_RUN_POLICIES.assistantWithoutResources;
};

/**
 * Neutral prompt-to-run assembly for passage assistants. It deliberately has
 * no knowledge of dialogue, prose, or Writing Tools product language.
 */
export class PromptedPassageAssistant {
  constructor(
    private readonly agentRunEngine: AgentRunEngine,
    private readonly promptLoader: PromptLoader,
    private readonly createGuideCapability: AgentCapabilityFactory,
    private readonly outputChannel?: LogSink
  ) {}

  /** Render once so a priced request can bind and send the exact same messages. */
  async render<Focus extends string>(
    profile: PromptedPassageProfile<Focus>, input: PassageAssistantInput, selected?: Focus, log?: LogSink
  ) {
    const focus = selected ?? profile.defaultFocus;
    const sharedPrompts = await this.promptLoader.loadSharedPrompts();
    const toolPrompts = await this.loadToolPrompts(profile, focus, log);
    // Each batch tool holds the same immutable source string in a private line list.
    // Measurement, fingerprinting and the eventual handoff join the same parts on demand.
    const lines = this.userMessageLines(profile, focus, input);
    return {
      toolName: profile.toolName(focus),
      systemMessage: this.buildSystemMessage(profile, focus, sharedPrompts, toolPrompts),
      get userMessage() { return lines.join('\n'); }
    };
  }

  async analyze<Focus extends string>(
    profile: PromptedPassageProfile<Focus>,
    input: PassageAssistantInput,
    options: PassageAssistantOptions<Focus> = {}
  ): Promise<ExecutionResult> {
    const rendered = await this.render(profile, input, options.focus, this.outputChannel);
    const retained = options.retainConversation === true;
    const usesGuides = options.includeCraftGuides !== false;
    // Retained (Workshop) runs use the caller-minted composite catalog;
    // sidebar runs mint a fresh guide capability per run so the allowlist
    // snapshot stays scoped to this request and concurrent runs never see
    // each other's catalog.
    const capability = retained
      ? options.workshopCapability
      : usesGuides ? this.createGuideCapability() : undefined;

    return this.agentRunEngine.runInitial({
      ...rendered,
      policy: resolvePassageRunPolicy(
        options.includeCraftGuides,
        options.retainConversation,
        options.workshopCapability !== undefined
      ),
      capability,
      options: {
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 10000,
        maxTokensIsSetting: true,
        signal: options.signal,
        onCapabilityStatus: options.onCapabilityStatus,
        onToken: options.onToken
      }
    });
  }

  private async loadToolPrompts<Focus extends string>(
    profile: PromptedPassageProfile<Focus>,
    focus: Focus, log?: LogSink
  ): Promise<string> {
    const paths = profile.promptPaths(focus);
    try {
      log?.appendLine(`[${profile.name}] Loading prompts:`);
      paths.forEach((path, index) => log?.appendLine(`  ${index + 1}. ${path}`));
      return await this.promptLoader.loadPrompts([...paths]);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log?.appendLine(`[${profile.name}] Could not load prompts, using defaults: ${message}`);
      return profile.fallbackInstructions(focus);
    }
  }

  private buildSystemMessage<Focus extends string>(
    profile: PromptedPassageProfile<Focus>,
    focus: Focus,
    sharedPrompts: string,
    toolPrompts: string
  ): string {
    return [
      profile.roleDescription(focus),
      toolPrompts || profile.fallbackInstructions(focus),
      sharedPrompts
    ].filter(Boolean).join('\n\n---\n\n');
  }

  private userMessageLines<Focus extends string>(
    profile: PromptedPassageProfile<Focus>,
    focus: Focus,
    input: PassageAssistantInput
  ): readonly string[] {
    const lines = [
      profile.taskInstruction(focus),
      '',
      `### ${profile.passageHeading}`,
      '```markdown',
      input.text,
      '```',
      ''
    ];
    const displayPath = assistantSourceDisplayPath(input.excerptSource?.displayPath);
    if (displayPath) {
      lines.push(`Source File: ${displayPath}`, '');
    }
    for (const supplement of input.supplements ?? []) {
      lines.push(`### ${supplement.heading}`, supplement.body, '');
    }
    if (input.contextText?.trim()) {
      lines.push(`### ${profile.contextHeading}`, input.contextText.trim(), '');
    }
    const closingInstruction = profile.closingInstruction?.(focus);
    if (closingInstruction) {
      lines.push(closingInstruction);
    }
    return lines;
  }
}
