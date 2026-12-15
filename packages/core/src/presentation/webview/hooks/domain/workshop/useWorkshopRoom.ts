/**
 * useWorkshopRoom — room-state presentation owner for the Workshop editor tab (ADR 2026-07-03;
 * Sprint 2 session spine, Sprint 3 multi-turn). Mirrors WorkshopRoomHandler, the
 * 12th domain.
 *
 * The hook RENDERS the session; it never owns it. Host-side
 * WorkshopSessionService is the aggregate of record: on mount the hook
 * requests a snapshot (reload-safe rehydration), WORKSHOP_TURN increments the
 * thread live, WORKSHOP_SESSION_STATE reconciles it, and streaming chunks
 * under `domain: 'workshop'` paint the in-flight run. Sprint 3 adds the
 * composer actions: sendMessage continues the retained conversation,
 * cancelRun aborts the in-flight stream, pinFromFile asks the host to seed
 * the excerpt from a file picker.
 *
 * Live-run identity is ONE concept (PR #67 review #8, Parker):
 * `{ requestId, phase }` — `phase: 'streaming'` while the wire is open,
 * `'settled'` in the window between STREAM_COMPLETE and the assistant turn
 * landing (the bubble keeps painting so the thread never flashes empty).
 * It lives in state (drives rendering) with a ref mirror updated through a
 * single setter, so message handlers read current values without stale
 * closures (StrictMode-safe). `currentRequestId` is DERIVED from it.
 */

import * as React from 'react';
import { useVSCodeApi } from '../../useVSCodeApi';
import { useStreaming } from '../../useStreaming';
import { MessageType } from '@shared/types';
import { createCancelRequestMessage } from '@shared/streamingCancelMessages';
import {
  DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
  DEFAULT_WORKSHOP_WRITER_PROFILE,
  DEFAULT_WORKSHOP_WEB_RESEARCH_SETTINGS,
  ErrorMessage,
  StatusMessage,
  StreamChunkMessage,
  StreamCompleteMessage,
  StreamStartedMessage,
  ConfiguredResourceRef,
  WorkshopContextAttachmentContentMessage,
  WorkshopRemoveAllContextAttachmentsResultMessage,
  WorkshopContextAttachmentSnapshot,
  ConfiguredResourceEntry,
  WorkshopContextCatalogMessage,
  WorkshopContextSearchResultsMessage,
  ConfiguredResourceSearchResults,
  WorkshopConversationDegradation,
  WorkshopConversationBehavior,
  WorkshopEffectiveModel,
  WorkshopExcerptSnapshot,
  WorkshopExcerptSource,
  WorkshopMessageAttachmentSnapshot,
  WorkshopChatTarget,
  WorkshopComposerDraftRestoredMessage,
  WorkshopSendAcknowledgedMessage,
  WorkshopPersonaId,
  WorkshopPersonaGuestSnapshot,
  WorkshopSelectableSessionScope,
  WorkshopSessionScope,
  WorkshopSessionStateMessage,
  WorkshopSetModelPinMessage,
  WorkshopUnpinMode,
  WorkshopToolSidecarSnapshot,
  WorkshopToolId,
  WorkshopTodoAction,
  WorkshopTodoItem,
  WorkshopTurnRewindability,
  WorkshopTurn,
  WorkshopTurnMessage,
  WorkshopWriterProfile,
  WorkshopWebResearchSettings,
  WorkshopProjectMemoryMode,
  coerceWorkshopProjectMemoryMode,
  WorkshopFileEditsMode,
  WorkshopRoomStart,
  WorkshopSessionDescriptionView,
  coerceWorkshopFileEditsMode,
  WorkshopStandingDirectiveSummary,
  coerceWorkshopConversationBehavior,
  coerceWorkshopWriterProfile,
  coerceWorkshopWebResearchSettings
} from '@messages';
import { LabeledContextBudgetSnapshot } from '@messages';
import type { WorkshopModelsBeforeWindow } from '@shared/workshop/workshopModelSlices';

/**
 * One attachment body, fetched on demand for the Edit/Preview sheet (Sprint 13A
 * §7). Attachment content is prompt-bearing host state under a shared 100,000-word
 * budget, so it deliberately does not ride every session snapshot.
 */
export interface WorkshopAttachmentContentState {
  id: string;
  content?: string;
  error?: string;
  canOpenInEditor: boolean;
}

/** The one live-run tracker (PR #67 review #8). */
interface LiveRun {
  requestId: string;
  /** 'streaming' = wire open; 'settled' = complete, awaiting the assistant turn. */
  phase: 'streaming' | 'settled';
  personaReply?: StreamStartedMessage['payload']['personaReply'];
}

export interface WorkshopRoomState {
  /** True once the first host snapshot has arrived (gate for "empty" UI). */
  sessionReady: boolean;
  /** Persistence is host truth; a false value is an explicit workspace policy, never a silent fallback. */
  persistenceAvailable: boolean;
  persistenceUnavailableReason?: 'no-workspace' | 'multi-root';
  currentCheckpointProtected: boolean;
  currentCheckpointError?: string;
  /** Affected logical persona keys when a persisted archive used T2 recovery. */
  degradedConversationKeys: string[];
  degradedConversations: WorkshopConversationDegradation[];
  excerpt: WorkshopExcerptSnapshot | null;
  /**
   * Explicit session scope (Sprint 13A §1). EVERY surface keys off this —
   * center view, header meta, composer, rail — so nothing has to guess what
   * kind of room this is from whether `excerpt` happens to be set.
   */
  scope: WorkshopSessionScope;
  /** The passage set aside for an open conversation; re-pinnable, never deleted. */
  shelvedExcerpt: WorkshopExcerptSnapshot | null;
  /** True when a shelved passage still has to be withdrawn from the host. */
  /**
   * The scope lock (ADR 2026-07-25): true once ANY participant holds a
   * conversation. Every surface offering to change the session path must hide
   * that offer once this is true and point at a new session instead.
   */
  roomHasMemory: boolean;
  /** Attachment bodies fetched on demand for the Edit/Preview sheet. */
  attachmentContent: WorkshopAttachmentContentState | null;
  contextAttachments: WorkshopContextAttachmentSnapshot[];
  /** Only a host snapshot of the whole ledger may offer bulk removal. */
  freshContext: boolean;
  removingAllContext: boolean;
  removeAllContextNotice: string;
  /** Host identity of this room generation; changes when the room is replaced. */
  roomRevision: number;
  /** Host count of prompt-bearing context changes in this room; never content. */
  contextRevision: number;
  /** Staged one-shot attachments for the writer's next message (Phase 6B). */
  pendingMessageAttachments: WorkshopMessageAttachmentSnapshot[];
  /** Active host-owned prose directives for the standing rail. */
  standingDirectives: WorkshopStandingDirectiveSummary[];
  contextPending: boolean;
  /** Configured resource catalog for the Context Selector; null until requested. */
  contextCatalog: ConfiguredResourceEntry[] | null;
  /** Latest content-search results for the Context Selector, if any. */
  contextSearch: ConfiguredResourceSearchResults | null;
  /** True while the Context wizard streams under 'workshop-context'. */
  wizardRunning: boolean;
  turns: WorkshopTurn[];
  /**
   * The host's Rewind verdicts for the eligible bubbles in `turns` (ADR
   * 2026-09-30 §4). Rendered, never re-derived: the host re-checks anyway.
   */
  turnRewindability: Readonly<Record<string, WorkshopTurnRewindability>>;
  /** The snapshot's model-slice seed (ADR 2026-11-03 D8); undefined when nothing was cut. */
  modelsBeforeWindow?: WorkshopModelsBeforeWindow;
  /**
   * Turns held host-side but not present in this webview (a bounded snapshot
   * window bit on reload of a marathon thread). 0 in normal operation.
   */
  hiddenTurns: number;
  /** True when the permanent host has started its retained conversation. */
  hasHostConversation: boolean;
  /** Selected permanent host; restored from the host snapshot on reload. */
  selectedPersonaId: WorkshopPersonaId;
  /** Explicit direct-tool mode, or ordinary host routing. */
  chatTarget: WorkshopChatTarget;
  /**
   * The room's COMMITTED conversation behavior (ADR 2026-07-20 §3) — host
   * truth mirrored from the session snapshot, never a webview draft. The
   * composer chip and modal read this; edits live in modal-local draft state
   * until the host round-trips the applied object.
   */
  conversationBehavior: WorkshopConversationBehavior;
  /** Global profile mirrored beside, never inside, the host session snapshot. */
  writerProfile: WorkshopWriterProfile;
  webResearch: WorkshopWebResearchSettings;
  /** The global project-memory mode (ADR 2026-11-04 D8): the Memory tab's draft starts from it. */
  projectMemoryMode: WorkshopProjectMemoryMode;
  /** The global suggested-file-edits mode (ADR 2026-11-05 D11): the Behavior tab's draft starts from it. */
  fileEditsMode: WorkshopFileEditsMode;
  /** When the open room started, in its own zone (#3's N2); absent until the host's first state. */
  roomStart?: WorkshopRoomStart;
  /** The open room's topics and changes, as the host derived them (ADR 2026-12-04 D3); the Save sheet reads it. */
  roomDescription?: WorkshopSessionDescriptionView;
  /** Public metadata for the latest retained sidecar per tool. */
  toolSidecars: WorkshopToolSidecarSnapshot[];
  /** Explicitly invited persona guests, including disposed history markers. */
  personaGuests: WorkshopPersonaGuestSnapshot[];
  effectiveModel?: WorkshopEffectiveModel;
  modelPinAnnouncement: string;
  contextBudget?: LabeledContextBudgetSnapshot;
  todos: WorkshopTodoItem[];
  /** True when the composer can message the host or selected direct sidecar. */
  canMessage: boolean;
  /** Host selection becomes immutable once a host run/conversation exists. */
  isPersonaSelectionLocked: boolean;
  /** Last selected tool/lens, retained after completion for reload restore. */
  selectedToolId: WorkshopToolId | null;
  /** Tool of the in-flight run (host truth via session state / live events). */
  activeToolId: WorkshopToolId | null;
  /** True while a run is in flight (tool palette disables on this). */
  isRunning: boolean;
  statusMessage: string;
  tickerMessage: string;
  errorMessage: string;
  // Streaming state for the live turn
  isStreaming: boolean;
  isBuffering: boolean;
  streamingContent: string;
  streamingPersonaReply?: LiveRun['personaReply'];
  streamingChunkCount: number;
  streamingElapsedMs: number;
  streamingInitialLatencyMs?: number;
  streamingChunksPerSecond: number;
  currentRequestId: string | null;
  /** One-shot composer seed for starters and transient-send recovery. */
  composerDraftSeed?: { text: string; token: number; keepDraft?: boolean };
}

export interface WorkshopRoomActions {
  pinExcerpt: (text: string, source?: WorkshopExcerptSource) => void;
  pinFromFile: () => void;
  rereadExcerpt: () => void;
  addContextText: (text: string) => void;
  addContextFile: () => void;
  refreshContextFiles: () => void;
  removeContextAttachment: (id: string) => void;
  removeAllContextAttachments: () => void;
  handleRemoveAllContextResult: (message: WorkshopRemoveAllContextAttachmentsResultMessage) => void;
  updateContextText: (id: string, text: string) => void;
  requestContextAttachment: (id: string) => void;
  openContextAttachmentFile: (id: string) => void;
  clearAttachmentContent: () => void;
  setSessionScope: (scope: WorkshopSelectableSessionScope) => void;
  /**
   * Choose the passage path with the carried passage. For a file-backed one
   * the host reads the file first, so the room starts on its current text.
   */
  continueWithExcerpt: () => void;
  repinExcerpt: () => void;
  requestContextCatalog: () => void;
  searchContextResources: (query: string) => void;
  clearContextSearch: () => void;
  addContextResources: (items: ConfiguredResourceRef[]) => void;
  attachMessageResources: (items: ConfiguredResourceRef[]) => void;
  attachMessageFile: () => void;
  removeMessageAttachment: (id: string) => void;
  setExcerptResource: (item: ConfiguredResourceRef) => void;
  runContextWizard: () => void;
  cancelContextWizard: () => void;
  handleContextCatalog: (message: WorkshopContextCatalogMessage) => void;
  handleContextAttachmentContent: (message: WorkshopContextAttachmentContentMessage) => void;
  handleContextSearchResults: (message: WorkshopContextSearchResultsMessage) => void;
  runTool: (toolId: WorkshopToolId) => void;
  quickAction: (toolId: WorkshopToolId, reportTurnId: string, label: string) => void;
  /** `selectedText`: the snapshot the composer's live Selected Text pill showed and the room it was drawn in, when it rides this send. */
  submissionPending: boolean;
  sendMessage: (text: string, selectedText?: { snapshotId: string; roomRevision: number }, attachmentRoomRevision?: number, onSubmitted?: (id: string, roomRevision: number) => void) => boolean;
  /** True when it answers the send still pending: the only answer a line under the composer may take (PR #449 P3-6). */
  handleSendAcknowledged: (message: WorkshopSendAcknowledgedMessage) => boolean;
  seedComposerDraft: (text: string, keepDraft?: boolean) => void;
  selectPersona: (personaId: WorkshopPersonaId) => void;
  inviteGuest: (personaId: WorkshopPersonaId, openingMessage: string) => void;
  dismissGuest: (personaId: WorkshopPersonaId) => void;
  setChatTarget: (target: WorkshopChatTarget) => void;
  setConversationSettings: (
    behavior: WorkshopConversationBehavior,
    writerProfile: WorkshopWriterProfile,
    webResearch?: WorkshopWebResearchSettings,
    projectMemoryMode?: WorkshopProjectMemoryMode,
    fileEditsMode?: WorkshopFileEditsMode
  ) => void;
  todoAction: (action: WorkshopTodoAction) => void;
  cancelRun: () => void;
  requestSession: () => void;
  setModelPinned: (pinned: boolean, unpinMode?: WorkshopUnpinMode, pick?: WorkshopSetModelPinMessage['payload']['pick']) => void;
  clearError: () => void;
  handleSessionState: (message: WorkshopSessionStateMessage) => void;
  handleTurn: (message: WorkshopTurnMessage) => void;
  handleComposerDraftRestored: (message: WorkshopComposerDraftRestoredMessage) => void;
  handleStreamStarted: (message: StreamStartedMessage) => void;
  handleStreamChunk: (message: StreamChunkMessage) => void;
  handleStreamComplete: (message: StreamCompleteMessage) => void;
  handleStatusMessage: (message: StatusMessage) => void;
  handleErrorMessage: (message: ErrorMessage) => void;
}

/**
 * Intentionally empty: the session IS host state (the sprint's core
 * invariant), so persisting turns webview-side would only shadow the
 * aggregate with a stale copy. The empty `persistedState` keeps the
 * tripartite hook shape every sibling hook honors.
 */
export type WorkshopRoomPersistence = Record<string, never>;

export interface WorkshopRoomThreadSnapshot {
  turns: WorkshopTurn[];
  modelsBeforeWindow?: WorkshopModelsBeforeWindow;
  totalTurns: number;
  errorMessage: string;
}

/** One-way seam consumed by useWorkshopSessions for optimistic room replacement. */
export interface WorkshopRoomReplacementPort {
  clearStatus: () => void;
  beginReplacement: () => WorkshopRoomThreadSnapshot;
  restoreReplacement: (snapshot: WorkshopRoomThreadSnapshot) => void;
}

export type UseWorkshopRoomReturn = WorkshopRoomState & WorkshopRoomActions & {
  replacementPort: WorkshopRoomReplacementPort;
  persistedState: WorkshopRoomPersistence;
};

export const useWorkshopRoom = (receiver?: string): UseWorkshopRoomReturn => {
  const vscode = useVSCodeApi();
  const streaming = useStreaming();

  const [sessionReady, setSessionReady] = React.useState(false);
  const [persistenceAvailable, setPersistenceAvailable] = React.useState(true);
  const [persistenceUnavailableReason, setPersistenceUnavailableReason] = React.useState<
    'no-workspace' | 'multi-root' | undefined
  >();
  const [currentCheckpointProtected, setCurrentCheckpointProtected] = React.useState(false);
  const [currentCheckpointError, setCurrentCheckpointError] = React.useState<string>();
  const [degradedConversationKeys, setDegradedConversationKeys] = React.useState<string[]>([]);
  const [degradedConversations, setDegradedConversations] =
    React.useState<WorkshopConversationDegradation[]>([]);
  const [excerpt, setExcerpt] = React.useState<WorkshopExcerptSnapshot | null>(null);
  const [scope, setScopeState] = React.useState<WorkshopSessionScope>(null);
  const [participantSubjectReady, setParticipantSubjectReady] = React.useState(false);
  const [shelvedExcerpt, setShelvedExcerpt] = React.useState<WorkshopExcerptSnapshot | null>(null);
  const [roomHasMemory, setRoomHasMemory] = React.useState(false);
  const [attachmentContent, setAttachmentContent] =
    React.useState<WorkshopAttachmentContentState | null>(null);
  const [contextAttachments, setContextAttachments] = React.useState<WorkshopContextAttachmentSnapshot[]>([]);
  const [freshContext, setFreshContext] = React.useState(false);
  const [removeAllContextNotice, setRemoveAllContextNotice] = React.useState('');
  const [removingAllContext, setRemovingAllContext] = React.useState(false);
  const pendingRemoveAll = React.useRef<string>();
  const removeAllIds = React.useRef({ prefix: `remove-context-${Math.random().toString(36).slice(2)}`, next: 0 });
  const [roomRevision, setRoomRevision] = React.useState(0);
  const [contextRevision, setContextRevision] = React.useState(0);
  const [pendingMessageAttachments, setPendingMessageAttachments] = React.useState<WorkshopMessageAttachmentSnapshot[]>([]);
  const [standingDirectives, setStandingDirectives] =
    React.useState<WorkshopStandingDirectiveSummary[]>([]);
  const [contextPending, setContextPending] = React.useState(false);
  const [contextCatalog, setContextCatalog] = React.useState<ConfiguredResourceEntry[] | null>(null);
  const [wizardRun, setWizardRun] = React.useState<string | null>(null);
  const [contextSearch, setContextSearch] = React.useState<ConfiguredResourceSearchResults | null>(null);
  const [turns, setTurns] = React.useState<WorkshopTurn[]>([]);
  const [turnRewindability, setTurnRewindability] =
    React.useState<Readonly<Record<string, WorkshopTurnRewindability>>>({});
  const [totalTurns, setTotalTurns] = React.useState(0);
  const [modelsBeforeWindow, setModelsBeforeWindow] =
    React.useState<WorkshopModelsBeforeWindow | undefined>(undefined);
  const [hasHostConversation, setHasHostConversation] = React.useState(false);
  const [selectedPersonaId, setSelectedPersonaId] = React.useState<WorkshopPersonaId>('jill');
  const [chatTarget, setChatTargetState] = React.useState<WorkshopChatTarget>({ kind: 'host' });
  const [conversationBehavior, setConversationBehaviorState] =
    React.useState<WorkshopConversationBehavior>({ ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR });
  const [writerProfile, setWriterProfile] =
    React.useState<WorkshopWriterProfile>({ ...DEFAULT_WORKSHOP_WRITER_PROFILE });
  const [webResearch, setWebResearch] =
    React.useState<WorkshopWebResearchSettings>({ ...DEFAULT_WORKSHOP_WEB_RESEARCH_SETTINGS });
  const [projectMemoryMode, setProjectMemoryMode] = React.useState<WorkshopProjectMemoryMode>('off');
  const [fileEditsMode, setFileEditsMode] = React.useState<WorkshopFileEditsMode>(coerceWorkshopFileEditsMode(undefined));
  const [roomStart, setRoomStart] = React.useState<WorkshopRoomStart>();
  const [roomDescription, setRoomDescription] = React.useState<WorkshopSessionDescriptionView>();
  const [toolSidecars, setToolSidecars] = React.useState<WorkshopToolSidecarSnapshot[]>([]);
  const [personaGuests, setPersonaGuests] = React.useState<WorkshopPersonaGuestSnapshot[]>([]);
  const [effectiveModel, setEffectiveModel] = React.useState<WorkshopEffectiveModel>();
  const [modelPinAnnouncement, setModelPinAnnouncement] = React.useState('');
  const modelPinIntent = React.useRef<{ pinned: boolean; effectiveModelId: string }>();
  const [contextBudget, setContextBudget] = React.useState<LabeledContextBudgetSnapshot | undefined>();
  const [todos, setTodos] = React.useState<WorkshopTodoItem[]>([]);
  const [selectedToolId, setSelectedToolId] = React.useState<WorkshopToolId | null>(null);
  const [activeToolId, setActiveToolId] = React.useState<WorkshopToolId | null>(null);
  const [statusMessage, setStatusMessage] = React.useState('');
  const [tickerMessage, setTickerMessage] = React.useState('');
  const [errorMessage, setErrorMessage] = React.useState('');
  const [composerDraftSeed, setComposerDraftSeed] = React.useState<{
    text: string;
    token: number;
    keepDraft?: boolean;
  }>();
  const composerDraftTokenRef = React.useRef(0);
  const activeSubmissionId = React.useRef<string>();
  // A room change unlocks this panel's composer. Its submitted text stays here until the host settles that send.
  const submittedDrafts = React.useRef(new Map<string, { room: number; text: string }>());
  const submissionIds = React.useRef({ prefix: `send-${Math.random().toString(36).slice(2)}`, next: 0 });
  const [submissionPending, setSubmissionPending] = React.useState(false);
  const currentRoom = React.useRef(0);

  // The single live-run tracker: state drives rendering, the ref mirror lets
  // handlers compare without stale closures (StrictMode double-invokes state
  // updaters, so comparisons stay OUT of them). One setter keeps the pair in
  // lockstep — there is exactly one write path.
  const [liveRun, setLiveRunState] = React.useState<LiveRun | null>(null);
  const liveRunRef = React.useRef<LiveRun | null>(null);
  const setLiveRun = React.useCallback((next: LiveRun | null) => {
    liveRunRef.current = next;
    setLiveRunState(next);
  }, []);

  const post = React.useCallback(
    (type: MessageType, payload: unknown) => {
      vscode.postMessage({
        type,
        source: 'webview.workshop',
        payload,
        timestamp: Date.now()
      });
    },
    [vscode]
  );

  const setModelPinned = React.useCallback((
    pinned: boolean, unpinMode?: WorkshopUnpinMode, pick?: WorkshopSetModelPinMessage['payload']['pick']
  ) => {
    if (!effectiveModel || (pick ? !effectiveModel.pinned : effectiveModel.pinned === pinned)) {
      return;
    }
    const { modelId, settingModelId, serviceTier, reasoningEffort, settingServiceTier, settingReasoningEffort } = effectiveModel;
    modelPinIntent.current = pick?.preferences ? undefined : {
      pinned, effectiveModelId: pick?.modelId ?? (pinned ? modelId : settingModelId)
    };
    setModelPinAnnouncement('');
    const payload: WorkshopSetModelPinMessage['payload'] = {
      roomRevision, pinned, modelId, settingModelId, serviceTier, reasoningEffort, settingServiceTier, settingReasoningEffort,
      ...(pick && { pick }),
      ...(!pinned && unpinMode && { unpinMode })
    };
    post(MessageType.WORKSHOP_SET_MODEL_PIN, payload);
  }, [effectiveModel, post, roomRevision]);

  // Actions (webview → extension)

  const pinExcerpt = React.useCallback(
    (text: string, source?: WorkshopExcerptSource) => {
      post(MessageType.WORKSHOP_SET_EXCERPT, { text, source });
    },
    [post]
  );

  const pinFromFile = React.useCallback(() => {
    post(MessageType.WORKSHOP_PICK_EXCERPT_FILE, {});
  }, [post]);

  const rereadExcerpt = React.useCallback(() => {
    post(MessageType.WORKSHOP_REREAD_EXCERPT, {});
  }, [post]);

  const addContextText = React.useCallback((text: string) => {
    post(MessageType.WORKSHOP_ADD_CONTEXT_TEXT, { text });
  }, [post]);

  const addContextFile = React.useCallback(() => {
    post(MessageType.WORKSHOP_ADD_CONTEXT_FILE, {});
  }, [post]);

  const refreshContextFiles = React.useCallback(() => {
    post(MessageType.WORKSHOP_REFRESH_CONTEXT_FILES, {});
  }, [post]);

  const removeContextAttachment = React.useCallback((id: string) => {
    post(MessageType.WORKSHOP_REMOVE_CONTEXT_ATTACHMENT, { id });
  }, [post]);

  const removeAllContextAttachments = () => {
    if (!freshContext || !contextAttachments.length || currentRoom.current !== roomRevision || pendingRemoveAll.current) {
      return;
    }
    const requestId = `${removeAllIds.current.prefix}-${++removeAllIds.current.next}`;
    pendingRemoveAll.current = requestId;
    setRemovingAllContext(true);
    setRemoveAllContextNotice('');
    try {
      post(MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS, { requestId, roomRevision, contextRevision });
    } catch {
      pendingRemoveAll.current = undefined;
      setRemovingAllContext(false);
      setRemoveAllContextNotice("Couldn't send the request. Try Remove all again.");
    }
  };

  const handleRemoveAllContextResult = ({ payload }: WorkshopRemoveAllContextAttachmentsResultMessage) => {
    if (!pendingRemoveAll.current || payload.roomRevision !== currentRoom.current || pendingRemoveAll.current !== payload.requestId) {
      return;
    }
    pendingRemoveAll.current = undefined;
    setRemovingAllContext(false);
    setRemoveAllContextNotice(payload.message);
  };

  const updateContextText = React.useCallback((id: string, text: string) => {
    post(MessageType.WORKSHOP_UPDATE_CONTEXT_TEXT, { id, text });
  }, [post]);

  /**
   * Ask for one attachment's body. The pending marker carries the id so a
   * stale reply for a previously opened pill cannot paint into the sheet the
   * writer is looking at now.
   */
  const requestContextAttachment = React.useCallback((id: string) => {
    setAttachmentContent({ id, canOpenInEditor: false });
    post(MessageType.WORKSHOP_REQUEST_CONTEXT_ATTACHMENT, { id });
  }, [post]);

  const openContextAttachmentFile = React.useCallback((id: string) => {
    post(MessageType.WORKSHOP_OPEN_CONTEXT_ATTACHMENT_FILE, { id });
  }, [post]);

  const clearAttachmentContent = React.useCallback(() => setAttachmentContent(null), []);

  const setSessionScope = React.useCallback((next: WorkshopSelectableSessionScope) => {
    setErrorMessage('');
    post(MessageType.WORKSHOP_SET_SESSION_SCOPE, { scope: next });
  }, [post]);

  // One message: the host reads the file, then chooses the path and lands the
  // read together (PR #260 F-01). Until its snapshot arrives the path stays
  // unchosen here, so the composer is not send-ready on the old passage.
  const carriedExcerptIsFileBacked = (excerpt ?? shelvedExcerpt)?.source.kind === 'file';
  const continueWithExcerpt = React.useCallback(() => {
    setErrorMessage('');
    post(
      MessageType.WORKSHOP_SET_SESSION_SCOPE,
      carriedExcerptIsFileBacked ? { scope: 'excerpt', rereadFile: true } : { scope: 'excerpt' }
    );
  }, [post, carriedExcerptIsFileBacked]);

  const repinExcerpt = React.useCallback(() => {
    setErrorMessage('');
    post(MessageType.WORKSHOP_REPIN_EXCERPT, {});
  }, [post]);

  const requestContextCatalog = React.useCallback(() => {
    post(MessageType.WORKSHOP_REQUEST_CONTEXT_CATALOG, {});
  }, [post]);

  const searchContextResources = React.useCallback((query: string) => {
    post(MessageType.WORKSHOP_SEARCH_CONTEXT_RESOURCES, { query });
  }, [post]);

  const clearContextSearch = React.useCallback(() => {
    setContextSearch(null);
  }, []);

  const addContextResources = React.useCallback((items: ConfiguredResourceRef[]) => {
    if (items.length > 0) {
      post(MessageType.WORKSHOP_ADD_CONTEXT_RESOURCES, { items });
    }
  }, [post]);

  const setExcerptResource = React.useCallback((item: ConfiguredResourceRef) => {
    post(MessageType.WORKSHOP_SET_EXCERPT_RESOURCE, item);
  }, [post]);

  const attachMessageResources = React.useCallback((items: ConfiguredResourceRef[]) => {
    if (items.length > 0) {
      post(MessageType.WORKSHOP_ATTACH_MESSAGE_RESOURCES, { items });
    }
  }, [post]);

  const attachMessageFile = React.useCallback(() => {
    post(MessageType.WORKSHOP_ATTACH_MESSAGE_FILE, {});
  }, [post]);

  const removeMessageAttachment = React.useCallback((id: string) => {
    post(MessageType.WORKSHOP_REMOVE_MESSAGE_ATTACHMENT, { id });
  }, [post]);

  const runContextWizard = React.useCallback(() => {
    post(MessageType.WORKSHOP_RUN_CONTEXT_WIZARD, {});
  }, [post]);

  const cancelContextWizard = React.useCallback(() => {
    if (wizardRun) {
      vscode.postMessage(
        createCancelRequestMessage('workshop-context', wizardRun, 'webview.workshop.context')
      );
    }
  }, [vscode, wizardRun]);

  const handleContextCatalog = React.useCallback((message: WorkshopContextCatalogMessage) => {
    setContextCatalog(message.payload.entries);
  }, []);

  const handleContextAttachmentContent = React.useCallback(
    (message: WorkshopContextAttachmentContentMessage) => {
      const { id, content, error, canOpenInEditor } = message.payload;
      setAttachmentContent((current) =>
        current?.id === id ? { id, content, error, canOpenInEditor } : current
      );
    },
    []
  );

  const handleContextSearchResults = React.useCallback((message: WorkshopContextSearchResultsMessage) => {
    setContextSearch(message.payload);
  }, []);

  const runTool = React.useCallback(
    (toolId: WorkshopToolId) => {
      setErrorMessage('');
      post(MessageType.WORKSHOP_RUN_TOOL, { toolId });
    },
    [post]
  );

  const quickAction = React.useCallback(
    (toolId: WorkshopToolId, reportTurnId: string, label: string) => {
      setErrorMessage('');
      post(MessageType.WORKSHOP_QUICK_ACTION, { toolId, reportTurnId, label });
    },
    [post]
  );

  const sendMessage = React.useCallback(
    (text: string, selectedText?: { snapshotId: string; roomRevision: number }, attachmentRoomRevision?: number,
      onSubmitted?: (id: string, roomRevision: number) => void) => {
      // The ref closes the gap before React rerenders or the host announces the running turn.
      if (activeSubmissionId.current || liveRunRef.current?.phase === 'streaming') {
        return false;
      }
      const room = selectedText?.roomRevision ?? attachmentRoomRevision ?? currentRoom.current;
      const id = `${submissionIds.current.prefix}-${++submissionIds.current.next}`;
      submittedDrafts.current.set(id, { room, text });
      activeSubmissionId.current = id;
      setSubmissionPending(true);
      setErrorMessage('');
      try {
        post(MessageType.WORKSHOP_SEND_MESSAGE, {
          text, roomRevision: room, submissionId: id, ...(selectedText && { selectedTextSnapshotId: selectedText.snapshotId })
        });
        onSubmitted?.(id, room);
        return true;
      } catch {
        submittedDrafts.current.delete(id);
        activeSubmissionId.current = undefined;
        setSubmissionPending(false);
        setErrorMessage('The message could not be sent to the Workshop.');
        return false;
      }
    },
    [post]
  );

  const seedComposerDraft = React.useCallback((text: string, keepDraft = false) => {
    composerDraftTokenRef.current += 1;
    setComposerDraftSeed({ text, token: composerDraftTokenRef.current, ...(keepDraft ? { keepDraft: true } : {}) });
  }, []);

  const handleSendAcknowledged = React.useCallback(({ payload }: WorkshopSendAcknowledgedMessage) => {
    const submission = submittedDrafts.current.get(payload.submissionId);
    if (!submission || payload.roomRevision !== submission.room) {
      return false;
    }
    submittedDrafts.current.delete(payload.submissionId);
    const pending = activeSubmissionId.current === payload.submissionId;
    if (pending) {
      activeSubmissionId.current = undefined;
      setSubmissionPending(false);
    }
    if (!payload.accepted && submission.text) {
      seedComposerDraft(submission.text, true);
    }
    return pending;
  }, [seedComposerDraft]);

  const selectPersona = React.useCallback(
    (personaId: WorkshopPersonaId) => {
      setErrorMessage('');
      post(MessageType.WORKSHOP_SELECT_PERSONA, { personaId });
    },
    [post]
  );

  const inviteGuest = React.useCallback(
    (personaId: WorkshopPersonaId, openingMessage: string) => {
      setErrorMessage('');
      post(MessageType.WORKSHOP_INVITE_GUEST, { personaId, openingMessage });
    },
    [post]
  );

  const dismissGuest = React.useCallback(
    (personaId: WorkshopPersonaId) => {
      setErrorMessage('');
      post(MessageType.WORKSHOP_DISMISS_GUEST, { personaId });
    },
    [post]
  );

  const setChatTarget = React.useCallback(
    (target: WorkshopChatTarget) => {
      setErrorMessage('');
      post(MessageType.WORKSHOP_SET_CHAT_TARGET, target);
    },
    [post]
  );

  // Deliberately NO optimistic local update (ADR 2026-07-20 §11): the chip
  // shows the committed value only, so while the handler assembles/validates
  // the system-message replacement batch the old mode stays visible. The new
  // object arrives with the next WORKSHOP_SESSION_STATE.
  const setConversationSettings = React.useCallback(
    (
      behavior: WorkshopConversationBehavior,
      profile: WorkshopWriterProfile,
      research = DEFAULT_WORKSHOP_WEB_RESEARCH_SETTINGS,
      memoryMode?: WorkshopProjectMemoryMode,
      editsMode?: WorkshopFileEditsMode
    ) => {
      setErrorMessage('');
      // A mode is sent only when the writer picked it: an omitted one is left as the host has it, never filled from
      // the mode this webview last heard, which may be stale (PR #236 F-02 re-review).
      post(MessageType.WORKSHOP_SET_CONVERSATION_SETTINGS, {
        behavior,
        writerProfile: profile,
        webResearch: research,
        ...(memoryMode !== undefined ? { projectMemory: memoryMode } : {}),
        ...(editsMode !== undefined ? { fileEdits: editsMode } : {})
      });
    },
    [post]
  );

  const todoAction = React.useCallback(
    (action: WorkshopTodoAction) => {
      setErrorMessage('');
      post(MessageType.WORKSHOP_TODO_ACTION, action);
    },
    [post]
  );

  const cancelRun = React.useCallback(() => {
    const requestId =
      liveRunRef.current?.phase === 'streaming' ? liveRunRef.current.requestId : null;
    if (requestId) {
      vscode.postMessage(createCancelRequestMessage('workshop', requestId, 'webview.workshop'));
    }
  }, [vscode]);

  const clearStatus = React.useCallback(() => {
    setStatusMessage('');
    setTickerMessage('');
  }, []);

  const beginReplacement = React.useCallback((): WorkshopRoomThreadSnapshot => {
    const snapshot = { turns: [...turns], modelsBeforeWindow, totalTurns, errorMessage };
    clearStatus();
    setErrorMessage('');
    setTurns([]);
    setModelsBeforeWindow(undefined);
    setTotalTurns(0);
    return snapshot;
  }, [clearStatus, errorMessage, modelsBeforeWindow, totalTurns, turns]);

  const restoreReplacement = React.useCallback((snapshot: WorkshopRoomThreadSnapshot) => {
    setTurns(snapshot.turns);
    setModelsBeforeWindow(snapshot.modelsBeforeWindow);
    setTotalTurns(snapshot.totalTurns);
    setErrorMessage(snapshot.errorMessage);
  }, []);

  const replacementPort = React.useMemo<WorkshopRoomReplacementPort>(() => ({
    clearStatus,
    beginReplacement,
    restoreReplacement
  }), [clearStatus, beginReplacement, restoreReplacement]);

  const requestSession = React.useCallback(() => {
    post(MessageType.WORKSHOP_REQUEST_SESSION, receiver ? { receiver } : {});
  }, [post, receiver]);

  const clearError = React.useCallback(() => {
    setErrorMessage('');
    post(MessageType.WORKSHOP_DISMISS_ERROR, {});
  }, [post]);

  // Rehydration: ask the host for the session once on mount. A reload lands
  // here too — the reply rebuilds the whole thread (ADR reload-safety).
  React.useEffect(() => {
    requestSession();
  }, [requestSession]);

  // Message handlers (extension → webview)

  const handleSessionState = React.useCallback(
    (message: WorkshopSessionStateMessage) => {
      const { session } = message.payload;
      setSessionReady(true);
      setPersistenceAvailable(message.payload.persistence.available);
      setPersistenceUnavailableReason(message.payload.persistence.unavailableReason);
      setCurrentCheckpointProtected(
        message.payload.persistence.currentCheckpointProtected === true
      );
      setCurrentCheckpointError(message.payload.persistence.currentCheckpointError);
      setDegradedConversationKeys([...message.payload.persistence.degradedConversationKeys]);
      setDegradedConversations(
        (message.payload.persistence.degradedConversations ?? []).map((entry) => ({ ...entry }))
      );
      setExcerpt(session.excerpt ?? null);
      setScopeState(session.scope);
      setParticipantSubjectReady(session.participantSubjectReady);
      setShelvedExcerpt(session.shelvedExcerpt ?? null);
      setRoomHasMemory(session.roomHasMemory);
      setFreshContext(session.hasMessages === false);
      setContextAttachments(session.contextAttachments ?? []);
      const nextRoom = session.roomRevision ?? 0;
      if (currentRoom.current !== nextRoom) {
        pendingRemoveAll.current = undefined;
        setRemovingAllContext(false);
        setRemoveAllContextNotice('');
        activeSubmissionId.current = undefined;
        setSubmissionPending(false);
        modelPinIntent.current = undefined;
        setModelPinAnnouncement('');
      }
      const nextModel = message.payload.effectiveModel;
      setEffectiveModel(nextModel);
      const intent = modelPinIntent.current;
      if (intent && nextModel?.pinned === intent.pinned && nextModel.modelId === intent.effectiveModelId) {
        modelPinIntent.current = undefined;
        setModelPinAnnouncement(intent.pinned
          ? `Pinned. This session stays on ${nextModel.label}.`
          : `Unpinned. This session follows the Workshop model setting, ${nextModel.settingLabel}.`);
      }
      currentRoom.current = nextRoom;
      setRoomRevision(nextRoom);
      setContextRevision(session.contextRevision ?? 0);
      setPendingMessageAttachments(session.pendingMessageAttachments ?? []);
      setStandingDirectives(session.standingDirectives ?? []);
      setContextPending(session.pendingHostUpdate?.context ?? false);
      setTotalTurns(session.totalTurns);
      setHasHostConversation(session.participants.host.hasConversation);
      setSelectedPersonaId(session.participants.host.personaId);
      setChatTargetState(session.participants.chatTarget);
      // Fail-closed hydration (ADR 2026-07-20 §3): an unprovable object
      // degrades to the COMPLETE approved default, never a per-field blend.
      setConversationBehaviorState(coerceWorkshopConversationBehavior(session.conversationBehavior));
      setWriterProfile(coerceWorkshopWriterProfile(message.payload.writerProfile));
      setWebResearch(coerceWorkshopWebResearchSettings(message.payload.webResearch));
      setProjectMemoryMode(coerceWorkshopProjectMemoryMode(message.payload.projectMemory));
      setFileEditsMode(coerceWorkshopFileEditsMode(message.payload.fileEdits));
      setRoomStart(message.payload.roomStart);
      setRoomDescription(message.payload.description);
      setToolSidecars(session.participants.toolSidecars);
      setPersonaGuests(session.participants.personaGuests);
      setContextBudget(session.contextBudget);
      setTodos(session.todos);
      setSelectedToolId(session.selectedToolId ?? null);
      setActiveToolId(session.activeToolId ?? null);
      // The host snapshot is authoritative. Marathon sessions deliberately
      // expose only the latest bounded window in the webview; the aggregate and
      // persisted session retain the complete ledger for future pagination.
      // A rewind arrives the same way: a shorter snapshot replaces the thread.
      setTurns(session.turns);
      setModelsBeforeWindow(session.modelsBeforeWindow);
      setTurnRewindability(session.turnRewindability ?? {});

      const activeRequestId = session.activeRequestId ?? null;
      if (activeRequestId) {
        // A run is in flight (fresh snapshot mid-run, or reload mid-run).
        // Adopt it so incoming chunks attach; pre-reload chunks are gone, but
        // the completed turn arrives whole via WORKSHOP_TURN.
        const active = liveRunRef.current;
        if (active?.requestId !== activeRequestId) {
          setLiveRun({ requestId: activeRequestId, phase: 'streaming', personaReply: session.activePersonaReply });
          streaming.startStreaming();
        } else if (!active.personaReply && session.activePersonaReply) {
          setLiveRun({ ...active, personaReply: session.activePersonaReply });
        }
      } else if (liveRunRef.current) {
        // No run in flight: this snapshot is authoritative — drop any live
        // bubble whose stream already ended (completion, error, or reset).
        setLiveRun(null);
        streaming.reset();
      }
    },
    [setLiveRun, streaming]
  );

  // totalTurns is deliberately NOT bumped here: a snapshot with the
  // authoritative count follows every host mutation, and a replay-cache dupe
  // must not inflate the hidden-turns math.
  const handleTurn = React.useCallback((message: WorkshopTurnMessage) => {
    const { turn } = message.payload;
    if (turn.kind !== 'divider') {
      setFreshContext(false);
    }
    setTurns((prev) => (prev.some((t) => t.id === turn.id) ? prev : [...prev, turn]));
  }, []);

  const handleComposerDraftRestored = React.useCallback(
    (message: WorkshopComposerDraftRestoredMessage) => {
      // The host gives text back after the composer cleared it, so the writer may have typed since:
      // the restored text never replaces that (PR #264 P2).
      seedComposerDraft(message.payload.text, true);
    },
    [seedComposerDraft]
  );

  const handleStreamStarted = React.useCallback(
    (message: StreamStartedMessage) => {
      const { domain, requestId, personaReply } = message.payload;
      if (domain === 'workshop-context') {
        setWizardRun(requestId);
        return;
      }
      if (domain !== 'workshop') {return;}
      setLiveRun({ requestId, phase: 'streaming', personaReply });
      streaming.startStreaming();
    },
    [setLiveRun, streaming]
  );

  const handleStreamChunk = React.useCallback(
    (message: StreamChunkMessage) => {
      const { domain, requestId, token } = message.payload;
      if (domain !== 'workshop') {return;}
      if (liveRunRef.current?.requestId !== requestId) {return;}
      streaming.appendToken(token);
    },
    [streaming]
  );

  const handleStreamComplete = React.useCallback(
    (message: StreamCompleteMessage) => {
      const { domain, requestId, cancelled } = message.payload;
      const active = liveRunRef.current;
      if (domain === 'workshop-context') {
        setWizardRun((current) => (current === requestId ? null : current));
        return;
      }
      if (domain !== 'workshop') {return;}
      if (active?.requestId !== requestId) {return;}

      if (cancelled) {
        // Preempted, reset, or failed — nothing more is coming for this run.
        setLiveRun(null);
        streaming.reset();
      } else {
        // Keep the bubble (full buffer) until the assistant turn lands.
        setLiveRun({ ...active, phase: 'settled' });
        streaming.endStreaming();
      }
    },
    [setLiveRun, streaming]
  );

  // Once the assistant turn for the settled stream is in the thread, the live
  // bubble would double-render the same content — retire it. Deps are the
  // turns array + the STABLE reset callback, NOT the streaming object (fresh
  // every render): keying on the object made this fire on endStreaming's own
  // render and retire the bubble before the turn arrived — a visible
  // text → spinner → turn flicker (PR #67 review #16, Blake).
  const resetStreaming = streaming.reset;
  React.useEffect(() => {
    if (liveRunRef.current?.phase === 'settled') {
      setLiveRun(null);
      resetStreaming();
    }
  }, [turns, setLiveRun, resetStreaming]);

  const handleStatusMessage = React.useCallback((message: StatusMessage) => {
    // Only this domain's status: the shared services also feed dictionary /
    // search progress to every webview, which is sidebar UI, not Workshop UI.
    if (message.source !== 'extension.workshop') {return;}
    setStatusMessage(message.payload.message);
    setTickerMessage(message.payload.tickerMessage || '');
  }, []);

  const handleErrorMessage = React.useCallback((message: ErrorMessage) => {
    const { source, message: text, details } = message.payload;
    if (typeof source !== 'string' || !source.startsWith('workshop')) {return;}
    setErrorMessage(details ? `${text} — ${details}` : text);
    setStatusMessage('');
    setTickerMessage('');
  }, []);

  // Derived (PR #67 review #8: one tracker, everything else computed).
  const currentRequestId = liveRun?.phase === 'streaming' ? liveRun.requestId : null;
  const isRunning = currentRequestId !== null || activeToolId !== null;
  const hiddenTurns = Math.max(0, totalTurns - turns.length);
  // ADR 2026-07-26: the aggregate owns subject validity. The webview combines
  // that host decision only with local readiness/run state.
  const canMessage = sessionReady
    && !isRunning
    && participantSubjectReady;
  const isPersonaSelectionLocked = hasHostConversation || isRunning;

  return {
    // State
    sessionReady,
    persistenceAvailable,
    persistenceUnavailableReason,
    currentCheckpointProtected,
    currentCheckpointError,
    degradedConversationKeys,
    degradedConversations,
    excerpt,
    scope,
    shelvedExcerpt,
    roomHasMemory,
    attachmentContent,
    contextAttachments,
    freshContext, removingAllContext, removeAllContextNotice,
    roomRevision,
    contextRevision,
    pendingMessageAttachments,
    standingDirectives,
    contextPending,
    contextCatalog,
    contextSearch,
    wizardRunning: wizardRun !== null,
    turns,
    turnRewindability,
    modelsBeforeWindow,
    hiddenTurns,
    hasHostConversation,
    selectedPersonaId,
    chatTarget,
    conversationBehavior,
    writerProfile,
    webResearch,
    projectMemoryMode,
    fileEditsMode,
    roomStart,
    roomDescription,
    toolSidecars,
    personaGuests,
    effectiveModel,
    modelPinAnnouncement,
    contextBudget,
    todos,
    canMessage,
    isPersonaSelectionLocked,
    selectedToolId,
    activeToolId,
    isRunning,
    statusMessage,
    tickerMessage,
    errorMessage,
    isStreaming: streaming.isStreaming,
    isBuffering: streaming.isBuffering,
    streamingContent: streaming.displayContent,
    streamingPersonaReply: liveRun?.personaReply,
    streamingChunkCount: streaming.chunkCount,
    streamingElapsedMs: streaming.elapsedMs,
    streamingInitialLatencyMs: streaming.initialLatencyMs,
    streamingChunksPerSecond: streaming.chunksPerSecond,
    currentRequestId,
    composerDraftSeed,
    // Actions
    pinExcerpt,
    pinFromFile,
    rereadExcerpt,
    addContextText,
    addContextFile,
    refreshContextFiles,
    removeContextAttachment,
    removeAllContextAttachments, handleRemoveAllContextResult,
    updateContextText,
    requestContextAttachment,
    openContextAttachmentFile,
    clearAttachmentContent,
    setSessionScope,
    continueWithExcerpt,
    repinExcerpt,
    requestContextCatalog,
    searchContextResources,
    clearContextSearch,
    addContextResources,
    attachMessageResources,
    attachMessageFile,
    removeMessageAttachment,
    setExcerptResource,
    runContextWizard,
    cancelContextWizard,
    handleContextCatalog,
    handleContextAttachmentContent,
    handleContextSearchResults,
    runTool,
    quickAction,
    submissionPending, sendMessage, handleSendAcknowledged,
    seedComposerDraft,
    selectPersona,
    inviteGuest,
    dismissGuest,
    setChatTarget,
    setConversationSettings,
    todoAction,
    cancelRun,
    requestSession,
    setModelPinned,
    clearError,
    handleSessionState,
    handleTurn,
    handleComposerDraftRestored,
    handleStreamStarted,
    handleStreamChunk,
    handleStreamComplete,
    handleStatusMessage,
    handleErrorMessage,

    replacementPort,

    // Persistence
    persistedState: {}
  };
};
