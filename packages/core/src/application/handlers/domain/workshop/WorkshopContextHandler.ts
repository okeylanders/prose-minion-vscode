/** Workshop context attachments, configured resources, and wizard IPC slice. */

import { WorkshopSentAttachmentRoutes } from './WorkshopSentAttachmentRoutes';
import {
  WorkshopSessionService,
  workshopTextNoteLabel
} from '@/application/services/workshop/WorkshopSessionService';
import type {
  WorkshopContextAttachmentInput,
  WorkshopContextFileRefreshInput,
  WorkshopMessageAttachment,
  WorkshopMessageAttachmentInput
} from '@/application/services/workshop/WorkshopSessionRecords';
import {
  WorkshopContextIntakeService,
  type WorkshopFileLoadResult
} from '@/application/services/workshop/WorkshopContextIntakeService';
import { scanWorkshopContextFiles } from '@/application/services/workshop/WorkshopContextFileScan';
import { searchConfiguredResourceContent } from '@/application/services/ConfiguredResourceContentSearch';
import { MessageTransport } from '@handlers/MessageHandlerContracts';
import { MessageRouter } from '@handlers/MessageRouter';
import {
  WorkshopReadInRecordLookup,
  WorkshopReadInRoutes
} from '@handlers/domain/workshop/WorkshopReadInRoutes';
import type {
  WorkshopMutationRouteRegistrar,
  WorkshopRoomEffects
} from '@handlers/domain/workshop/WorkshopRouteContracts';
import { LogSink, ShellService } from '@/platform';
import { ContextAssistantService } from '@services/analysis/ContextAssistantService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { isContextPathGroup } from '@shared/types/context';
import { countWords } from '@/utils/textUtils';
import {
  API_KEY_NOT_CONFIGURED_HEADING,
  MessageType,
  StreamCompleteMessage,
  StreamStartedMessage,
  WorkshopAddContextFileMessage,
  WorkshopAddContextResourcesMessage,
  WorkshopAddContextTextMessage,
  WorkshopAttachMessageFileMessage,
  WorkshopAttachMessageResourcesMessage,
  ConfiguredResourceEntry,
  ConfiguredResourceRef,
  WorkshopContextCatalogMessage,
  WorkshopContextSearchResultsMessage,
  WorkshopOpenContextAttachmentFileMessage,
  WorkshopRemoveContextAttachmentMessage,
  WorkshopRemoveAllContextAttachmentsMessage,
  WorkshopRemoveAllContextAttachmentsResultMessage,
  WorkshopRemoveMessageAttachmentMessage,
  WorkshopRequestContextAttachmentMessage,
  WorkshopRequestContextCatalogMessage,
  WorkshopRunContextWizardMessage,
  WorkshopSearchContextResourcesMessage,
  WorkshopUpdateContextTextMessage,
  WorkshopExcerptSource
} from '@messages';
import {
  WorkshopMessageAttachmentReads,
  WORKSHOP_MESSAGE_ATTACHMENT_ROOM_CHANGED,
  WORKSHOP_MESSAGE_ATTACHMENT_UNREADABLE
} from '@handlers/domain/workshop/WorkshopMessageAttachmentReads';
import type {
  WorkshopMessageAttachmentReadsOutcome
} from '@handlers/domain/workshop/WorkshopMessageAttachmentReads';
import { WorkshopPastedTextRoute } from './WorkshopPastedTextRoute';
import { fileURLToPath, pathToFileURL } from 'url';

let requestIdCounter = 0;
const generateRequestId = (): string =>
  `workshop-wizard-${Date.now()}-${++requestIdCounter}`;

const baseName = (filePath: string): string =>
  filePath.split(/[\\/]/).filter(Boolean).pop() ?? filePath;

/**
 * Why a context edit was refused (Sprint 13A §6). Every branch names a
 * reason the writer can act on because the sheet retains the writer's draft.
 */
const WORKSHOP_CONTEXT_EDIT_REFUSALS: Readonly<
  Record<'unknown' | 'not-editable' | 'over-budget', (remainingWords: number) => string>
> = Object.freeze({
  unknown: () => 'That context attachment is no longer attached to this session.',
  'not-editable': () =>
    'Project files stay in sync with the file on disk. Edit the file itself, or add a text note instead.',
  'over-budget': (remainingWords) =>
    `That edit exceeds the shared context budget — ${remainingWords.toLocaleString('en-US')} words are available. Trim it, or remove another attachment first.`
});

type WorkshopContextEffects = Pick<
  WorkshopRoomEffects,
  'postSessionState' | 'postTurn' | 'markDirty' | 'reportError' | 'sendStatus'
> & {
  findReadInRecord: WorkshopReadInRecordLookup;
  runRoomOperation: (work: () => Promise<void>) => Promise<void>;
  /** The wizard's run settled and freed its slot: a session-file change noted during it is checked now (ADR 2026-12-09 D6). */
  afterRunSettled?: () => void;
  /** A pill the writer removed: an unsent image may take its file with it (ADR 2026-12-09 P10). */
  messageAttachmentRemoved?: (removed: WorkshopMessageAttachment) => void;
};

/**
 * Owns Workshop's context/resource routes and the independent Context wizard
 * lifecycle. The room orchestrator retains the global router, session-state
 * envelope, session-operation gate, and central cancel route.
 */
export class WorkshopContextHandler {
  private readonly sentAttachments: WorkshopSentAttachmentRoutes;
  private wizardRun?: {
    requestId: string;
    controller: AbortController;
  };

  constructor(
    private readonly contextAssistantService: ContextAssistantService,
    private readonly session: WorkshopSessionService,
    private readonly shell: ShellService,
    private readonly contextIntakeService: WorkshopContextIntakeService,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink,
    private readonly effects: WorkshopContextEffects
  ) {
    this.sentAttachments = new WorkshopSentAttachmentRoutes(
      session, contextIntakeService, shell, postMessage, outputChannel, effects.reportError, () => this.disposed
    );
    this.readIn = new WorkshopReadInRoutes(
      contextIntakeService, shell, postMessage, outputChannel, effects.reportError, effects.findReadInRecord
    );
  }

  private readonly readIn: WorkshopReadInRoutes;
  private readonly messageAttachmentReads = new WorkshopMessageAttachmentReads();
  private disposed = false;

  registerRoutes(
    router: MessageRouter,
    registerMutation: WorkshopMutationRouteRegistrar
  ): void {
    const pastedText = new WorkshopPastedTextRoute(this.session, this.postMessage, this.effects);
    registerMutation(MessageType.WORKSHOP_STAGE_MESSAGE_TEXT,
      (message) => pastedText.handle(message), undefined, (reason, message) => { void pastedText.handle(message, reason); });
    registerMutation(MessageType.WORKSHOP_ADD_CONTEXT_TEXT, this.handleAddContextText.bind(this));
    registerMutation(MessageType.WORKSHOP_ADD_CONTEXT_FILE, this.handleAddContextFile.bind(this));
    registerMutation(
      MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS,
      this.handleRemoveAllContextAttachments.bind(this), undefined,
      (reason, message: WorkshopRemoveAllContextAttachmentsMessage) => {
        void this.handleRemoveAllContextAttachments(message, reason);
      }
    );
    registerMutation(
      MessageType.WORKSHOP_REMOVE_CONTEXT_ATTACHMENT,
      this.handleRemoveContextAttachment.bind(this)
    );
    registerMutation(
      MessageType.WORKSHOP_UPDATE_CONTEXT_TEXT,
      this.handleUpdateContextText.bind(this)
    );

    // These are reads: opening the sheet, file, or selector remains available
    // while a session save/replacement operation is in flight.
    router.register(
      MessageType.WORKSHOP_REQUEST_CONTEXT_ATTACHMENT,
      this.handleRequestContextAttachment.bind(this)
    );
    router.register(
      MessageType.WORKSHOP_OPEN_CONTEXT_ATTACHMENT_FILE,
      this.handleOpenContextAttachmentFile.bind(this)
    );
    router.register(MessageType.WORKSHOP_REQUEST_MESSAGE_ATTACHMENT, message => this.sentAttachments.read(message.payload));
    router.register(MessageType.WORKSHOP_OPEN_MESSAGE_ATTACHMENT_FILE, message => this.sentAttachments.open(message.payload));
    // Read in (ADR 2026-11-03 D4): a file a persona read, by `{ group, path }`.
    router.register(
      MessageType.WORKSHOP_REQUEST_READ_IN_RESOURCE,
      this.readIn.serveContent.bind(this.readIn)
    );
    router.register(
      MessageType.WORKSHOP_OPEN_READ_IN_RESOURCE,
      this.readIn.openBeside.bind(this.readIn)
    );
    router.register(
      MessageType.WORKSHOP_REQUEST_CONTEXT_CATALOG,
      this.handleRequestContextCatalog.bind(this)
    );
    router.register(
      MessageType.WORKSHOP_SEARCH_CONTEXT_RESOURCES,
      this.handleSearchContextResources.bind(this)
    );

    registerMutation(
      MessageType.WORKSHOP_ADD_CONTEXT_RESOURCES,
      this.handleAddContextResources.bind(this)
    );
    registerMutation(
      MessageType.WORKSHOP_ATTACH_MESSAGE_RESOURCES,
      this.handleAttachMessageResources.bind(this)
    );
    registerMutation(
      MessageType.WORKSHOP_ATTACH_MESSAGE_FILE,
      this.handleAttachMessageFile.bind(this)
    );
    registerMutation(
      MessageType.WORKSHOP_REMOVE_MESSAGE_ATTACHMENT,
      this.handleRemoveMessageAttachment.bind(this)
    );
    registerMutation(
      MessageType.WORKSHOP_RUN_CONTEXT_WIZARD,
      this.handleRunContextWizard.bind(this)
    );
  }

  isRunning(): boolean {
    return this.wizardRun !== undefined;
  }

  /**
   * Abort a matching writer-requested run without releasing its slot. The
   * run's guarded finally owns slot release and the streaming completion.
   */
  cancelRun(requestId: string): boolean {
    if (this.wizardRun?.requestId !== requestId) {
      return false;
    }
    this.outputChannel.appendLine(
      `[WorkshopContextHandler] Wizard cancel requested: ${requestId}`
    );
    this.wizardRun.controller.abort();
    return true;
  }

  /** Webview teardown may release the slot immediately after aborting it. */
  dispose(): void {
    this.disposed = true;
    if (!this.wizardRun) {
      return;
    }
    this.outputChannel.appendLine(
      `[WorkshopContextHandler] Aborting Context wizard ${this.wizardRun.requestId} on dispose`
    );
    this.wizardRun.controller.abort();
    this.wizardRun = undefined;
  }

  async handleAddContextText(message: WorkshopAddContextTextMessage): Promise<void> {
    const text = typeof message.payload?.text === 'string' ? message.payload.text.trim() : '';
    if (text.length === 0) {
      this.effects.reportError('Cannot attach empty context text.');
      return;
    }
    this.applyContextAttachment({
      kind: 'text',
      origin: 'writer',
      // Sprint 13A §6: the note's own first line is its name.
      label: workshopTextNoteLabel(text),
      content: text,
      words: countWords(text)
    });
  }

  async handleAddContextFile(_message: WorkshopAddContextFileMessage): Promise<void> {
    const room = this.session.readRoomRevision();
    const picked = await this.shell.pickFile({
      title: 'Add context from file',
      filters: { 'Text files': ['md', 'markdown', 'txt'], 'All files': ['*'] }
    });
    if (!picked || this.attachmentReadExpired(room, 'Context')) {
      return;
    }
    const displayPath = this.contextIntakeService.toDisplayPath(picked.fsPath);
    const result = await this.loadContextFileFromDisk(picked.fsPath, displayPath);
    if (this.attachmentReadExpired(room, 'Context')) {
      return;
    }
    const loaded = this.acceptPickedFile(result, displayPath);
    if (!loaded) {
      return;
    }
    this.applyContextAttachment({
      kind: 'file',
      origin: 'writer',
      label: baseName(picked.fsPath),
      content: loaded.text,
      words: loaded.words,
      sourceUri: picked.uri,
      relativePath: displayPath,
      truncation: loaded.truncation
    });
  }

  /**
   * Re-read all source-backed standing attachments as one session mutation.
   * The stored attachment content is the baseline, so this intentionally
   * avoids a separate persisted fingerprint schema.
   */
  async refreshChangedContextFiles(origin: 'manual' | 'session-open'): Promise<void> {
    // The persistence queue can outlive the panel that requested this scan.
    if (this.disposed) {
      return;
    }
    const attachments = this.session.getContextAttachments()
      .filter((attachment) => attachment.kind === 'file');
    if (attachments.length === 0) {
      if (origin === 'manual') {
        this.effects.sendStatus('No file-backed context attachments to refresh.');
      }
      return;
    }

    const room = this.session.readRoomRevision();
    const { updates, failures, truncated } = await scanWorkshopContextFiles(
      this.contextIntakeService,
      this.outputChannel,
      origin,
      attachments,
      this.session.contextWordsUsed()
    );

    if (this.disposed || room !== this.session.readRoomRevision()) {
      return;
    }
    const refreshSummary = this.contextRefreshSummary(updates, failures, truncated);
    if (updates.length > 0) {
      const result = this.session.refreshContextFileAttachments(
        updates.map(({ label: _label, ...input }) => ({
          ...input
        })),
        origin === 'manual' ? refreshSummary : undefined
      );
      if (!result.ok) {
        const detail = `Context refresh could not be committed (${result.reason}).`;
        this.outputChannel.appendLine(`[WorkshopContextHandler] ${detail}`);
        this.effects.reportError('Could not refresh context files.', detail);
        return;
      }
      if (result.eventTurn) {
        this.effects.postTurn(result.eventTurn);
      }
      if (origin === 'manual') {
        this.effects.markDirty('context files refreshed');
      }
      this.effects.postSessionState();
      // The summary names files, so it goes to the writer only; Output has the scan's counts.
      this.effects.sendStatus(refreshSummary);
      return;
    }

    if (origin === 'manual') {
      this.effects.markDirty('context refresh accepted');
    }
    if (failures.length > 0) {
      const eventTurn = origin === 'manual'
        ? this.session.recordContextRefreshNotice(refreshSummary)
        : undefined;
      if (eventTurn) {
        this.effects.postTurn(eventTurn);
      }
      this.effects.sendStatus(refreshSummary);
    } else if (origin === 'manual') {
      this.effects.sendStatus('Context files are unchanged.');
    }
  }

  private async handleRemoveAllContextAttachments(
    message: WorkshopRemoveAllContextAttachmentsMessage, blockedReason?: string
  ): Promise<void> {
    const request = message.payload;
    if (!request || typeof request.requestId !== 'string' || request.requestId.length === 0 ||
      request.requestId.length > 128 || !Number.isSafeInteger(request.roomRevision) || !Number.isSafeInteger(request.contextRevision)) {
      return;
    }
    if (blockedReason !== undefined) {
      return this.answerRemoveAll(request, false, blockedReason);
    }
    let outcome: ReturnType<WorkshopSessionService['removeAllContextAttachments']> | undefined;
    try {
      await this.effects.runRoomOperation(async () => {
        if (this.disposed) {
          return;
        }
        outcome = this.session.removeAllContextAttachments(request.roomRevision, request.contextRevision);
        if (typeof outcome === 'number' && outcome > 0) {
          this.effects.markDirty('room context cleared');
          this.effects.postSessionState();
        }
      });
    } catch {
      return this.answerRemoveAll(request, false, 'The room could not remove its context files. Try again.');
    }
    if (typeof outcome === 'number') {
      return this.answerRemoveAll(request, true, `Removed ${outcome} context ${outcome === 1 ? 'file' : 'files'} from this room.`, outcome);
    }
    const reasons = {
      'room-changed': 'The room changed. Its context files were kept.',
      'has-messages': 'This room already has a message. Remove individual context files instead.',
      'context-changed': 'The context files changed. Review the list and try Remove all again.'
    };
    return this.answerRemoveAll(request, false, reasons[outcome ?? 'room-changed']);
  }

  private async answerRemoveAll(
    request: WorkshopRemoveAllContextAttachmentsMessage['payload'], ok: boolean, message: string, count = 0
  ): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.outputChannel.appendLine(`[WorkshopContextHandler] Remove all context (ok=${ok}, removed=${count})`);
    const result: WorkshopRemoveAllContextAttachmentsResultMessage = {
      type: MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS_RESULT, source: 'extension.workshop',
      timestamp: Date.now(), payload: { roomRevision: request.roomRevision, requestId: request.requestId, ok, message }
    };
    await this.postMessage(result);
  }

  async handleRemoveContextAttachment(
    message: WorkshopRemoveContextAttachmentMessage
  ): Promise<void> {
    const id = message.payload?.id;
    if (typeof id !== 'string' || id.length === 0) {
      this.effects.reportError('Context removal must identify an attachment.');
      return;
    }
    const { removed, eventTurn } = this.session.removeContextAttachment(id);
    if (!removed) {
      this.effects.reportError('That context attachment no longer exists.');
      return;
    }
    if (eventTurn) {
      this.effects.postTurn(eventTurn);
    }
    this.outputChannel.appendLine(
      `[WorkshopContextHandler] Context attachment removed (${removed.label}, ${removed.words} words)`
    );
    this.effects.markDirty('context attachment removed');
    this.effects.postSessionState();
  }

  async handleUpdateContextText(message: WorkshopUpdateContextTextMessage): Promise<void> {
    const id = message.payload?.id;
    const text = typeof message.payload?.text === 'string' ? message.payload.text : '';
    if (typeof id !== 'string' || id.length === 0) {
      this.effects.reportError('A context edit must identify an attachment.');
      return;
    }
    if (text.trim().length === 0) {
      this.effects.reportError('Cannot save empty context text. Remove the attachment instead.');
      return;
    }
    const result = this.session.updateContextAttachmentText(id, text, countWords(text));
    if (!result.ok) {
      this.effects.reportError(
        WORKSHOP_CONTEXT_EDIT_REFUSALS[result.reason](result.remainingWords)
      );
      this.effects.postSessionState();
      return;
    }
    if (result.eventTurn) {
      this.effects.postTurn(result.eventTurn);
    }
    this.outputChannel.appendLine(
      `[WorkshopContextHandler] Context attachment edited (${result.attachment.label}, ` +
      `${result.attachment.words} words, origin=${result.attachment.origin})`
    );
    this.effects.markDirty('context attachment edited');
    this.effects.postSessionState();
  }

  async handleRequestContextAttachment(
    message: WorkshopRequestContextAttachmentMessage
  ): Promise<void> {
    const id = message.payload?.id;
    if (typeof id !== 'string' || id.length === 0) {
      this.effects.reportError('A context request must identify an attachment.');
      return;
    }
    const attachment = this.session.getContextAttachment(id);
    if (!attachment) {
      const detail = `Workshop context attachment ${id} was requested after it left the session`;
      this.outputChannel.appendLine(`[WorkshopContextHandler] ${detail}`);
      this.effects.reportError(
        'That context attachment is no longer attached to this session.',
        detail
      );
      void this.postMessage({
        type: MessageType.WORKSHOP_CONTEXT_ATTACHMENT_CONTENT,
        source: 'extension.workshop',
        payload: {
          id,
          error: 'That context attachment is no longer attached to this session.',
          canOpenInEditor: false
        },
        timestamp: Date.now()
      });
      return;
    }
    this.outputChannel.appendLine(
      `[WorkshopContextHandler] Context attachment served to the sheet (${attachment.label}, ` +
      `${attachment.content.length} chars, origin=${attachment.origin})`
    );
    void this.postMessage({
      type: MessageType.WORKSHOP_CONTEXT_ATTACHMENT_CONTENT,
      source: 'extension.workshop',
      payload: {
        id,
        content: attachment.content,
        canOpenInEditor: attachment.sourceUri !== undefined
      },
      timestamp: Date.now()
    });
  }

  async handleOpenContextAttachmentFile(
    message: WorkshopOpenContextAttachmentFileMessage
  ): Promise<void> {
    const id = message.payload?.id;
    if (typeof id !== 'string' || id.length === 0) {
      this.effects.reportError('An open request must identify an attachment.');
      return;
    }
    const attachment = this.session.getContextAttachment(id);
    if (!attachment?.sourceUri) {
      this.effects.reportError(
        attachment
          ? `${attachment.label} is a typed note, so it has no file to open.`
          : 'That context attachment is no longer attached to this session.'
      );
      return;
    }
    try {
      await this.shell.openFileInEditor(fileURLToPath(attachment.sourceUri), { beside: true });
      this.outputChannel.appendLine(
        `[WorkshopContextHandler] Context attachment opened in an editor tab (${attachment.label})`
      );
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(
        `[WorkshopContextHandler] Could not open ${attachment.label} in an editor tab: ${details}`
      );
      this.effects.reportError(`Could not open ${attachment.label} in an editor tab.`, details);
    }
  }

  async handleRequestContextCatalog(
    _message: WorkshopRequestContextCatalogMessage
  ): Promise<void> {
    try {
      const catalog = await this.contextIntakeService.openCatalog();
      const entries: ConfiguredResourceEntry[] = catalog.entries().map((resource) => ({
        group: resource.group,
        path: resource.path,
        label: resource.label,
        sizeBytes: resource.sizeBytes
      }));
      const response: WorkshopContextCatalogMessage = {
        type: MessageType.WORKSHOP_CONTEXT_CATALOG,
        source: 'extension.workshop',
        payload: { entries },
        timestamp: Date.now()
      };
      void this.postMessage(response);
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      this.effects.reportError('Could not read the configured resource catalog.', details);
    }
  }

  async handleSearchContextResources(
    message: WorkshopSearchContextResourcesMessage
  ): Promise<void> {
    const rawQuery = typeof message.payload?.query === 'string' ? message.payload.query : '';
    if (rawQuery.trim().length === 0) {
      return;
    }
    try {
      const catalog = await this.contextIntakeService.openCatalog();
      const payload = await searchConfiguredResourceContent(catalog, catalog.entries(), rawQuery);
      if (!payload) {
        return;
      }
      const results: WorkshopContextSearchResultsMessage = {
        type: MessageType.WORKSHOP_CONTEXT_SEARCH_RESULTS,
        source: 'extension.workshop',
        payload,
        timestamp: Date.now()
      };
      void this.postMessage(results);
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      this.effects.reportError('Context search failed.', details);
    }
  }

  async handleAddContextResources(message: WorkshopAddContextResourcesMessage): Promise<void> {
    const validated = this.validConfiguredResources(message.payload?.items);
    if (validated.length === 0) {
      this.effects.reportError('No valid configured resources to attach.');
      return;
    }

    const room = this.session.readRoomRevision();
    let catalog;
    try {
      catalog = await this.contextIntakeService.openCatalog();
    } catch (error) {
      if (this.attachmentReadExpired(room, 'Context')) {
        return;
      }
      const details = error instanceof Error ? error.message : String(error);
      this.effects.reportError('Could not read the configured resource catalog.', details);
      return;
    }
    if (this.attachmentReadExpired(room, 'Context')) {
      return;
    }
    for (const item of validated) {
      const loaded = await catalog.load(item, {
        maxBytes: PROMPT_BUDGETS.contextAttachments.fileBytes,
        maxWords: PROMPT_BUDGETS.contextAttachments.words
      });
      if (this.attachmentReadExpired(room, 'Context')) {
        return;
      }
      if (!this.contextIntakeService.reportConfiguredResourceLoadFailure(
        loaded,
        'attach',
        PROMPT_BUDGETS.contextAttachments.fileBytes,
        this.effects.reportError
      )) {
        continue;
      }
      const { resource } = loaded;
      this.applyContextAttachment({
        kind: 'file',
        origin: 'writer',
        label: baseName(item.path),
        content: resource.text,
        words: resource.words,
        sourceUri: pathToFileURL(resource.summary.absolutePath).toString(),
        relativePath: item.path,
        configuredResource: { group: item.group, path: item.path },
        truncation: resource.truncation
      });
    }
  }

  /** True while a file picked for the next message is still being read (PR #271 F-01). */
  messageAttachmentReadsPending(room: number): boolean {
    return this.messageAttachmentReads.pending(room);
  }

  /** Another way in to the next message tracks its read here too (an image's stage, ADR 2026-12-09 D3). */
  trackMessageAttachmentRead(room: number, read: Promise<string | undefined>): Promise<string | undefined> {
    return this.messageAttachmentReads.track(room, read);
  }

  /** What the reads ahead of a send came to; the send waits here before it collects its attachments. */
  settleMessageAttachmentReads(room: number): Promise<WorkshopMessageAttachmentReadsOutcome> {
    return this.messageAttachmentReads.settle(room);
  }

  async handleAttachMessageResources(
    message: WorkshopAttachMessageResourcesMessage
  ): Promise<void> {
    const validated = this.validConfiguredResources(message.payload?.items);
    if (validated.length === 0) {
      this.effects.reportError('No valid configured resources to attach to the message.');
      return;
    }
    // Tracked before anything awaits, so a send that arrives during the read waits for it.
    const room = this.session.readRoomRevision();
    await this.messageAttachmentReads.track(room, this.readAndStageMessageResources(validated, room));
  }

  /** Resolves to nothing when every file is staged, else to the first refusal as the writer was told it. */
  private async readAndStageMessageResources(
    items: readonly ConfiguredResourceRef[],
    room: number
  ): Promise<string | undefined> {
    let refusal: string | undefined;
    const report = (reason: string, details?: string): void => {
      refusal ??= reason;
      this.effects.reportError(reason, details);
    };
    let catalog;
    try {
      catalog = await this.contextIntakeService.openCatalog();
    } catch (error) {
      if (this.attachmentReadExpired(room, 'Message')) {
        return WORKSHOP_MESSAGE_ATTACHMENT_ROOM_CHANGED;
      }
      const details = error instanceof Error ? error.message : String(error);
      report('Could not read the configured resource catalog.', details);
      return refusal;
    }
    if (this.attachmentReadExpired(room, 'Message')) {
      return WORKSHOP_MESSAGE_ATTACHMENT_ROOM_CHANGED;
    }
    for (const item of items) {
      const loaded = await catalog.load(item, {
        maxBytes: PROMPT_BUDGETS.contextAttachments.fileBytes,
        maxWords: PROMPT_BUDGETS.workshopThreadArtifacts.words
      });
      if (this.attachmentReadExpired(room, 'Message')) {
        return WORKSHOP_MESSAGE_ATTACHMENT_ROOM_CHANGED;
      }
      if (!this.contextIntakeService.reportConfiguredResourceLoadFailure(
        loaded,
        'attach',
        PROMPT_BUDGETS.contextAttachments.fileBytes,
        report
      )) {
        continue;
      }
      const { resource } = loaded;
      this.stageMessageAttachment({
        label: baseName(item.path),
        content: resource.text,
        words: resource.words,
        relativePath: item.path,
        configuredResource: { group: item.group, path: item.path },
        sourceUri: pathToFileURL(resource.summary.absolutePath).toString(),
        truncation: resource.truncation
      }, report);
    }
    return refusal;
  }

  async handleAttachMessageFile(_message: WorkshopAttachMessageFileMessage): Promise<void> {
    const room = this.session.readRoomRevision();
    const picked = await this.shell.pickFile({
      title: 'Attach file to this message',
      filters: { 'Text files': ['md', 'markdown', 'txt'], 'All files': ['*'] }
    });
    if (!picked) {
      return;
    }
    if (this.attachmentReadExpired(room, 'Message', true)) {
      return;
    }
    // The read after the pick is tracked like a catalog pick's (PR #271 F-01).
    await this.messageAttachmentReads.track(room, this.readAndStagePickedMessageFile(picked, room));
  }

  private async readAndStagePickedMessageFile(
    picked: { fsPath: string; uri: string },
    room: number
  ): Promise<string | undefined> {
    let refusal: string | undefined;
    const report = (reason: string, details?: string): void => {
      refusal ??= reason;
      this.effects.reportError(reason, details);
    };
    const displayPath = this.contextIntakeService.toDisplayPath(picked.fsPath);
    const result = await this.loadContextFileFromDisk(picked.fsPath, displayPath);
    if (this.attachmentReadExpired(room, 'Message')) {
      return WORKSHOP_MESSAGE_ATTACHMENT_ROOM_CHANGED;
    }
    const loaded = this.acceptPickedFile(result, displayPath);
    if (!loaded) {
      return WORKSHOP_MESSAGE_ATTACHMENT_UNREADABLE;
    }
    const totalWords = loaded.truncation?.totalWords ?? loaded.words;
    const bounded = this.boundThreadArtifact(loaded.text, totalWords);
    this.stageMessageAttachment({
      label: baseName(picked.fsPath),
      content: bounded.text,
      words: bounded.words,
      relativePath: displayPath,
      sourceUri: picked.uri,
      truncation: bounded.truncation
    }, report);
    return refusal;
  }

  /** Closing withdraws work silently. A replaced room reports the original pick's outcome to its caller. */
  private attachmentReadExpired(room: number, kind: 'Context' | 'Message', notifyWriter = kind === 'Context'): boolean {
    if (this.disposed) {
      return true;
    }
    if (this.session.readRoomRevision() === room) {
      return false;
    }
    this.outputChannel.appendLine(`[WorkshopContextHandler] ${kind} attachment dropped: the room was replaced during its read`);
    if (notifyWriter) {
      this.effects.reportError(WORKSHOP_MESSAGE_ATTACHMENT_ROOM_CHANGED);
    }
    return true;
  }

  async handleRemoveMessageAttachment(
    message: WorkshopRemoveMessageAttachmentMessage
  ): Promise<void> {
    const id = message.payload?.id;
    if (typeof id !== 'string' || id.length === 0) {
      this.effects.reportError('Message-attachment removal must identify an attachment.');
      return;
    }
    const removed = this.session.removeMessageAttachment(id);
    if (!removed) {
      this.effects.reportError('That message attachment no longer exists.');
      return;
    }
    this.outputChannel.appendLine(
      `[WorkshopContextHandler] Message attachment removed (${removed.id}, ${removed.label})`
    );
    this.effects.markDirty('message attachment removed');
    this.effects.postSessionState();
    this.effects.messageAttachmentRemoved?.(removed);
  }

  async handleRunContextWizard(_message: WorkshopRunContextWizardMessage): Promise<void> {
    if (this.wizardRun) {
      this.effects.reportError('The Context wizard is already running — one run at a time.');
      return;
    }
    const excerpt = this.session.getExcerpt();
    if (!excerpt) {
      this.effects.reportError(
        'Set an excerpt first — the wizard reads your project around it.'
      );
      return;
    }

    const requestId = generateRequestId();
    const controller = new AbortController();
    this.wizardRun = { requestId, controller };
    const room = this.session.readRoomRevision();
    const current = () => !controller.signal.aborted && this.wizardRun?.requestId === requestId &&
      this.session.readRoomRevision() === room && this.session.getExcerpt()?.version === excerpt.version;
    const started: StreamStartedMessage = {
      type: MessageType.STREAM_STARTED,
      source: 'extension.workshop',
      payload: { requestId, domain: 'workshop-context' },
      timestamp: Date.now()
    };
    void this.postMessage(started);

    let cancelled = false;
    try {
      const attachments = this.session.getContextAttachments();
      const existingContext = attachments.length > 0
        ? `Context already attached (do not re-request these): ${attachments
            .map((entry) => entry.label)
            .join(', ')}`
        : undefined;
      const result = await this.contextAssistantService.generateContext(
        {
          excerpt: excerpt.text,
          existingContext,
          excerptSource: excerpt.source.kind === 'manual' ? undefined : {
            uri: excerpt.source.sourceUri,
            displayPath: excerpt.source.relativePath,
            ...(excerpt.source.kind === 'editor-selection' && {
              startLine: excerpt.source.startLine, endLine: excerpt.source.endLine
            })
          }
        },
        { signal: controller.signal }
      );
      cancelled = controller.signal.aborted;
      if (current()) {
        await this.adoptWizardResult(result.content, result.requestedResources ?? [], current);
        cancelled = controller.signal.aborted;
      } else if (!cancelled) {
        this.outputChannel.appendLine(
          `[WorkshopContextHandler] Context wizard ${requestId} discarded because excerpt v${excerpt.version} is no longer current`
        );
        this.effects.sendStatus(
          'Context wizard result was discarded because the excerpt changed.'
        );
      }
    } catch (error) {
      cancelled = controller.signal.aborted;
      if (!cancelled) {
        const details = error instanceof Error ? error.message : String(error);
        this.effects.reportError('The Context wizard failed.', details);
      }
    } finally {
      if (this.wizardRun?.requestId === requestId) {
        this.wizardRun = undefined;
      }
      if (!this.wizardRun && !this.disposed) {
        this.effects.afterRunSettled?.();
      }
      const complete: StreamCompleteMessage = {
        type: MessageType.STREAM_COMPLETE,
        source: 'extension.workshop',
        payload: { requestId, domain: 'workshop-context', content: '', cancelled },
        timestamp: Date.now()
      };
      void this.postMessage(complete);
    }
  }

  private async adoptWizardResult(brief: string, requestedResources: string[], current: () => boolean): Promise<void> {
    // Stage the brief and files together; a close or replacement during a read must not leave a partial batch.
    const staged: WorkshopContextAttachmentInput[] = [];
    let skipped = 0;
    let failed = 0;

    const briefText = brief.trim();
    if (briefText.length > 0 && !briefText.startsWith(API_KEY_NOT_CONFIGURED_HEADING)) {
      const words = countWords(briefText);
      staged.push({
        kind: 'text',
        origin: 'wizard',
        label: 'Wizard brief…',
        content: briefText,
        words
      });
    }

    if (requestedResources.length > 0) {
      let catalog;
      try {
        catalog = await this.contextIntakeService.openCatalog();
      } catch (error) {
        if (!current()) {return;}
        this.outputChannel.appendLine(
          `[WorkshopContextHandler] Context wizard could not read the configured resource catalog: ${
            error instanceof Error ? error.message : String(error)
          }`
        );
        failed += requestedResources.length;
      }
      if (!current()) {return;}
      if (catalog) {
        for (const resourcePath of requestedResources) {
          const summary = catalog
            .entries()
            .find((resource) => resource.path === resourcePath);
          if (!summary) {
            skipped += 1;
            continue;
          }
          const loaded = await catalog.load(
            { group: summary.group, path: summary.path },
            {
              maxBytes: PROMPT_BUDGETS.contextAttachments.fileBytes,
              maxWords: PROMPT_BUDGETS.contextAttachments.words
            }
          );
          if (!current()) {return;}
          if (loaded.kind === 'unreadable') {
            this.outputChannel.appendLine(
              `[WorkshopContextHandler] Context wizard could not read ${summary.path}: ${loaded.details}`
            );
            failed += 1;
            continue;
          }
          if (!this.contextIntakeService.reportConfiguredResourceLoadFailure(
            loaded,
            'attach',
            PROMPT_BUDGETS.contextAttachments.fileBytes,
            this.effects.reportError
          )) {
            skipped += 1;
            continue;
          }
          const { resource } = loaded;
          staged.push({
            kind: 'file',
            origin: 'wizard',
            label: baseName(summary.path),
            content: resource.text,
            words: resource.words,
            sourceUri: pathToFileURL(summary.absolutePath).toString(),
            relativePath: summary.path,
            configuredResource: { group: summary.group, path: summary.path },
            truncation: resource.truncation
          });
        }
      }
    }

    let attached = 0;
    for (const attachment of staged) {
      const result = this.session.addContextAttachment(attachment);
      if (result.ok) {
        attached += 1;
        if (result.eventTurn) {this.effects.postTurn(result.eventTurn);}
      } else {
        skipped += 1;
      }
    }
    this.outputChannel.appendLine(
      `[WorkshopContextHandler] Wizard finished (${attached} attached, ${skipped} skipped, ${failed} failed)`
    );
    this.effects.sendStatus(
      attached > 0
        ? `Wizard attached ${attached} item${attached === 1 ? '' : 's'}${
            skipped > 0 ? ` · ${skipped} didn’t fit` : ''
          }${failed > 0 ? ` · ${failed} couldn’t be loaded` : ''} — yours to keep or remove.`
        : failed > 0
          ? `Wizard finished — ${failed} requested item${failed === 1 ? '' : 's'} couldn’t be loaded.`
          : 'Wizard finished — nothing new fit the budget.'
    );
    if (attached > 0) {
      this.effects.markDirty('context wizard attachments committed');
    }
    this.effects.postSessionState();
  }

  private applyContextAttachment(input: WorkshopContextAttachmentInput): void {
    const result = this.session.addContextAttachment(input);
    if (!result.ok) {
      if (result.reason === 'duplicate') {
        this.effects.reportError(`Already attached: ${input.label}`);
      } else {
        this.effects.reportError(
          `Won’t fit: ${input.label} (${input.words.toLocaleString('en-US')} words) would pass the ${PROMPT_BUDGETS.contextAttachments.words.toLocaleString('en-US')}-word context budget.`,
          `${result.remainingWords.toLocaleString('en-US')} words remain — remove an attachment to make room.`
        );
      }
      return;
    }
    if (result.eventTurn) {
      this.effects.postTurn(result.eventTurn);
    }
    this.outputChannel.appendLine(
      `[WorkshopContextHandler] Context attached (${result.attachment.kind}, ${result.attachment.label}, ${result.attachment.words} words)`
    );
    this.effects.markDirty('context attachment added');
    this.effects.postSessionState();
  }

  /** Stage one file; a refusal goes through `report`. A file already staged is no refusal: the message carries it. */
  private stageMessageAttachment(
    input: WorkshopMessageAttachmentInput,
    report: (message: string, details?: string) => void
  ): void {
    const result = this.session.addMessageAttachment(input);
    if (!result.ok) {
      if (result.reason === 'duplicate') {
        this.effects.reportError(`${input.label} is already attached to this message.`);
      } else {
        report(
          `A message carries at most ${PROMPT_BUDGETS.workshopThreadArtifacts.itemsPerMessage} attachments.`,
          'Send the message, or remove a staged attachment to make room.'
        );
      }
      return;
    }
    this.outputChannel.appendLine(
      `[WorkshopContextHandler] Message attachment staged (${result.attachment.id}, ${result.attachment.label}, ${result.attachment.words} words)`
    );
    this.effects.markDirty('message attachment staged');
    this.effects.postSessionState();
  }

  private boundThreadArtifact(
    content: string,
    knownTotalWords?: number
  ): { text: string; words: number; truncation?: { keptWords: number; totalWords: number } } {
    return this.contextIntakeService.boundText(
      content,
      PROMPT_BUDGETS.workshopThreadArtifacts.words,
      knownTotalWords
    );
  }

  private loadContextFileFromDisk(fsPath: string, displayPath: string): Promise<WorkshopFileLoadResult> {
    return this.contextIntakeService.loadFile(
      fsPath,
      displayPath,
      {
        maxBytes: PROMPT_BUDGETS.contextAttachments.fileBytes,
        maxWords: PROMPT_BUDGETS.contextAttachments.words
      },
      'attach'
    );
  }

  private acceptPickedFile(result: WorkshopFileLoadResult, displayPath: string) {
    if (result.kind === 'refused') {
      this.effects.reportError(result.refusal.message, result.refusal.details);
      return undefined;
    }
    if (result.file.truncation) {
      this.outputChannel.appendLine(
        `[WorkshopContextHandler] Context file head-sliced: ${result.file.truncation.keptWords} of ${result.file.truncation.totalWords} words (${displayPath})`
      );
    }
    return result.file;
  }

  private validConfiguredResources(items: unknown): ConfiguredResourceRef[] {
    return Array.isArray(items)
      ? items.flatMap((item) => {
          const candidate = item as { group?: unknown; path?: unknown };
          return typeof candidate.group === 'string' &&
            isContextPathGroup(candidate.group) &&
            typeof candidate.path === 'string' &&
            candidate.path.trim().length > 0
            ? [{ group: candidate.group, path: candidate.path }]
            : [];
        })
      : [];
  }

  private contextRefreshSummary(
    updates: readonly { label: string }[],
    failures: readonly string[],
    truncated: readonly string[]
  ): string {
    const parts: string[] = [];
    if (updates.length > 0) {
      parts.push(
        `Refreshed ${updates.length} context file${updates.length === 1 ? '' : 's'}: ${updates.map(({ label }) => label).join(', ')}`
      );
    }
    if (truncated.length > 0) {
      parts.push(`head-sliced ${truncated.join(', ')}`);
    }
    if (failures.length > 0) {
      parts.push(`retained saved snapshot for ${failures.join(', ')}`);
    }
    return parts.join(' · ');
  }

}
