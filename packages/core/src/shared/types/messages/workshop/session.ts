import type { ReportNotSavedReason } from '@shared/constants/reportNotSavedWords';
import type { WorkshopDrawingRefusal } from '@shared/utils/workshopDrawingPolicy';
import type { InferenceCostView } from '@shared/utils/inferenceCost';
import type { WorkshopOptionalInstructionStates } from '@shared/constants/workshopOptionalInstructions';
import type { WorkshopPersonaStreamPresentation } from '../streaming';
/** Workshop session, excerpt, turn, todo, and persistence-facing contracts. */

import type { WorkshopMemoryProposal, WorkshopProjectMemoryReceipt } from './projectMemory';
import type { WorkshopFileEditProposal, WorkshopFileEditsMode } from './fileEdits';
import type { WorkshopEditOffer, WorkshopEditOfferAnswer, WorkshopEditOfferRequest } from './editOffers';
import { MessageEnvelope, MessageType } from '../base';
import { TokenUsage } from '../tokenUsage';
import { UrlCitation } from '../citations';
import type { InferenceCallEvidence, InferenceServiceTiers, LabeledContextBudgetSnapshot } from '../inferenceContext';
import type { ModelRunPreferences, ModelServiceTier, ModelReasoningEffort } from '../modelRunPreferences';
import type { ModelScope } from '../configuration';
import type { WorkshopBookmarkSummary } from './bookmarks';
import type { WorkshopSearchedSummary } from './searched';
import type { WorkshopHighlightPrompt } from './highlights';
import type { WorkshopReactionDelivery, WorkshopTurnReactionSummary } from './reactions';
import type { WorkshopTrailerOutcomes } from '../../workshopTrailerOutcomes';
import type { WorkshopDroppedTrailerFrame, WorkshopTrailerRetryAnswer, WorkshopTrailerRetryRequest, WorkshopTrailerWarningView } from './trailerWarning';
import type { WorkshopTodoClosedBy, WorkshopTodoStatusChange } from './todoStatus';
import type { WorkshopLocationsProposalCard } from './locationsProposal';
import type { WorkshopReportBatchCard } from './reportBatch';
import type { WorkshopReadAloudAudio, WorkshopReadAloudCard, WorkshopReadAloudRequest } from './readAloud';
import type { WorkshopDraftEditCard } from './draftEditRun';
import type { WorkshopCategorySearchDelivery, WorkshopCategorySearchRequest } from './categorySearch';
import type { WorkshopSessionChanges, WorkshopSessionDescription, WorkshopSessionDescriptionView } from './sessionDescription';
import type { WorkshopPassageSearchDelivery, WorkshopPassageSearchRequest, WorkshopPassageSearchResultsRequest } from './passageSearch';
import type { WorkshopReactionId } from '@shared/constants/workshopReactions';
import type { WorkshopMemorySuggestionLevel } from '@shared/constants/workshopMemorySuggestions';
import type {
  WorkshopAnalysisInputProvenance,
  WorkshopCapabilityArtifactDetails,
  WorkshopCapabilityPrincipal
} from '../../workshopCapabilities';
import { ContextPathGroup, isContextPathGroup } from '../../context';
import type { ConfiguredResourceRef } from '../configuredResources';
import {
  WorkshopContextAttachmentSnapshot,
  WorkshopMessageAttachmentSnapshot
} from './context';
import {
  WorkshopParticipantsSnapshot,
  WorkshopPersonaId,
  WorkshopToolId
} from './participants';
import {
  WorkshopConversationBehavior,
  WorkshopConversationBehaviorTransition,
  WorkshopWebResearchSettings,
  WorkshopProjectMemoryMode,
  WorkshopWriterProfile
} from './settings';
import {
  WorkshopStandingDirectiveChange,
  WorkshopStandingDirectiveSummary
} from './standingDirectives';
import {
  WorkshopTurnWidgetCommit,
  WorkshopWidgetConfigSummary,
  WorkshopWidgetId,
  WorkshopWidgetRecommendation
} from './widgets';

/**
 * How this Workshop session was started (Sprint 13A; locked by ADR 2026-07-25).
 *
 * `null` means the writer has not chosen a path yet — the center shows the path
 * chooser. Scope is ASSIGNED by an explicit writer action (choosing a path,
 * pinning an excerpt, running a tool), never DERIVED from excerpt presence at
 * read time.
 *
 * It is also IMMUTABLE once the room has a memory: a session that has been
 * talked to keeps the path it was started on, because changing it would mean
 * asking a participant to un-read what it holds. Changing path means a new
 * session, which carries the excerpt and context attachments across.
 */
export type WorkshopSessionScope = 'excerpt' | 'open' | null;

/** The two scopes a writer can explicitly select; `null` is never requested. */
export type WorkshopSelectableSessionScope = Exclude<WorkshopSessionScope, null>;

export function isWorkshopSelectableSessionScope(
  value: unknown
): value is WorkshopSelectableSessionScope {
  return value === 'excerpt' || value === 'open';
}

export function isWorkshopSessionScope(value: unknown): value is WorkshopSessionScope {
  return value === null || isWorkshopSelectableSessionScope(value);
}

/** A validated, deterministic item parsed from an exact next-steps section. */
export interface WorkshopActionableFinding {
  /** Stable only within its originating turn; pair with the source turn id. */
  key: string;
  text: string;
  ordinal: number;
  /** Declared by the strict list prefix, when the source supports priority. */
  priority?: WorkshopTodoPriority;
}

export type WorkshopTodoStatus = 'open' | 'completed' | 'dismissed';
export type WorkshopTodoPriority = 'high' | 'medium' | 'low';

export interface WorkshopTodoWriterEdit {
  /** Immutable first text promoted from the source finding. */
  originalText: string;
  editedAt: number;
}

interface WorkshopTodoSourceBase {
  turnId: string;
  participantLabel: string;
  findingKey: string;
  findingText: string;
  excerptVersion: number;
}

export type WorkshopTodoSource =
  | (WorkshopTodoSourceBase & {
      kind: 'tool_report';
      toolId: WorkshopToolId;
    })
  | (WorkshopTodoSourceBase & {
      kind: 'host_turn';
      personaId: WorkshopPersonaId;
      /** Tool report the host was synthesizing, when this proposal derived from one. */
      upstreamReportTurnId?: string;
    })
  | (WorkshopTodoSourceBase & {
      kind: 'guest_turn';
      personaId: WorkshopPersonaId;
    });

/** Writer-owned planning item with immutable source-turn provenance. */
export interface WorkshopTodoItem {
  /** Opaque host-generated correlation key; never a provider conversation id. */
  id: string;
  text: string;
  status: WorkshopTodoStatus;
  priority?: WorkshopTodoPriority;
  source: WorkshopTodoSource;
  createdAt: number;
  writerEdit?: WorkshopTodoWriterEdit;
  /** Who closed it, when a persona did (ADR 2026-11-19 D9; optional, additive). The writer's own change clears it. */
  closedBy?: WorkshopTodoClosedBy;
  /** Derived from source excerpt version; stale tasks never enter host evidence. */
  stale: boolean;
}

export type WorkshopTurnRole = 'user' | 'assistant' | 'system';

/** The participant responsible for a visible Workshop turn. */
export type WorkshopTurnParticipant = 'writer' | 'host' | 'guest' | 'tool' | 'session';

/**
 * Semantic artifact carried by a turn. `kind` remains the coarse interaction
 * shape; this field keeps report, synthesis, and direct exchanges honest.
 */
/**
 * The closed turn-artifact list; the union and the persisted codec's
 * allowlist both derive from it.
 */
export const WORKSHOP_TURN_ARTIFACTS = [
  'tool_request',
  'persona_message',
  'tool_report',
  'persona_synthesis',
  'direct_tool_message',
  'direct_tool_response',
  'dictionary_lookup',
  'dictionary_full_entry',
  'dictionary_history',
  'dictionary_entry',
  'reports_catalog',
  'reports_read',
  'resource_catalog',
  'resource_search',
  'resource_read',
  'transcript_catalog',
  'transcript_search',
  'transcript_read',
  'transcript_todos',
  // ADR 2026-11-05 D6: forward-only, as Wayfinding D9 was.
  'transcript_bookmarks',
  // ADR 2026-12-04 D11: forward-only, as `transcript_bookmarks` was.
  'transcript_reactions',
  // ADR 2026-10-05, amendment 2026-12-29: forward-only, as `transcript_reactions` was.
  'transcript_tabs',
  'memory_catalog',
  'memory_search',
  'memory_read',
  // ADR 2026-11-17 D16: forward-only, as `transcript_bookmarks` was.
  'lens_catalog',
  'lens_read',
  'help_search',
  'help_read',
  // ADR 2026-11-19 D15: forward-only, as `lens_read` was.
  'history_log',
  'history_diff',
  // ADR 2026-11-19 D26: forward-only, as `history_log` was.
  'locations_current',
  'locations_folders',
  'locations_check',
  'problems_read',
  'measure_stats',
  'measure_flags',
  'measure_frequency',
  'measure_search',
  'measure_cadence',
  'excerpt_revision',
  'context_change',
  'standing_directive_change',
  // A project-memory receipt (ADR 2026-11-04 D7): room history, never the memory's body.
  'memory_receipt',
  'session_start',
  'session_resume',
  /*
   * LEGACY (Sprint 13A, retired by ADR 2026-07-25). A mid-conversation
   * session-scope transition. Scope is now immutable once the room has a
   * memory, so no new turn of this artifact is ever minted — but real
   * transcripts written before the lock contain them, and they must keep
   * parsing and rendering as the history they are.
   */
  'scope_change'
] as const;

export type WorkshopTurnArtifact = typeof WORKSHOP_TURN_ARTIFACTS[number];

/**
 * Truncation provenance for a file-seeded excerpt: the host pinned a
 * head-slice of a huge file rather than silently pinning a novel, and the UI
 * says so (Sprint 3 file-picker guardrail).
 */
export interface WorkshopExcerptTruncation {
  /** Words actually pinned (the head slice). */
  pinnedWords: number;
  /** Words in the full source file. */
  totalWords: number;
}

/**
 * Where the excerpt text actually came from (Sprint 12). Intake method and
 * provenance are different facts: pasted text that exactly matches the active
 * editor selection earns `editor-selection`; anything unverifiable stays
 * honestly `manual`. The union is closed — locked-state affordances
 * (`Update text…` vs `Re-read from file`) switch on `kind` alone.
 */
export type WorkshopExcerptSource =
  | { kind: 'manual' }
  | {
      kind: 'editor-selection';
      /** `document.uri.toString()` of the verified source document. */
      sourceUri: string;
      /** Workspace-relative display path (e.g. `chapters/03.md`). */
      relativePath: string;
      /** 1-based inclusive selection lines, when the host editor supplied them. */
      startLine?: number;
      endLine?: number;
      configuredResource?: ConfiguredResourceRef;
    }
  | {
      kind: 'file';
      /** Absolute locator for the host that last authorized this source. */
      sourceUri: string;
      /**
       * Display path and cross-host recovery hint. It proposes a moved
       * workspace target but never authorizes one without current-host
       * containment and symlink validation.
       */
      relativePath: string;
      configuredResource?: ConfiguredResourceRef;
    };

/** Display-safe source provenance for the session snapshot; never exposes a host URI. */
export type WorkshopExcerptSourceSnapshot =
  | { kind: 'manual' }
  | {
      kind: 'editor-selection';
      relativePath: string;
      startLine?: number;
      endLine?: number;
      configuredResource?: ConfiguredResourceRef;
    }
  | {
      kind: 'file';
      relativePath: string;
      configuredResource?: ConfiguredResourceRef;
    };

/** Display path for a sourced excerpt; undefined for manual text. */
export function workshopExcerptSourcePath(
  source: WorkshopExcerptSource | WorkshopExcerptSourceSnapshot
): string | undefined {
  return source.kind === 'manual' ? undefined : source.relativePath;
}

/**
 * The passage's short display title (Sprint 13A) — the file's base name without
 * its extension, or "Pasted passage" for typed text.
 *
 * Shared by the aggregate's scope dividers and every webview surface that names
 * the excerpt (path chooser, scope strip, rail) so one passage never appears
 * under two different names in the same room.
 */
export function workshopExcerptTitle(
  source: WorkshopExcerptSource | WorkshopExcerptSourceSnapshot
): string {
  const relativePath = workshopExcerptSourcePath(source);
  if (relativePath === undefined) {
    return 'Pasted passage';
  }
  const base = relativePath.split(/[\\/]/).filter(Boolean).pop() ?? relativePath;
  return base.replace(/\.[^.]+$/, '') || base;
}

/** Source document URI for a sourced excerpt; undefined for manual text. */
export function workshopExcerptSourceUri(source: WorkshopExcerptSource): string | undefined {
  return source.kind === 'manual' ? undefined : source.sourceUri;
}

const isSelectionLine = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

function coerceConfiguredResource(raw: unknown): ConfiguredResourceRef | undefined {
  if (typeof raw !== 'object' || raw === null) {
    return undefined;
  }
  const candidate = raw as { group?: unknown; path?: unknown };
  return typeof candidate.group === 'string' &&
    isContextPathGroup(candidate.group) &&
    isNonEmptyString(candidate.path)
    ? { group: candidate.group, path: candidate.path }
    : undefined;
}

/**
 * The ONE parser for excerpt-source wire traffic. The payload crosses the
 * webview IPC boundary, so it is validated as `unknown` — a claim that cannot
 * prove its shape degrades to `{ kind: 'manual' }` rather than borrowing a
 * source it cannot demonstrate. An invalid line range is dropped (the kind
 * survives); an invalid configuredResource claim is dropped (re-derivable).
 */
export function coerceWorkshopExcerptSource(raw: unknown): WorkshopExcerptSource {
  if (typeof raw !== 'object' || raw === null) {
    return { kind: 'manual' };
  }
  const candidate = raw as {
    kind?: unknown;
    sourceUri?: unknown;
    relativePath?: unknown;
    startLine?: unknown;
    endLine?: unknown;
    configuredResource?: unknown;
  };
  if (candidate.kind !== 'editor-selection' && candidate.kind !== 'file') {
    return { kind: 'manual' };
  }
  if (!isNonEmptyString(candidate.sourceUri) || !isNonEmptyString(candidate.relativePath)) {
    return { kind: 'manual' };
  }
  const configuredResource = coerceConfiguredResource(candidate.configuredResource);
  if (candidate.kind === 'file') {
    return {
      kind: 'file',
      sourceUri: candidate.sourceUri,
      relativePath: candidate.relativePath,
      ...(configuredResource ? { configuredResource } : {})
    };
  }
  const hasLineRange =
    isSelectionLine(candidate.startLine) &&
    isSelectionLine(candidate.endLine) &&
    candidate.endLine >= candidate.startLine;
  return {
    kind: 'editor-selection',
    sourceUri: candidate.sourceUri,
    relativePath: candidate.relativePath,
    ...(hasLineRange ? { startLine: candidate.startLine as number, endLine: candidate.endLine as number } : {}),
    ...(configuredResource ? { configuredResource } : {})
  };
}

/** The excerpt set in the left rail — the text every tool run works on. */
export interface WorkshopExcerpt {
  text: string;
  /** Monotonic version assigned by the host session aggregate. */
  version: number;
  /** Provenance of the text — the single source of truth (no flat sourceUri/relativePath). */
  source: WorkshopExcerptSource;
  /** Epoch ms when the excerpt was pinned (host-stamped). */
  pinnedAt: number;
  /** Present when the host head-sliced a huge file at pin time. */
  truncation?: WorkshopExcerptTruncation;
  /** SHA-256 of the original source bytes, used only to detect file revisions. */
  sourceFingerprint?: string;
}

/** Webview projection of an excerpt. Source URIs remain host-private. */
export type WorkshopExcerptSnapshot = Omit<WorkshopExcerpt, 'source' | 'sourceFingerprint'> & {
  source: WorkshopExcerptSourceSnapshot;
};

/** What produced a turn: a deterministic tool run, or a free-text follow-up. */
export type WorkshopTurnKind = 'tool_run' | 'message' | 'divider';

/**
 * The model that answered an assistant turn (Workshop Wayfinding ADR D7).
 * Stamped only on turns a provider call produced; never rendered into a
 * prompt, a room frame, or provider history.
 */
export interface WorkshopTurnModel {
  /** The model scope that served the turn; 'assistant' for room replies today. */
  scope: ModelScope;
  /** The scope's selection, captured when the request started. */
  requestedModelId: string;
  /** Distinct provider-reported models across the turn's requests, in order. */
  servedModelIds: string[];
}

/**
 * One completed entry in the session thread. Tool-run user turns record the
 * request ("Run Dialogue & Beats"); message user turns carry the follow-up
 * text; assistant turns carry the streamed analysis or reply. Content is
 * markdown. Ids are host-generated and stable across reloads.
 */
export interface WorkshopTurn {
  id: string;
  role: WorkshopTurnRole;
  kind: WorkshopTurnKind;
  participant: WorkshopTurnParticipant;
  artifact: WorkshopTurnArtifact;
  /** Tool for a tool run or an assistant reply from a direct tool sidecar. */
  toolId?: WorkshopToolId;
  /** Deterministic display label for the tool — never model-generated. */
  toolLabel?: string;
  /** Persona attribution for host turns; tool turns deliberately omit this. */
  personaId?: WorkshopPersonaId;
  /** Deterministic display label for the persona — never model-generated. */
  personaLabel?: string;
  /** Report/sidecar generation this turn belongs to, when applicable. */
  reportTurnId?: string;
  /** Persona-callable capability provenance; raw protocol never crosses this boundary. */
  capability?: WorkshopCapabilityArtifactDetails;
  /** Host-composed inputs delivered to an analysis report, direct or persona-run. */
  analysisInputs?: {
    excerpt: WorkshopAnalysisInputProvenance;
    context: WorkshopAnalysisInputProvenance;
  };
  /** Why this tool report has no saved copy (ADR 2026-12-15 D4b). Absent when it has one, or had no file to save against. */
  reportNotSaved?: ReportNotSavedReason;
  /** Excerpt version this turn observed or announced. */
  excerptVersion: number;
  /** Strictly parsed actionable findings proposed by a tool report or host turn. */
  actionableFindings?: WorkshopActionableFinding[];
  /**
   * One-shot thread-artifacts belonging to THIS writer room turn.
   * Display-safe refs only; host-private bodies are reconstructed for each
   * host/guest through room delivery. Ids are the `ta-N` addresses.
   */
  messageAttachments?: WorkshopMessageAttachmentSnapshot[];
  /** Webview-only. This writer turn's attachment bodies await a successful room reply. */
  sentAttachmentsPending?: true;
  content: string;
  /** UTF-16 offsets of later persona reply parts in the marker-free content. */
  replyPartStarts?: number[];
  /** Epoch ms when the turn was appended (host-stamped). */
  timestamp: number;
  /** Usage for assistant turns, when the provider reported it. */
  usage?: TokenUsage;
  serviceTiers?: InferenceServiceTiers;
  /** Completed calls in execution order. Older replies have only aggregate usage. */
  inferenceCalls?: InferenceCallEvidence[];
  /** Provider-returned web sources; model-authored [n] markers remain ordinary text. */
  citations?: UrlCitation[];
  /** True when the response stopped at the max-token limit (assistant turns). */
  truncated?: boolean;
  /** Requested and served models, on provider-produced assistant turns (ADR 2026-11-03 D7). */
  model?: WorkshopTurnModel;
  /**
   * Effective conversation behavior stamped on persona-directed writer turns
   * and their persona replies (ADR 2026-07-20 §3) — keeps a restored
   * transcript honest when settings changed mid-session. Tool turns omit it.
   */
  behavior?: WorkshopConversationBehavior;
  /**
   * Coalesced writer-selected behavior transition persisted with the first
   * committed writer turn after a mode, expression, or relational-depth
   * change. Never a synthetic chat message.
   */
  behaviorTransition?: WorkshopConversationBehaviorTransition;
  /**
   * Widget commit that produced this writer turn (ADR 2026-07-22). Display
   * decoration for the presentation-only chip; the model never sees it.
   */
  widgetCommit?: WorkshopTurnWidgetCommit;
  /** Host-authored install/shift/remove marker for a standing directive. */
  standingDirectiveChange?: WorkshopStandingDirectiveChange;
  /**
   * Strictly parsed widget recommendation a persona attached to this turn.
   * Presentation-only; malformed or non-live recommendations are rejected
   * wholesale host-side and never reach this field.
   */
  widgetRecommendation?: WorkshopWidgetRecommendation;
  /**
   * A persona's project-memory proposals, their trailers stripped (ADR
   * 2026-11-04 D6; Slice 6b): one to `proposalsPerReply`, in the order
   * written, never empty. Host and guest replies only.
   */
  memoryProposals?: WorkshopMemoryProposal[];
  /** A persona's file-edit proposals (ADR 2026-11-05 D8): one to `proposalsPerReply`, in the order written, never empty. */
  fileEditProposals?: WorkshopFileEditProposal[];
  /** What a persona's reply offers as edits (ADR 2026-11-10 D2): at most one per kind, in the order written, never empty. */
  editOffers?: WorkshopEditOffer[];
  /** On a writer turn a press made (ADR 2026-11-10 D3, D4): the reply and kind pressed. Its content is the host's sentence. */
  editOfferRequest?: WorkshopEditOfferRequest;
  /** On the answer to a press (ADR 2026-11-10 D3, D5): the reply and kind it answers, and its outcome. Its content is the host's line. */
  editOfferAnswer?: WorkshopEditOfferAnswer;
  /** A save, edit, Forget or Restore of a project memory, on its divider (D7). Never the body. */
  projectMemoryReceipt?: WorkshopProjectMemoryReceipt;
  /**
   * What project memory the message this persona reply answers delivered
   * (ADR 2026-11-04 D14): a frame's or an update note's snapshot of the
   * memories in effect. Written on the reply when it commits, so a cut, a
   * rollback or a cancellation that removes the delivery removes its record
   * too (PR #198 F-01).
   */
  projectMemoryDelivery?: WorkshopProjectMemoryDelivery[];
  /**
   * What reactions the message this persona reply answers delivered (ADR
   * 2026-11-07 D6): written on the reply when it commits, so a cut, a
   * rollback or a cancellation that removes the delivery removes its record
   * too, and the reactions arrive again.
   */
  reactionDelivery?: WorkshopReactionDelivery[];
  /**
   * What became of this persona reply's memory-note and file-edit trailers
   * (ADR 2026-11-17 D13): counts and closed reasons, written once when the
   * reply commits. Host-only: the persona is told with its next message, and
   * the webview never receives it. Host and guest replies only.
   */
  trailerOutcomes?: WorkshopTrailerOutcomes;
  /**
   * Webview only, never persisted: the warning under a reply whose trailers
   * were dropped, derived from `trailerOutcomes` for each turn posted (ADR
   * 2026-12-04 D1). Codes and counts, never a frame's text.
   */
  trailerWarning?: WorkshopTrailerWarningView;
  /**
   * What this reply's calls cost and who billed them, in words (#88; ADR
   * 2026-11-29 addendum D6c, D6d): derived on the host from `inferenceCalls`
   * and the catalog's rates when the turn is sent, never stored.
   */
  costView?: WorkshopTurnCostView;
  /**
   * The writer dismissed this reply's warning (ADR 2026-12-04 D2): optional
   * and exact, on a host or guest reply that holds a warning. Never told to
   * the persona, and never sent to the webview.
   */
  trailerWarningDismissed?: true;
  /**
   * The text of this reply's dropped frames, bounded, host-only (ADR
   * 2026-12-04 D4): what a Try again shows the persona. Never sent to the
   * webview, exported, recalled or logged.
   */
  droppedTrailerFrames?: WorkshopDroppedTrailerFrame[];
  /** On the writer-role turn a Try again records (D5). Its content is the host's sentence. */
  trailerRetryRequest?: WorkshopTrailerRetryRequest;
  /** On the reply that answers a Try again (D5, D6). */
  trailerRetryAnswer?: WorkshopTrailerRetryAnswer;
  /**
   * The to-do status changes this persona reply made (ADR 2026-11-19 D8):
   * one receipt row per change, in reply order (optional, additive; never
   * an empty list). Host and guest replies only.
   */
  todoStatusChanges?: WorkshopTodoStatusChange[];
  /**
   * A persona's context-paths proposal, checked (ADR 2026-11-19 D27): one
   * card, committed with the reply (optional, additive). Host and guest
   * replies only. Apply is the writer's.
   */
  locationsProposal?: WorkshopLocationsProposalCard;
  /** Message link settled against the asking persona’s delivered search results. */
  goToTurn?: { ref: string };
  /**
   * A saved session's link (ADR 2026-12-04 D12), settled against a recall
   * result delivered to that persona and read through recall's projection:
   * the session, and its message when one was named. Host and guest replies
   * only; ids, never a title. The writer opens it in a tab (D13).
   */
  goToSavedSession?: { sessionId: string; turnId?: string };
  /**
   * A link to an unsaved tab open in this window (ADR 2026-10-05, amendment
   * 2026-12-29 T6): the session that tab held, and its message when one was
   * named. Host and guest replies only; ids, never the tab's name. It works
   * while a tab still answers to it.
   */
  goToOpenTab?: { sessionId: string; turnId?: string };
  /**
   * A persona's suggested next message (ADR 2026-12-04, addendum 2026-12-09,
   * N4): the decoded text, within `PROMPT_BUDGETS.workshopNextPrompt`. Host
   * and guest replies only; written in the reply's own commit. The webview
   * receives it neutralized, and only while suggestions are on (N6).
   */
  nextPrompt?: { text: string };
  /** Host-owned redraw data. The webview receives only highlightSummary. */
  highlights?: {
    source: { sourceUri: string; relativePath: string };
    set: import('../../../../utils/workshopReplyHighlights').WorkshopHighlightsDraft;
    /** The writer declined future restore prompts for this saved set. Manual Show still works. */
    suppressRestorePrompt?: true;
  };
  /** Display projection of a set. Never persisted. */
  highlightSummary?: { title: string; count: number };
  /**
   * A persona's passage-search request, settled (ADR 2026-11-20 D17): one
   * card, committed with the reply (optional, additive). Host and guest
   * replies only. Its status is derived, never stored (D19).
   */
  passageSearchRequest?: WorkshopPassageSearchRequest;
  /** On the writer-role turn a results delivery records (ADR 2026-11-20 D18): the card it delivers. Its content is the host's line. */
  passageSearchResults?: WorkshopPassageSearchResultsRequest;
  /**
   * On a persona's adopted reply to a search's results (ADR 2026-11-20
   * D19a): the receipt, ids and counts only, written in the reply's own
   * commit. A card reads as delivered only from this.
   */
  passageSearchDelivery?: WorkshopPassageSearchDelivery;
  /** The persona asks for flags on one file. Only the writer spends this card (ADR 2026-11-19 D29–D31). */
  draftEditRun?: WorkshopDraftEditCard;
  /** Paid reports stay in the window store. Only counts and named gaps belong to the receipt. */
  reportBatch?: WorkshopReportBatchCard;
  /** The persona asks for a passage to be read aloud, and the newest reading made from that card (ADR 2026-12-29 D10). */
  readAloudRequest?: WorkshopReadAloudRequest;
  readAloudAudio?: WorkshopReadAloudAudio;
  /** Both of the above as the webview draws them: derived when a turn is sent, never stored. */
  readAloudCard?: WorkshopReadAloudCard;
  categorySearchRequest?: WorkshopCategorySearchRequest;
  categorySearchResults?: { cardTurnId: string };
  categorySearchDelivery?: WorkshopCategorySearchDelivery;
  /**
   * A persona reply that held only a reaction (ADR 2026-11-07 R1): the id it
   * reacted with, on the writer message the reply answers. Its content is
   * the host's line ("Reacted with heart."); the thread draws it as a slim
   * line, and the writer cannot react to it (Q10). Host and guest replies only.
   */
  reactionOnly?: WorkshopReactionId;
  /**
   * The host wrote this turn's words, because its participant sent none:
   * - a persona reply that was only a reaction trailer that was dropped
   *   (persona reactions off, no writer message to react to, a full session,
   *   an unknown id; PR #247 M1);
   * - a persona's or tool's run that ended with no usable reply, all of it
   *   thinking for one (ADR 2026-07-10, addendum 2026-12-22b T9).
   *
   * Set from the run's outcome, never from the text. No one may react to it,
   * and no other participant is shown its content as that participant's
   * words. Never beside `reactionOnly`, nor on a capability card.
   */
  noMessage?: true;
}

/** One memory as a conversation was told of it: its id and its D14 version. */
export interface WorkshopProjectMemoryDelivered {
  id: string;
  version: string;
}

/**
 * A snapshot of the memories in effect, delivered to one participant's
 * conversation as its first-message frame or an update note. It replaces
 * that participant's earlier view (ADR 2026-11-04 D14).
 */
export interface WorkshopProjectMemoryDelivery {
  participant: WorkshopCapabilityPrincipal;
  kind: 'frame' | 'note';
  /** Every memory in effect, by id; empty when `digest` stands in for a set past the record's bound. */
  memories: WorkshopProjectMemoryDelivered[];
  /**
   * A set too large to list (PR #198 F-03): how many memories, and a hash of
   * their ids and versions. The fold compares it whole: the same set sends
   * nothing, any change sends the count line.
   */
  digest?: WorkshopProjectMemoryDeliveryDigest;
}

export interface WorkshopProjectMemoryDeliveryDigest {
  count: number;
  hash: string;
}

/**
 * Why an eligible bubble's Rewind/Branch action is disabled (ADR 2026-09-30
 * §4): the conversation was saved before rewind support reached this point,
 * the cut would cross a standing prose-directive change (not honest yet in
 * v1), or a run is in flight.
 */
export type WorkshopTurnRewindUnavailableReason =
  | 'before-rewind-support'
  | 'before-directive-change'
  | 'busy';

/**
 * Host-computed rewindability of one eligible bubble. Display-safe: the
 * retained-history marks behind it never leave the host, and the webview
 * renders this verdict without re-deriving it. Rewind and Branch re-check it.
 */
export type WorkshopTurnRewindability =
  | { available: true }
  | { available: false; reason: WorkshopTurnRewindUnavailableReason };

/**
 * Full host-side session aggregate, as exposed to the webview. This is the
 * reload-safety contract: a webview that (re)mounts requests this snapshot and
 * rebuilds the thread from it — React never owns the session.
 *
 * Snapshot payloads are BOUNDED (PR #67 review #12): `turns` carries at most
 * the window of most-recent turns; `truncatedTurns` counts older turns that
 * exist host-side but were left out of this snapshot. Live WORKSHOP_TURN
 * increments are never dropped — the window only bites on reload of a
 * marathon thread.
 */
export interface WorkshopPinnedModel extends ModelRunPreferences {
  modelId: string;
}

export interface WorkshopModelPick {
  modelId: string;
  preferences?: ModelRunPreferences;
}

export type WorkshopUnpinMode = 'confirmed' | 'unavailable';

export interface WorkshopSetModelPinMessage extends MessageEnvelope<ModelRunPreferences & {
  settingServiceTier?: ModelServiceTier;
  settingReasoningEffort?: ModelReasoningEffort;
  roomRevision: number;
  pinned: boolean;
  /** The model on the chip and the setting shown when the writer acted. */
  modelId: string;
  settingModelId: string;
  /** A pinned picker action. A row edit names exactly one preference of the displayed pin. */
  pick?: WorkshopModelPick;
  /** Model-changing Unpin requires fresh confirmation or a still-unavailable pin. */
  unpinMode?: WorkshopUnpinMode;
}> {
  type: MessageType.WORKSHOP_SET_MODEL_PIN;
}

export interface WorkshopSessionSnapshot {
  /** The durable identity used by current-room refs, supplied by the host to the webview. */
  liveSessionId?: string;
  pinnedModel?: WorkshopPinnedModel;
  excerpt?: WorkshopExcerptSnapshot;
  /**
   * Explicit session scope (Sprint 13A). Center view, header meta, composer,
   * and rail all key off THIS — never off `excerpt` being present.
   */
  scope: WorkshopSessionScope;
  /**
   * Aggregate-owned participant-subject policy (ADR 2026-07-26): true when a
   * host or persona guest may speak in the current scope. The webview consumes
   * this result; it does not re-derive scope/excerpt validity.
   */
  participantSubjectReady: boolean;
  /**
   * The passage the writer set aside when switching to open conversation.
   * Shelved, not deleted: re-pinning restores this exact version.
   */
  shelvedExcerpt?: WorkshopExcerptSnapshot;
  /** Current monotonic excerpt version (zero before the first pin). */
  excerptVersion: number;
  /** Number of excerpt replacements since the last new-session boundary. */
  replacementCount: number;
  /**
   * Identity of this room generation. It changes when the room is replaced
   * (New, Open, Rewind, Branch, restore) and is unique per process, so excerpt
   * versions that restart at 1 in another session cannot be mistaken for this
   * room. A revision, never content.
   */
  roomRevision: number;
  /**
   * Monotonic count of prompt-bearing context changes in this room (every
   * attachment add, remove, edit, and file refresh). Attachment bodies stay
   * host-private; widgets key grounded work on this, not on labels or counts.
   */
  contextRevision: number;
  /** Ordered context attachments shared with host and tools (Sprint 12). */
  contextAttachments: WorkshopContextAttachmentSnapshot[];
  /**
   * Attachments staged for the writer's NEXT composer message (Phase 6B).
   * They ride that one message as thread-artifacts, then leave this list.
   */
  pendingMessageAttachments: WorkshopMessageAttachmentSnapshot[];
  /** Host update waiting for the next successful retained-host turn. */
  pendingHostUpdate?: {
    excerptVersion?: number;
    /** True when the attachment list changed since the host last saw it. */
    context: boolean;
  };
  /** Host-owned, defensively copied writer task list in explicit order. */
  todos: WorkshopTodoItem[];
  /**
   * The writer's bookmarks in thread order, with resolved labels, including
   * those whose bubble is outside `turns` (ADR 2026-11-03 D5).
   */
  bookmarks: WorkshopBookmarkSummary[];
  /**
   * The searches personas ran, from the whole ledger (ADR 2026-11-03 D11).
   * Derived for the webview, never stored.
   */
  searched?: WorkshopSearchedSummary;
  /**
   * Reactions on the turns in `turns` (ADR 2026-11-07 D8), per turn the
   * writer's first. Display-safe; the stored entries never leave the host.
   */
  reactions: WorkshopTurnReactionSummary[];
  /** Bounded widget identities for chips in the visible turn window. */
  widgetConfigs: WorkshopWidgetConfigSummary[];
  /** Active passage-scoped prose directives; one entry per closed family. */
  standingDirectives: WorkshopStandingDirectiveSummary[];
  turns: WorkshopTurn[];
  /**
   * Aggregate-owned Rewind/Branch policy for the bubbles in `turns`, keyed by
   * turn id (ADR 2026-09-30 §4). Only eligible bubbles appear — agent replies
   * and writer messages; dividers, capability cards, and tool requests offer
   * no action and are absent. Like `participantSubjectReady`, the webview
   * consumes this result and never re-derives it.
   */
  turnRewindability: Record<string, WorkshopTurnRewindability>;
  /** Total turns held host-side (>= turns.length). */
  totalTurns: number;
  /** Covers the whole room ledger, including messages outside the turn window. */
  hasMessages?: boolean;
  /** Older turns omitted from this snapshot's window. */
  truncatedTurns: number;
  /**
   * The last stamped requested model per scope among the omitted turns (ADR
   * 2026-11-03 D8), so the window's first reply can still draw a model slice.
   * Present only when the window truncates and an omitted turn is stamped.
   */
  modelsBeforeWindow?: Partial<Record<ModelScope, string>>;
  /**
   * True when any participant holds a conversation — host, tool sidecar, or
   * persona guest. This is ALSO the scope lock (ADR 2026-07-25): every surface
   * that offers to change the session path must hide that offer once this is
   * true, and point at a new session instead.
   *
   * Deliberately not "does the room have turns": every session records a
   * `session_start` marker before the writer acts, so a turn-based test would
   * report a locked room the instant one was created.
   */
  roomHasMemory: boolean;
  /** The public participant graph. Conversation ids remain host-private. */
  participants: WorkshopParticipantsSnapshot;
  /** The room's current writer-owned conversation behavior (ADR 2026-07-20). */
  conversationBehavior: WorkshopConversationBehavior;
  /** Active-target context telemetry, already stripped of private conversation identity. */
  contextBudget?: LabeledContextBudgetSnapshot;
  /** Last selected tool/lens, retained after a completed run for UI restore. */
  selectedToolId?: WorkshopToolId;
  /** Tool currently running, if any. */
  activeToolId?: WorkshopToolId;
  /** Streaming requestId of the in-flight run, if any (stream reattach after reload). */
  activeRequestId?: string;
  /** Presentation captured by the host for the current persona stream, if any. */
  activePersonaReply?: WorkshopPersonaStreamPresentation;
}

export interface WorkshopSetExcerptPayload {
  text: string;
  /**
   * Provenance claim. Absent or unprovable shapes degrade to
   * `{ kind: 'manual' }` host-side via `coerceWorkshopExcerptSource`.
   */
  source?: WorkshopExcerptSource;
}

export interface WorkshopSetExcerptMessage extends MessageEnvelope<WorkshopSetExcerptPayload> {
  type: MessageType.WORKSHOP_SET_EXCERPT;
}

// ─────────────────────────────────────────────────────────────────────────────
// Session scope (Sprint 13A) — the path chooser and both reversals. Every one
// of these is a context transition INSIDE one retained session, never a new
// session and never a deletion.
// ─────────────────────────────────────────────────────────────────────────────

export interface WorkshopSetSessionScopePayload {
  scope: WorkshopSelectableSessionScope;
  /**
   * With `excerpt` only: Continue on a carried, file-backed passage. The host
   * reads the file first, then chooses the path and lands what it read as one
   * room operation (an edited file as the next version; an unchanged one says
   * so). A passage that is not file-backed continues as it stands.
   */
  rereadFile?: boolean;
}

/**
 * Choose (or change) the session path. `open` shelves any pinned passage;
 * `excerpt` restores a shelved one. Rejected while a run is in flight.
 */
export interface WorkshopSetSessionScopeMessage
  extends MessageEnvelope<WorkshopSetSessionScopePayload> {
  type: MessageType.WORKSHOP_SET_SESSION_SCOPE;
}

/**
 * Re-pin the shelved passage without leaving the open conversation. Zero
 * payload — the shelf holds exactly one version.
 */
export interface WorkshopRepinExcerptMessage extends MessageEnvelope<Record<string, never>> {
  type: MessageType.WORKSHOP_REPIN_EXCERPT;
}

/** Set the excerpt from ONE configured resource picked in the modal. */
export interface WorkshopSetExcerptResourceMessage
  extends MessageEnvelope<ConfiguredResourceRef> {
  type: MessageType.WORKSHOP_SET_EXCERPT_RESOURCE;
}

export type WorkshopTodoAction =
  | { action: 'add'; sourceTurnId: string; findingKey: string }
  | { action: 'edit'; todoId: string; text: string }
  | { action: 'complete'; todoId: string }
  | { action: 'reopen'; todoId: string }
  | { action: 'dismiss'; todoId: string }
  | { action: 'reorder'; todoId: string; direction: 'up' | 'down' };

export interface WorkshopTodoActionMessage extends MessageEnvelope<WorkshopTodoAction> {
  type: MessageType.WORKSHOP_TODO_ACTION;
}

/**
 * "Pin from file…": the host opens its file picker (ShellService.pickFile),
 * reads the chosen file, head-slices if huge, and pins with full provenance.
 * Zero payload — the dialog IS the input.
 */
export interface WorkshopPickExcerptFileMessage extends MessageEnvelope<Record<string, never>> {
  type: MessageType.WORKSHOP_PICK_EXCERPT_FILE;
}

/*
 * Zero-payload messages use the house `Record<string, never>` idiom directly
 * (9 prior siblings; PR #67 review #9) — unlike an empty interface, it
 * actually rejects smuggled fields.
 */

/**
 * "Re-read from file" (Sprint 12): re-run the original read + head-slice
 * against the file-backed excerpt's stored sourceUri. Unchanged content
 * no-ops with a status line; changed content lands as a normal revision
 * (version bump, revision frame, no memory reset). Zero payload — the
 * host's own session state IS the input.
 */
export interface WorkshopRereadExcerptMessage extends MessageEnvelope<Record<string, never>> {
  type: MessageType.WORKSHOP_REREAD_EXCERPT;
}

/**
 * How a new Workshop room starts (ADR 2026-11-04 D2): `carry` keeps the
 * excerpt, the shelf and the context attachments; `full-reset` clears them,
 * then attaches pinned context; `empty` clears them and attaches nothing.
 * One field, so no request can ask for a combination no menu item means.
 * Saved sessions on disk are untouched by every start.
 */
export type WorkshopSessionStart = 'carry' | 'full-reset' | 'empty';

export const WORKSHOP_SESSION_STARTS: readonly WorkshopSessionStart[] = ['carry', 'full-reset', 'empty'];

export interface WorkshopResetSessionPayload {
  start: WorkshopSessionStart;
}

export interface WorkshopResetSessionMessage
  extends MessageEnvelope<WorkshopResetSessionPayload> {
  type: MessageType.WORKSHOP_RESET_SESSION;
}

/**
 * Rewind the room to one thread bubble (ADR 2026-09-30 §1, §6). The host maps
 * the bubble to its cut (after a reply, before a writer message) and checks
 * it again: the snapshot's rewindability flag is advisory. A writer-message
 * rewind is an edit, so its text returns through
 * WORKSHOP_COMPOSER_DRAFT_RESTORED and its one-shot attachments are staged
 * again under their original ids.
 */
export interface WorkshopRewindSessionMessage extends MessageEnvelope<{
  turnId: string;
}> {
  type: MessageType.WORKSHOP_REWIND_SESSION;
}

/**
 * Open the cut at this bubble in a fresh unsaved tab (ADR 2026-09-30 §7).
 * The host binds the destination, derives the cut and title from the live
 * source, and sends any composer or widget restore only to the new tab.
 */
export interface WorkshopBranchSessionMessage extends MessageEnvelope<{
  turnId: string;
  roomRevision: number;
}> {
  type: MessageType.WORKSHOP_BRANCH_SESSION;
}

/** Sent on webview mount: "give me the session as the host knows it". */
export interface WorkshopRequestSessionMessage extends MessageEnvelope<{ receiver?: string }> {
  type: MessageType.WORKSHOP_REQUEST_SESSION;
}

/** Acknowledge the visible room error so the host does not replay it on reveal. */
export interface WorkshopDismissErrorMessage extends MessageEnvelope<Record<string, never>> {
  type: MessageType.WORKSHOP_DISMISS_ERROR;
}

/**
 * Save the coherent current session. Without `sessionId` this creates a named
 * checkpoint; with it, the host updates that exact checkpoint after verifying
 * it is still the identity of the live room. Titles are never used as identity.
 */
export interface WorkshopSaveSessionMessage extends MessageEnvelope<{
  title: string;
  sessionId?: string;
  /**
   * The sheet's Topics discussed (ADR 2026-12-04 D2), text only: the host
   * decides who wrote it. Empty clears; absent leaves the room's as it is.
   */
  topics?: string;
}> {
  type: MessageType.WORKSHOP_SAVE_SESSION;
}

/** Request tolerant, summary-only session-browser data. */
export interface WorkshopListSessionsMessage extends MessageEnvelope<{
  requestId: string;
  query?: string;
}> {
  type: MessageType.WORKSHOP_LIST_SESSIONS;
}

export interface WorkshopOpenSessionMessage extends MessageEnvelope<{
  sessionId: string;
}> {
  type: MessageType.WORKSHOP_OPEN_SESSION;
}

export interface WorkshopRenameSessionMessage extends MessageEnvelope<{
  sessionId: string;
  title: string;
}> {
  type: MessageType.WORKSHOP_RENAME_SESSION;
}

/** A saved session's topics, from its browser row (ADR 2026-12-04 D5): text only, empty clears. */
export interface WorkshopSetSessionDescriptionMessage extends MessageEnvelope<{
  sessionId: string;
  topics: string;
}> {
  type: MessageType.WORKSHOP_SET_SESSION_DESCRIPTION;
}

export interface WorkshopDuplicateSessionMessage extends MessageEnvelope<{
  sessionId: string;
  title?: string;
}> {
  type: MessageType.WORKSHOP_DUPLICATE_SESSION;
}

export interface WorkshopRevealSessionMessage extends MessageEnvelope<{
  sessionId: string;
}> {
  type: MessageType.WORKSHOP_REVEAL_SESSION;
}

export interface WorkshopDeleteSessionMessage extends MessageEnvelope<{
  sessionId: string;
}> {
  type: MessageType.WORKSHOP_DELETE_SESSION;
}

/**
 * File formats a Workshop transcript exports to. A transcript is the thread's
 * visible conversation only — never the session codec, context bodies,
 * attachment text, or widget payloads.
 */
export const WORKSHOP_TRANSCRIPT_EXPORT_FORMATS = ['markdown', 'json', 'html'] as const;
export type WorkshopTranscriptExportFormat = typeof WORKSHOP_TRANSCRIPT_EXPORT_FORMATS[number];

export const isWorkshopTranscriptExportFormat = (
  value: unknown
): value is WorkshopTranscriptExportFormat =>
  typeof value === 'string' &&
  (WORKSHOP_TRANSCRIPT_EXPORT_FORMATS as readonly string[]).includes(value);

/** Longest export title accepted; it names both the document and its file. */
export const WORKSHOP_TRANSCRIPT_EXPORT_TITLE_MAX_LENGTH = 160;

/**
 * Export the live room's transcript to a file under prose-minion/exports.
 * The host reads its full ledger, so turns outside the webview's bounded
 * snapshot window are included. Answered by WORKSHOP_SESSION_ACTION_RESULT
 * with action `export`.
 */
export interface WorkshopExportSessionMessage extends MessageEnvelope<{
  format: WorkshopTranscriptExportFormat;
  /** Document title; the file name is derived from it. */
  title: string;
}> {
  type: MessageType.WORKSHOP_EXPORT_SESSION;
}

/**
 * The HTML export's diagrams (ADR 2026-12-09 D7). The host has no layout
 * engine, so before it writes a styled-HTML export it asks the open Workshop
 * webview to render the room's ` ```mermaid ` blocks, by request id. The
 * webview answers each with Mermaid's SVG or a closed reason; the host
 * sanitizes every SVG again before it draws one. Bounded by
 * `PROMPT_BUDGETS.workshopDrawings` (`exportDiagrams`, `exportWaitMs`).
 */
export interface WorkshopExportDiagramsRequestMessage extends MessageEnvelope<{
  requestId: string;
  /** Each diagram's source, distinct, in the order the export meets them. */
  sources: string[];
}> {
  type: MessageType.WORKSHOP_EXPORT_DIAGRAMS_REQUEST;
}

/** One diagram, as the webview rendered it: Mermaid's SVG (not yet sanitized), or why not. */
export type WorkshopExportDiagram =
  | { readonly svg: string }
  | { readonly reason: WorkshopDrawingRefusal };

export interface WorkshopExportDiagramsResultMessage extends MessageEnvelope<{
  requestId: string;
  /** One per source, in the request's order. */
  diagrams: WorkshopExportDiagram[];
}> {
  type: MessageType.WORKSHOP_EXPORT_DIAGRAMS_RESULT;
}

// ─────────────────────────────────────────────────────────────────────────────
// Extension → webview
// ─────────────────────────────────────────────────────────────────────────────

export interface WorkshopTurnPayload {
  /** Only a newly completed reply to this webview's composer send carries its origin. */
  writerSubmission?: { submissionId: string; roomRevision: number };
  turn: WorkshopTurn;
}

/** A completed turn appended to the session (user request or finished analysis). */
export interface WorkshopTurnMessage extends MessageEnvelope<WorkshopTurnPayload> {
  type: MessageType.WORKSHOP_TURN;
}

/**
 * Re-seeds the composer after the host rolled back a transiently unavailable
 * writer turn. This is presentation recovery only; the text is not retained
 * in Workshop history until a later send succeeds.
 */
export interface WorkshopComposerDraftRestoredMessage extends MessageEnvelope<{
  text: string;
}> {
  type: MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED;
}

/**
 * Ask for the turns directly before a turn (ADR 2026-11-17 D1): a long
 * room's turns outside the snapshot window, a page at a time. The webview
 * names a turn, never a position: `beforeTurnId` is the oldest turn it holds.
 * `requestId` is minted by the webview and echoed, so only the answer still
 * waited for is taken.
 */
export interface WorkshopRequestEarlierTurnsPayload {
  requestId: string;
  /** The room on screen (the snapshot's `roomRevision`); the host answers only from it. */
  roomRevision: number;
  beforeTurnId: string;
  /**
   * A turn the writer asked to be shown (a bookmark outside the window;
   * ADR 2026-11-17 D6, amended 2026-11-18). The host refuses the page when
   * the room no longer holds it, when it is not before `beforeTurnId`, or
   * when more than `PROMPT_BUDGETS.workshopThread.jumpTurns` turns lie
   * between them. The webview asks page after page until one holds it.
   */
  targetTurnId?: string;
}

export interface WorkshopRequestEarlierTurnsMessage
  extends MessageEnvelope<WorkshopRequestEarlierTurnsPayload> {
  type: MessageType.WORKSHOP_REQUEST_EARLIER_TURNS;
}

/**
 * One page of earlier turns, with what the snapshot carries for its window's
 * turns (D2): the host's Rewind verdicts, the reaction summaries and the
 * widget-config summaries. The webview merges them and derives nothing.
 */
export interface WorkshopEarlierTurnsPage {
  /** Oldest first, ending directly before `beforeTurnId`. */
  turns: WorkshopTurn[];
  turnRewindability: Record<string, WorkshopTurnRewindability>;
  reactions: WorkshopTurnReactionSummary[];
  widgetConfigs: WorkshopWidgetConfigSummary[];
  /** The model-slice seed for the page's first reply: `modelsBeforeWindow`, for the turns before the page. */
  modelsBefore?: Partial<Record<ModelScope, string>>;
  /** Turns older than the page's first; zero at the room's first turn. */
  remainingBefore: number;
}

export interface WorkshopEarlierTurnsPayload {
  requestId: string;
  /** The room the request named, echoed. */
  roomRevision: number;
  beforeTurnId: string;
  /** The request's `targetTurnId`, echoed. */
  targetTurnId?: string;
  /** Absent when the host refused; then `error` says why, naming no content. */
  page?: WorkshopEarlierTurnsPage;
  error?: string;
}

export interface WorkshopEarlierTurnsMessage extends MessageEnvelope<WorkshopEarlierTurnsPayload> {
  type: MessageType.WORKSHOP_EARLIER_TURNS;
}

/** Host projection of the model used by the next persona run in this room. */
export interface WorkshopEffectiveModel extends ModelRunPreferences {
  settingServiceTier?: ModelServiceTier;
  settingReasoningEffort?: ModelReasoningEffort;
  modelId: string;
  label: string;
  pinned: boolean;
  settingModelId: string;
  settingLabel: string;
  /** Undefined until a live catalog establishes availability. */
  available?: boolean;
  /**
   * Whether the catalog says the model sees images (ADR 2026-12-09 D9);
   * absent when it can't tell. It feeds the composer's line and note and
   * decides nothing: the host's gate at the send is the authority.
   */
  seesImages?: boolean;
}

/** When the open room started, in the zone it recorded (#3's N2): the default session name ends with this day. */
export interface WorkshopRoomStart {
  /** Epoch milliseconds. */
  startedAt: number;
  /** IANA zone the session recorded at its start. */
  timezone: string;
}

export interface WorkshopSessionStatePayload {
  effectiveModel?: WorkshopEffectiveModel;
  /** How many images the open room has sent (ADR 2026-12-09 C26, P13), from its ledger; absent when none. */
  sentImages?: number;
  /**
   * The open room's start (#3's N2), outside the snapshot like the settings
   * beside it. The host always sends it; absent, the default name uses now.
   */
  roomStart?: WorkshopRoomStart;
  /**
   * The open room's summary (ADR 2026-12-04 D3; #18): its topics as the host
   * holds them, and the changes derived from the full ledger. The Save sheet
   * reads it; it is identity metadata, never part of the snapshot.
   */
  description?: WorkshopSessionDescriptionView;
  /** Pane-local question replayed on readiness. Never part of the saved room snapshot. */
  highlightPrompt?: WorkshopHighlightPrompt;
  session: WorkshopSessionSnapshot;
  /** Global writer setting, deliberately outside the serializable session aggregate. */
  writerProfile: WorkshopWriterProfile;
  /** Global web-research preference; deliberately outside the session aggregate. */
  webResearch: WorkshopWebResearchSettings;
  /**
   * The global project-memory mode (ADR 2026-11-04 D8), outside the session
   * aggregate like web research. The host always sends it; absent, the
   * webview reads Off (fail closed).
   */
  projectMemory?: WorkshopProjectMemoryMode;
  /**
   * How readily personas suggest notes (`proseMinion.workshop.memory.suggestions`), global like the mode. The
   * host always sends it; absent or unknown reads Sparingly, the default.
   */
  memorySuggestions?: WorkshopMemorySuggestionLevel;
  /**
   * Which optional instruction sets persona prompts teach
   * (`proseMinion.workshop.instructions.<id>`, ADR 2026-12-09 D8), global
   * like the modes. The host always sends every id; an absent one reads as
   * its entry's default.
   */
  optionalInstructions?: Partial<WorkshopOptionalInstructionStates>;
  /**
   * The global suggested-file-edits mode (ADR 2026-11-05 D11), outside the
   * session aggregate. The host always sends it; absent reads as the
   * setting's default (`ask`), the same rule as the setting unset.
   */
  fileEdits?: WorkshopFileEditsMode;
  persistence: {
    available: boolean;
    unavailableReason?: 'no-workspace' | 'multi-root';
    /** True when a current.json that failed restoration is protected from automatic overwrite. */
    currentCheckpointProtected?: boolean;
    /** Display-safe restoration diagnostic for the protected rolling checkpoint. */
    currentCheckpointError?: string;
    /** Non-empty only when product state survived but retained memory did not. */
    degradedConversationKeys: string[];
    /** Display-safe explanation for each participant whose retained memory degraded. */
    degradedConversations?: WorkshopConversationDegradation[];
  };
}

export interface WorkshopConversationDegradation {
  key: string;
  reason: string;
}

/**
 * Full session snapshot plus the current global profile beside it. Posted in
 * reply to WORKSHOP_REQUEST_SESSION and after host-side mutations so the
 * webview can reconcile without ever making profile data part of the session.
 */
export interface WorkshopSessionStateMessage extends MessageEnvelope<WorkshopSessionStatePayload> {
  type: MessageType.WORKSHOP_SESSION_STATE;
}

/** Lightweight, display-safe browser row. Full session content never crosses this route. */
export interface WorkshopSessionSummary {
  sessionId: string;
  title: string;
  fileName: string;
  kind: 'current' | 'named';
  startedAt: number;
  updatedAt: number;
  savedAt?: number;
  timezone: string;
  hostPersonaId: WorkshopPersonaId;
  participantPersonaIds: WorkshopPersonaId[];
  turnCount: number;
  excerptWordCount: number;
  excerptLabel?: string;
  excerptIdentity?: string;
  preview?: string;
  degradedConversationKeys?: string[];
  /**
   * The session's scope (Sprint 13A). Absent on rows written before scope
   * existed — the browser says "Scope unknown" rather than guessing.
   */
  scope?: WorkshopSessionScope;
  /** A lock beside the saved file (ADR 2026-11-19 D6e): busy, or left mid-save and needing Recover…. */
  lock?: 'busy' | 'recovery-required';
  /** Its topics with their provenance (ADR 2026-12-04 D5); absent when it has none, or its index predates them. */
  description?: WorkshopSessionDescription;
  /** Changes performed, counted by the host (D3); absent on a row from an index written before them. */
  changes?: WorkshopSessionChanges;
  /** This search found the row by its topics, not its title or labels: "Matched in summary". */
  matchedIn?: 'summary';
}

export interface WorkshopSessionsDataMessage extends MessageEnvelope<{
  requestId: string;
  available: boolean;
  unavailableReason?: 'no-workspace' | 'multi-root';
  /** A bounded browser read failed; clears pending UI without inventing summaries. */
  error?: string;
  current?: WorkshopSessionSummary;
  sessions: WorkshopSessionSummary[];
  truncated?: boolean;
  /** Content search inspected only a bounded prefix for at least one session. */
  searchTruncated?: boolean;
  /** Session files that wouldn't read and have no row; absent for none. */
  unreadable?: number;
}> {
  type: MessageType.WORKSHOP_SESSIONS_DATA;
}

export type WorkshopSessionAction =
  | 'new'
  | 'rewind'
  | 'branch'
  | 'save'
  | 'open'
  | 'rename'
  | 'describe'
  | 'duplicate'
  | 'reveal'
  | 'delete'
  | 'export';

export interface WorkshopSessionActionResultMessage extends MessageEnvelope<{
  action: WorkshopSessionAction;
  ok: boolean;
  message: string;
  session?: WorkshopSessionSummary;
  /** A save or open refused because the session was left mid-save: the notice offers Recover… (D6e). */
  recoverSessionId?: string;
}> {
  type: MessageType.WORKSHOP_SESSION_ACTION_RESULT;
}

/** Ephemeral scan lifecycle while restoring/opening a Workshop session. */
export interface WorkshopSessionContextScanMessage extends MessageEnvelope<{
  scanning: boolean;
}> {
  type: MessageType.WORKSHOP_SESSION_CONTEXT_SCAN;
}

/** A fresh branch is unsaved until its first rolling or named checkpoint write. */
export interface WorkshopSessionSaveStatusMessage extends MessageEnvelope<{
  sessionId: string;
  status: 'unsaved' | 'saving' | 'saved' | 'error';
  error?: string;
}> {
  type: MessageType.WORKSHOP_SESSION_SAVE_STATUS;
}

/** Consume-once, feature-authored notice after successful checkpoint recovery. */
export interface WorkshopSessionRecoveryNoticeMessage extends MessageEnvelope<{
  code: string;
  widgetId: WorkshopWidgetId;
  configId: string;
  message: string;
} | {
  code: 'named-session-missing';
  sessionId: string;
  message: string;
} | {
  code: 'local-session-preserved';
  sessionId: string;
  recoveryFileName: string;
  message: string;
}> {
  type: MessageType.WORKSHOP_SESSION_RECOVERY_NOTICE;
}

/** A reply's charges as the webview shows them: the whole, then each call (never stored). */
export interface WorkshopTurnCostView {
  total: InferenceCostView;
  calls: InferenceCostView[];
}
