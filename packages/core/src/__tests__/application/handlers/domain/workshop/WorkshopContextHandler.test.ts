import { MessageRouter } from '@/application/handlers/MessageRouter';
import { WorkshopContextHandler } from '@handlers/domain/workshop/WorkshopContextHandler';
import type {
  WorkshopMutationRouteRegistrar,
  WorkshopRoomEffects
} from '@handlers/domain/workshop/WorkshopRouteContracts';
import { WorkshopContextIntakeService } from '@/application/services/workshop/WorkshopContextIntakeService';
import { WorkshopSessionService, WORKSHOP_SNAPSHOT_TURN_WINDOW } from '@/application/services/workshop/WorkshopSessionService';
import { MessageType } from '@messages';
import type { LogSink, ShellService } from '@/platform';
import {
  createFakeFileSystem,
  createFakeShellService,
  createFakeWorkspace
} from '../../../../mocks/platform';
import { UNLISTED_GROUP_FILES } from '@/__tests__/mocks/configuredGroupFiles';

const MUTATION_ROUTES = [
  MessageType.WORKSHOP_ADD_CONTEXT_TEXT,
  MessageType.WORKSHOP_ADD_CONTEXT_FILE,
  MessageType.WORKSHOP_REMOVE_CONTEXT_ATTACHMENT,
  MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS,
  MessageType.WORKSHOP_UPDATE_CONTEXT_TEXT,
  MessageType.WORKSHOP_ADD_CONTEXT_RESOURCES,
  MessageType.WORKSHOP_ATTACH_MESSAGE_RESOURCES,
  MessageType.WORKSHOP_ATTACH_MESSAGE_FILE,
  MessageType.WORKSHOP_REMOVE_MESSAGE_ATTACHMENT,
  MessageType.WORKSHOP_STAGE_MESSAGE_TEXT,
  MessageType.WORKSHOP_RUN_CONTEXT_WIZARD
] as const;

const READ_ROUTES = [
  MessageType.WORKSHOP_REQUEST_MESSAGE_ATTACHMENT,
  MessageType.WORKSHOP_OPEN_MESSAGE_ATTACHMENT_FILE,
  MessageType.WORKSHOP_REQUEST_CONTEXT_ATTACHMENT,
  MessageType.WORKSHOP_OPEN_CONTEXT_ATTACHMENT_FILE,
  MessageType.WORKSHOP_REQUEST_READ_IN_RESOURCE,
  MessageType.WORKSHOP_OPEN_READ_IN_RESOURCE,
  MessageType.WORKSHOP_REQUEST_CONTEXT_CATALOG,
  MessageType.WORKSHOP_SEARCH_CONTEXT_RESOURCES
] as const;

const ALL_ROUTES = [...MUTATION_ROUTES, ...READ_ROUTES];

const message = (type: MessageType, payload: unknown = {}) => ({
  type,
  source: 'webview.workshop' as const,
  payload,
  timestamp: 1
});

const wizardResult = () => ({
  toolName: 'context_assistant',
  content: '',
  timestamp: new Date(0),
  requestedResources: []
});

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
};

describe('WorkshopContextHandler', () => {
  let router: MessageRouter;
  let handler: WorkshopContextHandler;
  let session: WorkshopSessionService;
  let intake: WorkshopContextIntakeService;
  let contextAssistant: { generateContext: jest.Mock };
  let postMessage: jest.Mock;
  let shell: ShellService;
  let log: LogSink;
  let effects: jest.Mocked<WorkshopRoomEffects>;
  let registerMutation: jest.MockedFunction<WorkshopMutationRouteRegistrar>;
  let runRoomOperation: jest.Mock<Promise<void>, [() => Promise<void>]>;
  let contextFiles: Record<string, string>;

  const posted = (type: MessageType) => postMessage.mock.calls
    .map(([entry]) => entry)
    .filter((entry) => entry.type === type);

  const pinExcerpt = () => {
    session.setExcerpt({
      text: 'A pinned excerpt.',
      source: { kind: 'manual' }
    });
  };

  const runWizard = () => router.route(
    message(MessageType.WORKSHOP_RUN_CONTEXT_WIZARD) as never
  );

  beforeEach(() => {
    router = new MessageRouter();
    session = new WorkshopSessionService(() => 1);
    contextAssistant = {
      generateContext: jest.fn().mockResolvedValue(wizardResult())
    };
    postMessage = jest.fn().mockResolvedValue(undefined);
    shell = createFakeShellService();
    log = { appendLine: jest.fn() } as unknown as LogSink;
    contextFiles = {};
    effects = {
      postSessionState: jest.fn(),
      postTurn: jest.fn(),
      markDirty: jest.fn(),
      reportError: jest.fn(),
      sendStatus: jest.fn(),
      discardConversations: jest.fn()
    };
    intake = new WorkshopContextIntakeService(
      {
        createProvider: jest.fn().mockResolvedValue({
          listResources: () => [],
          loadResources: async () => []
        })
      } as never,
      createFakeFileSystem({}, contextFiles),
      createFakeWorkspace({
        workspaceFolders: () => [{ path: '/workspace', name: 'workspace' }],
        asRelativePath: (filePath) => filePath.replace('/workspace/', '')
      }),
      UNLISTED_GROUP_FILES
    );
    runRoomOperation = jest.fn(work => work());
    handler = new WorkshopContextHandler(
      contextAssistant as never,
      session,
      shell,
      intake,
      postMessage,
      log,
      { ...effects, findReadInRecord: jest.fn(), runRoomOperation }
    );
    registerMutation = jest.fn((type, route) => {
      router.register(type, route as never);
    });
    handler.registerRoutes(router, registerMutation);
  });

  it('owns its context and message-attachment routes and keeps reads outside the mutation registrar', () => {
    expect(router.handlerCount).toBe(ALL_ROUTES.length);
    expect(new Set(router.getRegisteredTypes())).toEqual(new Set(ALL_ROUTES));

    const mutationRegistrations = registerMutation.mock.calls.map(([type]) => type);
    expect(registerMutation).toHaveBeenCalledTimes(MUTATION_ROUTES.length);
    expect(new Set(mutationRegistrations)).toEqual(new Set(MUTATION_ROUTES));
    expect(mutationRegistrations).toEqual(expect.not.arrayContaining(READ_ROUTES));

    for (const readRoute of READ_ROUTES) {
      expect(router.hasHandler(readRoute)).toBe(true);
    }
  });

  it('validates a blocked bulk removal before returning its correlation fields', () => {
    const type = MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS;
    const blocked = registerMutation.mock.calls.find(([registered]) => registered === type)?.[3];
    if (!blocked) { throw new Error('Missing blocked route'); }
    const request = { roomRevision: 1, contextRevision: 2, requestId: 'bulk-1' };
    for (const invalid of [null, { ...request, requestId: { path: 'private' } },
      { ...request, requestId: 'x'.repeat(129) }, { ...request, roomRevision: 'old' }, { ...request, contextRevision: null }]) {
      blocked('Room busy', message(type, invalid) as never);
    }
    expect(postMessage).not.toHaveBeenCalled();
    blocked('Room busy', message(type, { ...request, private: 'unrelated' }) as never);
    expect(posted(MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS_RESULT).map(item => item.payload)).toEqual([
      { roomRevision: 1, requestId: 'bulk-1', ok: false, message: 'Room busy' }
    ]);
    expect(runRoomOperation).not.toHaveBeenCalled();
  });

  const addRoomFile = (label: string) => session.addContextAttachment({
    kind: 'file', origin: 'writer', label, content: 'One', words: 1, relativePath: label
  });
  const removeAll = (roomRevision = session.readRoomRevision()) => router.route(
    message(MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS, { roomRevision, contextRevision: session.getSnapshot().contextRevision, requestId: 'clear-1' }) as never
  );

  it('clears every standing attachment in one operation while retaining the excerpt, draft attachments and dividers', async () => {
    pinExcerpt();
    session.recordSessionMarker('start', 'Started');
    addRoomFile('private.md');
    session.addContextAttachment({ kind: 'text', origin: 'wizard', label: 'A note', content: 'Two', words: 1 });
    session.addMessageAttachment({ label: 'draft.md', content: 'Three', words: 1 });
    const before = session.getSnapshot();
    expect(before.hasMessages).toBe(false);
    await removeAll();
    expect(session.getSnapshot()).toMatchObject({
      hasMessages: false, turns: before.turns, excerpt: before.excerpt, contextAttachments: [],
      pendingMessageAttachments: before.pendingMessageAttachments, contextRevision: before.contextRevision + 1
    });
    expect(runRoomOperation).toHaveBeenCalledTimes(1);
    expect(effects.markDirty).toHaveBeenCalledTimes(1);
    expect(effects.postSessionState).toHaveBeenCalledTimes(1);
    expect(effects.postTurn).not.toHaveBeenCalled();
    expect(posted(MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS_RESULT).map(item => item.payload))
      .toEqual([{ requestId: 'clear-1', roomRevision: before.roomRevision, ok: true, message: 'Removed 2 context files from this room.' }]);
    expect(log.appendLine).toHaveBeenCalledWith(expect.stringContaining('removed=2'));
    expect(log.appendLine).not.toHaveBeenCalledWith(expect.stringMatching(/private|draft\.md|A note/));
    await removeAll();
    expect(session.getSnapshot().contextRevision).toBe(before.contextRevision + 1);
    expect(effects.markDirty).toHaveBeenCalledTimes(1);
  });

  it.each(['first message', 'replacement'] as const)('refuses a %s arriving before the queued operation executes', async change => {
    addRoomFile('source.md');
    const room = session.readRoomRevision();
    runRoomOperation.mockImplementationOnce(async work => {
      if (change === 'replacement') {
        session.reset({ clearWorkingSet: true });
        addRoomFile('replacement.md');
      } else {
        session.setSessionScope('open');
        session.beginPersonaMessage('send-1', 'First message');
      }
      await work();
    });
    await removeAll(room);
    expect(session.getSnapshot().contextAttachments.map(item => item.label))
      .toEqual([change === 'replacement' ? 'replacement.md' : 'source.md']);
    expect(effects.markDirty).not.toHaveBeenCalled();
    expect(posted(MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS_RESULT)[0].payload).toEqual({
      requestId: 'clear-1', roomRevision: room, ok: false,
      message: expect.stringMatching(change === 'replacement' ? /room changed/i : /already has a message/i)
    });
  });

  it('preserves files that arrived after confirmation and asks the writer to review the list again', async () => {
    addRoomFile('confirmed.md');
    runRoomOperation.mockImplementationOnce(async work => {
      addRoomFile('arrived.md');
      await work();
    });
    await removeAll();
    expect(session.getSnapshot().contextAttachments.map(item => item.label)).toEqual(['confirmed.md', 'arrived.md']);
    expect(effects.markDirty).not.toHaveBeenCalled();
    expect(posted(MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS_RESULT)[0].payload).toMatchObject({
      requestId: 'clear-1', ok: false, message: expect.stringMatching(/context files changed/i)
    });
  });

  it('refuses a restored room whose messages are older than the snapshot window', async () => {
    session.setSessionScope('open');
    addRoomFile('keep.md');
    session.beginPersonaMessage('sent', 'Already sent');
    session.completeRun('sent', 'Read it.', undefined, false, 'host-1');
    for (let i = 0; i < WORKSHOP_SNAPSHOT_TURN_WINDOW; i++) {
      session.recordSessionMarker('resume', 'Resumed');
    }
    session.hydrateCommittedState(session.exportCommittedState(), { host: 'restored' }, session.getConversationBehavior());
    const snapshot = session.getSnapshot();
    expect(snapshot.truncatedTurns).toBeGreaterThan(0);
    expect(snapshot.turns.every(turn => turn.kind === 'divider')).toBe(true);
    expect(snapshot.hasMessages).toBe(true);
    await removeAll();
    expect(session.getSnapshot().contextAttachments).toEqual(snapshot.contextAttachments);
    expect(posted(MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS_RESULT)[0].payload.ok).toBe(false);
    expect(effects.markDirty).not.toHaveBeenCalled();
  });

  it('refreshes a wizard-picked file from its on-disk source without making it editable', async () => {
    contextFiles['/workspace/voice-guide.md'] = 'Fresh source text.';
    session.addContextAttachment({
      kind: 'file',
      origin: 'wizard',
      label: 'voice-guide.md',
      words: 2,
      content: 'Old copy.',
      sourceUri: 'file:///workspace/voice-guide.md',
      relativePath: 'voice-guide.md'
    });

    await handler.refreshChangedContextFiles('manual');

    expect(session.getContextAttachment('ctx-1')).toMatchObject({
      origin: 'wizard',
      content: 'Fresh source text.',
      words: 3
    });
    expect(effects.markDirty).toHaveBeenCalledWith('context files refreshed');
    expect(effects.postSessionState).toHaveBeenCalled();
  });

  it.each(['manual', 'session-open'] as const)('skips a queued %s scan when its originating handler was disposed', async origin => {
    contextFiles['/workspace/voice-guide.md'] = 'Revised guide.';
    session.addContextAttachment({
      kind: 'file', origin: 'writer', label: 'voice-guide.md', words: 2,
      content: 'Old copy.', sourceUri: 'file:///workspace/voice-guide.md', relativePath: 'voice-guide.md'
    });
    const read = jest.spyOn(intake, 'loadFile');
    handler.dispose();
    await handler.refreshChangedContextFiles(origin);
    expect(read).not.toHaveBeenCalled();
    expect(effects.markDirty).not.toHaveBeenCalled();
    expect(effects.postTurn).not.toHaveBeenCalled();
    expect(effects.sendStatus).not.toHaveBeenCalled();
  });

  it('a refresh that finishes after close cannot update a room or start another save', async () => {
    const path = '/workspace/voice-guide.md';
    contextFiles[path] = 'Changed voice guide.';
    session.addContextAttachment({
      kind: 'file', origin: 'writer', label: 'voice-guide.md', words: 2,
      content: 'Old copy.', sourceUri: 'file://' + path, relativePath: 'voice-guide.md'
    });
    const started = deferred<void>();
    const released = deferred<void>();
    const read = intake.loadFile.bind(intake);
    jest.spyOn(intake, 'loadFile').mockImplementationOnce(async (...args) => {
      started.resolve();
      await released.promise;
      return read(...args);
    });
    const refreshing = handler.refreshChangedContextFiles('manual');
    await started.promise;
    session.invalidatePendingRoomReads();
    released.resolve();
    await refreshing;
    expect(session.getContextAttachment('ctx-1')?.content).toBe('Old copy.');
    expect(effects.markDirty).not.toHaveBeenCalled();
    expect(effects.postTurn).not.toHaveBeenCalled();
  });

  it.each([
    ['editor-selection', { startLine: 7, endLine: 8 }],
    ['file', {}]
  ] as const)('passes the pinned %s source to the Workshop context wizard', async (kind, range) => {
    const uri = 'file:///workspace/chapters/alice.md';
    const displayPath = 'chapters/alice.md';
    session.setExcerpt({ text: 'Alice opened her notebook.', source: { kind, sourceUri: uri, relativePath: displayPath, ...range } });
    await runWizard();
    expect(contextAssistant.generateContext).toHaveBeenCalledWith(
      expect.objectContaining({ excerpt: 'Alice opened her notebook.', excerptSource: { uri, displayPath, ...range } }),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('closing during the wizard catalog read discards its brief and files together', async () => {
    pinExcerpt();
    const opened = deferred<void>();
    const catalog = deferred<Awaited<ReturnType<typeof intake.openCatalog>>>();
    const listing = await intake.openCatalog();
    jest.spyOn(intake, 'openCatalog').mockImplementationOnce(() => {
      opened.resolve();
      return catalog.promise;
    });
    contextAssistant.generateContext.mockResolvedValueOnce({
      ...wizardResult(), content: 'Keep the watch.', requestedResources: ['watch.md']
    });
    const generating = runWizard();
    await opened.promise;
    handler.dispose();
    session.invalidatePendingRoomReads();
    catalog.resolve(listing);
    await generating;
    expect(session.getContextAttachments()).toEqual([]);
    expect(effects.markDirty).not.toHaveBeenCalled();
    expect(effects.postTurn).not.toHaveBeenCalled();
  });

  it('stages session-open refresh without dated turns or autosave, then accepts it on explicit Refresh', async () => {
    pinExcerpt();
    session.beginPersonaMessage('prior', 'Remember the reference.');
    session.completeRun('prior', 'Ready.', undefined, false, 'host-runtime');
    contextFiles['/workspace/reference.md'] = 'New reference.';
    session.addContextAttachment({ kind: 'file', origin: 'wizard', label: 'reference.md',
      content: 'Old reference.', words: 2, sourceUri: 'file:///workspace/reference.md', relativePath: 'reference.md' });
    const before = session.exportCommittedState().turns;

    await handler.refreshChangedContextFiles('session-open');
    expect(session.getContextAttachments()[0].content).toBe('New reference.');
    expect(session.exportCommittedState().turns).toEqual(before);
    expect(effects.postTurn).not.toHaveBeenCalled();
    expect(effects.markDirty).not.toHaveBeenCalled();
    expect(session.collectPendingHostUpdates()?.contextAttachments?.attachments[0].content).toBe('New reference.');

    await handler.refreshChangedContextFiles('manual');
    expect(effects.markDirty).toHaveBeenCalledWith('context refresh accepted');
  });

  it('reports automatic reread failures without adding notice turns or scheduling writes', async () => {
    pinExcerpt();
    session.beginPersonaMessage('prior', 'Remember the reference.');
    session.completeRun('prior', 'Ready.', undefined, false, 'host-runtime');
    session.addContextAttachment({ kind: 'file', origin: 'wizard', label: 'missing.md',
      content: 'Saved reference.', words: 2, sourceUri: 'file:///workspace/missing.md', relativePath: 'missing.md' });
    const before = session.exportCommittedState();
    await handler.refreshChangedContextFiles('session-open');
    await handler.refreshChangedContextFiles('session-open');
    expect(session.exportCommittedState()).toEqual(before);
    expect(effects.markDirty).not.toHaveBeenCalled();
    expect(effects.postTurn).not.toHaveBeenCalled();
    expect(effects.sendStatus).toHaveBeenCalled();

    await handler.refreshChangedContextFiles('manual');
    expect(effects.markDirty).toHaveBeenCalledTimes(1);
    expect(effects.postTurn).toHaveBeenCalledTimes(1);
  });

  it('keeps the wizard slot occupied after cancellation until the original run settles', async () => {
    pinExcerpt();
    const firstResult = deferred<ReturnType<typeof wizardResult>>();
    contextAssistant.generateContext.mockReturnValueOnce(firstResult.promise);

    const firstRun = runWizard();
    const started = posted(MessageType.STREAM_STARTED).at(-1);
    const requestId = started.payload.requestId as string;
    const firstSignal = contextAssistant.generateContext.mock.calls[0][1].signal as AbortSignal;

    expect(handler.cancelRun(requestId)).toBe(true);
    expect(firstSignal.aborted).toBe(true);
    expect(handler.isRunning()).toBe(true);

    await runWizard();

    expect(contextAssistant.generateContext).toHaveBeenCalledTimes(1);
    expect(effects.reportError).toHaveBeenLastCalledWith(
      'The Context wizard is already running — one run at a time.'
    );
    expect(handler.isRunning()).toBe(true);

    firstResult.reject(Object.assign(new Error('cancelled'), { name: 'AbortError' }));
    await firstRun;

    expect(handler.isRunning()).toBe(false);
    await runWizard();
    expect(contextAssistant.generateContext).toHaveBeenCalledTimes(2);
  });

  it('ignores a mismatched cancellation request without aborting the active run', async () => {
    pinExcerpt();
    const result = deferred<ReturnType<typeof wizardResult>>();
    let signal!: AbortSignal;
    contextAssistant.generateContext.mockImplementationOnce(
      (_input: unknown, options: { signal: AbortSignal }) => {
        signal = options.signal;
        return result.promise;
      }
    );

    const run = runWizard();

    expect(handler.cancelRun('some-other-request')).toBe(false);
    expect(signal.aborted).toBe(false);
    expect(handler.isRunning()).toBe(true);

    result.resolve(wizardResult());
    await run;
    expect(handler.isRunning()).toBe(false);
  });

  it('dispose aborts and clears immediately without letting the old finally clear a newer run', async () => {
    pinExcerpt();
    const firstResult = deferred<ReturnType<typeof wizardResult>>();
    const secondResult = deferred<ReturnType<typeof wizardResult>>();
    const signals: AbortSignal[] = [];
    contextAssistant.generateContext
      .mockImplementationOnce((_input: unknown, options: { signal: AbortSignal }) => {
        signals.push(options.signal);
        return firstResult.promise;
      })
      .mockImplementationOnce((_input: unknown, options: { signal: AbortSignal }) => {
        signals.push(options.signal);
        return secondResult.promise;
      });

    const firstRun = runWizard();
    handler.dispose();

    expect(signals[0].aborted).toBe(true);
    expect(handler.isRunning()).toBe(false);

    const secondRun = runWizard();
    expect(contextAssistant.generateContext).toHaveBeenCalledTimes(2);
    expect(handler.isRunning()).toBe(true);

    firstResult.reject(Object.assign(new Error('disposed'), { name: 'AbortError' }));
    await firstRun;
    expect(handler.isRunning()).toBe(true);

    secondResult.resolve(wizardResult());
    await secondRun;
    expect(handler.isRunning()).toBe(false);
  });
});
