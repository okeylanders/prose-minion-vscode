/**
 * Application-owned persistence transaction for Workshop.
 *
 * The aggregate and retained provider histories have different owners. This
 * coordinator is the one seam allowed to capture, hydrate, and retire both so
 * `current.json` can never describe a room from two different moments.
 */

import type { WorkshopBranchEdit } from './WorkshopBranchEdit';
import type { WorkshopEffectiveModel } from '@messages';
import type { WorkshopModelPickReader } from '@/application/services/workshop/WorkshopEffectiveModel';
import { workshopSessionName } from '@shared/utils/workshopSessionName';
import type { WorkshopSessionDescription, WorkshopSessionTopics } from '@messages';
import {
  requireWorkshopSessionTopics,
  workshopDescriptionAfterMachineDraft,
  workshopDescriptionAfterWriterText
} from '@/application/services/workshop/session/WorkshopSessionDescription';
import { randomUUID, createHash } from 'crypto';
import * as path from 'path';
import { WorkshopNamedSessionOwners, WorkshopSessionOwnedError } from '@/application/services/workshop/WorkshopNamedSessionOwners';
import { PRIMARY_WORKSHOP_ROOM_ID } from '@/application/services/workshop/WorkshopRoomSlot';
import { LogSink } from '@/platform';
import {
  WorkshopSessionActiveRunPersistenceError,
  WorkshopSessionCheckpointNormalization,
  WorkshopSessionService
} from '@/application/services/workshop/WorkshopSessionService';
import {
  WorkshopConversationLogicalKey,
  WorkshopRuntimeConversationBindings,
  WorkshopSessionStateV1,
  parseWorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
import {
  WorkshopPersonaConversationKey,
  WorkshopSessionTimeService,
  isWorkshopPersonaConversationKey,
  parseWorkshopSessionTemporalStateV1,
  workshopGuestConversationKey
} from '@/application/services/workshop/WorkshopSessionTimeService';
import {
  CURRENT_WORKSHOP_PERSISTED_SESSION_SCHEMA_VERSION,
  WorkshopPersistedSessionCheckpointDecodeResult,
  WorkshopPersistedSessionV2,
  WorkshopPersistedSummaryV1
} from '@/application/services/workshop/WorkshopPersistedSession';
import {
  WorkshopConversationSettingsService
} from '@/application/services/workshop/WorkshopConversationSettingsService';
import {
  renderWorkshopStandingDirectiveFramesFromState
} from '@/application/services/workshop/directives/WorkshopStandingDirectiveFrames';
import {
  WorkshopConversationExportTarget,
  WorkshopConversationImportTarget,
  AssistantToolService
} from '@services/analysis/AssistantToolService';
import {
  WorkshopNamedSessionChangedError,
  WorkshopNamedSessionNotFoundError,
  WorkshopRollingCheckpointConflictError,
  WorkshopRollingCheckpointRecoveryRequiredError,
  WorkshopSessionStore,
  WorkshopSessionStoreAvailability,
  WorkshopSessionStoreUnavailableError,
  WorkshopSessionStoreUnavailableReason,
  WorkshopStoredSessionSummary
} from '@/infrastructure/storage/WorkshopSessionStore';
import { needsCheckpointRecovery } from '@/infrastructure/storage/WorkshopCheckpointProtection';
import { PrimaryRecoveryStopped, type PrimaryRecoveryEvidence } from '@/infrastructure/storage/WorkshopPrimaryRollingRecovery';
import { ConversationArchiveEntryV1 } from '@orchestration/ConversationManager';
import {
  WorkshopConversationDegradation,
  WorkshopPersonaId,
  WorkshopSetModelPinMessage,
  WorkshopSessionSaveStatusMessage,
  WorkshopSessionRecoveryNoticeMessage,
  WorkshopSessionSummary,
  WorkshopToolId,
  workshopExcerptSourcePath
} from '@messages';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import { countWords } from '@/utils/textUtils';
import { hasWorkshopRoomWork, workshopRoomHoldsWork, workshopUnsavedRoomPreview, type WorkshopUnsavedRoomStatus } from './WorkshopUnsavedRoom';
import { hasSameWorkshopCheckpoint } from '@/application/services/workshop/WorkshopSessionCheckpointEquality';
import {
  workshopCheckpointHoldsApplying,
  type WorkshopFileEditCheckpointResult
} from '@/application/services/workshop/fileEdits/WorkshopFileEditCheckpoint';
import { cleanRollingCheckpoint, isCleanRollingCheckpoint, withoutRollingProvenance } from '@/application/services/workshop/WorkshopRollingCheckpoint';
import { hasSameWorkshopRecoveryContent } from '@/application/services/workshop/WorkshopSessionRecoveryEquality';
import { isWorkshopNamedSaveRefusal, WorkshopNamedSessionRecoveryCopy } from '@/application/services/workshop/WorkshopNamedSessionRecoveryCopy';
import type {
  WorkshopImportedRetainedHistory
} from '@/application/services/workshop/session/WorkshopRetainedHistoryMarks';
import type {
  WorkshopRewindCut
} from '@/application/services/workshop/session/WorkshopRewindPolicy';
import type {
  WorkshopRoomSeed,
  WorkshopRoomSeedReport
} from '@/application/services/workshop/pinnedContext/WorkshopRoomSeed';
import type { WorkshopSessionStart, WorkshopTurn } from '@messages';
import { WorkshopOpenRoomInstance, type WorkshopOpenRoomInstancePort } from '@/application/services/workshop/WorkshopOpenRoomInstance';
import { workshopBranchCheckpoint } from '@/application/services/workshop/WorkshopSessionBranch';
import { workshopSessionFileReadRefusal, type WorkshopSessionFileBanner, type WorkshopSessionFileSyncOutcome } from '@/application/services/workshop/sessionSync/WorkshopSessionFileSyncOutcome';
import type { WorkshopSessionFileSyncChoice, WorkshopSessionFileSyncChoiceOutcome } from '@messages';
import {
  requireWorkshopSessionTitle,
  workshopBranchTitle
} from '@/application/services/workshop/WorkshopSessionTitles';
import {
  rewindWorkshopSession,
  WorkshopRetainedArchiveEntry,
  WorkshopRewindComposerRestore,
  WorkshopRewindCutSummary,
  WorkshopRewindRefusedError,
  WorkshopRewindWidgetRestore,
  WorkshopSessionRewindResult
} from '@/application/services/workshop/session/WorkshopSessionRewind';

interface LiveSessionIdentity {
  sessionId: string;
  title: string;
  createdAt: string;
  /** The session's summary, identity like its title (ADR 2026-12-04 D1): rolled back with it, kept by Rewind, dropped by New and Branch. */
  description?: WorkshopSessionDescription;
}

interface LiveSessionRollback {
  branchEdit?: WorkshopBranchEdit;
  identity: LiveSessionIdentity;
  activeNamedSessionId?: string;
  acceptedNamedCheckpoint?: WorkshopPersistedSessionV2;
  workshop: WorkshopSessionStateV1;
  bindings: WorkshopRuntimeConversationBindings;
  temporal: ReturnType<WorkshopSessionTimeService['exportRuntimeState']>;
  degradedConversationKeys: WorkshopConversationLogicalKey[];
  degradedConversations: WorkshopConversationDegradation[];
  resumePending: boolean;
  localWorkPending: boolean;
  pendingRollingMirror?: WorkshopPersistedSessionV2;
  currentCheckpointError?: string;
  recoveryNotices: WorkshopSessionRecoveryNoticeMessage['payload'][];
  /** The settings service's install mark: a rollback forgets the prompts an install recorded since (tabs follow-ups item 0). */
  installedPromptsMark: number;
}

interface WorkshopHydrationTransaction extends WorkshopSessionHydrateResult {
  discardedConversationIds: string[];
}

/** What replaced the live room: the runtime conversations it superseded. */
interface WorkshopRoomReplacement {
  discardedConversationIds: readonly string[];
}

/** One promoted room: its imported histories bound to its hydrated aggregate. */
interface WorkshopRoomInstallation {
  workshop: WorkshopSessionStateV1;
  importedConversationCount: number;
  degradedConversationKeys: WorkshopConversationLogicalKey[];
  degradedConversations: WorkshopConversationDegradation[];
  /** The runtime conversations the installation replaced. */
  discardedConversationIds: string[];
  recoveryNotices: WorkshopSessionRecoveryNoticeMessage['payload'][];
}

// The Rewind and Branch operations' public vocabulary: handlers depend on the
// coordinator, never on the session collaborators behind it.
export type { WorkshopRewindCut } from '@/application/services/workshop/session/WorkshopRewindPolicy';
export { WorkshopRewindRefusedError } from '@/application/services/workshop/session/WorkshopSessionRewind';

/**
 * Who asked for a rewind. A writer's bubble action re-seeds the composer; a
 * Side Quest's End (not yet wired to a route) never does.
 */
export type WorkshopRewindOrigin = 'writer' | 'sideQuestEnd';

export interface WorkshopRewindOutcome {
  summary: WorkshopRewindCutSummary;
  /** Present only when a writer rewinds their own message (origin `'writer'`). */
  composerRestore?: WorkshopRewindComposerRestore;
  /** Present only when a writer rewinds their own widget message (origin `'writer'`). */
  widgetRestore?: WorkshopRewindWidgetRestore;
  degradedConversationKeys: WorkshopConversationLogicalKey[];
  degradedConversations: WorkshopConversationDegradation[];
}

export interface WorkshopBranchOutcome {
  /** The live source room. */
  source: { sessionId: string; title: string };
  /** The unsaved cut, ready to install in its reserved room. */
  branch: WorkshopPersistedSessionV2;
  summary: WorkshopRewindCutSummary;
  /** Present only when the writer branched from their own message. */
  composerRestore?: WorkshopRewindComposerRestore;
  /** Present only when the writer branched from their own widget message. */
  widgetRestore?: WorkshopRewindWidgetRestore;
}

export interface WorkshopSessionHydrateResult {
  restored: boolean;
  degradedConversationKeys: WorkshopConversationLogicalKey[];
  degradedConversations?: WorkshopConversationDegradation[];
}

/** A close whose latest work is durable under a different, explicitly reopenable identity. */
export interface WorkshopRoomCloseDestination {
  kind: 'preserved-session';
  sessionId: string;
  title: string;
}

export interface WorkshopSessionListData {
  availability: WorkshopSessionStoreAvailability;
  current?: WorkshopSessionSummary;
  sessions: WorkshopSessionSummary[];
  truncated: boolean;
  searchTruncated: boolean;
}

/**
 * Whether session recall may read saved sessions now, and which one is the
 * live room (ADR 2026-10-05 §2). `not-ready` holds until hydration settles
 * the live identity; before that, the room being restored could appear in
 * its own corpus under a provisional id.
 */
export type WorkshopSessionRecallScope =
  | { available: true; liveSessionId: string }
  | {
      available: false;
      reason: WorkshopSessionStoreUnavailableReason | 'workspace-changed' | 'not-ready';
    };

/**
 * What a reset actually destroyed. Empty for an ordinary new session, which
 * preserves the working set; populated only for a full reset, and captured
 * before the aggregate is mutated so the caller can log specifics.
 */
export interface WorkshopResetSummary {
  excerptLabel?: string;
  attachmentLabels: string[];
  /** What the room seed installed; absent for an `empty` start. */
  seed?: WorkshopRoomSeedReport;
}

export interface WorkshopSessionPersistenceCoordinatorOptions {
  roomId?: string;
  namedOwners?: WorkshopNamedSessionOwners;
  now?: () => Date;
  idFactory?: () => string;
  ensureAssistantReady?: () => PromiseLike<unknown>;
}

class FailedRollingSave extends Error {
  constructor(message: string, readonly rollingError: unknown) { super(message); }
}

export type WorkshopSessionSaveStatus = WorkshopSessionSaveStatusMessage['payload'];

const normalizedIso = (date: Date): string => date.toISOString();

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

/** What a cut kept and removed, for one log line: counts and keys, never content. */
function describeWorkshopCut(
  cut: WorkshopRewindCut,
  cutRoom: WorkshopSessionRewindResult,
  before: readonly WorkshopRetainedArchiveEntry[]
): string {
  const after = new Map(cutRoom.conversations.map((entry) => [entry.key, entry.messages.length]));
  const histories = before
    .map((entry) => `${entry.key} ${entry.messages.length}→${after.get(entry.key) ?? 'dropped'}`)
    .join(', ') || 'none';
  const { summary } = cutRoom;
  return `cut=${cut.kind}:${cut.turnId}, ` +
    `keptThrough=${summary.keptThroughTurnId}, removedTurns=${summary.removedTurnCount}, ` +
    `removedTodos=${summary.removedTodoCount}, messages=${histories}, ` +
    `dropped=${summary.droppedConversationKeys.join(',') || 'none'}` +
    (summary.releasedWidgetConfigIds.length > 0
      ? `, releasedWidgets=${summary.releasedWidgetConfigIds.join(',')}`
      : '') +
    (cutRoom.unverifiedConversationKeys.length > 0
      ? `, unverifiedMarks=${cutRoom.unverifiedConversationKeys.join(',')}`
      : '');
}

/** A room cannot be saved or opened under a workspace it did not accept. */
/** #74 U3: the room an Open would load over could not be kept, so the Open stopped and the room stays. */
export class WorkshopDisplacedRoomNotKeptError extends Error {
  constructor() {
    super('Your current room couldn’t be kept under Unsaved Sessions, so the session didn’t open here. Your room is unchanged. Try again, or save this room first.');
    this.name = 'WorkshopDisplacedRoomNotKeptError';
  }
}

export class WorkshopWorkspaceChangedError extends Error {
  constructor() {
    super('The Workshop workspace changed after this session was loaded. Reload the extension host before saving or opening sessions.');
  }
}

export class WorkshopSessionPersistenceCoordinator {
  private readonly now: () => Date;
  private readonly idFactory: () => string;
  private readonly ensureAssistantReady?: () => PromiseLike<unknown>;
  private readonly roomId: string;
  private readonly namedOwners?: WorkshopNamedSessionOwners;
  private identity: LiveSessionIdentity;
  private activeNamedSessionId?: string;
  /** Machine drafts a sheet or row offered, by session id (ADR 2026-12-04 D2). In memory only; a window's own. */
  private readonly offeredTopics = new Map<string, WorkshopSessionTopics>();
  private acceptedNamedCheckpoint?: WorkshopPersistedSessionV2;
  private readonly sessionSaveStatusListeners = new Set<
    (event: WorkshopSessionSaveStatus) => void
  >();
  private initialized = false;
  private initializePromise?: Promise<WorkshopSessionHydrateResult>;
  private autosaveQueue: Promise<void> = Promise.resolve();
  private sessionOperationQueue: Promise<void> = Promise.resolve();
  private pendingSessionOperations = 0;
  private resumePending = false;
  private highlightRestoreOpening?: {
    roomRevision: number; excerptVersion: number;
    candidates: ReturnType<WorkshopSessionService['readHighlightPromptCandidates']>;
  };
  private localWorkPending = false;
  /** #72 D5, D7: the banner a check of the followed file left (changed under kept work, or removed). */
  private fileBanner?: WorkshopSessionFileBanner;
  private readonly sessionFileSuspectListeners = new Set<() => void>();
  /** #72 D6: holds on a clean room's reload, and whether the last check found one waiting on them. */
  private readonly reloadHolds = new Set<() => boolean>();
  private reloadWaiting = false;
  private dirtyRevision = 0;
  private writtenRevision = 0;
  private branchEdit?: WorkshopBranchEdit;
  private uncertainReceipt?: WorkshopPersistedSessionV2;
  /** The Sessions browser reads the live cut here until its first edit or rolling write. */
  private initialBranchCheckpoint?: WorkshopPersistedSessionV2;
  private degradedConversationKeys: WorkshopConversationLogicalKey[] = [];
  private degradedConversations: WorkshopConversationDegradation[] = [];
  private pendingRecoveryNotices: WorkshopSessionRecoveryNoticeMessage['payload'][] = [];
  private currentCheckpointError?: string;
  private pendingRollingMirror?: WorkshopPersistedSessionV2;
  private closeAlternative?: { checkpoint: WorkshopPersistedSessionV2; sourceId: string; revision: number };
  private lastSessionSaveStatus?: WorkshopSessionSaveStatus;
  private rollingOffer?: {
    offerId: string; evidence: PrimaryRecoveryEvidence; roomRevision: number; instance: number;
    sessionId: string; dirty: number; expiresAt: number;
  };
  // These notices describe files already committed, so hydration/rollback must not erase them.
  private savedRecoveryNotices: WorkshopSessionRecoveryNoticeMessage['payload'][] = [];
  /** A refused named save's own recovery session, one per refusal episode (ADR 2026-11-19 D6c). */
  private readonly recoveryCopy = new WorkshopNamedSessionRecoveryCopy(this.store, () => this.idFactory(), () => normalizedIso(this.now()), (notice) => this.savedRecoveryNotices.push(notice), this.outputChannel,
    (sessionId) => !this.isNamedSessionOwnedElsewhere(sessionId));
  /** Which open room this is, told at each swap of the aggregate; only a Rewind keeps it (PR #296 F3). */
  private readonly roomInstance = new WorkshopOpenRoomInstance((line) => this.outputChannel.appendLine(line));
  private acceptedWorkspaceRoot?: string;
  private initialUnavailableReason?: Extract<
    WorkshopSessionStoreAvailability,
    { available: false }
  >['reason'];

  constructor(
    private readonly session: WorkshopSessionService,
    private readonly assistantToolService: AssistantToolService,
    private readonly conversationSettingsService: WorkshopConversationSettingsService,
    private readonly time: WorkshopSessionTimeService,
    private readonly store: WorkshopSessionStore,
    private readonly roomSeed: WorkshopRoomSeed,
    private readonly outputChannel: LogSink,
    options: WorkshopSessionPersistenceCoordinatorOptions = {}
  ) {
    this.roomId = options.roomId ?? PRIMARY_WORKSHOP_ROOM_ID;
    this.namedOwners = options.namedOwners;
    this.now = options.now ?? (() => new Date());
    this.idFactory = options.idFactory ?? randomUUID;
    this.ensureAssistantReady = options.ensureAssistantReady;
    const createdAt = normalizedIso(this.now());
    this.identity = {
      sessionId: this.idFactory(),
      title: this.defaultTitle(createdAt),
      createdAt
    };
  }

  availability(): WorkshopSessionStoreAvailability {
    return this.store.availability();
  }

  /**
   * A read-only query for session recall, which runs inside a participant
   * turn: it never initializes, flushes, or joins the session-operation gate.
   * It applies the accepted-workspace rule without throwing, so a changed
   * root cannot surface another project's sessions.
   */
  recallScope(): WorkshopSessionRecallScope {
    if (!this.initialized) {
      return { available: false, reason: 'not-ready' };
    }
    if (this.workspaceChangedSinceLoad()) {
      return { available: false, reason: 'workspace-changed' };
    }
    const availability = this.store.availability();
    return availability.available
      ? { available: true, liveSessionId: this.identity.sessionId }
      : { available: false, reason: availability.reason };
  }

  private rollingFileLabel(): string {
    const availability = this.store.availability();
    return availability.available ? path.basename(availability.currentPath) : 'the rolling checkpoint';
  }

  /** The open room's ids and title, and a saved session's change on the operation queue (ADR 2026-11-19 D2, D6). */
  async unsavedRoomStatus(): Promise<WorkshopUnsavedRoomStatus> {
    const session = await this.capture(this.identity);
    if (!this.acceptedWorkspaceRoot) { return hasWorkshopRoomWork(session) ? 'unsaved' : 'empty'; }
    return this.store.classifyRoomContents(session);
  }

  unsavedRoomPreview(): string {
    return workshopUnsavedRoomPreview(this.session.getSnapshot());
  }

  openRoomIdentity = () => ({ sessionId: this.identity.sessionId, title: this.identity.title, namedSessionId: this.activeNamedSessionId });
  openRoomInstance: WorkshopOpenRoomInstancePort['openRoomInstance'] = () => this.roomInstance.current();
  onRoomReplaced: WorkshopOpenRoomInstancePort['onRoomReplaced'] = (listener) => this.roomInstance.subscribe(listener);
  runSavedSessionOperation = <T>(operation: () => Promise<T>): Promise<T> => this.serializeNamedOperation(operation);

  // The pane can mount after hydration or named Open completed. Ordinary snapshots, refreshes,
  // rollback, branch and rewind never create an opening. Only turns present on disk are eligible.
  private recordHighlightRestoreOpening(): void {
    this.highlightRestoreOpening = {
      roomRevision: this.session.readRoomRevision(),
      excerptVersion: this.session.getExcerptVersion(),
      candidates: this.session.readHighlightPromptCandidates()
    };
  }

  takeHighlightRestoreOpening() {
    const opening = this.highlightRestoreOpening;
    this.highlightRestoreOpening = undefined;
    return opening?.roomRevision === this.session.readRoomRevision() ? opening : undefined;
  }

  /** Check inside the shared operation gate immediately before a cross-session write. */
  isNamedSessionOwnedElsewhere(sessionId: string): boolean {
    return this.otherNamedSessionOwner(sessionId) !== undefined;
  }

  otherNamedSessionOwner(sessionId: string): string | undefined {
    const owner = this.acceptedWorkspaceRoot && this.namedOwners?.owner(this.acceptedWorkspaceRoot, sessionId);
    return owner && owner !== this.roomId ? owner : undefined;
  }

  private requireWritableSession(sessionId: string): void {
    const owner = this.otherNamedSessionOwner(sessionId);
    if (owner) { throw new WorkshopSessionOwnedError(owner); }
  }

  /** The registry calls this only after stopping producers and draining this slot. */
  releaseNamedOwnership(): void {
    this.namedOwners?.update(this.roomId, undefined, undefined);
  }

  private withNamedOwnership<T>(operation: () => Promise<T>): Promise<T> {
    const owners = this.namedOwners;
    if (!owners) { return operation(); }
    return owners.run(async () => {
      this.assertAcceptedWorkspace();
      try {
        return await operation();
      } finally {
        // Rollback has restored the prior identity if a replacement failed.
        owners.update(this.roomId, this.acceptedWorkspaceRoot, this.activeNamedSessionId);
      }
    });
  }

  private serializeNamedOperation<T>(operation: () => Promise<T>): Promise<T> {
    return this.serializeSessionOperation(() => this.withNamedOwnership(operation));
  }
  /** Explicit recovery of a session left mid-save, on the session-operation queue (D6e). */
  recoverNamed = (sessionId: string) => this.serializeNamedOperation(() => {
    this.requireWritableSession(sessionId);
    return this.store.recoverNamed(sessionId);
  });

  hasPendingWrite(): boolean {
    return this.dirtyRevision > this.writtenRevision || this.pendingRollingMirror !== undefined;
  }

  getDegradedConversationKeys(): WorkshopConversationLogicalKey[] {
    return [...this.degradedConversationKeys];
  }

  getDegradedConversations(): WorkshopConversationDegradation[] {
    return this.degradedConversations.map((entry) => ({ ...entry }));
  }

  consumeRecoveryNotices(): WorkshopSessionRecoveryNoticeMessage['payload'][] {
    const notices = [...this.pendingRecoveryNotices, ...this.savedRecoveryNotices]
      .map((notice) => ({ ...notice }));
    this.pendingRecoveryNotices = [];
    this.savedRecoveryNotices = [];
    return notices;
  }

  isCurrentCheckpointProtected(): boolean {
    return this.currentCheckpointError !== undefined;
  }

  getCurrentCheckpointError(): string | undefined {
    return this.currentCheckpointError;
  }

  isSessionOperationPending(): boolean {
    return this.pendingSessionOperations > 0;
  }

  addSessionSaveStatusListener(
    listener: (event: WorkshopSessionSaveStatus) => void
  ): () => void {
    this.sessionSaveStatusListeners.add(listener);
    return () => this.sessionSaveStatusListeners.delete(listener);
  }

  async waitForSessionOperations(): Promise<void> {
    await this.initialize();
    await this.sessionOperationQueue;
    if (this.lastSessionSaveStatus) {
      this.emitSessionSaveStatus(this.lastSessionSaveStatus);
    }
  }

  /**
   * Hydrate persisted state once per extension-host lifetime. A second webview
   * asks for the same live aggregate and cannot create a false resume marker.
   */
  initialize(): Promise<WorkshopSessionHydrateResult> {
    if (this.initializePromise) {
      return this.initializePromise;
    }
    const availability = this.acceptWorkspace();
    this.initializePromise = this.withNamedOwnership(() => this.initializeOnce(availability));
    return this.initializePromise;
  }

  private acceptWorkspace(): WorkshopSessionStoreAvailability {
    const availability = this.store.availability();
    if (availability.available) {
      this.acceptedWorkspaceRoot = availability.rootPath;
    } else {
      this.initialUnavailableReason = availability.reason;
    }
    return availability;
  }

  private async initializeOnce(availability: WorkshopSessionStoreAvailability): Promise<WorkshopSessionHydrateResult> {
    let result: WorkshopSessionHydrateResult = {
      restored: false,
      degradedConversationKeys: [],
      degradedConversations: []
    };
    if (availability.available) {
      try {
        const current = await this.readCurrentCheckpoint();
        if (current) {
          // current.json locates the session; its named checkpoint owns the truth.
          // An inconclusive lookup permits rolling recovery, never a named write.
          let named: WorkshopPersistedSessionCheckpointDecodeResult | undefined;
          try {
            named = await this.readNamedCheckpoint(current.session.sessionId);
          } catch (error) {
            this.outputChannel.appendLine(
              `[WorkshopSessionPersistence] Named association unconfirmed; restoring current.json only: ${this.errorMessage(error)}`
            );
          }
          // A closed tab may still point to a session since opened by another tab.
          // Keep this slot's exact local work and give it an independent identity.
          if (this.isNamedSessionOwnedElsewhere(current.session.sessionId)) {
            const recovered = {
              ...withoutRollingProvenance(current.session),
              sessionId: this.idFactory(),
              title: `${current.session.title} (recovered room)`
            };
            result = await this.hydrate(recovered, true, current);
            await this.store.writeCurrent(recovered);
            this.recordHighlightRestoreOpening();
            this.initialized = true;
            return result;
          }
          if (named && current.session.branchEdit?.kind && current.session.branchEdit.kind !== 'consumed') {
            throw new Error('This unsaved branch has a conflicting saved session.');
          }
          const authoritative = named ?? current;
          const cleanRolling = isCleanRollingCheckpoint(current.session);
          if (named && cleanRolling) {
            this.outputChannel.appendLine(
              `[WorkshopSessionPersistence] Clean rolling cache; adopting named without local recovery (id=${named.session.sessionId})`
            );
          }
          if (named && !cleanRolling) {
            await this.preserveDisplacedLocalSession(current.session, named.session);
          }
          if (named) {
            this.activeNamedSessionId = named.session.sessionId;
            this.acceptedNamedCheckpoint = named.session;
            this.outputChannel.appendLine(
              `[WorkshopSessionPersistence] Restoring authoritative named checkpoint ` +
              `(id=${named.session.sessionId}, turns=${named.session.workshop.turns.length})`
            );
          }
          result = await this.hydrate(authoritative.session, true, authoritative);
          if (named) {
            this.localWorkPending = false;
            await this.scheduleRollingMirror(named.session);
          } else {
            this.localWorkPending = !cleanRolling;
          }
          this.recordHighlightRestoreOpening();
        } else {
          const plan = await this.roomSeed.prepare('first');
          this.roomSeed.install(plan, this.session);
          this.recordStartMarker();
          this.markDirty('initial session');
        }
      } catch (error) {
        this.activeNamedSessionId = undefined;
        this.acceptedNamedCheckpoint = undefined;
        const details = this.errorMessage(error);
        this.currentCheckpointError = details;
        this.outputChannel.appendLine(
          `[WorkshopSessionPersistence] Current session restore failed; rolling autosave paused: ${details}`
        );
        this.recordStartMarker();
      }
    } else {
      this.recordStartMarker();
      this.outputChannel.appendLine(
        `[WorkshopSessionPersistence] Persistence unavailable (${availability.reason}); Workshop remains live in memory`
      );
    }
    this.initialized = true;
    return result;
  }

  /** Called only once an actual message/tool interaction is about to begin. */
  beginInteraction(): ReturnType<WorkshopSessionService['recordSessionMarker']> | undefined {
    if (!this.resumePending) {
      return undefined;
    }
    this.resumePending = false;
    return this.session.recordSessionMarker('resume', this.time.describeVisibleMarker('resume'));
  }

  private async mirrorNamedCheckpoint(
    checkpoint: WorkshopPersistedSessionV2,
    explicitOpenRevision?: string
  ): Promise<void> {
    // Hydration/provider setup may already have awaited. Recheck the named source before replacing the
    // rolling cache, and preserve its original payload rather than a hydrated projection.
    const latest = await this.readNamedCheckpoint(checkpoint.sessionId);
    if (!latest || !hasSameWorkshopCheckpoint(latest.session, checkpoint)) {
      throw new WorkshopNamedSessionChangedError();
    }
    await this.store.writeCurrent(cleanRollingCheckpoint(checkpoint), { explicitOpenRevision });
  }

  /** A named commit/load succeeded; failure of its cache copy is independently retryable. */
  private async scheduleRollingMirror(checkpoint: WorkshopPersistedSessionV2): Promise<void> {
    this.pendingRollingMirror = checkpoint;
    await this.retryRollingMirror();
  }

  private async retryRollingMirror(): Promise<void> {
    const checkpoint = this.pendingRollingMirror;
    if (!checkpoint) {
      return;
    }
    try {
      this.assertAcceptedWorkspace();
      // A rescue Save-as-new must never overwrite an unreadable original current.json.
      if (this.currentCheckpointError) {
        throw new Error(this.currentCheckpointError);
      }
      await this.mirrorNamedCheckpoint(checkpoint);
      if (this.pendingRollingMirror === checkpoint) {
        this.pendingRollingMirror = undefined;
        if (this.lastSessionSaveStatus?.status === 'error' && this.dirtyRevision <= this.writtenRevision) {
          this.emitSessionSaveStatus({ sessionId: checkpoint.sessionId, status: 'saved' });
        }
      }
    } catch (error) {
      // Either the target rolling slot was disputed or the named source no longer
      // holds this revision. On close, verify the named checkpoint and fork it if displaced.
      if (error instanceof WorkshopRollingCheckpointConflictError || error instanceof WorkshopNamedSessionChangedError) {
        this.rememberCloseAlternative(checkpoint, this.writtenRevision);
      }
      const detail = `Saving is incomplete because ${this.rollingFileLabel()} could not be updated. ${this.errorMessage(error)}`;
      this.outputChannel.appendLine(error instanceof WorkshopRollingCheckpointRecoveryRequiredError
        ? `[WorkshopSessionPersistence] Rolling mirror pending (id=${checkpoint.sessionId}, kind=recovery-required)`
        : `[WorkshopSessionPersistence] Rolling mirror pending: ${detail}`);
      await this.reportSaveError(checkpoint.sessionId, error, this.writtenRevision, detail);
    }
  }

  /** Bind a header gesture to the room and model choices that were displayed. */
  setModelPin(
    request: WorkshopSetModelPinMessage['payload'],
    readEffectiveModel: () => WorkshopEffectiveModel,
    runActive: () => boolean,
    prepareEffectiveModel?: (pickedModelId?: string) => Promise<void>,
    readPick?: WorkshopModelPickReader
  ): Promise<'updated' | 'unchanged' | 'room-changed' | 'run-active' | 'model-changed' | 'unpin-confirmation-required'> {
    if (runActive()) return Promise.resolve('run-active');
    return this.serializeSessionOperation(async () => {
      if (request?.roomRevision !== this.session.readRoomRevision()) return 'room-changed';
      if (runActive()) return 'run-active';
      const pick = request.pick;
      if (pick !== undefined && (!request.pinned || !this.session.getPinnedModel() ||
        typeof pick?.modelId !== 'string' || !pick.modelId.trim() || pick.modelId !== pick.modelId.trim())) {
        return 'model-changed';
      }
      await prepareEffectiveModel?.(pick?.modelId);
      if (request.roomRevision !== this.session.readRoomRevision()) return 'room-changed';
      if (runActive()) return 'run-active';
      // Read the authoritative tuple after metadata work and commit in the
      // same synchronous step. Another tab does not share this room's queue.
      const choice = readEffectiveModel();
      // A picker row edits one field of this pin. An earlier queued edit may
      // already have changed its speed or reasoning since the picker rendered.
      const editsCurrentPin = choice.pinned && pick?.preferences !== undefined && pick.modelId === choice.modelId;
      const pinPreferencesChanged = request.reasoningEffort !== choice.reasoningEffort ||
        (request.serviceTier ?? 'standard') !== (choice.serviceTier ?? 'standard');
      if (typeof request.pinned !== 'boolean' || request.settingModelId !== choice.settingModelId ||
        request.modelId !== choice.modelId || (!editsCurrentPin && pinPreferencesChanged) ||
        request.settingReasoningEffort !== choice.settingReasoningEffort ||
        (request.settingServiceTier ?? 'standard') !== (choice.settingServiceTier ?? 'standard')) {
        return 'model-changed';
      }
      if (request.pinned && (!choice.modelId.trim() || choice.modelId.trim() !== choice.modelId)) return 'model-changed';
      if (pick) {
        const current = this.session.getPinnedModel();
        const next = current && readPick?.(pick, current);
        if (!next) {
          return 'model-changed';
        }
        if (current.modelId === next.modelId && current.serviceTier === next.serviceTier &&
          current.reasoningEffort === next.reasoningEffort) {
          return 'unchanged';
        }
        this.session.setPinnedModel(next);
        this.markDirty('model-pin');
        return 'updated';
      }
      if (request.pinned === choice.pinned) return 'unchanged';
      const choiceChanges = choice.modelId !== choice.settingModelId ||
        (choice.serviceTier ?? 'standard') !== (choice.settingServiceTier ?? 'standard') ||
        choice.reasoningEffort !== choice.settingReasoningEffort;
      if (!request.pinned && choiceChanges && request.unpinMode !== 'confirmed'
        && (request.unpinMode !== 'unavailable' || choice.available !== false)) {
        return 'unpin-confirmation-required';
      }
      this.session.setPinnedModel(request.pinned ? {
        modelId: choice.modelId,
        serviceTier: choice.serviceTier ?? 'standard',
        ...(choice.reasoningEffort && { reasoningEffort: choice.reasoningEffort })
      } : undefined);
      this.markDirty('model-pin');
      return 'updated';
    });
  }

  /** Mark one fully committed mutation for ordered rolling autosave. */
  markDirty(reason: string): void {
    this.initialBranchCheckpoint = undefined;
    this.closeAlternative = undefined;
    this.localWorkPending = true;
    // New author work supersedes any older cache-only retry.
    this.pendingRollingMirror = undefined;
    this.time.touch();
    try {
      this.assertAcceptedWorkspace();
    } catch (error) {
      this.protectCurrentCheckpoint(error, reason);
      return;
    }
    if (this.initialUnavailableReason) {
      this.emitSessionSaveStatus({ sessionId: this.identity.sessionId, status: 'unsaved' });
      return;
    }
    if (this.currentCheckpointError) {
      this.outputChannel.appendLine(
        `[WorkshopSessionPersistence] Autosave skipped while current.json is protected ` +
        `(reason=${reason}): ${this.currentCheckpointError}`
      );
      this.emitSessionSaveStatus({
        sessionId: this.identity.sessionId,
        status: 'error',
        error: this.currentCheckpointError
      });
      return;
    }
    this.dirtyRevision += 1;
    const revision = this.dirtyRevision;
    const sessionId = this.identity.sessionId;
    const namedSessionId = this.activeNamedSessionId;
    this.emitSessionSaveStatus({ sessionId, status: 'saving' });
    const initializationBarrier = this.initializePromise ?? this.initialize();
    const operationBarrier = this.sessionOperationQueue;
    this.autosaveQueue = Promise.all([
      this.autosaveQueue,
      initializationBarrier,
      operationBarrier
    ]).then(async () => {
      if (revision <= this.writtenRevision) {
        return;
      }
      if (!this.store.availability().available) {
        return;
      }
      try {
        this.assertAcceptedWorkspace();
        const snapshot = await this.capture(this.identity);
        if (namedSessionId) {
          const checkpoint = { ...snapshot, savedAt: normalizedIso(this.now()) };
          await this.withNamedOwnership(() => this.writeNamedWithRollingRecovery(namedSessionId, checkpoint, revision));
        } else {
          try {
            await this.store.writeCurrent(snapshot);
          } catch (error) {
            if (error instanceof WorkshopRollingCheckpointConflictError && !this.pendingBranchEdit()) {
              const kept = await this.withNamedOwnership(() => this.recoveryCopy.keep(snapshot, snapshot.title, 'rolling'));
              this.rememberCloseAlternative(kept, revision);
              throw new FailedRollingSave(`${error.message} Your changes are in Sessions under "${snapshot.title} (local recovery)".`, error);
            }
            throw error;
          }
        }
        this.writtenRevision = Math.max(this.writtenRevision, revision);
        if (revision >= this.dirtyRevision && !this.pendingRollingMirror) {
          this.emitSessionSaveStatus({ sessionId, status: 'saved' });
        }
        this.outputChannel.appendLine(
          `[WorkshopSessionPersistence] ${this.pendingRollingMirror
            ? 'Named session committed; current.json mirror pending'
            : `current.json${namedSessionId ? ' + named session' : ''} committed`
          } (id=${sessionId}, revision=${revision}, reason=${reason})`
        );
      } catch (error) {
        if (error instanceof WorkshopSessionActiveRunPersistenceError) {
          this.outputChannel.appendLine(
            `[WorkshopSessionPersistence] Autosave deferred at active-run boundary ` +
            `(id=${sessionId}, revision=${revision}, reason=${reason})`
          );
          return;
        }
        this.outputChannel.appendLine(error instanceof FailedRollingSave
          ? `[WorkshopSessionPersistence] Autosave refused (id=${sessionId}, revision=${revision}, kind=rolling-conflict)`
          : `[WorkshopSessionPersistence] Autosave failed ` +
            `(id=${sessionId}, revision=${revision}, reason=${reason}): ${this.errorMessage(error)}`
        );
        // While the changed-file banner shows, the room's work is in its kept session: the banner says so (D5).
        if (revision >= this.dirtyRevision) {
          if (this.fileBanner?.state === 'changed') {
            this.emitSessionSaveStatus({ sessionId, status: 'unsaved' });
          } else {
            await this.reportSaveError(sessionId, error, revision);
          }
        }
        this.sessionFileSuspectListeners.forEach((listener) => listener());
      }
    });
    void this.autosaveQueue;
  }

  /** Retry a dirty autosave after a run guard has cleared and await ordering. */
  async flush(): Promise<void> {
    // First let an already-scheduled write settle. Only enqueue a retry when
    // the revision is still dirty (for example, an active-run guard deferred
    // capture). This avoids manufacturing a second write/status transition
    // for every ordinary lifecycle flush.
    await this.autosaveQueue;
    if (this.dirtyRevision > this.writtenRevision) {
      this.markDirty('flush');
      await this.autosaveQueue;
    } else if (this.pendingRollingMirror) {
      await this.serializeSessionOperation(() => this.retryRollingMirror());
    }
  }

  /** Closing drops the live room: surface a failed final write so the registry can keep it for retry. */
  async flushForClose(): Promise<void | WorkshopRoomCloseDestination> {
    await this.initialize();
    await this.sessionOperationQueue;
    await this.autosaveQueue;
    if (this.initialUnavailableReason && !this.workspaceChangedSinceLoad()) { return; }
    const preserved = this.pendingBranchEdit() ? undefined : await this.verifiedCloseAlternative();
    if (preserved) { return preserved; }
    await this.flush();
    if (this.pendingBranchEdit()) { await this.verifyPendingBranchForClose(); }
    if (this.hasPendingWrite() || (this.currentCheckpointError && this.localWorkPending)) {
      const retried = this.pendingBranchEdit() ? undefined : await this.verifiedCloseAlternative();
      if (retried) { return retried; }
      throw new Error(this.lastSessionSaveStatus?.error ?? this.currentCheckpointError ??
        'The Workshop room still has unsaved changes.');
    }
  }

  /** Even a clean reopened branch can lose its only backing file. D3a must retain the live cut then. */
  private async verifyPendingBranchForClose(): Promise<void> {
    this.assertAcceptedWorkspace();
    const pending = this.pendingBranchEdit();
    const accepted = this.store.hasAcceptedRollingFile();
    const session = accepted ? await this.store.readCurrent() : undefined;
    if (pending && session?.sessionId === pending.sessionId && session.branchEdit?.editId === pending.editId) {
      if (session.branchEdit.kind === pending.kind && (await this.store.readRollingForSync()).state === 'unchanged') {
        this.assertAcceptedWorkspace();
        return;
      }
      if (this.uncertainReceipt?.branchEdit?.editId === pending.editId && await this.verifyBranchReceipt(this.uncertainReceipt)) {
        this.branchEdit = this.uncertainReceipt.branchEdit;
        this.uncertainReceipt = undefined;
        return;
      }
    }
    throw new WorkshopRollingCheckpointConflictError();
  }

  private rememberCloseAlternative(checkpoint: WorkshopPersistedSessionV2, revision: number): void {
    this.closeAlternative = { checkpoint, revision, sourceId: this.identity.sessionId };
  }

  private async verifiedCloseAlternative(): Promise<WorkshopRoomCloseDestination | undefined> {
    const alt = this.closeAlternative;
    if (!alt || !this.hasPendingWrite() || alt.revision !== this.dirtyRevision || alt.sourceId !== this.identity.sessionId) {
      return undefined;
    }
    this.assertAcceptedWorkspace();
    let checkpoint = alt.checkpoint;
    let disk = await this.readNamedCheckpoint(checkpoint.sessionId);
    if (!disk || !hasSameWorkshopCheckpoint(disk.session, checkpoint)) {
      // The last verified destination can itself be edited or removed before the panel closes.
      checkpoint = await this.withNamedOwnership(() => this.recoveryCopy.keep(alt.checkpoint, this.identity.title));
      this.rememberCloseAlternative(checkpoint, alt.revision);
      disk = await this.readNamedCheckpoint(checkpoint.sessionId);
    }
    return disk && hasSameWorkshopCheckpoint(disk.session, checkpoint)
      ? { kind: 'preserved-session', sessionId: checkpoint.sessionId, title: checkpoint.title }
      : undefined;
  }

  /**
   * The durable `applying` checkpoint for one file-edit card (ADR 2026-11-05 D8): behind autosaves and room
   * operations it writes every recoverable checkpoint (the named file first, then `current.json`) and reads each
   * back. `{ ok: true }` only when each holds the card in `applying`; otherwise the caller writes nothing.
   */
  checkpointFileEdit(generation: number, turnId: string, index: number): Promise<WorkshopFileEditCheckpointResult> {
    return this.checkpointHolding(generation, (turns) => workshopCheckpointHoldsApplying(turns, turnId, index), `File edit checkpoint turn=${turnId} index=${index}`);
  }

  /** The same durable checkpoint for a reply's `saving` to-do receipt, before any saved session is written (ADR 2026-11-19 D5). */
  checkpointTodoReceipt(generation: number, turnId: string): Promise<WorkshopFileEditCheckpointResult> {
    return this.checkpointHolding(generation, (turns) => turns?.find((turn) => turn.id === turnId)?.todoStatusChanges?.some((row) => row.state === 'saving') === true, `To-do receipt checkpoint turn=${turnId}`);
  }

  private checkpointHolding(generation: number, holds: (turns: readonly WorkshopTurn[] | undefined) => boolean, label: string): Promise<WorkshopFileEditCheckpointResult> {
    const live = () => generation === this.session.readRoomRevision();
    const work = Promise.all([this.autosaveQueue, this.initializePromise ?? this.initialize(), this.sessionOperationQueue])
      .then(async (): Promise<WorkshopFileEditCheckpointResult> => {
        if (!live()) {
          return { ok: false, reason: 'room-changed' };
        }
        if (!this.store.availability().available || this.currentCheckpointError || this.workspaceChangedSinceLoad()) {
          return { ok: false, reason: 'store-unavailable' };
        }
        if (!holds(this.session.readRoomLedger())) {
          return { ok: false, reason: 'not-applying' };
        }
        const revision = this.dirtyRevision;
        const namedSessionId = this.activeNamedSessionId;
        let snapshot: WorkshopPersistedSessionV2;
        try {
          snapshot = await this.capture(this.identity);
        } catch (error) {
          return { ok: false, reason: error instanceof WorkshopSessionActiveRunPersistenceError ? 'run-active' : 'checkpoint-failed' };
        }
        if (!live() || !holds(snapshot.workshop.turns)) {
          return { ok: false, reason: live() ? 'not-applying' : 'room-changed' };
        }
        try {
          if (namedSessionId) {
            const checkpoint = { ...snapshot, savedAt: normalizedIso(this.now()) };
            await this.store.updateNamed(namedSessionId, checkpoint, this.requireAcceptedNamedCheckpoint(namedSessionId));
            this.acceptedNamedCheckpoint = checkpoint;
            if (!holds((await this.readNamedCheckpoint(namedSessionId))?.session.workshop.turns)) {
              return { ok: false, reason: 'checkpoint-failed' };
            }
            try {
              await this.mirrorNamedCheckpoint(checkpoint);
            } catch {
              this.pendingRollingMirror = checkpoint;
              return { ok: false, reason: 'mirror-failed' };
            }
          } else {
            await this.store.writeCurrent(snapshot);
          }
          if (!holds((await this.readCurrentCheckpoint())?.session.workshop.turns)) {
            return { ok: false, reason: namedSessionId ? 'mirror-failed' : 'checkpoint-failed' };
          }
        } catch {
          return { ok: false, reason: 'checkpoint-failed' };
        }
        this.writtenRevision = Math.max(this.writtenRevision, revision);
        return live() ? { ok: true } : { ok: false, reason: 'room-changed' };
      })
      .catch((): WorkshopFileEditCheckpointResult => ({ ok: false, reason: 'checkpoint-failed' }));
    this.autosaveQueue = work.then(() => undefined);
    return work.then((result) => {
      this.outputChannel.appendLine(`[WorkshopSessionPersistence] ${label} ${result.ok ? 'held' : `refused reason=${result.reason}`}`);
      return result;
    });
  }

  /**
   * Save the room as a named session. `topics` is the Save sheet's Topics
   * discussed, when it sends one (ADR 2026-12-04 D2): text equal to what the
   * room holds keeps its provenance, other text is the writer's, empty clears.
   */
  async saveNamed(
    title: string,
    targetSessionId?: string,
    topics?: string
  ): Promise<WorkshopStoredSessionSummary> {
    return this.serializeNamedOperation(async () => {
      if (this.pendingBranchEdit()) { throw new Error('Wait for the branch draft to open before saving.'); }
      const normalizedTitle = requireWorkshopSessionTitle(title);
      const now = normalizedIso(this.now());
      const description = this.descriptionAfterTopics(topics, now);
      if (targetSessionId !== undefined) {
        return this.updateActiveNamedSession(targetSessionId, normalizedTitle, now, { description });
      }
      const checkpointIdentity: LiveSessionIdentity = {
        sessionId: this.idFactory(),
        title: normalizedTitle,
        createdAt: this.identity.createdAt,
        ...(description ? { description } : {})
      };
      const revision = this.dirtyRevision;
      const checkpoint = {
        ...(await this.capture(checkpointIdentity)),
        savedAt: now,
        updatedAt: now
      };
      this.requireWritableSession(checkpointIdentity.sessionId);
      const summary = await this.store.saveNamed(checkpoint);
      // A failed named write never changes the live identity. After success,
      // the live room follows the checkpoint so later Save updates by id.
      this.branchEdit = undefined;
      this.identity = checkpointIdentity;
      this.activeNamedSessionId = checkpointIdentity.sessionId;
      this.acceptedNamedCheckpoint = checkpoint;
      this.localWorkPending = this.dirtyRevision > revision;
      this.writtenRevision = Math.max(this.writtenRevision, revision);
      await this.scheduleRollingMirror(checkpoint);
      return summary;
    });
  }

  async list(query?: string, signal?: AbortSignal): Promise<WorkshopSessionListData> {
    await this.initialize();
    // Opening a webview or the Sessions menu reads the list. The new cut already has a summary.
    if (!this.unwrittenBranch()) { await this.flush(); }
    this.assertAcceptedWorkspace();
    const availability = this.store.availability();
    if (!availability.available) {
      return {
        availability,
        sessions: [],
        truncated: false,
        searchTruncated: false
      };
    }
    const listed = await this.store.list(query, signal, this.unwrittenBranch());
    return {
      availability,
      current: listed.current
        ? this.toMessageSummary(listed.current, 'current')
        : undefined,
      sessions: listed.sessions.map((summary) => this.toMessageSummary(summary, 'named')),
      truncated: listed.truncated,
      searchTruncated: listed.searchTruncated
    };
  }

  /** Hold room ownership across file reads so their results cannot reach another session. */
  runContextRefresh(refresh: () => Promise<void>): Promise<void> {
    return this.serializeSessionOperation(refresh);
  }

  /** Recheck disk on webview load, even when the host initialized before Git sync. */
  async refreshNamedSession(
    afterLoad?: (changed: boolean, liveBranch?: boolean) => Promise<void>
  ): Promise<boolean> {
    return this.serializeNamedOperation(async () => {
      const changed = await this.refreshAssociatedNamedSession();
      await afterLoad?.(changed, !!this.unwrittenBranch());
      return changed;
    });
  }

  /**
   * A webview load checks the followed file as the watch does (ADR 2026-12-09 D6), named and rolling alike:
   * a clean room reloads; a dirty one keeps its work and raises the banner; a known file gone raises its banner.
   */
  private async refreshAssociatedNamedSession(): Promise<boolean> {
    const outcome = await this.syncFollowedSessionFileNow(() => undefined);
    if (outcome === 'unchanged' && this.activeNamedSessionId) {
      await this.retryRollingMirror();
    }
    return outcome === 'reloaded';
  }

  /**
   * D6: a hold on a clean room's reload, while it returns true (a persona's paid search, running or holding a result
   * not yet sent: a reload would drop it). A held check reads `held`, replaces nothing, and the room says it waits.
   */
  addReloadHold(hold: () => boolean): () => void {
    this.reloadHolds.add(hold);
    return () => this.reloadHolds.delete(hold);
  }

  /** D6: the last check found the file changed under a clean room whose reload is held. Cleared by any other outcome or replacement. */
  sessionFileWaiting(): boolean {
    return this.reloadWaiting;
  }

  /** A save failed (D5): the handler checks the followed file, since another writer may have changed it. */
  addSessionFileSuspectListener(listener: () => void): () => void {
    this.sessionFileSuspectListeners.add(listener);
    return () => this.sessionFileSuspectListeners.delete(listener);
  }

  /** #72 (ADR 2026-12-09 D2): the file this room follows on disk, by name: its named session's, else its rolling slot. */
  followedSessionFileName(): string | undefined {
    if (!this.initialized || !this.acceptedWorkspaceRoot || this.workspaceChangedSinceLoad()) { return undefined; }
    return this.activeNamedSessionId ? this.store.namedFileNameOf(this.activeNamedSessionId) : this.store.rollingFileName();
  }

  /** This room's durable slot id: a removed file's Close closes the tab that holds it (D7). */
  roomSlotId(): string {
    return this.roomId;
  }

  /** D5, D7: the banner the last check left, if any: the file changed under kept work, or a known file is gone. */
  sessionFileBanner(): WorkshopSessionFileBanner | undefined {
    return this.fileBanner && { ...this.fileBanner };
  }

  /**
   * #72 D3–D7: read the followed file once this room's own writes have drained, on the session-operation
   * queue, so the room's own write never reads as a change. A clean room loads what is on disk; a dirty one
   * keeps its work in its recovery session first and raises the banner; a known file gone raises its banner.
   * The queue already waits for the writes queued before it; a write queued after waits for this check, so
   * nothing here waits on the live write queue (PR #438 Astra P2-1: each would wait on the other).
   */
  syncFollowedSessionFile(beforeReload: () => void = () => undefined): Promise<WorkshopSessionFileSyncOutcome> {
    return this.serializeNamedOperation(() => this.syncFollowedSessionFileNow(beforeReload));
  }

  /**
   * The banner's choice (D5, D7), on the same queue. Each first reads the file again: a file that no longer
   * differs, or now reads otherwise, answers `stale` and leaves the banner as the read finds it.
   */
  resolveSessionFileBanner(choice: WorkshopSessionFileSyncChoice, beforeReload: () => void = () => undefined): Promise<WorkshopSessionFileSyncChoiceOutcome> {
    return this.serializeNamedOperation(async () => {
      const banner = this.fileBanner;
      if (!banner || (banner.state === 'changed') !== (choice === 'reload' || choice === 'keep-mine')) { return 'stale'; }
      // The disk the banner described, read again before anything moves (PR #444 Astra P2-2): a file that changed,
      // went or came back since is stale, and the handler checks again and shows what is there now.
      if (await this.followedFileEvidence() !== banner.evidence) { return 'stale'; }
      try {
        switch (choice) {
          case 'reload': return await this.reloadOverKeptWork(beforeReload);
          case 'keep-mine': return await this.keepMineAsCopy();
          case 'save-again': return await this.saveRemovedAgain();
          case 'close': return await this.prepareRemovedClose();
        }
      } catch (error) {
        this.outputChannel.appendLine(`[WorkshopSessionPersistence] Session file choice failed (id=${this.identity.sessionId}, choice=${choice}, ${error instanceof Error ? error.name : 'error'})`);
        return workshopSessionFileReadRefusal(error) === 'busy' ? 'busy' : error instanceof WorkshopNamedSessionChangedError || error instanceof WorkshopRollingCheckpointConflictError ? 'stale' : 'failed';
      }
    });
  }

  private async syncFollowedSessionFileNow(beforeReload: () => void, force = false): Promise<WorkshopSessionFileSyncOutcome> {
    if (!this.initialized || !this.store.availability().available || this.workspaceChangedSinceLoad()) { return 'unavailable'; }
    let outcome: WorkshopSessionFileSyncOutcome;
    try {
      outcome = this.activeNamedSessionId
        ? await this.syncNamedSessionFile(this.activeNamedSessionId, beforeReload, force)
        : await this.syncRollingSlotFile(beforeReload, force);
    } catch (error) {
      this.outputChannel.appendLine(`[WorkshopSessionPersistence] Session file reload rolled back (id=${this.identity.sessionId}, ${error instanceof Error ? error.name : 'error'})`);
      return 'failed';
    }
    if (outcome === 'unchanged' || outcome === 'reloaded') { this.fileBanner = undefined; }
    // What the check found decides whether the room waits; a check that couldn't read leaves it as it was.
    if (!['busy', 'unreadable', 'unavailable', 'failed'].includes(outcome)) { this.reloadWaiting = outcome === 'held'; }
    if (outcome === 'removed') { this.fileBanner = { state: 'removed', evidence: await this.followedFileEvidence() }; }
    if (outcome === 'dirty') {
      try {
        await this.keepForFileSync(await this.followedFileEvidence());
      } catch (error) {
        this.outputChannel.appendLine(`[WorkshopSessionPersistence] Changed session file: the room's work could not be kept first (id=${this.identity.sessionId}, ${error instanceof Error ? error.name : 'error'})`);
        return 'failed';
      }
    }
    return outcome;
  }

  /**
   * D5: the room's checkpoint goes to its episode's recovery session (D6c) before the banner shows, updated by every
   * later keep. The banner records the disk it describes: the evidence read as it is raised, else the one shown.
   */
  private async keepForFileSync(evidence?: string): Promise<WorkshopPersistedSessionV2> {
    const snapshot = await this.capture(this.identity);
    const kept = await this.recoveryCopy.keep(snapshot, snapshot.title, this.activeNamedSessionId ? 'named' : 'rolling');
    this.fileBanner = { state: 'changed', recoveryTitle: kept.title, evidence: evidence ?? this.fileBanner?.evidence ?? 'unknown' };
    return kept;
  }

  /** The followed file's revision now: what a banner records and a choice reads again. `unknown` never matches. */
  private async followedFileEvidence(): Promise<string> {
    try {
      return this.activeNamedSessionId
        ? await this.store.namedRevisionNow(this.activeNamedSessionId)
        : await this.store.rollingRevisionNow();
    } catch {
      return 'unknown';
    }
  }

  private reloadHeld(): boolean {
    return [...this.reloadHolds].some((hold) => hold());
  }

  /** D4: everything the room holds is in the file it follows (not `localWorkPending`, set on any unnamed room). */
  private followsItsFile(): boolean {
    return this.writtenRevision >= this.dirtyRevision && !this.unwrittenBranch() && !this.currentCheckpointError;
  }

  private async syncNamedSessionFile(sessionId: string, beforeReload: () => void, force: boolean): Promise<WorkshopSessionFileSyncOutcome> {
    // D3's fast path: the bytes this view wrote or accepted, compared without a decode.
    if (await this.store.namedBytesUnchanged(sessionId)) { return 'unchanged'; }
    let read: Awaited<ReturnType<WorkshopSessionStore['readNamedWithRevision']>>;
    try {
      read = await this.store.readNamedWithRevision(sessionId);
    } catch (error) {
      return workshopSessionFileReadRefusal(error);
    }
    if (!read) { return this.acceptedNamedCheckpoint?.sessionId === sessionId ? 'removed' : 'unchanged'; }
    if (this.acceptedNamedCheckpoint && hasSameWorkshopCheckpoint(read.checkpoint.session, this.acceptedNamedCheckpoint)) {
      this.store.acceptNamedRevision(sessionId, read.revision);
      return 'unchanged';
    }
    if (!force && !this.followsItsFile()) { return 'dirty'; }
    if (!force && this.reloadHeld()) { return 'held'; }
    beforeReload();
    await this.promoteNamedSession(read.checkpoint);
    this.store.acceptNamedRevision(sessionId, read.revision);
    return 'reloaded';
  }

  /** The slot reloads by activation's rule: it locates the session, and its named checkpoint, when there is one, owns the truth. */
  private async syncRollingSlotFile(beforeReload: () => void, force: boolean): Promise<WorkshopSessionFileSyncOutcome> {
    const read = await this.store.readRollingForSync();
    if (this.pendingBranchEdit() && (read.state === 'changed' || read.state === 'removed')) { return 'held'; }
    if (read.state !== 'changed') { return read.state; }
    if (!force && !this.followsItsFile()) { return 'dirty'; }
    if (!force && this.reloadHeld()) { return 'held'; }
    const incoming = read.checkpoint;
    // An inconclusive named lookup restores the slot only, as activation does.
    const named = await this.readNamedCheckpoint(incoming.session.sessionId).catch(() => undefined);
    if (named) {
      if (this.isNamedSessionOwnedElsewhere(named.session.sessionId)) { return 'owned-elsewhere'; }
      // Activation's rule: a slot holding work its named file lacks is kept as a recovery session before the
      // mirror replaces it; a keep that fails loads nothing (PR #438 Astra P2-2).
      if (!isCleanRollingCheckpoint(incoming.session)) {
        await this.preserveDisplacedLocalSession(incoming.session, named.session);
      }
      beforeReload();
      // Its mirror is written over the slot the reload just read; on a rollback the slot is the old room's to guard again.
      const previous = this.store.acceptRollingRevision(read.revision);
      try {
        await this.promoteNamedSession(named);
      } catch (error) {
        this.store.acceptRollingRevision(previous);
        throw error;
      }
      return 'reloaded';
    }
    beforeReload();
    await this.replaceLiveRoom(async () => {
      const result = await this.hydrate(incoming.session, false, incoming);
      this.activeNamedSessionId = undefined;
      this.acceptedNamedCheckpoint = undefined;
      this.recoveryCopy.end();
      this.localWorkPending = !isCleanRollingCheckpoint(incoming.session);
      this.currentCheckpointError = undefined;
      this.pendingRollingMirror = undefined;
      // Queued pre-load revisions belong to the replaced room, not this one.
      this.writtenRevision = this.dirtyRevision;
      this.emitSessionSaveStatus({ sessionId: this.identity.sessionId, status: 'saved' });
      // Last, with nothing after it that can fail: a rolled-back room must keep guarding the old revision.
      this.store.acceptRollingRevision(read.revision);
      return result;
    });
    return 'reloaded';
  }

  /** D5 Reload: the latest work goes to the kept session first, then the file on disk loads whatever the room held. */
  private async reloadOverKeptWork(beforeReload: () => void): Promise<WorkshopSessionFileSyncChoiceOutcome> {
    await this.keepForFileSync();
    const outcome = await this.syncFollowedSessionFileNow(beforeReload, true);
    return outcome === 'reloaded' ? 'done' : outcome === 'busy' ? 'busy' : outcome === 'failed' ? 'failed' : 'stale';
  }

  /** D5 Save mine as a copy: the tab goes on as its recovery session; the synced file is never written. */
  private async keepMineAsCopy(): Promise<WorkshopSessionFileSyncChoiceOutcome> {
    const kept = await this.keepForFileSync();
    if (!this.activeNamedSessionId) {
      // The slot is the tab's address and its mirror writes there next: the synced version is kept whole first.
      const read = await this.store.readRollingForSync();
      if (read.state === 'busy' || read.state === 'unreadable') { return 'busy'; }
      // A slot gone since the evidence read is not this choice's to bring back (PR #444 Astra P2-2).
      if (read.state === 'removed') { return 'stale'; }
      if (read.state === 'changed') {
        // That exact version first, then the mirror's claimed write compares against it.
        await this.store.keepClosedRoom(withoutRollingProvenance(read.checkpoint.session));
        this.store.acceptRollingRevision(read.revision);
      }
    }
    this.activeNamedSessionId = kept.sessionId;
    this.recoveryCopy.end();
    this.fileBanner = undefined;
    await this.acceptNamedWrite(kept, this.dirtyRevision);
    this.outputChannel.appendLine(`[WorkshopSessionPersistence] Changed session file: the tab continues as its kept copy (id=${kept.sessionId})`);
    return 'done';
  }

  /** D7 Save again: the room written back as the same session, at its own file's place only. */
  private async saveRemovedAgain(): Promise<WorkshopSessionFileSyncChoiceOutcome> {
    const snapshot = await this.capture(this.identity);
    if (this.activeNamedSessionId) {
      const checkpoint = { ...snapshot, savedAt: normalizedIso(this.now()) };
      let fileRevision: string | undefined;
      await this.store.recreateNamed(this.activeNamedSessionId, checkpoint, (written) => { fileRevision = written; });
      this.fileBanner = undefined;
      await this.acceptNamedWrite(checkpoint, this.dirtyRevision, fileRevision);
      return 'done';
    }
    const previous = this.store.acceptRollingRevision('absent');
    try {
      await this.store.writeCurrent(snapshot);
    } catch (error) {
      this.store.acceptRollingRevision(previous);
      throw error;
    }
    this.writtenRevision = Math.max(this.writtenRevision, this.dirtyRevision);
    this.fileBanner = undefined;
    this.emitSessionSaveStatus({ sessionId: this.identity.sessionId, status: 'saved' });
    return 'done';
  }

  /**
   * D7 Close: the room is never lost, and the gone file is never written back. A named room's link to its gone
   * file ends; its own slot already holds its mirror. An unnamed room with work is first kept whole as an Unsaved
   * Session in a fresh slot (`keepClosedRoom`, never over anything) and read back. Then every revision counts as
   * written, so the closing flush has nothing to write, and the slot keeps the revision it last knew, so a later
   * write meets the gone file as a conflict rather than writing it back (PR #444 Astra P2-4).
   */
  private async prepareRemovedClose(): Promise<WorkshopSessionFileSyncChoiceOutcome> {
    if (this.activeNamedSessionId) {
      await this.detachMissingNamedSession();
    } else {
      const snapshot = await this.capture(this.identity);
      if (hasWorkshopRoomWork(snapshot)) {
        const keptRoom = await this.store.keepClosedRoom(snapshot);
        const kept = await this.store.forRoom(keptRoom).readCurrent();
        if (!kept || !hasSameWorkshopCheckpoint(kept, snapshot)) {
          throw new Error('The room kept before Close could not be read back.');
        }
        this.outputChannel.appendLine(`[WorkshopSessionPersistence] Removed rolling slot: the room was kept as an Unsaved Session before Close (id=${this.identity.sessionId})`);
      }
      this.writtenRevision = Math.max(this.writtenRevision, this.dirtyRevision);
    }
    this.fileBanner = undefined;
    return 'done';
  }

  async openNamed(
    sessionId: string,
    afterLoad?: () => Promise<void>
  ): Promise<WorkshopSessionHydrateResult> {
    return this.serializeNamedOperation(async () => {
      if (this.pendingBranchEdit()) { throw new Error('Wait for the branch draft to open before replacing this room.'); }
      this.requireWritableSession(sessionId);
      // Only the writer's Open may replace an unreadable checkpoint, and only the exact original bytes.
      const explicitOpenRevision = this.currentCheckpointError ? this.store.protectedRevisionForOpen?.() : undefined;
      const persisted = await this.readNamedCheckpoint(sessionId);
      if (!persisted) {
        throw new WorkshopNamedSessionNotFoundError(sessionId);
      }
      const result = await this.promoteNamedSession(persisted, explicitOpenRevision);
      await afterLoad?.();
      this.recordHighlightRestoreOpening();
      return result;
    });
  }

  private async promoteNamedSession(
    persisted: WorkshopPersistedSessionCheckpointDecodeResult,
    explicitOpenRevision?: string
  ): Promise<WorkshopSessionHydrateResult> {
    const hydration = await this.replaceLiveRoom(async () => {
      if (this.identity.sessionId === persisted.session.sessionId) {
        if (this.localWorkPending) {
          await this.preserveDisplacedLocalSession(
            await this.capture(this.identity), persisted.session, this.acceptedNamedCheckpoint
          );
        }
      } else {
        await this.keepDisplacedRoom(persisted.session);
      }
      const promoted = await this.hydrate(persisted.session, false, persisted);
      this.activeNamedSessionId = persisted.session.sessionId;
      await this.mirrorNamedCheckpoint(persisted.session, explicitOpenRevision);
      this.acceptedNamedCheckpoint = persisted.session;
      this.recoveryCopy.end();
      this.localWorkPending = false;
      this.currentCheckpointError = undefined;
      this.pendingRollingMirror = undefined;
      this.emitSessionSaveStatus({ sessionId: this.identity.sessionId, status: 'saved' });
      // Queued pre-load revisions belong to the replaced room, not this one.
      this.writtenRevision = this.dirtyRevision;
      this.outputChannel.appendLine(
        `[WorkshopSessionPersistence] Named checkpoint promoted to current.json ` +
        `(id=${persisted.session.sessionId}, turns=${persisted.session.workshop.turns.length})`
      );
      return promoted;
    });
    return {
      restored: hydration.restored,
      degradedConversationKeys: hydration.degradedConversationKeys,
      degradedConversations: hydration.degradedConversations
    };
  }

  private requireAcceptedNamedCheckpoint(sessionId: string): WorkshopPersistedSessionV2 {
    if (this.acceptedNamedCheckpoint?.sessionId !== sessionId) {
      throw new WorkshopNamedSessionChangedError();
    }
    return this.acceptedNamedCheckpoint;
  }

  /**
   * The safety net under every in-tab Open (#74 U3): a room with another
   * identity and work in it (`workshopRoomHoldsWork`, New's rule) is kept as
   * a closed room before anything loads over it, in a fresh rolling slot no
   * tab owns, so it lists under Unsaved Sessions and reopens whole: turns,
   * provider histories, excerpt, context and to-dos. A room whose content is
   * already a saved named session's, or already held by a recovery copy, has
   * nothing to keep. A failed write aborts the Open, and the room stays.
   */
  private async keepDisplacedRoom(incoming: WorkshopPersistedSessionV2): Promise<void> {
    // A named session whose every edit is written has nothing to keep: its file holds the room.
    if (this.activeNamedSessionId && !this.localWorkPending) {
      return;
    }
    const local = await this.capture(this.identity);
    if (!workshopRoomHoldsWork(local) || hasSameWorkshopRecoveryContent(local, incoming) || this.recoveryCopy.holds(local)) {
      return;
    }
    if (await this.store.classifyRoomContents(local) === 'saved') {
      return;
    }
    // A named room's unsaved edits stay apart from its saved file: the kept room gets its own identity.
    const kept = this.activeNamedSessionId ? { ...local, sessionId: this.idFactory() } : local;
    let roomId: string;
    try {
      roomId = await this.store.keepClosedRoom(kept);
    } catch (error) {
      this.outputChannel.appendLine(
        `[WorkshopSessionPersistence] Open stopped: the displaced room could not be kept (${error instanceof Error ? error.name : 'error'})`
      );
      throw new WorkshopDisplacedRoomNotKeptError();
    }
    this.outputChannel.appendLine(
      `[WorkshopSessionPersistence] Displaced room kept under Unsaved Sessions ` +
      `(room=${roomId}, turns=${local.workshop.turns.length}, conversations=${local.conversations.length})`
    );
  }

  private async preserveDisplacedLocalSession(
    local: WorkshopPersistedSessionV2,
    incoming: WorkshopPersistedSessionV2,
    accepted?: WorkshopPersistedSessionV2
  ): Promise<void> {
    if (hasSameWorkshopRecoveryContent(local, incoming) || this.recoveryCopy.holds(local) ||
        (accepted && hasSameWorkshopRecoveryContent(local, accepted))) {
      return undefined;
    }
    // Save the complete local snapshot before hydration can replace either its
    // aggregate or provider histories. Failure must abort the replacement.
    const saved = await this.store.saveNamed({
      ...withoutRollingProvenance(local),
      sessionId: this.idFactory(),
      title: `${local.title} (local recovery)`,
      savedAt: normalizedIso(this.now())
    });
    this.outputChannel.appendLine(
      `[WorkshopSessionPersistence] Preserved displaced local session (id=${saved.sessionId})`
    );
    this.savedRecoveryNotices.push({
      code: 'local-session-preserved',
      sessionId: saved.sessionId,
      recoveryFileName: saved.fileName,
      message: `Your differing local work was preserved as ` +
        `"${saved.title}" in Sessions (${saved.fileName}).`
    });
  }

  async renameNamed(sessionId: string, title: string): Promise<WorkshopStoredSessionSummary> {
    return this.serializeNamedOperation(async () => {
      this.requireWritableSession(sessionId);
      if (this.activeNamedSessionId === sessionId) {
        return this.updateActiveNamedSession(
          sessionId,
          requireWorkshopSessionTitle(title),
          normalizedIso(this.now())
        );
      }
      return this.store.renameNamed(sessionId, requireWorkshopSessionTitle(title));
    });
  }

  async duplicateNamed(
    sourceSessionId: string,
    requestedTitle?: string
  ): Promise<WorkshopStoredSessionSummary> {
    return this.serializeNamedOperation(async () => {
      const source = await this.store.readNamedWithRecovery(sourceSessionId);
      if (!source) {
        throw new Error(`Named Workshop session ${sourceSessionId} was not found.`);
      }
      if (source.recoveryNotices.length > 0) {
        throw new Error(
          'Open this Workshop session before renaming or duplicating it so its saved configuration can be recovered deliberately.'
        );
      }
      const now = normalizedIso(this.now());
      const duplicate: WorkshopPersistedSessionV2 = {
        ...source.session,
        sessionId: this.idFactory(),
        title: requireWorkshopSessionTitle(requestedTitle ?? `${source.session.title} copy`),
        createdAt: now,
        updatedAt: now,
        savedAt: now
      };
      return this.store.duplicateNamed(sourceSessionId, duplicate);
    });
  }

  async deleteNamed(sessionId: string): Promise<void> {
    return this.serializeNamedOperation(async () => {
      this.requireWritableSession(sessionId);
      try {
        await this.store.deleteNamed(sessionId);
      } catch (error) {
        if (!(error instanceof WorkshopNamedSessionNotFoundError) || this.activeNamedSessionId !== sessionId) {
          throw error;
        }
      }
      if (this.activeNamedSessionId === sessionId) {
        await this.detachMissingNamedSession();
      }
    });
  }

  private async detachMissingNamedSession(): Promise<void> {
    const snapshot = await this.capture(this.identity);
    await this.store.writeCurrent(snapshot);
    this.activeNamedSessionId = undefined;
    this.acceptedNamedCheckpoint = undefined;
    this.pendingRollingMirror = undefined;
    this.writtenRevision = this.dirtyRevision;
    this.emitSessionSaveStatus({ sessionId: this.identity.sessionId, status: 'saved' });
    this.outputChannel.appendLine(
      `[WorkshopSessionPersistence] Named checkpoint missing; autosave continues to current.json (id=${this.identity.sessionId})`
    );
    this.pendingRecoveryNotices.push({
      code: 'named-session-missing',
      sessionId: this.identity.sessionId,
      message: `The saved file is no longer on disk. Your room is preserved in ${this.rollingFileLabel()}; use Save as new to create a named session.`
    });
  }

  async resolveRevealPath(sessionId: string | 'current'): Promise<string> {
    await this.initialize();
    this.assertAcceptedWorkspace();
    return this.store.resolveRevealPath(sessionId);
  }

  /**
   * Replace the live room with a fresh one and promote it to `current.json`.
   *
   * `carry` keeps the excerpt, the shelf and the context attachments; the
   * other starts drop them. `carry` and `full-reset` are seeded (ADR
   * 2026-11-04 D9): the plan is read before the replacement and installed
   * inside it, before the first checkpoint. `empty` is never seeded. Named
   * sessions on disk are never touched; a write failure rolls the whole thing
   * back, and the plan goes with it.
   */
  async resetSession(options: { start: WorkshopSessionStart }): Promise<WorkshopResetSummary> {
    const clearWorkingSet = options.start !== 'carry';
    return this.serializeNamedOperation(async () => {
      const plan = options.start === 'empty'
        ? undefined
        : await this.roomSeed.prepare(options.start === 'carry' ? 'new' : 'full-reset');
      // The seed awaited: the room must still belong to this workspace (PR #203 F01).
      this.assertAcceptedWorkspace();
      const reset = await this.replaceLiveRoom(async () => {
        // Read the working set BEFORE the aggregate drops it. A destructive
        // reset is the one action here that can be disputed later, and "it
        // deleted my context" is unanswerable against a log that only says a
        // wipe happened.
        const cleared: WorkshopResetSummary = clearWorkingSet
          ? this.describeClearedWorkingSet()
          : { attachmentLabels: [] };
        const discardedConversationIds = this.session.reset({ clearWorkingSet });
        this.branchEdit = undefined;
        this.roomInstance.replaced();
        const seed = plan ? this.roomSeed.install(plan, this.session) : undefined;
        this.time.reset();
        const createdAt = normalizedIso(this.now());
        this.identity = {
          sessionId: this.idFactory(),
          title: this.defaultTitle(createdAt),
          createdAt
        };
        this.activeNamedSessionId = undefined;
        this.acceptedNamedCheckpoint = undefined;
        this.degradedConversationKeys = [];
        this.degradedConversations = [];
        this.recordStartMarker();
        const promoted = await this.capture(this.identity);
        await this.store.writeCurrent(promoted, { beforeCommit: async () => this.assertAcceptedWorkspace() });
        this.currentCheckpointError = undefined;
        this.pendingRollingMirror = undefined;
        this.localWorkPending = false;
        this.writtenRevision = this.dirtyRevision;
        this.emitSessionSaveStatus({ sessionId: this.identity.sessionId, status: 'saved' });
        return { discardedConversationIds, cleared: seed ? { ...cleared, seed } : cleared };
      });
      return reset.cleared;
    });
  }

  /** Name the writer-authored working set a full reset is about to destroy. */
  private describeClearedWorkingSet(): WorkshopResetSummary {
    const excerpt = this.session.getExcerpt() ?? this.session.getShelvedExcerpt();
    return {
      excerptLabel: excerpt
        ? `${workshopExcerptSourcePath(excerpt.source) ?? 'Pasted excerpt'} v${excerpt.version}`
        : undefined,
      attachmentLabels: this.session
        .getContextAttachments()
        .map((attachment) => attachment.label)
    };
  }

  /**
   * Rewind the live room to a rest point (ADR 2026-09-30 §6). Generic over its
   * origin: a writer's bubble action today, a Side Quest's End later.
   *
   * The cut is re-checked here, because webview gating is advisory. The live
   * room is exported exactly as a checkpoint captures it, cut by the pure
   * transform, installed through Open's promotion core, and written before
   * the operation reports success. Any failure restores the prior room, and
   * the prior provider conversations are discarded only after the write.
   */
  async rewindTo(
    cut: WorkshopRewindCut,
    options: { origin: WorkshopRewindOrigin }
  ): Promise<WorkshopRewindOutcome> {
    // A pending operation may replace this room. A cut chosen against it must
    // not wait in line and then run against another one.
    if (this.pendingBranchEdit() || this.isSessionOperationPending()) {
      throw new WorkshopRewindRefusedError('busy');
    }
    return this.serializeSessionOperation(async () => {
      const availability = this.store.availability();
      if (!availability.available) {
        throw new WorkshopSessionStoreUnavailableError(availability.reason);
      }
      const evaluation = this.session.evaluateRewindCut(cut);
      if (!evaluation.ok) {
        throw new WorkshopRewindRefusedError(evaluation.reason);
      }
      const { installed, rewound, before } = await this.replaceLiveRoom(async () => {
        const live = await this.exportLiveRoom();
        const cutRoom = rewindWorkshopSession({ ...live, cut });
        const room = await this.installRoom(cutRoom.workshop, cutRoom.conversations, undefined, 'rewound');
        // A persona left without a conversation, dropped by the cut or lost to
        // a degraded import, starts its next one fresh, time frame included.
        // Inside the transaction, so rollback restores the notices. (Open and
        // Branch rebuild the time state instead, queuing a resume frame for
        // every retained persona, imported or not.)
        this.time.forgetNotices(
          [...cutRoom.summary.droppedConversationKeys, ...room.degradedConversationKeys]
            .filter(isWorkshopPersonaConversationKey)
        );
        await this.commitRewoundRoom();
        return {
          discardedConversationIds: room.discardedConversationIds,
          installed: room,
          rewound: cutRoom,
          before: live.conversations
        };
      });
      this.degradedConversationKeys = installed.degradedConversationKeys;
      this.degradedConversations = installed.degradedConversations;
      this.pendingRecoveryNotices.push(...installed.recoveryNotices.map((notice) => ({ ...notice })));
      this.logRewind(cut, options.origin, rewound, before);
      return {
        summary: rewound.summary,
        composerRestore: options.origin === 'writer' ? rewound.composerRestore : undefined,
        widgetRestore: options.origin === 'writer' ? rewound.widgetRestore : undefined,
        degradedConversationKeys: [...installed.degradedConversationKeys],
        degradedConversations: installed.degradedConversations.map((entry) => ({ ...entry }))
      };
    });
  }

  /** Capture the live room at the cut. The source remains installed in this slot. */
  async branchFrom(cut: WorkshopRewindCut, sourceTitle?: string): Promise<WorkshopBranchOutcome> {
    if (this.pendingBranchEdit() || this.isSessionOperationPending()) {
      throw new WorkshopRewindRefusedError('busy');
    }
    const revision = this.session.readRoomRevision();
    return this.serializeSessionOperation(async () => {
      // Provider setup may await. Validate the room and cut immediately before the coherent export.
      const live = await this.exportLiveRoom(() => {
        this.assertAcceptedWorkspace();
        if (this.session.readRoomRevision() !== revision) {
          throw new WorkshopRewindRefusedError('not-a-rest-point');
        }
        const evaluation = this.session.evaluateRewindCut(cut);
        if (!evaluation.ok) {
          throw new WorkshopRewindRefusedError(evaluation.reason);
        }
      });
      const source = { sessionId: this.identity.sessionId, title: sourceTitle ?? this.identity.title };
      const branched = rewindWorkshopSession({ ...live, cut });
      const branch = workshopBranchCheckpoint({
        sessionId: this.idFactory(),
        title: workshopBranchTitle(source.title),
        now: normalizedIso(this.now()),
        timezone: this.time.exportState().timezone,
        summary: this.buildSummary(branched.workshop),
        workshop: branched.workshop,
        conversations: branched.conversations
      });
      this.outputChannel.appendLine(
        `[WorkshopSessionPersistence] Branch cut (source=${source.sessionId}, ` +
        `branch=${branch.sessionId}, ` +
        `${describeWorkshopCut(cut, branched, live.conversations)})`
      );
      return {
        source, branch,
        summary: branched.summary,
        composerRestore: branched.composerRestore,
        widgetRestore: branched.widgetRestore
      };
    });
  }

  /** A receiver can only ask about the edit of the live destination. The attempt stays panel-local. */
  pendingBranchEdit() {
    const edit = this.branchEdit;
    return edit && edit.kind !== 'consumed' && edit.sessionId === this.identity.sessionId && edit.roomId === this.roomId
      ? edit : undefined;
  }

  /** Serialize with even the first rolling flush. A merely posted seed never reaches here (Tabs D8). */
  consumeBranchEdit(editId: string, current: () => boolean): Promise<boolean> {
    return this.serializeSessionOperation(async () => {
      const edit = this.pendingBranchEdit();
      if (!edit || edit.editId !== editId || !current()) { return false; }
      this.assertAcceptedWorkspace();
      const receipt: WorkshopBranchEdit = { kind: 'consumed', editId, roomId: this.roomId, sessionId: edit.sessionId };
      if (this.acceptedWorkspaceRoot && this.store.hasAcceptedRollingFile()) {
        // Change only the handoff. Don't promote a hydrated projection over the exact checkpoint.
        const previous = await this.store.readCurrent();
        if (previous?.branchEdit?.editId !== editId || previous.sessionId !== edit.sessionId || !current()) { return false; }
        if (previous.branchEdit.kind === 'consumed') {
          // A prior write and the immediate read-back may both have lost their replies.
          if (!this.uncertainReceipt || !await this.verifyBranchReceipt(this.uncertainReceipt)) { return false; }
        } else {
          const checkpoint = { ...previous, branchEdit: receipt };
          try {
            await this.store.writeCurrent(checkpoint, { canCommit: () => current() && !this.workspaceChangedSinceLoad() });
          } catch (error) {
            this.uncertainReceipt = checkpoint;
            if (!await this.verifyBranchReceipt(checkpoint)) { throw error; }
          }
        }
      }
      this.uncertainReceipt = undefined;
      this.branchEdit = receipt;
      if (this.initialBranchCheckpoint) { this.initialBranchCheckpoint = { ...this.initialBranchCheckpoint, branchEdit: receipt }; }
      return true;
    });
  }

  private async verifyBranchReceipt(expected: WorkshopPersistedSessionV2): Promise<boolean> {
    const read = await this.store.readRollingForSync();
    const actual = read.state === 'changed' ? read.checkpoint.session
      : read.state === 'unchanged' ? await this.store.readCurrent() : undefined;
    if (!actual || !hasSameWorkshopCheckpoint(actual, expected)) { return false; }
    this.assertAcceptedWorkspace();
    if (read.state === 'changed') { this.store.acceptRollingRevision(read.revision); }
    return true;
  }

  /** If importing a fresh destination failed, the validated cut itself can still close to this slot. */
  async keepUninstalledBranch(branch: WorkshopPersistedSessionV2): Promise<void> {
    this.assertAcceptedWorkspace();
    if (!this.acceptedWorkspaceRoot) { return; }
    await this.store.writeCurrent(branch, { canCommit: () => !this.workspaceChangedSinceLoad() });
  }

  /** Initialize a newly reserved slot from the cut, bypassing rolling restore and first-room seeding. */
  installBranch(branch: WorkshopPersistedSessionV2): Promise<WorkshopSessionHydrateResult> {
    if (this.initializePromise) {
      return Promise.reject(new Error('A Workshop branch needs a fresh destination room.'));
    }
    const availability = this.acceptWorkspace();
    this.initializePromise = this.hydrate(branch).then(result => {
      this.initialized = true;
      this.localWorkPending = true;
      this.initialBranchCheckpoint = branch;
      this.emitSessionSaveStatus({ sessionId: branch.sessionId, status: 'unsaved' });
      // A normal edit or lifecycle flush will write this slot. Branch itself writes nothing.
      if (availability.available) { this.dirtyRevision += 1; }
      return result;
    });
    return this.initializePromise;
  }

  private unwrittenBranch(): WorkshopPersistedSessionV2 | undefined {
    return this.initialBranchCheckpoint?.sessionId === this.identity.sessionId
      ? this.initialBranchCheckpoint : undefined;
  }

  /**
   * Write the rewound room durably before reporting success (ADR 2026-09-30,
   * Sprint 02 kickoff item 5). A rewind is author work, so it follows the
   * autosave's authority rules: an associated named file is updated only
   * while it is still the checkpoint this room accepted, and a protected
   * current.json is never overwritten.
   */
  private async commitRewoundRoom(): Promise<void> {
    this.localWorkPending = true;
    this.pendingRollingMirror = undefined;
    this.time.touch();
    const sessionId = this.identity.sessionId;
    if (this.currentCheckpointError) {
      this.outputChannel.appendLine(
        `[WorkshopSessionPersistence] Rewound room kept in memory while current.json is protected: ` +
        this.currentCheckpointError
      );
      this.emitSessionSaveStatus({ sessionId, status: 'error', error: this.currentCheckpointError });
      return;
    }
    const revision = this.dirtyRevision;
    const snapshot = await this.capture(this.identity);
    const namedSessionId = this.activeNamedSessionId;
    if (namedSessionId) {
      const checkpoint = { ...snapshot, savedAt: normalizedIso(this.now()) };
      let fileRevision: string | undefined;
      await this.store.updateNamed(
        namedSessionId, checkpoint, this.requireAcceptedNamedCheckpoint(namedSessionId), (written) => { fileRevision = written; }
      );
      await this.acceptNamedWrite(checkpoint, revision, fileRevision);
    } else {
      await this.store.writeCurrent(snapshot);
      this.writtenRevision = Math.max(this.writtenRevision, revision);
    }
    if (!this.pendingRollingMirror) {
      this.emitSessionSaveStatus({ sessionId, status: 'saved' });
    }
  }

  /** One line per rewind: counts and keys only, never message content. */
  private logRewind(
    cut: WorkshopRewindCut,
    origin: WorkshopRewindOrigin,
    rewound: WorkshopSessionRewindResult,
    before: readonly WorkshopRetainedArchiveEntry[]
  ): void {
    this.outputChannel.appendLine(
      `[WorkshopSessionPersistence] Room rewound (origin=${origin}, ` +
      `${describeWorkshopCut(cut, rewound, before)})`
    );
  }

  /** Both halves of the live room, exactly as a checkpoint captures them. */
  private async exportLiveRoom(beforeCapture?: () => void): Promise<{
    workshop: WorkshopSessionStateV1;
    conversations: WorkshopRetainedArchiveEntry[];
  }> {
    // Assistant generation setup may await. It must settle before either half
    // of the coherent snapshot is read.
    await this.ensureAssistantReady?.();
    beforeCapture?.();
    const workshop = this.session.exportCommittedState();
    const targets = this.exportTargets(workshop);
    const conversations = targets.length > 0
      ? this.assistantToolService.exportWorkshopConversationArchive(targets)
      : [];
    return { workshop, conversations };
  }

  private async capture(identity: LiveSessionIdentity): Promise<WorkshopPersistedSessionV2> {
    const { workshop, conversations } = await this.exportLiveRoom();
    const temporal = this.time.exportState();
    return {
      schemaVersion: CURRENT_WORKSHOP_PERSISTED_SESSION_SCHEMA_VERSION,
      sessionId: identity.sessionId,
      ...(this.branchEdit?.sessionId === identity.sessionId ? { branchEdit: this.branchEdit } : {}),
      title: identity.title,
      createdAt: identity.createdAt,
      updatedAt: temporal.lastActivityAt,
      ...(identity.description ? { description: identity.description } : {}),
      temporal,
      summary: this.buildSummary(workshop),
      workshop,
      conversations
    };
  }

  private exportTargets(
    workshop: WorkshopSessionStateV1
  ): WorkshopConversationExportTarget<WorkshopConversationLogicalKey>[] {
    const targets: WorkshopConversationExportTarget<WorkshopConversationLogicalKey>[] = [];
    const hostConversationId = this.session.getHostConversationId();
    if (workshop.participants.host.conversationKey && hostConversationId) {
      targets.push({
        key: 'host',
        conversationId: hostConversationId,
        role: 'host',
        personaId: workshop.participants.host.personaId
      });
    }
    for (const sidecar of workshop.participants.toolSidecars) {
      const conversationId = this.session.getToolSidecarConversationId(sidecar.toolId);
      if (conversationId) {
        targets.push({
          key: sidecar.conversationKey,
          conversationId,
          role: 'tool',
          toolId: sidecar.toolId
        });
      }
    }
    for (const guest of workshop.participants.personaGuests) {
      if (!guest.conversationKey || guest.liveness !== 'live') {
        continue;
      }
      const conversationId = this.session.getPersonaGuestConversationId(guest.personaId);
      if (conversationId) {
        targets.push({
          key: guest.conversationKey,
          conversationId,
          role: 'guest',
          personaId: guest.personaId
        });
      }
    }
    return targets;
  }

  private async hydrate(
    persisted: WorkshopPersistedSessionV2,
    retirePreviousConversations = true,
    checkpointRecovery?: Pick<
      WorkshopPersistedSessionCheckpointDecodeResult,
      'migrations' | 'normalizations' | 'recoveryNotices'
    >
  ): Promise<WorkshopHydrationTransaction> {
    // Structural preflight happens before ConversationManager can mint ids.
    if (persisted.branchEdit && persisted.branchEdit.roomId !== this.roomId) {
      throw new Error('A branch can only restore an edit in its original room.');
    }
    const temporal = parseWorkshopSessionTemporalStateV1(persisted.temporal);
    const installed = await this.installRoom(
      persisted.workshop,
      persisted.conversations,
      checkpointRecovery
    );
    const personaResumeKeys: WorkshopPersonaConversationKey[] = [
      'host',
      ...installed.workshop.participants.personaGuests
        .filter((guest) => guest.liveness === 'live')
        .map((guest) => workshopGuestConversationKey(guest.personaId))
    ];
    this.branchEdit = persisted.branchEdit;
    this.time.hydrate(temporal, personaResumeKeys);
    this.identity = {
      sessionId: persisted.sessionId,
      title: persisted.title,
      createdAt: persisted.createdAt,
      ...(persisted.description ? { description: persisted.description } : {})
    };
    this.degradedConversationKeys = installed.degradedConversationKeys;
    this.degradedConversations = installed.degradedConversations;
    this.pendingRecoveryNotices = [
      ...(checkpointRecovery?.recoveryNotices ?? []),
      ...installed.recoveryNotices
    ].map((notice) => ({ ...notice }));
    this.resumePending = true;
    if (retirePreviousConversations) {
      installed.discardedConversationIds.forEach((conversationId) =>
        this.assistantToolService.discardConversation(conversationId)
      );
    }
    this.outputChannel.appendLine(
      `[WorkshopSessionPersistence] Session hydrated ` +
      `(id=${persisted.sessionId}, conversations=${installed.importedConversationCount}, degraded=${
        installed.degradedConversations.map(({ key, reason }) => `${key}: ${reason}`).join('; ') || 'none'
      })`
    );
    return {
      restored: true,
      degradedConversationKeys: installed.degradedConversationKeys,
      degradedConversations: installed.degradedConversations,
      discardedConversationIds: installed.discardedConversationIds
    };
  }

  /**
   * Open's promotion core, shared with Rewind: import a checkpoint's
   * histories (fresh runtime ids, system prompts rebuilt from current
   * settings) and hydrate its aggregate over them. It changes neither the
   * session identity nor its temporal state, and it retires nothing: the
   * caller decides when the replaced conversations go.
   */
  private async installRoom(
    workshopValue: unknown,
    conversations: WorkshopPersistedSessionV2['conversations'],
    checkpointRecovery?: Pick<
      WorkshopPersistedSessionCheckpointDecodeResult,
      'migrations' | 'normalizations'
    >,
    /** A Rewind installs the same open room, cut; everything else installs another. */
    replacement: 'rewound' | 'replaced' = 'replaced'
  ): Promise<WorkshopRoomInstallation> {
    // Structural preflight happens before ConversationManager can mint ids.
    const workshop = parseWorkshopSessionStateV1(workshopValue);
    const descriptors = this.importDescriptors(workshop);
    const expectedKeys = new Set(descriptors.keys());
    const archiveEntries = conversations.filter(
      (entry): entry is ConversationArchiveEntryV1<WorkshopConversationLogicalKey> =>
        entry !== null &&
        typeof entry === 'object' &&
        typeof entry.key === 'string' &&
        expectedKeys.has(entry.key as WorkshopConversationLogicalKey)
    );
    if (archiveEntries.length > 0) {
      await this.ensureAssistantReady?.();
    }
    const targets: WorkshopConversationImportTarget<WorkshopConversationLogicalKey>[] =
      archiveEntries.flatMap((entry) => {
        const descriptor = descriptors.get(entry.key);
        return descriptor ? [{ entry, ...descriptor }] : [];
      });
    // What the rebuilt prompts hold: About you can change during the await (tabs follow-ups item 0).
    const writerProfile = this.conversationSettingsService.getWriterProfile();
    const outcomes = targets.length > 0
      ? await this.assistantToolService.importWorkshopConversationArchive(targets, {
          behavior: this.session.getConversationBehavior(),
          writerProfile,
          standingDirectiveFrames: renderWorkshopStandingDirectiveFramesFromState(workshop)
        })
      : [];

    const bindings: Partial<Record<WorkshopConversationLogicalKey, string>> = {};
    // Exactly what each import restored, so a participant without a mark gets
    // a baseline describing the history it really holds (ADR 2026-09-30 §3).
    const importedHistory: WorkshopImportedRetainedHistory = {};
    const importedEntries = new Map(targets.map((target) => [target.entry.key, target.entry]));
    for (const outcome of outcomes) {
      if (outcome.status === 'imported') {
        bindings[outcome.key] = outcome.conversationId;
        const entry = importedEntries.get(outcome.key);
        if (entry) {
          importedHistory[outcome.key] = {
            messageCount: entry.messages.length,
            contextSourceCount: entry.contextSources.length
          };
        }
      }
    }
    const importedIds = outcomes.flatMap((outcome) =>
      outcome.status === 'imported' ? [outcome.conversationId] : []
    );
    let hydration;
    try {
      hydration = this.session.hydrateCommittedState(
        workshop,
        bindings as WorkshopRuntimeConversationBindings,
        this.session.getConversationBehavior(),
        importedHistory
      );
      this.logSchemaMigrations(checkpointRecovery?.migrations ?? []);
      this.logCheckpointNormalizations(unique([
        ...(checkpointRecovery?.normalizations ?? []),
        ...hydration.normalizations
      ]));
    } catch (error) {
      importedIds.forEach((conversationId) =>
        this.assistantToolService.discardConversation(conversationId)
      );
      throw error;
    }
    // Bound now, before anything can send to them: record their prompts' profile, and rebuild if it moved.
    this.conversationSettingsService.adoptInstalledPrompts(writerProfile)?.catch(() =>
      this.outputChannel.appendLine(
        '[WorkshopSessionPersistence] Installed prompts could not be rebuilt for the writer profile; the next send retries'
      )
    );
    this.roomInstance[replacement]();

    const importedKeys = new Set(
      outcomes.flatMap((outcome) => outcome.status === 'imported' ? [outcome.key] : [])
    );
    const missingKeys = [...expectedKeys].filter((key) => !importedKeys.has(key));
    const degradedKeys = unique([
      ...hydration.degradedConversationKeys,
      ...outcomes.flatMap((outcome) => outcome.status === 'degraded' ? [outcome.key] : []),
      ...missingKeys
    ]);
    const outcomeReasons = new Map(
      outcomes.flatMap((outcome) =>
        outcome.status === 'degraded' ? [[outcome.key, outcome.reason] as const] : []
      )
    );
    const degradedConversations = degradedKeys.map((key) => ({
      key,
      reason: outcomeReasons.get(key) ??
        (missingKeys.includes(key)
          ? 'No valid retained conversation archive was available for this participant.'
          : 'The retained conversation could not be rebound to this participant.')
    }));
    return {
      workshop,
      importedConversationCount: outcomes.length,
      degradedConversationKeys: degradedKeys,
      degradedConversations,
      discardedConversationIds: hydration.discardedConversationIds,
      recoveryNotices: hydration.recoveryNotices
    };
  }

  private async readCurrentCheckpoint(): Promise<
    WorkshopPersistedSessionCheckpointDecodeResult | undefined
  > {
    return this.store.readCurrentWithRecovery();
  }

  private async readNamedCheckpoint(
    sessionId: string
  ): Promise<WorkshopPersistedSessionCheckpointDecodeResult | undefined> {
    return this.store.readNamedWithRecovery(sessionId);
  }

  private importDescriptors(
    workshop: WorkshopSessionStateV1
  ): Map<
    WorkshopConversationLogicalKey,
    | { role: 'host'; personaId: WorkshopPersonaId }
    | { role: 'guest'; personaId: WorkshopPersonaId }
    | { role: 'tool'; toolId: WorkshopToolId }
  > {
    const descriptors = new Map<
      WorkshopConversationLogicalKey,
      | { role: 'host'; personaId: WorkshopPersonaId }
      | { role: 'guest'; personaId: WorkshopPersonaId }
      | { role: 'tool'; toolId: WorkshopToolId }
    >();
    if (workshop.participants.host.conversationKey) {
      descriptors.set('host', {
        role: 'host',
        personaId: workshop.participants.host.personaId
      });
    }
    workshop.participants.toolSidecars.forEach((sidecar) => {
      descriptors.set(sidecar.conversationKey, {
        role: 'tool',
        toolId: sidecar.toolId
      });
    });
    workshop.participants.personaGuests.forEach((guest) => {
      if (guest.conversationKey && guest.liveness === 'live') {
        descriptors.set(guest.conversationKey, {
          role: 'guest',
          personaId: guest.personaId
        });
      }
    });
    return descriptors;
  }

  private buildSummary(workshop: WorkshopSessionStateV1): WorkshopPersistedSummaryV1 {
    const excerpt = workshop.excerpt;
    const participantPersonaIds = unique([
      workshop.participants.host.personaId,
      ...workshop.participants.personaGuests.map((guest) => guest.personaId)
    ]);
    const excerptLabel = excerpt
      ? excerpt.source.kind === 'file'
        ? path.basename(excerpt.source.relativePath)
        : 'Pasted excerpt'
      : undefined;
    const excerptIdentity = excerpt
      ? excerpt.sourceFingerprint ??
        (excerpt.source.kind === 'file'
          ? excerpt.source.configuredResource
            ? `${excerpt.source.configuredResource.group}:${excerpt.source.configuredResource.path}`
            : excerpt.source.relativePath
          : createHash('sha256').update(excerpt.text).digest('hex'))
      : undefined;
    const previewTurn = [...workshop.turns]
      .reverse()
      .find((turn) => turn.participant !== 'session' && turn.content.trim().length > 0);
    return {
      hostPersonaId: workshop.participants.host.personaId,
      // Sprint 13A §11: scope is persisted alongside the room so restore and
      // the browser can say what KIND of session this is, rather than
      // inferring "open conversation" from a missing excerpt.
      scope: workshop.scope ?? null,
      participantPersonaIds,
      turnCount: workshop.turns.length,
      excerptWordCount: excerpt ? countWords(excerpt.text) : 0,
      excerptLabel,
      excerptIdentity,
      preview: previewTurn
        ? previewTurn.content.replace(/\s+/g, ' ').trim().slice(0, 180)
        : undefined
    };
  }

  private toMessageSummary(
    persisted: WorkshopStoredSessionSummary,
    kind: 'current' | 'named'
  ): WorkshopSessionSummary {
    const isCurrent = kind === 'current';
    return {
      sessionId: persisted.sessionId,
      title: persisted.title,
      fileName: persisted.fileName,
      kind: isCurrent ? 'current' : 'named',
      startedAt: Date.parse(persisted.startedAt),
      updatedAt: Date.parse(persisted.updatedAt),
      savedAt: persisted.savedAt ? Date.parse(persisted.savedAt) : undefined,
      timezone: persisted.timezone,
      hostPersonaId: persisted.hostPersonaId,
      participantPersonaIds: [...persisted.participantPersonaIds],
      turnCount: persisted.turnCount,
      excerptWordCount: persisted.excerptWordCount,
      scope: persisted.scope,
      excerptLabel: persisted.excerptLabel,
      excerptIdentity: persisted.excerptIdentity,
      preview: persisted.preview, ...(persisted.lock ? { lock: persisted.lock } : {}),
      ...(persisted.description ? { description: persisted.description } : {}),
      ...(persisted.changes ? { changes: persisted.changes } : {}),
      ...(persisted.matchedIn ? { matchedIn: persisted.matchedIn } : {}),
      degradedConversationKeys: isCurrent ? this.getDegradedConversationKeys() : undefined
    };
  }

  /**
   * Serialize session replacement and named-session mutations behind both
   * earlier operations and autosaves. A rejection is observable to the caller
   * but never poisons the queue for the next operation.
   */
  private serializeSessionOperation<T>(operation: () => Promise<T>): Promise<T> {
    this.pendingSessionOperations += 1;
    const initialization = this.initialize();
    const priorOperation = this.sessionOperationQueue;
    const priorWrites = this.autosaveQueue;
    const result = Promise.all([initialization, priorOperation, priorWrites]).then(() => {
      this.assertAcceptedWorkspace();
      return operation();
    });
    this.sessionOperationQueue = result.then(
      () => undefined,
      () => undefined
    );
    return result.finally(() => {
      this.pendingSessionOperations -= 1;
    });
  }

  private captureRollback(): LiveSessionRollback {
    const workshop = this.session.exportCommittedState();
    const bindings: Partial<Record<WorkshopConversationLogicalKey, string>> = {};
    for (const target of this.exportTargets(workshop)) {
      bindings[target.key] = target.conversationId;
    }
    return {
      branchEdit: this.branchEdit,
      identity: { ...this.identity },
      activeNamedSessionId: this.activeNamedSessionId,
      acceptedNamedCheckpoint: this.acceptedNamedCheckpoint,
      workshop,
      bindings,
      temporal: this.time.exportRuntimeState(),
      degradedConversationKeys: [...this.degradedConversationKeys],
      degradedConversations: this.getDegradedConversations(),
      resumePending: this.resumePending,
      localWorkPending: this.localWorkPending,
      pendingRollingMirror: this.pendingRollingMirror,
      currentCheckpointError: this.currentCheckpointError,
      recoveryNotices: this.pendingRecoveryNotices.map((notice) => ({ ...notice })),
      installedPromptsMark: this.conversationSettingsService.installedPromptsMark()
    };
  }

  /**
   * The room-replacement transaction New, Open and Rewind share (ADR
   * 2026-09-30, Sprint 03 kickoff decision 1). `replace` prepares, installs
   * and durably writes the new room. Any failure restores the prior room over
   * its still-live conversations; the conversations the new room superseded
   * are discarded only once it has fully succeeded.
   */
  private async replaceLiveRoom<T extends WorkshopRoomReplacement>(
    replace: () => Promise<T>
  ): Promise<T> {
    const rollback = this.captureRollback();
    let replaced: T;
    try {
      replaced = await replace();
    } catch (error) {
      this.restoreRollback(rollback);
      throw error;
    }
    // #72: a session-file banner names the room it was raised for; the next check raises one for this room.
    this.fileBanner = undefined;
    this.reloadWaiting = false;
    replaced.discardedConversationIds.forEach((conversationId) =>
      this.assistantToolService.discardConversation(conversationId)
    );
    return replaced;
  }

  /**
   * Rebind the prior aggregate to its still-live provider histories. Only
   * conversations introduced by the failed replacement are retired; the
   * protected rollback ids cannot be discarded even if replacement failed
   * before the aggregate was changed.
   */
  private restoreRollback(rollback: LiveSessionRollback): void {
    const restored = this.session.hydrateCommittedState(
      rollback.workshop,
      rollback.bindings,
      this.session.getConversationBehavior()
    );
    this.conversationSettingsService.forgetInstalledPrompts(rollback.installedPromptsMark);
    this.roomInstance.replaced();
    this.logCheckpointNormalizations(restored.normalizations);
    const protectedConversationIds = new Set(
      Object.values(rollback.bindings).filter(
        (conversationId): conversationId is string => typeof conversationId === 'string'
      )
    );
    restored.discardedConversationIds
      .filter((conversationId) => !protectedConversationIds.has(conversationId))
      .forEach((conversationId) =>
        this.assistantToolService.discardConversation(conversationId)
      );
    this.time.restoreRuntimeState(rollback.temporal);
    this.identity = { ...rollback.identity };
    this.branchEdit = rollback.branchEdit;
    this.resumePending = rollback.resumePending;
    this.localWorkPending = rollback.localWorkPending;
    this.pendingRollingMirror = rollback.pendingRollingMirror;
    this.currentCheckpointError = rollback.currentCheckpointError;
    this.activeNamedSessionId = rollback.activeNamedSessionId;
    this.acceptedNamedCheckpoint = rollback.acceptedNamedCheckpoint;
    this.degradedConversationKeys = [...rollback.degradedConversationKeys];
    this.degradedConversations = rollback.degradedConversations.map((entry) => ({ ...entry }));
    this.pendingRecoveryNotices = rollback.recoveryNotices.map((notice) => ({ ...notice }));
  }

  private recordStartMarker(): void {
    this.resumePending = false;
    this.session.recordSessionMarker('start', this.time.describeVisibleMarker('start'));
  }

  private logCheckpointNormalizations(
    normalizations: readonly WorkshopSessionCheckpointNormalization[]
  ): void {
    if (normalizations.length === 0) {
      return;
    }
    this.outputChannel.appendLine(
      `[WorkshopSessionPersistence] Development checkpoint normalized ` +
      `(normalizations=${normalizations.join(', ')})`
    );
  }

  private logSchemaMigrations(
    migrations: WorkshopPersistedSessionCheckpointDecodeResult['migrations']
  ): void {
    if (migrations.length === 0) {
      return;
    }
    this.outputChannel.appendLine(
      `[WorkshopSessionPersistence] Released session schema migrated ` +
      `(migrations=${migrations.join(', ')})`
    );
  }

  /** An unsaved room's own title, in #3's form with no excerpt yet: `Jill - Nov 4, 2026`. */
  private defaultTitle(createdAt: string): string {
    return workshopSessionName({
      middle: workshopPersonaLabel(this.session.getSelectedPersonaId()),
      startedAt: Date.parse(createdAt),
      timeZone: this.time.exportState().timezone
    });
  }

  /** The room's description after the writer's topics (D2); the room's own when none were sent. Refuses text over the bound. */
  private descriptionAfterTopics(topics: string | undefined, now: string): WorkshopSessionDescription | undefined {
    if (topics === undefined) {
      return this.identity.description;
    }
    requireWorkshopSessionTopics(topics);
    return workshopDescriptionAfterWriterText(this.identity.description, topics, {
      turnCount: this.session.exportCommittedState().turns.length,
      now
    }, this.offeredTopics.get(this.identity.sessionId));
  }

  /** The open room's summary, as its identity holds it (ADR 2026-12-04 D1). */
  roomDescription(): WorkshopSessionDescription | undefined {
    return this.identity.description;
  }

  /**
   * A helper draft for the open room (ADR 2026-12-04 D2; design Q8). It
   * lands in the room's identity only over an empty or machine-written
   * summary, so the rolling checkpoint carries it; beside the writer's own
   * words it is only offered, so a Save of it unchanged keeps the helper's
   * provenance. Never called for a draft the sheet cancelled.
   */
  acceptMachineTopics(topics: WorkshopSessionTopics & { by: 'helper' | 'compaction' }): 'landed' | 'offered' {
    this.offeredTopics.set(this.identity.sessionId, topics);
    const next = workshopDescriptionAfterMachineDraft(this.identity.description, topics);
    if (next === this.identity.description) {
      return 'offered';
    }
    this.identity = { ...this.identity, ...(next ? { description: next } : {}) };
    this.markDirty('session summary drafted');
    return 'landed';
  }

  /** A helper draft for a saved session's row, offered: a Save summary of it unchanged keeps the helper's provenance. */
  offerSavedTopics(sessionId: string, topics: WorkshopSessionTopics): void {
    this.offeredTopics.set(sessionId, topics);
  }

  /** A saved session, read-only, for a row's draft. */
  readNamedForDraft(sessionId: string): Promise<WorkshopPersistedSessionV2 | undefined> {
    return this.store.readNamed(sessionId);
  }

  /**
   * The writer's topics for a saved session, from its browser row (ADR
   * 2026-12-04 D5). The open room's own named session updates its live
   * identity and writes through the named update, so the next autosave keeps
   * the edit; any other goes through the store under the named-session lock.
   */
  async describeNamed(sessionId: string, topics: string): Promise<WorkshopStoredSessionSummary> {
    requireWorkshopSessionTopics(topics);
    return this.serializeNamedOperation(async () => {
      this.requireWritableSession(sessionId);
      const now = normalizedIso(this.now());
      if (this.activeNamedSessionId === sessionId) {
        return this.updateActiveNamedSession(sessionId, this.identity.title, now, { description: this.descriptionAfterTopics(topics, now) });
      }
      return this.store.describeNamed(sessionId, (current) =>
        workshopDescriptionAfterWriterText(current.description, topics, { turnCount: current.summary.turnCount, now }, this.offeredTopics.get(sessionId)));
    });
  }

  /** Commit the authoritative named checkpoint before its rolling mirror. */
  private async updateActiveNamedSession(
    sessionId: string,
    title: string,
    savedAt: string,
    /** The description to write; absent keeps the room's (a rename). `{ description: undefined }` clears it. */
    next?: { readonly description: WorkshopSessionDescription | undefined }
  ): Promise<WorkshopStoredSessionSummary> {
    const description = next ? next.description : this.identity.description;
    this.requireWritableSession(sessionId);
    if (
      sessionId !== this.identity.sessionId ||
      sessionId !== this.activeNamedSessionId
    ) {
      throw new Error(
        'The saved session changed before it could be updated. Refresh Sessions and try again.'
      );
    }
    const { description: _held, ...held } = this.identity;
    const nextIdentity: LiveSessionIdentity = { ...held, title, ...(description ? { description } : {}) };
    const revision = this.dirtyRevision;
    const checkpoint = {
      ...(await this.capture(nextIdentity)),
      savedAt,
      updatedAt: savedAt
    };
    this.emitSessionSaveStatus({ sessionId, status: 'saving' });
    try {
      const summary = await this.writeNamedWithRollingRecovery(sessionId, checkpoint, revision);
      if (!this.pendingRollingMirror && this.dirtyRevision <= revision) {
        this.emitSessionSaveStatus({ sessionId, status: 'saved' });
      }
      return summary;
    } catch (error) {
      await this.reportSaveError(sessionId, error, revision);
      throw error;
    }
  }

  private async writeNamedWithRollingRecovery(
    sessionId: string,
    checkpoint: WorkshopPersistedSessionV2,
    savedRevision = this.dirtyRevision
  ): Promise<WorkshopStoredSessionSummary> {
    let summary: WorkshopStoredSessionSummary;
    let fileRevision: string | undefined;
    this.pendingRollingMirror = undefined;
    this.localWorkPending = true;
    try {
      summary = await this.store.updateNamed(
        sessionId, checkpoint, this.requireAcceptedNamedCheckpoint(sessionId), (written) => { fileRevision = written; }
      );
    } catch (namedError) {
      // Authority and durability are separate: preserve live work without
      // advancing the named baseline or reporting the named save as complete.
      // D6c: a refused room keeps its work in its own recovery session, never relying on current.json.
      let recoveryError: unknown;
      let preserved: WorkshopPersistedSessionV2 | undefined;
      if (isWorkshopNamedSaveRefusal(namedError)) {
        try {
          preserved = await this.recoveryCopy.keep(checkpoint, checkpoint.title);
          this.rememberCloseAlternative(preserved, savedRevision);
        } catch (error) {
          recoveryError = error;
        }
      }
      try {
        await this.store.writeCurrent({ ...checkpoint, ...this.identity });
      } catch (rollingError) {
        if (!preserved && !recoveryError && rollingError instanceof WorkshopRollingCheckpointConflictError) {
          preserved = await this.recoveryCopy.keep(checkpoint, checkpoint.title, 'rolling');
          this.rememberCloseAlternative(preserved, savedRevision);
        }
        if (preserved) {
          throw new FailedRollingSave(`${this.errorMessage(namedError)} Rolling checkpoint: ${this.errorMessage(rollingError)} Your changes are in Sessions under "${preserved.title}".`, rollingError);
        }
        throw new Error(
          `${this.errorMessage(namedError)} Local recovery also failed: ${this.errorMessage(rollingError)}`
        );
      }
      if (recoveryError) {
        throw new Error(`${this.errorMessage(namedError)} Its recovery session could not be written: ${this.errorMessage(recoveryError)}`);
      }
      throw namedError;
    }
    await this.acceptNamedWrite(checkpoint, savedRevision, fileRevision);
    return summary;
  }

  /**
   * A named write landed: it becomes this room's accepted checkpoint. `fileRevision` is the revision of the bytes
   * this very write landed, as its store call reported them (the followed file's fast path, ADR 2026-12-09 D3);
   * without one, the next check compares the checkpoint itself (PR #445 release review P3-3).
   */
  private async acceptNamedWrite(
    checkpoint: WorkshopPersistedSessionV2,
    savedRevision: number,
    fileRevision?: string
  ): Promise<void> {
    this.acceptedNamedCheckpoint = checkpoint;
    this.store.acceptNamedRevision?.(checkpoint.sessionId, fileRevision);
    this.recoveryCopy.end();
    this.writtenRevision = Math.max(this.writtenRevision, savedRevision);
    if (this.dirtyRevision <= savedRevision) {
      this.localWorkPending = false;
    }
    this.identity = {
      sessionId: checkpoint.sessionId, title: checkpoint.title, createdAt: checkpoint.createdAt,
      ...(checkpoint.description ? { description: checkpoint.description } : {})
    };
    // Named durability is complete even if its rolling mirror needs a retry.
    await this.scheduleRollingMirror(checkpoint);
  }

  /** Tabs D9. Observe only the typed failure and keep all file evidence on the host. */
  private async reportSaveError(sessionId: string, error: unknown, dirty: number, detail = this.errorMessage(error)): Promise<void> {
    const typed = error instanceof WorkshopRollingCheckpointRecoveryRequiredError ||
      (error instanceof FailedRollingSave && error.rollingError instanceof WorkshopRollingCheckpointRecoveryRequiredError);
    if (typed && this.roomId === PRIMARY_WORKSHOP_ROOM_ID && this.closeAlternative && dirty === this.dirtyRevision) {
      const roomRevision = this.session.readRoomRevision();
      const instance = this.openRoomInstance();
      const evidence = await this.store.primaryRecovery?.observe().catch(() => undefined);
      if (dirty !== this.dirtyRevision || sessionId !== this.identity.sessionId ||
          instance !== this.openRoomInstance() || roomRevision !== this.session.readRoomRevision()) { return; }
      if (evidence && !this.workspaceChangedSinceLoad()) {
        const offerId = randomUUID();
        this.rollingOffer = { offerId, roomRevision, sessionId, instance, dirty, evidence, expiresAt: this.now().getTime() + 300_000 };
        this.emitSessionSaveStatus({
          sessionId, status: 'error', error: 'A previous save stalled. Your latest changes are in Sessions.',
          rollingRecovery: { offerId, roomRevision, copyOnly: !evidence.owner }
        });
        return;
      }
    }
    this.emitSessionSaveStatus({ sessionId, status: 'error', error: detail });
  }

  async recoverPrimaryRolling(request: { offerId: string; roomRevision: number }, runActive: () => boolean): Promise<string> {
    const evidence = await this.serializeSessionOperation(async () => {
      const offer = this.rollingOffer;
      if (!offer || offer.offerId !== request.offerId || request.roomRevision !== offer.roomRevision) {
        throw new PrimaryRecoveryStopped('This recovery offer changed. Review the latest save notice.');
      }
      const current = () => this.rollingOffer === offer && this.roomId === PRIMARY_WORKSHOP_ROOM_ID &&
        !this.workspaceChangedSinceLoad() && offer.sessionId === this.identity.sessionId &&
        offer.roomRevision === this.session.readRoomRevision() && offer.instance === this.openRoomInstance() &&
        offer.dirty === this.dirtyRevision && this.now().getTime() < offer.expiresAt && !runActive();
      if (runActive()) { throw new PrimaryRecoveryStopped('Wait for the reply, context wizard or paid search to finish.'); }
      if (!current()) { throw new PrimaryRecoveryStopped('This recovery offer expired or the room changed. Try saving again.'); }
      await this.store.primaryRecovery.confirm(offer.evidence, current, async () => {
        const alt = this.closeAlternative;
        if (!alt || alt.revision !== offer.dirty || alt.sourceId !== offer.sessionId || !current()) {
          throw new PrimaryRecoveryStopped('The open room changed. Try saving again.');
        }
        const disk = await this.readNamedCheckpoint(alt.checkpoint.sessionId);
        if (!disk || needsCheckpointRecovery(disk) || !hasSameWorkshopCheckpoint(disk.session, alt.checkpoint)) {
          throw new PrimaryRecoveryStopped('Workshop could not verify your latest changes in Sessions. The stalled claim was kept.');
        }
      });
      if (this.rollingOffer === offer) {
        this.rollingOffer = undefined;
        if (!offer.evidence.owner) {
          this.emitSessionSaveStatus({ sessionId: offer.sessionId, status: 'error',
            error: 'Use Reopen Closed Workshop Room… to find the copy. The original save is still blocked.' });
        }
      }
      return offer.evidence;
    });
    if (!evidence.owner) { return 'Workshop kept a copy. It could not safely clear the original save claim.'; }
    // A new autosave waits for the session queue, so start the retry only after leaving it.
    await this.flush();
    if (this.hasPendingWrite() || this.lastSessionSaveStatus?.status === 'error') {
      throw new PrimaryRecoveryStopped('Workshop cleared the stalled claim and kept your work. Autosave still needs attention.');
    }
    return evidence.copy
      ? 'Autosave resumed. Use Reopen Closed Workshop Room… to find the previous checkpoint.'
      : 'Autosave resumed. Your recovery session is still in Sessions.';
  }

  private emitSessionSaveStatus(event: WorkshopSessionSaveStatus): void {
    if (event.rollingRecovery?.offerId !== this.rollingOffer?.offerId) { this.rollingOffer = undefined; }
    if (event.status === 'saved') { this.initialBranchCheckpoint = undefined; }
    this.lastSessionSaveStatus = { ...event };
    this.sessionSaveStatusListeners.forEach((listener) => listener({ ...event }));
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  /**
   * The aggregate hydrated at activation belongs to exactly one workspace
   * identity. A later root change cannot silently retarget that live room's
   * autosave; the extension host must be reloaded to establish a new owner.
   */
  private assertAcceptedWorkspace(): void {
    if (this.workspaceChangedSinceLoad()) {
      throw new WorkshopWorkspaceChangedError();
    }
  }

  /** The one accepted-workspace rule, shared by every operation and `recallScope()`. */
  private workspaceChangedSinceLoad(): boolean {
    const current = this.store.availability();
    if (this.acceptedWorkspaceRoot !== undefined) {
      return !current.available || current.rootPath !== this.acceptedWorkspaceRoot;
    }
    return this.initialUnavailableReason !== undefined &&
      (current.available || current.reason !== this.initialUnavailableReason);
  }

  private protectCurrentCheckpoint(error: unknown, reason: string): void {
    const details = this.errorMessage(error);
    this.currentCheckpointError = details;
    this.outputChannel.appendLine(
      `[WorkshopSessionPersistence] Autosave stopped because the workspace identity changed ` +
      `(reason=${reason}): ${details}`
    );
  }
}
