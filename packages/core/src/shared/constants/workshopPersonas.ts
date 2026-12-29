/**
 * Deterministic Workshop host catalog (ADR 2026-07-09).
 *
 * The catalog is product metadata only: it has no React concerns and every
 * prompt path is relative to PromptLoader's system-prompts root.
 */

import type {
  WorkshopConversationBehavior,
  WorkshopPersonaExpressionLevel,
  WorkshopInteractionMode,
  WorkshopPersonaId,
  WorkshopRelationalDepth
} from '@messages';
import type { WorkshopMemorySuggestionLevel } from '@shared/constants/workshopMemorySuggestions';
import {
  WORKSHOP_OPTIONAL_INSTRUCTIONS,
  type WorkshopOptionalInstructionStates
} from '@shared/constants/workshopOptionalInstructions';

export interface WorkshopPersonaDescriptor {
  id: WorkshopPersonaId;
  label: string;
  specialty: string;
  description: string;
  /**
   * The lane fragment the generated guest opening asks for ("the rhythm",
   * "the dialogue"). Sprint 13C: the untouched default must be
   * persona-addressed and must never reference a pinned excerpt.
   */
  guestOpeningFocus: string;
  promptPath: string;
  /**
   * Full-expression overlay paired 1:1 with the foundation prompt
   * (ADR 2026-07-20 §5). Included for Full and Amplified; omitted for Subtle.
   */
  expressionProfilePath: string;
  /**
   * Amplified calibration paired 1:1 with the foundation and Full overlay.
   */
  expressionCalibrationPath: string;
}

export const DEFAULT_WORKSHOP_PERSONA_ID: WorkshopPersonaId = 'jill';

export const WORKSHOP_GUEST_CAPACITY = 2;
export const WORKSHOP_HOST_BASE_PROMPT_PATH = 'workshop-personas/base.md';
export const WORKSHOP_GUEST_BASE_PROMPT_PATH = 'workshop-personas/guest-base.md';

export const WORKSHOP_PERSONA_CATALOG: readonly WorkshopPersonaDescriptor[] = [
  { id: 'jill', label: 'Jill', specialty: 'Creative writing partner', description: 'Warm developmental and line-level craft support for the work in front of you.', guestOpeningFocus: 'the writing', promptPath: 'workshop-personas/jill.md', expressionProfilePath: 'workshop-personas/expression-profiles/jill.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/jill.md' },
  { id: 'agnes', label: 'Sister Agnes', specialty: 'Theme & symbolism', description: 'Keeps themes embodied, symbols intentional, and insight earned on the page.', guestOpeningFocus: 'the theme and symbolism', promptPath: 'workshop-personas/agnes.md', expressionProfilePath: 'workshop-personas/expression-profiles/agnes.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/agnes.md' },
  { id: 'cliff', label: 'Cliff', specialty: 'Cliché & repetition', description: 'Finds tired phrasing, echo words, and accidental patterns without mistaking motifs for tics.', guestOpeningFocus: 'the repetition', promptPath: 'workshop-personas/cliff.md', expressionProfilePath: 'workshop-personas/expression-profiles/cliff.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/cliff.md' },
  { id: 'dev', label: 'Dev', specialty: 'Dialogue & microbeats', description: 'Listens for distinct voices, subtext, purposeful tags, and physical beats that reveal character.', guestOpeningFocus: 'the dialogue', promptPath: 'workshop-personas/dev.md', expressionProfilePath: 'workshop-personas/expression-profiles/dev.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/dev.md' },
  { id: 'edna', label: 'Edna', specialty: 'Reader-breaking logic', description: 'Flags only contradictions, impossible scene logic, and trust-breaking information errors.', guestOpeningFocus: 'the scene logic', promptPath: 'workshop-personas/edna.md', expressionProfilePath: 'workshop-personas/expression-profiles/edna.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/edna.md' },
  { id: 'felix', label: 'Felix', specialty: 'Rhythm & pacing', description: 'Reads for sentence music, white space, pace, and the moments prose needs a rest.', guestOpeningFocus: 'the rhythm', promptPath: 'workshop-personas/felix.md', expressionProfilePath: 'workshop-personas/expression-profiles/felix.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/felix.md' },
  { id: 'harper', label: 'Harper', specialty: 'Craft mentorship', description: 'Turns visible patterns into durable writing principles and practical habits.', guestOpeningFocus: 'the craft lessons', promptPath: 'workshop-personas/harper.md', expressionProfilePath: 'workshop-personas/expression-profiles/harper.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/harper.md' },
  { id: 'margot', label: 'Margot', specialty: 'Voice & POV', description: 'Tracks narrative distance, point of view, tense, and whether the narration stays in character.', guestOpeningFocus: 'the voice', promptPath: 'workshop-personas/margot.md', expressionProfilePath: 'workshop-personas/expression-profiles/margot.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/margot.md' },
  { id: 'penny', label: 'Penny', specialty: 'Reader experience', description: 'Responds as an attentive young reader who knows only what the page has earned.', guestOpeningFocus: 'the reader experience', promptPath: 'workshop-personas/penny.md', expressionProfilePath: 'workshop-personas/expression-profiles/penny.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/penny.md' },
  { id: 'quinn', label: 'Quinn', specialty: 'Continuity', description: 'Traces props, blocking, timeline, weather, and character state through the scene.', guestOpeningFocus: 'the continuity', promptPath: 'workshop-personas/quinn.md', expressionProfilePath: 'workshop-personas/expression-profiles/quinn.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/quinn.md' },
  { id: 'theo', label: 'Theo', specialty: 'Stakes & engagement', description: 'Tests a scene’s engine: goals, obstacles, turns, consequences, and forward pull.', guestOpeningFocus: 'the stakes', promptPath: 'workshop-personas/theo.md', expressionProfilePath: 'workshop-personas/expression-profiles/theo.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/theo.md' },
  { id: 'wren', label: 'Wren', specialty: 'Line craft', description: 'Strengthens specific sentences through vivid detail, precise verbs, and cleaner distance.', guestOpeningFocus: 'the lines', promptPath: 'workshop-personas/wren.md', expressionProfilePath: 'workshop-personas/expression-profiles/wren.md', expressionCalibrationPath: 'workshop-personas/expression-calibrations/wren.md' }
];

/**
 * The generated guest opening (Sprint 13C): persona-addressed, warm, and
 * deliberately assignment-neutral. Invitations are excerpt-gated, but the
 * room may contain broader conversation and resources; boilerplate must not
 * falsely prescribe the pin as the guest's task. With no persona selected yet
 * the fallback still reads as a room ask, never a passage ask.
 */
export function defaultWorkshopGuestOpening(personaId?: WorkshopPersonaId): string {
  const persona = personaId ? PERSONAS_BY_ID.get(personaId) : undefined;
  if (!persona) {
    return 'Read the room and give me your perspective here.';
  }
  return `Hey ${persona.label}! read the room and help me with ${persona.guestOpeningFocus} here.`;
}

/**
 * Shared interaction resources (ADR 2026-07-20 §2). One contract, three mode
 * definitions — exactly one selected mode is assembled per persona
 * conversation. Mode resources contain no persona names; personas are never
 * forked into per-mode prompt files.
 */
export const WORKSHOP_INTERACTION_CONTRACT_PROMPT_PATH =
  'workshop-personas/interaction-contract.md';

export const WORKSHOP_INTERACTION_MODE_PROMPT_PATHS: Readonly<
  Record<WorkshopInteractionMode, string>
> = Object.freeze({
  analysis: 'workshop-personas/interaction-modes/analysis.md',
  balanced: 'workshop-personas/interaction-modes/balanced.md',
  conversational: 'workshop-personas/interaction-modes/conversational.md'
});

export const WORKSHOP_RELATIONAL_CONTRACT_PROMPT_PATH =
  'workshop-personas/relational-contract.md';
export const WORKSHOP_ANALYSIS_CAPABILITY_PROMPT_PATH =
  'workshop-personas/analysis-capability.md';
/**
 * The stable `transcript.*` grammar (ADR 2026-10-05 §8). It lives in the
 * system prompt, not the frozen first-turn contract, because archive import
 * rebuilds the system prompt: a room reopened from before recall existed
 * still learns the family.
 */
export const WORKSHOP_TRANSCRIPT_RECALL_CAPABILITY_PROMPT_PATH =
  'workshop-personas/transcript-recall-capability.md';

/**
 * The stable `lens.*` grammar (ADR 2026-11-17 D20): the writer's lens
 * library, read-only. In the system prompt for host and guest alike,
 * always: the library holds its built-in starters with or without a
 * project. The file holds the grammar, never a lens.
 */
export const WORKSHOP_LENS_CAPABILITY_PROMPT_PATH =
  'workshop-personas/lens-capability.md';

export const WORKSHOP_SAVED_CAPABILITY_PROMPT_PATH =
  'workshop-personas/saved-capability.md';

/**
 * The stable `history.*` grammar (ADR 2026-11-19 D11; G1: no setting): a
 * file's git history, read-only. In the system prompt for host and guest
 * alike, always: whether the project is a git repository is a per-call fact
 * each result reports.
 */
export const WORKSHOP_HISTORY_CAPABILITY_PROMPT_PATH =
  'workshop-personas/history-capability.md';

/** Current editor Problems for one authorized file, available to hosts and guests. */
export const WORKSHOP_PROBLEMS_CAPABILITY_PROMPT_PATH =
  'workshop-personas/problems-capability.md';

/**
 * The stable `locations.*` grammar and the context-paths proposal trailer
 * (ADR 2026-11-19 D26, D27): read-only calls and a proposal the writer
 * applies. In the system prompt for host and guest alike, always: whether a
 * folder is open is a per-call fact each result reports.
 */
export const WORKSHOP_LOCATIONS_CAPABILITY_PROMPT_PATH =
  'workshop-personas/locations-capability.md';

export const WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH =
  'workshop-personas/measure-capability.md';

/** Product help is available to every Workshop participant (ADR 2026-11-17 D23). */
export const WORKSHOP_HELP_CAPABILITY_PROMPT_PATH =
  'workshop-personas/help-capability.md';

/** The to-do status trailer's grammar (ADR 2026-11-19 D2): every persona, host and guest, with no setting. */
export const WORKSHOP_TODO_STATUS_PROMPT_PATH =
  'workshop-personas/todo-status.md';

/** The passage-search request trailer's grammar (ADR 2026-11-20 D16): every persona, host and guest, with no setting. */
export const WORKSHOP_PASSAGE_SEARCH_REQUEST_PROMPT_PATH =
  'workshop-personas/passage-search-request.md';

/** A separately billed Category Search that a host or guest can ask the writer to run. */
export const WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH =
  'workshop-personas/category-search-request.md';

/** A writer may approve a priced flag-only pass on one file (ADR 2026-11-19 D29). */
export const WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH =
  'workshop-personas/draft-edit-run-capability.md';

/** The read-aloud request trailer's grammar (ADR 2026-12-29 D9): every persona, host and guest, with no setting. */
export const WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH =
  'workshop-personas/read-aloud-request.md';

/** The ask-only highlights trailer for an excerpt’s source or a configured project file. */
export const WORKSHOP_HIGHLIGHTS_PROMPT_PATH =
  'workshop-personas/highlights.md';

/**
 * The `memory.*` grammar (ADR 2026-11-04 D1, D8): in the system prompt
 * only while project memory is open (the mode on and the workspace
 * holding), so a mode change, which rebuilds the prompt, adds or drops it.
 */
export const WORKSHOP_PROJECT_MEMORY_CAPABILITY_PROMPT_PATH =
  'workshop-personas/project-memory-capability.md';

/**
 * The proposal trailer (ADR 2026-11-04 D6, D9): taught beside the grammar,
 * under the same condition, so a persona never suggests a note while memory
 * is off.
 */
export const WORKSHOP_PROJECT_MEMORY_PROPOSALS_PROMPT_PATH =
  'workshop-personas/project-memory-proposals.md';

/**
 * The proposals prompt, one whole file per suggestion level (Everyday
 * Conveniences, Round Two, item B). `PromptLoader` joins files with a rule,
 * so a paragraph cannot be swapped inside a section without a rule landing
 * in the middle of it; each level is therefore the whole file.
 *
 * - `sparingly` is the file above, unedited: the default's prompt is byte
 *   for byte what it was before the setting existed.
 * - The other two are that file with one paragraph changed.
 *   `memorySuggestionLevelPromptSync.test.ts` holds the three identical
 *   outside it.
 */
export const WORKSHOP_PROJECT_MEMORY_PROPOSALS_PROMPT_PATHS: Readonly<
  Record<WorkshopMemorySuggestionLevel, string>
> = Object.freeze({
  sparingly: WORKSHOP_PROJECT_MEMORY_PROPOSALS_PROMPT_PATH,
  readily: 'workshop-personas/memory-suggestions/readily.md',
  aggressively: 'workshop-personas/memory-suggestions/aggressively.md'
});

/**
 * The file-edit trailer (ADR 2026-11-05 D2, D9): taught to host and guest
 * only while `proseMinion.workshop.fileEdits` is `ask`, so a persona never
 * proposes an edit while the setting is off. A change of the setting
 * rebuilds the prompt, as memory's mode does.
 */
export const WORKSHOP_FILE_EDIT_PROPOSALS_PROMPT_PATH =
  'workshop-personas/file-edit-proposals.md';

/**
 * The edit-offer trailer (ADR 2026-11-10 D1): taught beside the file-edit
 * trailer, under the same condition, so a persona never declares an offer
 * while file edits are off.
 */
export const WORKSHOP_REPLY_EDIT_OFFERS_PROMPT_PATH =
  'workshop-personas/reply-edit-offers.md';

/**
 * How to read the `<workshop-reactions>` frame (ADR 2026-11-07 D4): taught
 * to host and guest always, after the selected relational depth it is read
 * under. The writer's reactions are not a setting, so neither is this.
 */
export const WORKSHOP_REACTIONS_PROMPT_PATH =
  'workshop-personas/reactions.md';

/** Both persona roles can split a reply, independent of permission to react. */
export const WORKSHOP_REPLY_SPLIT_PROMPT_PATH =
  'workshop-personas/reply-split.md';

/**
 * The permission to react (ADR 2026-11-07 D5): the trailer, the vocabulary by
 * id and gloss, the moments that invite one, and worked examples (Slice 4a,
 * 2026-11-10 addendum). Taught after `reactions.md` only while
 * `proseMinion.workshop.reactions.personas` is on (Q8), so a persona never
 * writes a trailer while they are off; a change rebuilds the prompt.
 */
export const WORKSHOP_PERSONA_REACTIONS_PROMPT_PATH =
  'workshop-personas/persona-reactions.md';

/**
 * How often to react, by the selected expression level (ADR 2026-11-07,
 * 2026-11-10 addendum, superseding Q7): Subtle about one reply in six, Full
 * about one in four, Amplified about one in three. Taught directly after
 * `persona-reactions.md`, and only with it, so it never teaches a frequency
 * while persona reactions are off.
 */
export const WORKSHOP_REACTION_FREQUENCY_PROMPT_PATHS: Readonly<
  Record<WorkshopPersonaExpressionLevel, string>
> = Object.freeze({
  subtle: 'workshop-personas/reaction-frequency/subtle.md',
  full: 'workshop-personas/reaction-frequency/full.md',
  amplified: 'workshop-personas/reaction-frequency/amplified.md'
});

export const WORKSHOP_RELATIONAL_DEPTH_PROMPT_PATHS: Readonly<
  Record<WorkshopRelationalDepth, string>
> = Object.freeze({
  reserved: 'workshop-personas/relational-depth/reserved.md',
  attuned: 'workshop-personas/relational-depth/attuned.md',
  reflective: 'workshop-personas/relational-depth/reflective.md'
});

/**
 * The ONE definition of the persona system-prompt assembly chain
 * (ADR 2026-07-20 §10): host/guest base, persona foundation, the shared
 * interaction contract, exactly one selected mode resource, the relational
 * invariant plus exactly one selected depth resource, then the persona-specific
 * Full overlay and Amplified calibration when selected.
 * Keeping the most specific expression layer last gives it the final word
 * without duplicating the shared product contract. Both initial assembly and
 * between-run replacement call this.
 */
export function workshopPersonaSystemPromptPaths(
  basePromptPath: string,
  persona: WorkshopPersonaDescriptor,
  behavior: Pick<
    WorkshopConversationBehavior,
    'interactionMode' | 'expressionLevel' | 'relationalDepth'
  >,
  options: {
    readonly projectMemory?: boolean;
    /** How readily to suggest notes; read only while `projectMemory` is on. Absent is the default, Sparingly. */
    readonly memorySuggestions?: WorkshopMemorySuggestionLevel;
    readonly fileEdits?: boolean;
    readonly personaReactions?: boolean;
    /**
     * Each optional instruction set's state (ADR 2026-12-09 D8): on adds its
     * files, off its one line. An absent id reads as the entry's default.
     */
    readonly optionalInstructions?: Partial<WorkshopOptionalInstructionStates>;
  } = {}
): string[] {
  const participant = basePromptPath === WORKSHOP_HOST_BASE_PROMPT_PATH
    || basePromptPath === WORKSHOP_GUEST_BASE_PROMPT_PATH;
  return [
    basePromptPath,
    persona.promptPath,
    // Sprint 13C (PR #89 review #2): guests carry the same bounded capability
    // grammar as the host, so BOTH participant bases get the analysis and
    // session-recall capability resources — the injected protocol points at
    // them, and a charter that denies capabilities while the run policy
    // grants them ships two contradictory instructions.
    ...(participant
      ? [WORKSHOP_ANALYSIS_CAPABILITY_PROMPT_PATH, WORKSHOP_TRANSCRIPT_RECALL_CAPABILITY_PROMPT_PATH]
      : []),
    ...(participant && options.projectMemory
      ? [
        WORKSHOP_PROJECT_MEMORY_CAPABILITY_PROMPT_PATH,
        WORKSHOP_PROJECT_MEMORY_PROPOSALS_PROMPT_PATHS[options.memorySuggestions ?? 'sparingly']
      ]
      : []),
    ...(participant && options.fileEdits ? [WORKSHOP_FILE_EDIT_PROPOSALS_PROMPT_PATH, WORKSHOP_REPLY_EDIT_OFFERS_PROMPT_PATH] : []),
    // A persona may mark the writer's to-dos, here and in saved sessions (ADR 2026-11-19 D2): host and guest, always.
    // And may ask for a passage search, which only the writer runs (ADR 2026-11-20 D16).
    ...(participant
      ? [WORKSHOP_TODO_STATUS_PROMPT_PATH, WORKSHOP_PASSAGE_SEARCH_REQUEST_PROMPT_PATH,
        WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH, WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH, WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH, WORKSHOP_HIGHLIGHTS_PROMPT_PATH]
      : []),
    // Unconditional capability grammars for host and guest alike (ADR 2026-11-17 D16).
    ...(participant
      ? [WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH, WORKSHOP_HELP_CAPABILITY_PROMPT_PATH, WORKSHOP_LOCATIONS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_PROBLEMS_CAPABILITY_PROMPT_PATH, WORKSHOP_SAVED_CAPABILITY_PROMPT_PATH,
        WORKSHOP_HISTORY_CAPABILITY_PROMPT_PATH, WORKSHOP_LENS_CAPABILITY_PROMPT_PATH]
      : []),
    WORKSHOP_INTERACTION_CONTRACT_PROMPT_PATH,
    WORKSHOP_INTERACTION_MODE_PROMPT_PATHS[behavior.interactionMode],
    WORKSHOP_RELATIONAL_CONTRACT_PROMPT_PATH,
    WORKSHOP_RELATIONAL_DEPTH_PROMPT_PATHS[behavior.relationalDepth],
    ...(participant ? [WORKSHOP_REACTIONS_PROMPT_PATH] : []),
    ...(participant && options.personaReactions
      ? [WORKSHOP_PERSONA_REACTIONS_PROMPT_PATH, WORKSHOP_REACTION_FREQUENCY_PROMPT_PATHS[behavior.expressionLevel]]
      : []),
    ...(participant ? [WORKSHOP_REPLY_SPLIT_PROMPT_PATH] : []),
    ...(participant ? workshopOptionalInstructionPaths(options.optionalInstructions) : []),
    ...(behavior.expressionLevel === 'subtle' ? [] : [persona.expressionProfilePath]),
    ...(behavior.expressionLevel === 'amplified' ? [persona.expressionCalibrationPath] : [])
  ];
}

/** The optional instruction sets' files, in table order: an entry's files while on, its one line while off. */
export function workshopOptionalInstructionPaths(
  states: Partial<WorkshopOptionalInstructionStates> = {}
): string[] {
  return WORKSHOP_OPTIONAL_INSTRUCTIONS.flatMap((entry) =>
    (states[entry.id] ?? entry.default) ? [...entry.onPaths] : [entry.offPath]);
}

const PERSONAS_BY_ID: ReadonlyMap<WorkshopPersonaId, WorkshopPersonaDescriptor> = new Map(
  WORKSHOP_PERSONA_CATALOG.map((persona) => [persona.id, persona])
);

export const isWorkshopPersonaId = (value: unknown): value is WorkshopPersonaId =>
  typeof value === 'string' && PERSONAS_BY_ID.has(value as WorkshopPersonaId);

/** Returns undefined for an unknown id so display callers can fail soft. */
export const getWorkshopPersona = (id: WorkshopPersonaId): WorkshopPersonaDescriptor | undefined =>
  PERSONAS_BY_ID.get(id);

/** Display label for a persona id; falls back to the raw id for forward compat. */
export const workshopPersonaLabel = (id: WorkshopPersonaId): string => getWorkshopPersona(id)?.label ?? id;
