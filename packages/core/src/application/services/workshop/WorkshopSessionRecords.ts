/**
 * Host-owned Workshop session records and their defensive-copy boundaries.
 *
 * The type declarations intentionally stay together in this file so
 * `WorkshopSessionService` can read as aggregate behavior instead of a long
 * prelude of data shapes. The copy and webview-projection helpers stay beside
 * those records on purpose: when a record gains a nested mutable or
 * host-private field, its boundary copy must change in the same place.
 *
 * This module owns shapes and copies only. It performs no I/O and owns no
 * mutation policy; `WorkshopSessionService` remains the aggregate facade and
 * whole-session consistency boundary.
 */

import { cloneWorkshopPastedTextMeta } from './WorkshopPastedText';
import { cloneWorkshopImageMeta } from './WorkshopImageAttachment';
import type { WorkshopContextDeliveryBaseline } from '@/application/services/workshop/WorkshopContextDelivery';
import type {
  ContextSourceEntry,
  WorkshopProjectMemoryDelivery,
  WorkshopReactionDelivery,
  WorkshopActionableFinding,
  WorkshopConversationBehavior,
  WorkshopConversationBehaviorTransition,
  WorkshopContextAttachmentSnapshot,
  WorkshopContextAttachmentTruncation,
  ConfiguredResourceRef,
  WorkshopExcerpt,
  WorkshopExcerptSnapshot,
  WorkshopExcerptSource,
  WorkshopExcerptTruncation,
  WorkshopMessageAttachmentSnapshot,
  WorkshopPersonaId,
  WorkshopSessionScope,
  WorkshopToolId,
  WorkshopTurn,
  WorkshopTurnModel,
  WorkshopTurnArtifact,
  WorkshopTurnKind,
  WorkshopWidgetRecommendation
} from '@messages';
import { cloneStoredContextSource } from '@orchestration/ContextSourceRecord';
import type {
  WorkshopCapabilityArtifactDetails,
  WorkshopCapabilityResult
} from '@shared/types/workshopCapabilities';
import type {
  WorkshopConversationLogicalKey
} from '@/application/services/workshop/WorkshopSessionStateV1';
import type {
  WorkshopSessionCheckpointNormalization
} from '@/application/services/workshop/WorkshopSessionCheckpointNormalization';
import type {
  WorkshopThreadArtifact
} from '@/application/services/workshop/WorkshopThreadArtifactFrame';
import type {
  WorkshopWidgetRecoveryNotice
} from '@/application/services/workshop/widgets/WorkshopWidgetCheckpointRecoveryContracts';

export type WorkshopActivePhase =
  | 'tool_report'
  | 'persona_synthesis'
  | 'host_message'
  | 'guest_message'
  | 'direct_tool_message';

export interface WorkshopActiveRun {
  requestId: string;
  kind: WorkshopTurnKind;
  artifact: WorkshopTurnArtifact;
  phase: WorkshopActivePhase;
  target: 'host' | 'tool' | 'personaGuest';
  toolId?: WorkshopToolId;
  guestPersonaId?: WorkshopPersonaId;
  reportTurnId?: string;
  excerptVersion: number;
  /** Behavior captured when a persona run begins; settings cannot change mid-run. */
  behavior?: WorkshopConversationBehavior;
  behaviorTransition?: WorkshopConversationBehaviorTransition;
  /** Completed evidence to publish with a reply if it commits; otherwise retained standalone. */
  capabilityTurnIds?: string[];
  /** Visible writer turn provisionally appended for this message run. */
  writerTurnId?: string;
  /** Writer-origin rows captured from the exact fresh-guest join envelope. */
  guestJoinWriterSources?: ContextSourceEntry[];
  /**
   * Project memory this run's message delivered (ADR 2026-11-04 D14): staged
   * here, and written onto its writer turn only when the reply commits.
   */
  projectMemoryDelivery?: WorkshopProjectMemoryDelivery;
  /** Reactions this run's message delivered (ADR 2026-11-07 D6): written on the reply only when it commits. */
  reactionDelivery?: WorkshopReactionDelivery;
}

export interface WorkshopExcerptInput {
  text: string;
  /** Validated provenance — callers coerce IPC claims before reaching the aggregate. */
  source: WorkshopExcerptSource;
  truncation?: WorkshopExcerptTruncation;
  sourceFingerprint?: string;
}

export type WorkshopParticipantSubjectStatus =
  | { ready: true }
  | { ready: false; reason: 'scope-unchosen' | 'excerpt-missing' };

/** State the caller must broadcast after a session-scope transition. */
export interface WorkshopScopeTransition {
  scope: WorkshopSessionScope;
  /** False when the request was a no-op (already in that scope). */
  changed: boolean;
  excerpt?: WorkshopExcerpt;
  shelvedExcerpt?: WorkshopExcerpt;
}

/**
 * Full host-side attachment: snapshot metadata plus the content that enters
 * prompt frames. File content and sourceUri never cross to the webview; text
 * note content remains in its pill snapshot because that is the note's only
 * presentation home.
 */
export interface WorkshopContextAttachment extends WorkshopContextAttachmentSnapshot {
  content: string;
  /** File kind only; host-private (used for duplicate guards and re-reads). */
  sourceUri?: string;
}

export type WorkshopContextAttachmentInput = Omit<
  WorkshopContextAttachment,
  'id' | 'addedAt'
>;

export interface WorkshopPersonaGuestJoinStart {
  turn: WorkshopTurn;
  excerpt?: WorkshopExcerpt;
  contextAttachments: WorkshopContextAttachment[];
}

export type WorkshopContextAttachmentResult =
  | { ok: true; attachment: WorkshopContextAttachment; eventTurn?: WorkshopTurn }
  | { ok: false; reason: 'duplicate' | 'over-budget'; remainingWords: number };

export type WorkshopContextAttachmentUpdateResult =
  | { ok: true; attachment: WorkshopContextAttachment; eventTurn?: WorkshopTurn }
  | {
      ok: false;
      reason: 'unknown' | 'not-editable' | 'over-budget';
      remainingWords: number;
    };

/** A freshly read file snapshot that will replace one standing context body. */
export interface WorkshopContextFileRefreshInput {
  id: string;
  content: string;
  words: number;
  truncation?: WorkshopContextAttachmentTruncation;
  /** Re-authorized source, which may reconnect a moved workspace file. */
  sourceUri: string;
  relativePath: string;
  configuredResource?: ConfiguredResourceRef;
  /**
   * Only the room seed sets it, at a room start: the pinned file's body is
   * now the seed's read, so the attachment becomes `seeded` (ADR 2026-11-25
   * D6d). Absent, the attachment keeps whatever mark it had.
   */
  seeded?: true;
}

export type WorkshopContextFileRefreshResult =
  | { ok: true; refreshed: WorkshopContextAttachment[]; eventTurn?: WorkshopTurn }
  | { ok: false; reason: 'unknown' | 'not-file' | 'over-budget' };

/**
 * Full host-side one-shot attachment: the display-safe snapshot plus the
 * content that enters exactly one thread-artifact frame.
 */
export interface WorkshopMessageAttachment extends WorkshopMessageAttachmentSnapshot {
  content: string;
  /** Host-private duplicate-guard key. */
  sourceUri?: string;
}

export type WorkshopMessageAttachmentInput = Omit<WorkshopMessageAttachment, 'id'>;

export type WorkshopMessageAttachmentResult =
  | { ok: true; attachment: WorkshopMessageAttachment }
  | { ok: false; reason: 'duplicate' | 'limit' };

export interface WorkshopPendingHostUpdates {
  excerpt?: WorkshopExcerpt;
  contextAttachments?: {
    revision: number;
    mode: 'replace' | 'delta';
    attachments: WorkshopContextAttachment[];
    removedAttachmentIds: string[];
    baseline: WorkshopContextDeliveryBaseline;
  };
}

export interface WorkshopToolReportCompletion {
  turn: WorkshopTurn;
  replacedConversationId?: string;
}

export interface WorkshopCapabilityArtifactInput {
  /** The invoking participant's active run (host or persona guest). */
  requestId: string;
  excerptVersion: number;
  details: WorkshopCapabilityArtifactDetails;
  result: WorkshopCapabilityResult;
  toolId?: WorkshopToolId;
  truncated?: boolean;
  actionableFindings?: WorkshopActionableFinding[];
  /** Present only when the capability was a provider run (a persona-run analysis). */
  model?: WorkshopTurnModel;
}

/**
 * File Problems evidence belongs to the invoking conversation. Its room
 * artifact is a receipt: rebuild it from status and counts so a path, quote,
 * diagnostic message, or provider error cannot travel with a saved turn.
 */
export function workshopProblemsReadReceipt(input: WorkshopCapabilityArtifactInput): WorkshopCapabilityArtifactInput {
  const { status, requestedByPersonaId, invokedBy } = input.details;
  const { diagnosticCount, shownCount } = input.result.metadata ?? {};
  const counts = (status === 'success' || status === 'partial') &&
    typeof diagnosticCount === 'number' && Number.isSafeInteger(diagnosticCount) && diagnosticCount >= 0 &&
    typeof shownCount === 'number' && Number.isSafeInteger(shownCount) && shownCount >= 0 && shownCount <= diagnosticCount
    ? { diagnosticCount, shownCount } : undefined;
  const summary = counts
    ? `${counts.shownCount} of ${counts.diagnosticCount} ${counts.diagnosticCount === 1 ? 'problem' : 'problems'}`
    : 'file problems';
  const content = counts ? `Read ${summary}.`
    : input.result.metadata?.reason === 'context-window-exceeded' ? 'File Problems evidence did not fit in the context window.'
      : `File Problems read ${status}.`;
  return {
    requestId: input.requestId,
    excerptVersion: input.excerptVersion,
    details: { operation: 'problems.read', status, requestSummary: summary, requestedByPersonaId, invokedBy, metadata: counts },
    result: { capability: 'problems.read', status, requestSummary: summary, content }
  };
}

export interface WorkshopExcerptReplacement {
  excerpt: WorkshopExcerpt;
  disposedConversationIds: string[];
  dividerTurn?: WorkshopTurn;
  retiredSidecarCount: number;
  replacementCount: number;
  /** The one-slot shelf entry displaced by this pin, if any. */
  discardedShelvedExcerpt?: WorkshopExcerpt;
}

export interface WorkshopSessionHydrationResult {
  discardedConversationIds: string[];
  degradedConversationKeys: WorkshopConversationLogicalKey[];
  normalizations: WorkshopSessionCheckpointNormalization[];
  recoveryNotices: WorkshopWidgetRecoveryNotice[];
}

export function cloneToolWriterSources(
  sources: Partial<Record<WorkshopToolId, ContextSourceEntry[]>>
): Partial<Record<WorkshopToolId, ContextSourceEntry[]>> {
  return Object.fromEntries(
    Object.entries(sources).flatMap(([toolId, entries]) =>
      entries ? [[toolId, entries.map(cloneSourceEntry)]] : []
    )
  ) as Partial<Record<WorkshopToolId, ContextSourceEntry[]>>;
}

export function cloneTurn(turn: WorkshopTurn): WorkshopTurn {
  return cloneRecord(turn);
}

export function cloneWidgetRecommendation(
  recommendation: WorkshopWidgetRecommendation
): WorkshopWidgetRecommendation {
  switch (recommendation.widgetId) {
    case 'gesture-playground':
      return {
        widgetId: recommendation.widgetId,
        seed: recommendation.seed
          ? {
              ...recommendation.seed,
              sourceReferences: recommendation.seed.sourceReferences?.map(
                (reference) => ({ ...reference })
              )
            }
          : undefined
      };
    case 'lexical-gravity':
      return {
        widgetId: recommendation.widgetId,
        seed: recommendation.seed ? { ...recommendation.seed } : undefined
      };
    case 'creative-variations':
      return {
        widgetId: recommendation.widgetId,
        seed: recommendation.seed
          ? {
              ...recommendation.seed,
              sourceReferences: recommendation.seed.sourceReferences?.map(
                (reference) => ({ ...reference })
              )
            }
          : undefined
      };
    case 'show-vs-tell':
      return {
        widgetId: recommendation.widgetId,
        seed: {
          ...recommendation.seed,
          sourceReferences: recommendation.seed.sourceReferences.map(
            (reference) => ({ ...reference })
          ),
          ...(recommendation.seed.pov ? { pov: { ...recommendation.seed.pov } } : {}),
          ...(recommendation.seed.channels
            ? { channels: [...recommendation.seed.channels] }
            : {})
        }
      };
    default:
      return assertNever(recommendation);
  }
}

export function cloneSourceEntry(entry: ContextSourceEntry): ContextSourceEntry {
  return cloneStoredContextSource(entry);
}

export function cloneMessageAttachmentSnapshot(
  snapshot: WorkshopMessageAttachmentSnapshot
): WorkshopMessageAttachmentSnapshot {
  return {
    ...snapshot,
    configuredResource: snapshot.configuredResource ? { ...snapshot.configuredResource } : undefined,
    truncation: snapshot.truncation ? { ...snapshot.truncation } : undefined,
    lightboxTile: snapshot.lightboxTile ? { ...snapshot.lightboxTile } : undefined,
    ...(snapshot.pastedText ? { pastedText: cloneWorkshopPastedTextMeta(snapshot.pastedText) } : {}),
    ...(snapshot.selectedText ? { selectedText: { ...snapshot.selectedText } } : {}),
    ...(snapshot.image ? { image: cloneWorkshopImageMeta(snapshot.image) } : {})
  };
}

export function cloneMessageAttachmentInput(
  input: WorkshopMessageAttachmentInput
): WorkshopMessageAttachmentInput {
  return {
    ...input,
    configuredResource: input.configuredResource ? { ...input.configuredResource } : undefined,
    truncation: input.truncation ? { ...input.truncation } : undefined,
    lightboxTile: input.lightboxTile ? { ...input.lightboxTile } : undefined,
    ...(input.pastedText ? { pastedText: cloneWorkshopPastedTextMeta(input.pastedText) } : {}),
    ...(input.selectedText ? { selectedText: { ...input.selectedText } } : {}),
    ...(input.image ? { image: cloneWorkshopImageMeta(input.image) } : {})
  };
}

export function cloneMessageAttachment(
  attachment: WorkshopMessageAttachment
): WorkshopMessageAttachment {
  return {
    ...attachment,
    configuredResource: attachment.configuredResource
      ? { ...attachment.configuredResource }
      : undefined,
    truncation: attachment.truncation ? { ...attachment.truncation } : undefined,
    // A tile's meta is flat: one level of copy keeps the caller's object out of the session.
    lightboxTile: attachment.lightboxTile ? { ...attachment.lightboxTile } : undefined,
    ...(attachment.pastedText ? { pastedText: cloneWorkshopPastedTextMeta(attachment.pastedText) } : {}),
    ...(attachment.selectedText ? { selectedText: { ...attachment.selectedText } } : {}),
    ...(attachment.image ? { image: cloneWorkshopImageMeta(attachment.image) } : {})
  };
}

export function cloneThreadArtifact(artifact: WorkshopThreadArtifact): WorkshopThreadArtifact {
  return {
    ...artifact,
    truncation: artifact.truncation ? { ...artifact.truncation } : undefined,
    ...(artifact.image ? { image: cloneWorkshopImageMeta(artifact.image) } : {})
  };
}

/** Webview projection: strips content and the host-private sourceUri. */
export function messageAttachmentSnapshot(
  attachment: WorkshopMessageAttachment
): WorkshopMessageAttachmentSnapshot {
  const { content: _content, sourceUri: _sourceUri, ...snapshot } =
    cloneMessageAttachment(attachment);
  return snapshot;
}

export function cloneFindings(
  findings: readonly WorkshopActionableFinding[]
): WorkshopActionableFinding[] {
  return findings.map((finding) => ({ ...finding }));
}

export function cloneCapabilityDetails(
  details: WorkshopCapabilityArtifactDetails
): WorkshopCapabilityArtifactDetails {
  return {
    ...details,
    invokedBy: { ...details.invokedBy },
    metadata: details.metadata
      ? Object.fromEntries(
          Object.entries(details.metadata).map(([key, value]) => [key, cloneMetadataValue(value)])
        )
      : undefined
  };
}

export function cloneAnalysisInputs(inputs: NonNullable<WorkshopTurn['analysisInputs']>) {
  return {
    excerpt: { ...inputs.excerpt },
    context: { ...inputs.context }
  };
}

export function cloneAttachmentInput(
  input: WorkshopContextAttachmentInput
): WorkshopContextAttachmentInput {
  return {
    ...input,
    configuredResource: input.configuredResource ? { ...input.configuredResource } : undefined,
    truncation: input.truncation ? { ...input.truncation } : undefined
  };
}

export function cloneAttachment(
  attachment: WorkshopContextAttachment
): WorkshopContextAttachment {
  return {
    ...attachment,
    configuredResource: attachment.configuredResource
      ? { ...attachment.configuredResource }
      : undefined,
    truncation: attachment.truncation ? { ...attachment.truncation } : undefined
  };
}

/**
 * Webview projection: strips sourceUri always and content for file
 * attachments. Text attachments keep content because the pill is the note's
 * only home.
 */
export function attachmentSnapshot(
  attachment: WorkshopContextAttachment
): WorkshopContextAttachmentSnapshot {
  const { content, sourceUri: _sourceUri, ...snapshot } = cloneAttachment(attachment);
  return attachment.kind === 'text' ? { ...snapshot, content } : snapshot;
}

/** Snapshot boundary: sourceUri and sourceFingerprint remain host-private. */
export function excerptSnapshot(excerpt: WorkshopExcerpt): WorkshopExcerptSnapshot {
  const { sourceFingerprint: _sourceFingerprint, source, ...snapshot } = excerpt;
  if (source.kind === 'manual') {
    return { ...snapshot, source: { kind: 'manual' } };
  }
  const { sourceUri: _sourceUri, ...displaySource } = source;
  return {
    ...snapshot,
    source: {
      ...displaySource,
      configuredResource: source.configuredResource ? { ...source.configuredResource } : undefined
    }
  };
}

function cloneMetadataValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(cloneMetadataValue);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [key, cloneMetadataValue(nested)])
    );
  }
  return value;
}

/**
 * Workshop turns are JSON-shaped records, but this copier preserves own
 * `undefined` fields as well as nested arrays and objects. Keeping the single
 * turn-copy rule here means new nested turn decorations are isolated without
 * requiring a second ledger-specific copy implementation to stay in sync.
 */
function cloneRecord<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(cloneRecord) as T;
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [key, cloneRecord(nested)])
    ) as T;
  }
  return value;
}

const assertNever = (value: never): never => {
  throw new Error(`Unhandled Workshop capability operation: ${JSON.stringify(value)}`);
};
