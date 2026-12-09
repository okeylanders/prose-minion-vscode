/** Workshop settings, defaults, validation, and settings-route contracts. */

import { MessageEnvelope, MessageType } from '../base';
import type { WorkshopFileEditsMode } from './fileEdits';

// ─────────────────────────────────────────────────────────────────────────────
// Conversation behavior (ADR 2026-07-20) — the writer-owned, room-level
// interaction contract. One transactional object; persona identity never
// changes with it.
// ─────────────────────────────────────────────────────────────────────────────

/** Writer-selected interaction posture for persona conversations. */
export type WorkshopInteractionMode = 'analysis' | 'balanced' | 'conversational';

/** Writer-selected persona expression volume — never an identity switch. */
export type WorkshopPersonaExpressionLevel = 'subtle' | 'full' | 'amplified';

/** Writer-selected ceiling for contextual emotional and personal inference. */
export type WorkshopRelationalDepth = 'reserved' | 'attuned' | 'reflective';

/**
 * Room-level conversation behavior. Host and guest persona turns interpret the
 * same current object through their own stable profiles; deterministic tool
 * runs and tool sidecars never receive it.
 */
export interface WorkshopConversationBehavior {
  interactionMode: WorkshopInteractionMode;
  expressionLevel: WorkshopPersonaExpressionLevel;
  relationalDepth: WorkshopRelationalDepth;
  carryCuesThroughSession: boolean;
  /** Encourage one relevant tool or live-widget assist when it materially helps. */
  proactiveAssistance: boolean;
}

/**
 * The approved complete default (ADR 2026-07-20 §3). Fail-closed target for
 * every IPC/hydration boundary — the host never constructs a partially
 * defaulted combination whose behavior was not designed.
 */
export const DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR: Readonly<WorkshopConversationBehavior> =
  Object.freeze({
    interactionMode: 'balanced',
    expressionLevel: 'full',
    relationalDepth: 'attuned',
    carryCuesThroughSession: true,
    proactiveAssistance: true
  });

/** Durable host preference; inferred cue/attunement memory is intentionally separate. */
export const WORKSHOP_CONVERSATION_BEHAVIOR_SETTING = Object.freeze({
  section: 'proseMinion',
  key: 'workshop.conversationBehavior'
});

export function workshopConversationBehaviorsEqual(
  left: WorkshopConversationBehavior,
  right: WorkshopConversationBehavior
): boolean {
  return left.interactionMode === right.interactionMode
    && left.expressionLevel === right.expressionLevel
    && left.relationalDepth === right.relationalDepth
    && left.carryCuesThroughSession === right.carryCuesThroughSession
    && left.proactiveAssistance === right.proactiveAssistance;
}

/** Writer-authored global context shared only with Workshop personas. */
export interface WorkshopWriterProfile {
  enabled: boolean;
  preferredAddress: string;
  bio: string;
}

export const DEFAULT_WORKSHOP_WRITER_PROFILE: Readonly<WorkshopWriterProfile> = Object.freeze({
  enabled: false,
  preferredAddress: '',
  bio: ''
});

export const WORKSHOP_WRITER_PROFILE_LIMITS = Object.freeze({
  preferredAddress: 80,
  bio: 20_000
});

export const WORKSHOP_WRITER_PROFILE_SETTING = Object.freeze({
  section: 'proseMinion',
  key: 'workshop.writerProfile'
});

/** Optional live-web capability for persona conversations; deterministic tools stay offline. */
export interface WorkshopWebResearchSettings {
  enabled: boolean;
}

export const DEFAULT_WORKSHOP_WEB_RESEARCH_SETTINGS: Readonly<WorkshopWebResearchSettings> =
  Object.freeze({ enabled: false });

export const WORKSHOP_WEB_RESEARCH_SETTING = Object.freeze({
  section: 'proseMinion',
  key: 'workshop.webResearch'
});

/**
 * Workshop Project Memory's one global mode (ADR 2026-11-04 D8; question 1):
 * `off` (the default) gives personas no memory; `ask` holds each proposal for
 * the writer; `auto` saves and tells. Memories stay per project.
 */
export const WORKSHOP_PROJECT_MEMORY_MODES = ['off', 'ask', 'auto'] as const;
export type WorkshopProjectMemoryMode = (typeof WORKSHOP_PROJECT_MEMORY_MODES)[number];

export const WORKSHOP_PROJECT_MEMORY_SETTING = Object.freeze({
  section: 'proseMinion',
  key: 'workshop.projectMemory'
});

/**
 * Every automatic helper draft in the Workshop (ADR 2026-11-05 D5.7, and
 * its amendment of 2026-12-04, D8): a memory's title, summary and kind when
 * the memory sheet opens from a turn, and a session's name and topics when
 * Save session or Export opens. On by default. A press (Draft again,
 * Suggest a draft) still drafts with it off.
 */
export const WORKSHOP_HELPER_DRAFTS_SETTING = Object.freeze({
  section: 'proseMinion',
  key: 'workshop.helperDrafts'
});

/**
 * The key it was renamed from (#3's N3): read by the app's migration, and by
 * `workshopHelperDraftsEnabled` while a copy is unfinished (PR #399 review).
 */
export const WORKSHOP_HELPER_DRAFTS_LEGACY_KEY = 'workshop.memory.helperDrafts';

/** Only an explicit `false` turns drafting off; anything else reads as the default, on. */
export function coerceWorkshopHelperDrafts(raw: unknown): boolean {
  return raw !== false;
}

/**
 * Whether Try again asks the helper for a corrected request (ADR 2026-12-04
 * D8, H6): `auto`, the default, asks; `off` asks nothing, and Try again still
 * runs with the reason and the host's names. `auto` never means the host
 * sends anything.
 */
export const WORKSHOP_TOOL_CALL_REPAIR_SETTING = Object.freeze({
  section: 'proseMinion',
  key: 'workshop.toolCallRepair'
});

export const WORKSHOP_TOOL_CALL_REPAIR_MODES = ['auto', 'off'] as const;
export type WorkshopToolCallRepairMode = typeof WORKSHOP_TOOL_CALL_REPAIR_MODES[number];

/** Only an explicit `off` turns it off; anything else reads as the default, `auto`. */
export function coerceWorkshopToolCallRepair(raw: unknown): WorkshopToolCallRepairMode {
  return raw === 'off' ? 'off' : 'auto';
}

/**
 * Whether personas may react to the writer's message (ADR 2026-11-07 Q8): on
 * by default. Off omits the prompt's permission and drops any reaction
 * trailer as `reactions-off`; the writer's own reactions are not a setting.
 */
export const WORKSHOP_PERSONA_REACTIONS_SETTING = Object.freeze({
  section: 'proseMinion',
  key: 'workshop.reactions.personas'
});

/**
 * Whether personas may suggest the writer's next message (ADR 2026-12-04,
 * addendum 2026-12-09, N3): on by default. Off omits the prompt section,
 * drops any next-prompt trailer as `off`, and hides the composer's ghost.
 */
export const WORKSHOP_NEXT_PROMPT_SUGGESTIONS_SETTING = Object.freeze({
  section: 'proseMinion',
  key: 'workshop.nextPrompt.suggestions'
});

/** Only an explicit `false` turns suggested next messages off; anything else reads as the default, on. */
export function coerceWorkshopNextPromptSuggestions(raw: unknown): boolean {
  return raw !== false;
}

/** Only an explicit `false` turns persona reactions off; anything else reads as the default, on. */
export function coerceWorkshopPersonaReactions(raw: unknown): boolean {
  return raw !== false;
}

/** Fail closed: anything but a known mode reads as `off`. */
export function coerceWorkshopProjectMemoryMode(raw: unknown): WorkshopProjectMemoryMode {
  return WORKSHOP_PROJECT_MEMORY_MODES.find((mode) => mode === raw) ?? 'off';
}

/** Fail closed: only the complete one-field setting shape may enable research. */
export function isValidWorkshopWebResearchSettings(raw: unknown): raw is WorkshopWebResearchSettings {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw)
    && Object.keys(raw).length === 1 && typeof (raw as { enabled?: unknown }).enabled === 'boolean';
}

/** Coerce untrusted settings to the default-off live-web capability. */
export function coerceWorkshopWebResearchSettings(raw: unknown): WorkshopWebResearchSettings {
  return isValidWorkshopWebResearchSettings(raw)
    ? { enabled: (raw as { enabled: boolean }).enabled }
    : { ...DEFAULT_WORKSHOP_WEB_RESEARCH_SETTINGS };
}

/** Compare the value rather than allocation identity for settings synchronization. */
export function workshopWebResearchSettingsEqual(
  left: WorkshopWebResearchSettings,
  right: WorkshopWebResearchSettings
): boolean {
  return left.enabled === right.enabled;
}

export function isValidWorkshopWriterProfile(raw: unknown): raw is WorkshopWriterProfile {
  if (typeof raw !== 'object' || raw === null) {
    return false;
  }
  const allowedKeys = new Set(['enabled', 'preferredAddress', 'bio']);
  const keys = Object.keys(raw);
  if (keys.length !== allowedKeys.size || keys.some((key) => !allowedKeys.has(key))) {
    return false;
  }
  const candidate = raw as {
    enabled?: unknown;
    preferredAddress?: unknown;
    bio?: unknown;
  };
  return typeof candidate.enabled === 'boolean'
    && typeof candidate.preferredAddress === 'string'
    && typeof candidate.bio === 'string'
    && candidate.preferredAddress.trim().length
      <= WORKSHOP_WRITER_PROFILE_LIMITS.preferredAddress
    && candidate.bio.trim().length <= WORKSHOP_WRITER_PROFILE_LIMITS.bio;
}

/**
 * Validate the complete profile and normalize its outer whitespace. Partial,
 * overlong, unknown-key, or mistyped objects fail closed to disabled/empty.
 */
export function coerceWorkshopWriterProfile(raw: unknown): WorkshopWriterProfile {
  if (!isValidWorkshopWriterProfile(raw)) {
    return { ...DEFAULT_WORKSHOP_WRITER_PROFILE };
  }
  return {
    enabled: raw.enabled,
    preferredAddress: raw.preferredAddress.trim(),
    bio: raw.bio.trim()
  };
}

export function isWorkshopWriterProfileActive(profile: WorkshopWriterProfile): boolean {
  return profile.enabled && (profile.preferredAddress.length > 0 || profile.bio.length > 0);
}

export function workshopWriterProfilesEqual(
  left: WorkshopWriterProfile,
  right: WorkshopWriterProfile
): boolean {
  return left.enabled === right.enabled
    && left.preferredAddress === right.preferredAddress
    && left.bio === right.bio;
}

/**
 * Prompt-effective equality: every inactive profile emits no frame, while
 * active profiles are equal only when their writer-authored content matches.
 */
export function workshopWriterProfilePromptsEqual(
  left: WorkshopWriterProfile,
  right: WorkshopWriterProfile
): boolean {
  const leftActive = isWorkshopWriterProfileActive(left);
  const rightActive = isWorkshopWriterProfileActive(right);
  return leftActive === rightActive
    && (!leftActive || workshopWriterProfilesEqual(left, right));
}

/** Code-owned deterministic UI labels — never model-generated. */
export const WORKSHOP_INTERACTION_MODE_LABELS: Readonly<Record<WorkshopInteractionMode, string>> =
  Object.freeze({
    analysis: 'Analyze',
    balanced: 'Balanced',
    conversational: 'Converse'
  });

export const WORKSHOP_RELATIONAL_DEPTH_LABELS: Readonly<Record<WorkshopRelationalDepth, string>> =
  Object.freeze({
    reserved: 'Reserved',
    attuned: 'Attuned',
    reflective: 'Reflective'
  });

export function isWorkshopInteractionMode(value: unknown): value is WorkshopInteractionMode {
  return value === 'analysis' || value === 'balanced' || value === 'conversational';
}

export function isWorkshopPersonaExpressionLevel(
  value: unknown
): value is WorkshopPersonaExpressionLevel {
  return value === 'subtle' || value === 'full' || value === 'amplified';
}

export function isWorkshopRelationalDepth(value: unknown): value is WorkshopRelationalDepth {
  return value === 'reserved' || value === 'attuned' || value === 'reflective';
}

/**
 * The ONE parser for conversation-behavior wire traffic. The object is
 * validated as a whole: a missing, unknown, or mistyped field fails the
 * COMPLETE object closed to the approved default rather than inventing a
 * per-field fallback combination.
 */
export function coerceWorkshopConversationBehavior(raw: unknown): WorkshopConversationBehavior {
  if (typeof raw !== 'object' || raw === null) {
    return { ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR };
  }
  const allowedKeys = new Set([
    'interactionMode',
    'expressionLevel',
    'relationalDepth',
    'carryCuesThroughSession',
    'proactiveAssistance'
  ]);
  if (Object.keys(raw).some((key) => !allowedKeys.has(key))) {
    return { ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR };
  }
  const candidate = raw as {
    interactionMode?: unknown;
    expressionLevel?: unknown;
    relationalDepth?: unknown;
    carryCuesThroughSession?: unknown;
    proactiveAssistance?: unknown;
  };
  // Normalize behavior objects written before 02B-A without discarding the
  // writer's other explicit choices. The contributed schema requires the
  // field for every newly written value.
  const proactiveAssistance = candidate.proactiveAssistance === undefined
    ? DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR.proactiveAssistance
    : candidate.proactiveAssistance;
  if (
    !isWorkshopInteractionMode(candidate.interactionMode) ||
    !isWorkshopPersonaExpressionLevel(candidate.expressionLevel) ||
    !isWorkshopRelationalDepth(candidate.relationalDepth) ||
    typeof candidate.carryCuesThroughSession !== 'boolean' ||
    typeof proactiveAssistance !== 'boolean'
  ) {
    return { ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR };
  }
  return {
    interactionMode: candidate.interactionMode,
    expressionLevel: candidate.expressionLevel,
    relationalDepth: candidate.relationalDepth,
    carryCuesThroughSession: candidate.carryCuesThroughSession,
    proactiveAssistance
  };
}

/**
 * Trusted transition metadata: the room's system-prompt behavior changed
 * between the last committed persona reply and the writer turn this rides
 * with. Multiple selections before the next persona turn coalesce into one
 * transition; a selection that never governed a committed turn is not
 * transcript history.
 */
export interface WorkshopConversationBehaviorTransition {
  from: Pick<
    WorkshopConversationBehavior,
    'interactionMode' | 'expressionLevel' | 'relationalDepth'
  >;
  to: Pick<
    WorkshopConversationBehavior,
    'interactionMode' | 'expressionLevel' | 'relationalDepth'
  >;
  reason: 'writer-selected';
}

/**
 * One submission of the Conversation Settings modal's complete draft. The
 * profile remains a separate persisted object, but both values enter the live
 * room only after the single guarded system-message replacement batch succeeds.
 */
export interface WorkshopSetConversationSettingsPayload {
  behavior: WorkshopConversationBehavior;
  writerProfile: WorkshopWriterProfile;
  webResearch: WorkshopWebResearchSettings;
  /**
   * The Memory tab's mode, when the writer picked one (ADR 2026-11-04 D8): global, written to the writer's settings.
   * Absent leaves the host's mode as it stands (PR #236 F-02).
   */
  projectMemory?: WorkshopProjectMemoryMode;
  /** The Behavior tab's suggested-file-edits pick (ADR 2026-11-05 D11), likewise; absent leaves it as it stands. */
  fileEdits?: WorkshopFileEditsMode;
}

export interface WorkshopSetConversationSettingsMessage
  extends MessageEnvelope<WorkshopSetConversationSettingsPayload> {
  type: MessageType.WORKSHOP_SET_CONVERSATION_SETTINGS;
}
