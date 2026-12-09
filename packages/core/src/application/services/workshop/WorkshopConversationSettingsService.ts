import type { WorkshopOptionalInstructionStates } from '@shared/constants/workshopOptionalInstructions';
import { LogSink, SettingsStore } from '@/platform';
import { WorkshopSessionService } from './WorkshopSessionService';
import { AssistantToolService } from '@services/analysis/AssistantToolService';
import { WorkshopWriterProfileService } from './WorkshopWriterProfileService';
import {
  coerceWorkshopConversationBehavior,
  coerceWorkshopWriterProfile,
  workshopConversationBehaviorsEqual,
  workshopWriterProfilePromptsEqual,
  workshopWriterProfilesEqual,
  WORKSHOP_CONVERSATION_BEHAVIOR_SETTING,
  WORKSHOP_WEB_RESEARCH_SETTING,
  coerceWorkshopProjectMemoryMode,
  coerceWorkshopFileEditsMode,
  coerceWorkshopPersonaReactions,
  coerceWorkshopNextPromptSuggestions,
  WORKSHOP_NEXT_PROMPT_SUGGESTIONS_SETTING,
  WORKSHOP_PERSONA_REACTIONS_SETTING,
  WorkshopFileEditsMode,
  WorkshopConversationBehavior,
  WorkshopPersonaId,
  WorkshopWriterProfile,
  WorkshopWebResearchSettings,
  WorkshopProjectMemoryMode,
  coerceWorkshopWebResearchSettings,
  isValidWorkshopWebResearchSettings,
  workshopWebResearchSettingsEqual
} from '@messages';
import {
  renderWorkshopStandingDirectiveFrames
} from '@/application/services/workshop/directives/WorkshopStandingDirectiveFrames';
import {
  undoWorkshopGlobalModeWrites,
  workshopGlobalModeRefusals,
  type WorkshopGlobalModeRefusals,
  workshopFileEditsModeSetting,
  workshopProjectMemoryModeSetting,
  type WorkshopGlobalModeSetting
} from '@/application/services/workshop/WorkshopConversationSettingsPartialApply';
import { readWorkshopMemorySuggestionLevel, readWorkshopOptionalInstructions, workshopOptionalInstructionReads, WorkshopPromptedGrammars, WorkshopPromptedLevel } from '@/application/services/workshop/WorkshopPromptedGrammars';
import { WorkshopPromptedProfile } from '@/application/services/workshop/WorkshopPromptedProfile';
import type { WorkshopMemorySuggestionLevel } from '@shared/constants/workshopMemorySuggestions';

export interface WorkshopConversationSettingsPersistenceErrors {
  behavior?: string;
  writerProfile?: string;
  webResearch?: string;
}

export interface WorkshopConversationSettingsUpdate {
  changed: boolean;
  deferred: boolean;
  /** A display name edit whose room behavior and prompt are unchanged. */
  profileDisplayOnly?: true;
  /** Settings active in the room that VS Code could not save for restart. */
  persistenceErrors?: WorkshopConversationSettingsPersistenceErrors;
  /** Global modes VS Code refused to change: never active, each still its effective mode (PR #236 F-01). */
  modeRefusals?: WorkshopGlobalModeRefusals;
}

interface WorkshopConversationSettingsApplyResult extends WorkshopConversationSettingsUpdate {
  behaviorChanged: boolean;
  profileChanged: boolean;
}

interface PendingPersistence<T> {
  storedValue: T;
  appliedValue: T;
}

/**
 * Composition-root-owned coordinator for the Conversation Settings surface.
 * Behavior remains session-owned while the injected profile service owns the
 * separate global Writer Profile; this class gives their live prompt effects
 * one serialized, guarded commit boundary.
 *
 * Both webview surfaces own a MessageHandler and therefore observe the same VS
 * Code configuration events. Serializing here keeps those duplicate callbacks
 * idempotent, prevents rapid external edits from committing out of order, and
 * preserves the between-run system-message replacement invariant.
 */
export class WorkshopConversationSettingsService {
  /** The global project-memory mode: read live, written by an apply, and that write undone when the apply fails. */
  private readonly projectMemoryMode: WorkshopGlobalModeSetting<WorkshopProjectMemoryMode>;
  /** The global file-edits mode (ADR 2026-11-05 D11), as for memory. */
  private readonly fileEditsMode: WorkshopGlobalModeSetting<WorkshopFileEditsMode>;
  private queue: Promise<void> = Promise.resolve();
  private externalSyncPending = false;
  /** Profile this room’s retained persona prompts hold, by an apply or an install; unknown after a rollback. */
  private readonly promptedProfile: WorkshopPromptedProfile;
  private pendingBehaviorPersistence?: PendingPersistence<WorkshopConversationBehavior>;
  private pendingWebResearchPersistence?: PendingPersistence<WorkshopWebResearchSettings>;
  private webResearch: WorkshopWebResearchSettings;
  /** Which optional grammars (memory, file edits, persona reactions) and which memory-suggestion level the persona prompts were last built with. */
  private readonly prompted: WorkshopPromptedGrammars;
  private readonly promptedSuggestions: WorkshopPromptedLevel<WorkshopMemorySuggestionLevel>;

  constructor(
    private readonly session: WorkshopSessionService,
    private readonly assistantToolService: AssistantToolService,
    private readonly settings: SettingsStore,
    private readonly outputChannel: LogSink,
    private readonly writerProfileService: WorkshopWriterProfileService
  ) {
    this.promptedProfile = new WorkshopPromptedProfile(writerProfileService.getProfile());
    this.projectMemoryMode = workshopProjectMemoryModeSetting(settings, outputChannel);
    this.fileEditsMode = workshopFileEditsModeSetting(settings, outputChannel);
    this.webResearch = this.readWebResearchSetting();
    this.prompted = new WorkshopPromptedGrammars({
      projectMemory: () => this.projectMemoryOn(),
      fileEdits: () => this.fileEditsOpen(),
      personaReactions: () => this.personaReactionsOpen(),
      nextPrompt: () => this.nextPromptOpen(),
      ...workshopOptionalInstructionReads(() => this.optionalInstructions())
    });
    this.promptedSuggestions = new WorkshopPromptedLevel('Memory suggestions', () => this.memorySuggestionLevel(), () => this.projectMemoryOn());
  }

  /**
   * Apply and persist the modal's complete submission. The project-memory (ADR 2026-11-04 D8) and file-edits
   * (ADR 2026-11-05 D11) modes are global and read live, so they are written first, for the prompt rebuild
   * below. An absent mode is left as it is; an unknown one is written `off`.
   */
  applyFromWebview(
    rawBehavior: unknown,
    rawWriterProfile: unknown,
    rawWebResearch: unknown = undefined,
    rawProjectMemory: unknown = undefined,
    rawFileEdits: unknown = undefined
  ): Promise<WorkshopConversationSettingsUpdate> {
    const nextBehavior = coerceWorkshopConversationBehavior(rawBehavior);
    const nextProfile = coerceWorkshopWriterProfile(rawWriterProfile);
    const nextWebResearch = coerceWorkshopWebResearchSettings(rawWebResearch);
    const nextProjectMemory = rawProjectMemory === undefined ? undefined : coerceWorkshopProjectMemoryMode(rawProjectMemory);
    const nextFileEdits = rawFileEdits === undefined ? undefined : coerceWorkshopFileEditsMode(rawFileEdits);
    return this.serialize(async () => {
      this.assertBetweenRuns();
      const modes = { projectMemory: this.projectMemoryMode, fileEdits: this.fileEditsMode };
      const writes = { projectMemory: await modes.projectMemory.write(nextProjectMemory), fileEdits: await modes.fileEdits.write(nextFileEdits) };
      const result = await this.apply(nextBehavior, nextProfile)
        .catch((error: unknown) => undoWorkshopGlobalModeWrites(modes, writes, error));
      this.externalSyncPending = false;
      const pendingBehavior = this.pendingBehaviorPersistence;
      const pendingWebResearch = this.pendingWebResearchPersistence;
      const persistBehavior = result.behaviorChanged
        || (pendingBehavior !== undefined
          && workshopConversationBehaviorsEqual(pendingBehavior.appliedValue, nextBehavior));
      const persistProfile = result.profileChanged || this.writerProfileService.needsPersistence(nextProfile);
      const webResearchChanged = !workshopWebResearchSettingsEqual(this.webResearch, nextWebResearch);
      const persistWebResearch = webResearchChanged
        || (pendingWebResearch !== undefined
          && workshopWebResearchSettingsEqual(pendingWebResearch.appliedValue, nextWebResearch));
      this.webResearch = nextWebResearch;
      const changed = result.changed || webResearchChanged;
      if (webResearchChanged) delete result.profileDisplayOnly;
      const modeRefusals = workshopGlobalModeRefusals(modes, writes);
      if (!persistBehavior && !persistProfile && !persistWebResearch) {
        return { ...this.publicResult({ ...result, changed }), ...modeRefusals };
      }

      const persistenceErrors: WorkshopConversationSettingsPersistenceErrors = {};
      if (persistBehavior) {
        try {
          await this.settings.update(
            WORKSHOP_CONVERSATION_BEHAVIOR_SETTING.section,
            WORKSHOP_CONVERSATION_BEHAVIOR_SETTING.key,
            nextBehavior
          );
          this.pendingBehaviorPersistence = undefined;
        } catch (error) {
          persistenceErrors.behavior = this.errorMessage(error);
          this.pendingBehaviorPersistence = {
            storedValue: this.readBehaviorSetting(),
            appliedValue: { ...nextBehavior }
          };
        }
      }
      if (persistProfile) {
        try {
          await this.writerProfileService.persist(nextProfile);
        } catch (error) {
          persistenceErrors.writerProfile = this.errorMessage(error);
        }
      }
      if (persistWebResearch) {
        try {
          await this.settings.update(
            WORKSHOP_WEB_RESEARCH_SETTING.section,
            WORKSHOP_WEB_RESEARCH_SETTING.key,
            nextWebResearch
          );
          this.pendingWebResearchPersistence = undefined;
        } catch (error) {
          persistenceErrors.webResearch = this.errorMessage(error);
          this.pendingWebResearchPersistence = {
            storedValue: this.readWebResearchSetting(),
            appliedValue: { ...nextWebResearch }
          };
        }
      }
      if (changed) this.logSettingsApplied(nextBehavior, nextProfile, nextWebResearch);
      return {
        ...this.publicResult(Object.keys(persistenceErrors).length > 0 ? { ...result, changed, persistenceErrors } : { ...result, changed }),
        ...modeRefusals
      };
    });
  }

  /**
   * Pull an edit made through VS Code Settings/settings.json into the live room.
   * An active response keeps its captured behavior; the latest external value
   * is applied once the run settles.
   */
  syncFromSettings(): Promise<WorkshopConversationSettingsUpdate> {
    return this.serialize(async () => {
      this.externalSyncPending = true;
      if (this.hasActiveRun()) {
        this.outputChannel.appendLine(
          '[WorkshopConversationSettingsService] External settings change deferred until the active run settles'
        );
        return { changed: false, deferred: true };
      }
      const previousWebResearch = this.webResearch;
      const result = await this.apply(
        this.resolveBehaviorSetting(this.readBehaviorSetting()),
        this.writerProfileService.effectiveSetting()
      );
      this.webResearch = this.resolveWebResearchSetting(this.readWebResearchSetting());
      this.externalSyncPending = false;
      const webResearchChanged = !workshopWebResearchSettingsEqual(previousWebResearch, this.webResearch);
      const changed = result.changed || webResearchChanged;
      if (webResearchChanged) delete result.profileDisplayOnly;
      if (changed) this.logSettingsApplied(
        this.session.getConversationBehavior(),
        this.writerProfileService.getProfile(),
        this.webResearch
      );
      return this.publicResult({
        ...result,
        changed
      });
    });
  }

  /** Refresh retained persona prompts after a missed or refused replacement, preserving the room’s saved behavior. */
  syncWriterProfile(conversationId?: string): Promise<void> | undefined {
    const effective = this.writerProfileService.effectiveSetting();
    const prompted = this.promptedProfile.get();
    if (prompted && workshopWriterProfilesEqual(effective, prompted)
      && workshopWriterProfilesEqual(effective, this.writerProfileService.getProfile())) {
      return;
    }
    // A tool's retained system prompt does not contain the writer bio.
    if (conversationId && !this.replacementTargets().some(target => target.conversationId === conversationId)) {
      return;
    }
    return this.serialize(async () => {
      await this.apply(this.session.getConversationBehavior(), this.writerProfileService.effectiveSetting());
    });
  }

  /**
   * An install bound conversations whose prompts were built from `builtWith`, read before its await (tabs
   * follow-ups item 0). An apply in that window rebuilt only the conversations being replaced, so record what
   * these hold, and rebuild now if the setting moved. A failed rebuild keeps the record: the next send's
   * `syncWriterProfile` tries again and refuses the send. Called as the install binds, before any send.
   */
  adoptInstalledPrompts(builtWith: WorkshopWriterProfile): Promise<void> | undefined {
    this.promptedProfile.install(builtWith);
    const effective = this.writerProfileService.effectiveSetting();
    if (!workshopWriterProfilePromptsEqual(builtWith, effective)) {
      this.outputChannel.appendLine(
        `[WorkshopConversationSettingsService] Installed conversations hold an earlier writer profile; rebuilding ` +
        `(builtWithProfileEnabled=${builtWith.enabled}, profileEnabled=${effective.enabled})`
      );
    }
    return this.syncWriterProfile();
  }

  /** Taken before a room replacement, so its rollback knows whether an install recorded prompts since. */
  installedPromptsMark(): number {
    return this.promptedProfile.mark();
  }

  /** A room replacement rolled back: when an install came since `mark`, the next send rebuilds what it restored. */
  forgetInstalledPrompts(mark: number): void {
    this.promptedProfile.rollBack(mark);
  }

  /** Apply the latest deferred external value after a Workshop run settles. */
  flushDeferredSettingsSync(): Promise<WorkshopConversationSettingsUpdate> {
    return this.serialize(async () => {
      if (!this.externalSyncPending) {
        return { changed: false, deferred: false };
      }
      if (this.hasActiveRun()) {
        return { changed: false, deferred: true };
      }
      const previousWebResearch = this.webResearch;
      const result = await this.apply(
        this.resolveBehaviorSetting(this.readBehaviorSetting()),
        this.writerProfileService.effectiveSetting()
      );
      this.webResearch = this.resolveWebResearchSetting(this.readWebResearchSetting());
      this.externalSyncPending = false;
      const webResearchChanged = !workshopWebResearchSettingsEqual(previousWebResearch, this.webResearch);
      const changed = result.changed || webResearchChanged;
      if (webResearchChanged) delete result.profileDisplayOnly;
      if (changed) this.logSettingsApplied(
        this.session.getConversationBehavior(),
        this.writerProfileService.getProfile(),
        this.webResearch
      );
      return this.publicResult({
        ...result,
        changed
      });
    });
  }

  private async apply(
    nextBehavior: WorkshopConversationBehavior,
    nextProfile: WorkshopWriterProfile
  ): Promise<WorkshopConversationSettingsApplyResult> {
    const previousBehavior = this.session.getConversationBehavior();
    const previousProfile = this.promptedProfile.get();
    const promptedMark = this.promptedProfile.mark();
    const behaviorChanged = !workshopConversationBehaviorsEqual(previousBehavior, nextBehavior);
    const profileChanged = !workshopWriterProfilesEqual(this.writerProfileService.getProfile(), nextProfile);
    const roomProfileChanged = !previousProfile || !workshopWriterProfilesEqual(previousProfile, nextProfile);
    const grammarChanges = this.prompted.changes();
    const suggestionChange = this.promptedSuggestions.change();
    const suggestionRebuild = suggestionChange?.rebuild === true;
    if (!behaviorChanged && !profileChanged && !roomProfileChanged && grammarChanges.length === 0 && !suggestionRebuild) {
      // A level that moved while project memory is off is in no prompt: recorded, nothing rebuilt.
      this.promptedSuggestions.commit(suggestionChange, () => undefined);
      return { changed: false, deferred: false, behaviorChanged: false, profileChanged: false };
    }

    const rebuildPrompt =
      !previousProfile
      || !workshopWriterProfilePromptsEqual(previousProfile, nextProfile)
      || previousBehavior.interactionMode !== nextBehavior.interactionMode
      || previousBehavior.expressionLevel !== nextBehavior.expressionLevel
      || previousBehavior.relationalDepth !== nextBehavior.relationalDepth
      || grammarChanges.length > 0
      || suggestionRebuild;
    if (rebuildPrompt) {
      await this.assistantToolService.replaceWorkshopConversationSettings(
        this.replacementTargets(),
        nextBehavior,
        nextProfile,
        renderWorkshopStandingDirectiveFrames(this.session)
      );
    }

    this.session.setConversationBehavior(nextBehavior);
    // Not when an install or rollback during the rebuild replaced the conversations it rebuilt.
    this.promptedProfile.commit(nextProfile, promptedMark);
    if (profileChanged) {
      this.writerProfileService.commit(nextProfile);
    }
    const log = (line: string): void => this.outputChannel.appendLine(`[WorkshopConversationSettingsService] ${line}`);
    this.prompted.commit(grammarChanges, log);
    this.promptedSuggestions.commit(suggestionChange, log);
    return {
      changed: true, deferred: false, behaviorChanged, profileChanged,
      ...(!behaviorChanged && !rebuildPrompt && previousProfile?.preferredAddress !== nextProfile.preferredAddress
        && { profileDisplayOnly: true as const })
    };
  }

  getWriterProfile(): WorkshopWriterProfile {
    return this.writerProfileService.getProfile();
  }

  /**
   * Serialize a standing-directive prompt replacement with behavior/profile
   * edits so two system-message batches cannot interleave.
   */
  replaceStandingDirectiveFrames(frames: readonly string[]): Promise<void> {
    return this.serialize(async () => {
      this.assertBetweenRuns();
      const profile = this.writerProfileService.getProfile();
      const promptedMark = this.promptedProfile.mark();
      await this.assistantToolService.replaceWorkshopConversationSettings(
        this.replacementTargets(),
        this.session.getConversationBehavior(),
        profile,
        frames
      );
      this.promptedProfile.commit(profile, promptedMark);
    });
  }

  getWebResearch(): WorkshopWebResearchSettings {
    return { ...this.webResearch };
  }

  /** The global project-memory mode, read live (D8): the Memory tab's draft starts from it. */
  getProjectMemoryMode(): WorkshopProjectMemoryMode {
    return this.projectMemoryMode.get();
  }

  /** `proseMinion.workshop.fileEdits`, read live (ADR 2026-11-05 D9): unset is `ask`, anything unknown `off`. */
  getFileEditsMode(): WorkshopFileEditsMode {
    return this.fileEditsMode.get();
  }

  /** Whether personas propose file edits now: the prompt teaches the trailer, and a reply's frames are read. */
  fileEditsOpen(): boolean {
    return this.getFileEditsMode() === 'ask';
  }

  /** `proseMinion.workshop.reactions.personas` (ADR 2026-11-07 Q8), read live: only an explicit `false` is off. */
  personaReactionsOpen(): boolean {
    return coerceWorkshopPersonaReactions(
      this.settings.get<unknown>(WORKSHOP_PERSONA_REACTIONS_SETTING.section, WORKSHOP_PERSONA_REACTIONS_SETTING.key)
    );
  }

  /** Each optional instruction set (`workshop.instructions.<id>`, ADR 2026-12-09 D8), read live. */
  optionalInstructions(): WorkshopOptionalInstructionStates { return readWorkshopOptionalInstructions(this.settings); }
  /** `proseMinion.workshop.nextPrompt.suggestions` (ADR 2026-12-04, addendum 2026-12-09, N3), read live: only an explicit `false` is off. */
  nextPromptOpen(): boolean {
    return coerceWorkshopNextPromptSuggestions(
      this.settings.get<unknown>(WORKSHOP_NEXT_PROMPT_SUGGESTIONS_SETTING.section, WORKSHOP_NEXT_PROMPT_SUGGESTIONS_SETTING.key)
    );
  }

  /** `proseMinion.workshop.memory.suggestions`, read live: how readily personas suggest notes. Unset or unknown is Sparingly. */
  memorySuggestionLevel(): WorkshopMemorySuggestionLevel {
    return readWorkshopMemorySuggestionLevel(this.settings);
  }

  private projectMemoryOn(): boolean {
    return this.getProjectMemoryMode() !== 'off';
  }

  private readWebResearchSetting(): WorkshopWebResearchSettings {
    const raw = this.settings.get<unknown>(
      WORKSHOP_WEB_RESEARCH_SETTING.section,
      WORKSHOP_WEB_RESEARCH_SETTING.key
    );
    if (raw !== undefined && !isValidWorkshopWebResearchSettings(raw)) {
      this.outputChannel.appendLine(
        '[WorkshopConversationSettingsService] Rejected invalid web research setting; using the disabled default'
      );
    }
    return coerceWorkshopWebResearchSettings(raw);
  }

  private replacementTargets(): Array<{
    conversationId: string;
    personaId: WorkshopPersonaId;
    role: 'host' | 'guest';
  }> {
    const targets: Array<{
      conversationId: string;
      personaId: WorkshopPersonaId;
      role: 'host' | 'guest';
    }> = [];
    const hostConversationId = this.session.getHostConversationId();
    if (hostConversationId) {
      targets.push({
        conversationId: hostConversationId,
        personaId: this.session.getSelectedPersonaId(),
        role: 'host'
      });
    }
    for (const guest of this.session.getSnapshot().participants.personaGuests) {
      const conversationId = this.session.getPersonaGuestConversationId(guest.personaId);
      if (guest.liveness === 'live' && conversationId) {
        targets.push({ conversationId, personaId: guest.personaId, role: 'guest' });
      }
    }
    return targets;
  }

  private readBehaviorSetting(): WorkshopConversationBehavior {
    return coerceWorkshopConversationBehavior(
      this.settings.get<unknown>(
        WORKSHOP_CONVERSATION_BEHAVIOR_SETTING.section,
        WORKSHOP_CONVERSATION_BEHAVIOR_SETTING.key
      )
    );
  }

  private resolveBehaviorSetting(
    storedValue: WorkshopConversationBehavior
  ): WorkshopConversationBehavior {
    const pending = this.pendingBehaviorPersistence;
    if (!pending) {
      return storedValue;
    }
    if (workshopConversationBehaviorsEqual(storedValue, pending.storedValue)) {
      return { ...pending.appliedValue };
    }
    this.pendingBehaviorPersistence = undefined;
    return storedValue;
  }

  private resolveWebResearchSetting(
    storedValue: WorkshopWebResearchSettings
  ): WorkshopWebResearchSettings {
    const pending = this.pendingWebResearchPersistence;
    if (!pending) return storedValue;
    if (workshopWebResearchSettingsEqual(storedValue, pending.storedValue)) {
      return { ...pending.appliedValue };
    }
    this.pendingWebResearchPersistence = undefined;
    return storedValue;
  }

  private logSettingsApplied(
    behavior: WorkshopConversationBehavior,
    profile: WorkshopWriterProfile,
    webResearch: WorkshopWebResearchSettings
  ): void {
    this.outputChannel.appendLine(
      `[WorkshopConversationSettingsService] Conversation settings applied ` +
      `(mode=${behavior.interactionMode}, expression=${behavior.expressionLevel}, ` +
      `relationalDepth=${behavior.relationalDepth}, carry=${behavior.carryCuesThroughSession}, ` +
      `proactiveAssistance=${behavior.proactiveAssistance}, ` +
      `profileEnabled=${profile.enabled}, profileHasContent=${profile.preferredAddress.length > 0 || profile.bio.length > 0}, ` +
      `webResearchEnabled=${webResearch.enabled})`
    );
  }

  private assertBetweenRuns(): void {
    if (this.hasActiveRun()) {
      throw new Error('A Workshop response is still running.');
    }
  }

  private hasActiveRun(): boolean {
    return this.session.getSnapshot().activeRequestId !== undefined;
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private publicResult(
    result: WorkshopConversationSettingsApplyResult
  ): WorkshopConversationSettingsUpdate {
    return {
      changed: result.changed,
      deferred: result.deferred,
      ...(result.profileDisplayOnly && { profileDisplayOnly: true as const }),
      ...(result.persistenceErrors ? { persistenceErrors: result.persistenceErrors } : {})
    };
  }

  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }
}
