/** Drive registered commands and native panel IPC through the actual activation graph. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { activate, deactivate } from '@app/extension';
import { LightboxPanelProvider } from '@app/application/providers/LightboxPanelProvider';
import { WorkshopPanelProvider } from '@app/application/providers/WorkshopPanelProvider';
import { WorkshopRoomRegistry } from '@app/application/WorkshopRoomRegistry';
import { WorkshopPanelTab } from '@app/application/providers/WorkshopPanelTab';
import { AIResourceManager, MessageHandler, MessageType, WorkshopSessionPersistenceCoordinator, WorkshopSessionService, WorkshopSessionStore, type ExtensionToWebviewMessage, type WebviewToExtensionMessage } from '@prose-minion/core';
/* eslint-disable no-restricted-imports -- real provider transport and reusable test fixtures live outside the host barrel. */
import { generatedShowVsTellDraft } from '@/__tests__/application/services/workshop/widgets/showVsTell/showVsTellFixtures';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { deferred } from '@/__tests__/application/handlers/domain/lightboxHandlerHarness';
import { OpenRouterClient } from '@providers/OpenRouterClient';
import { WORKSHOP_REPLY_SPLIT_MARKER } from '@/utils/workshopReplyParts';
import { OpenRouterModels } from '@providers/OpenRouterModels';
/* eslint-enable no-restricted-imports */

/* eslint-disable @typescript-eslint/naming-convention -- these mocks use VS Code's public property names. */
jest.mock('vscode', () => {
  const noop = () => ({ dispose() {} });
  const emptyGroup = { tabs: [], activeTab: undefined, isActive: true, viewColumn: 1 };
  const uri = (path: string) => ({ fsPath: path, path, toString: () => 'file://' + path });
  return {
    languages: {
      createDiagnosticCollection: jest.fn(() => ({ ...noop(), clear: jest.fn() })),
      registerCodeActionsProvider: noop
    },
    CodeActionKind: { QuickFix: 'quickfix' }, RelativePattern: class {}, ViewColumn: { Active: -1 },
    ConfigurationTarget: { Global: 1 }, env: { remoteName: undefined },
    Uri: { file: uri, joinPath: (base: {path: string}, ...parts: string[]) => uri([base.path, ...parts].join('/')) },
    window: {
      createOutputChannel: () => ({ appendLine: mockOutputLine, dispose() {} }), showErrorMessage: jest.fn(),
      tabGroups: {
        all: [emptyGroup], activeTabGroup: emptyGroup,
        onDidChangeTabs: jest.fn(noop), onDidChangeTabGroups: jest.fn(noop)
      }
    },
    workspace: {}, commands: {}
  };
}, { virtual: true });
jest.mock('p-limit', () => () => (work: () => unknown) => work());
jest.mock('@app/application/providers/webviewHtml', () => ({
  getWebviewHtml: (webview: object, _uri: unknown, _surface: unknown, workshopRoomId?: string) => {
    if (workshopRoomId) { mockSerializedSlots.set(webview, workshopRoomId); }
    return '<html></html>';
  }
}));
jest.mock('@app/platform/vscode/VsCodeFileSystem', () => ({ VsCodeFileSystem: jest.fn(() => mockFiles) }));

/* eslint-enable @typescript-eslint/naming-convention */

const mockFiles = new MemoryFileSystem();
const mockSerializedSlots = new WeakMap<object, string>();
const mockOutputLine = jest.fn();
const unsub = () => ({ dispose() {} });
const deliveries = new WeakMap<object, ReturnType<typeof deferred<void>>>();
function editorPanel(activatePanel: () => void) {
  const ready = deferred<void>();
  let receive!: (message: unknown) => unknown;
  let closed!: () => void;
  let focus!: () => void;
  const posted: ExtensionToWebviewMessage[] = [];
  return {
    active: true, visible: true, title: '', viewColumn: 1,
    webview: {
      onDidReceiveMessage: (listen: typeof receive) => { receive = listen; ready.resolve(); return unsub(); },
      postMessage: async (msg: ExtensionToWebviewMessage) => { posted.push(msg); return true; }
    },
    onDidDispose: (listen: typeof closed) => { closed = listen; return unsub(); },
    onDidChangeViewState: (listen: typeof focus) => { focus = listen; return unsub(); },
    reveal: jest.fn(() => {
      activatePanel();
      focus();
    }),
    dispose() { closed?.(); },
    async send(type: MessageType, payload = {}, source = 'webview.workshop') {
      await ready.promise;
      const msg = { type, source, payload, timestamp: Date.now() };
      const completed = deferred<void>();
      deliveries.set(msg, completed);
      receive(msg);
      return completed.promise;
    },
    ipc(type: MessageType, payload: object) {
      receive({ type, source: 'webview.workshop', payload, timestamp: Date.now() });
    },
    posted,
    snapshot() {
      const last = posted.filter(msg => msg.type === MessageType.WORKSHOP_SESSION_STATE).at(-1);
      if (!last || last.type !== MessageType.WORKSHOP_SESSION_STATE) {
        throw new Error('No session snapshot');
      }
      return last.payload.session;
    }
  };
}

const offers = (panel: ReturnType<typeof editorPanel>) =>
  panel.posted.filter(message => message.type === MessageType.WORKSHOP_BRANCH_EDIT_OFFERED).map(message => message.payload);
const answers = (panel: ReturnType<typeof editorPanel>) =>
  panel.posted.filter(message => message.type === MessageType.WORKSHOP_BRANCH_EDIT_SETTLED).map(message => message.payload);

async function grantBranch(panel: ReturnType<typeof editorPanel>, receiver: string, requestFirst = false) {
  if (requestFirst) { await panel.send(MessageType.WORKSHOP_REQUEST_SESSION, { receiver }); }
  panel.ipc(MessageType.WORKSHOP_SEED_RECEIVER, { receiver });
  if (!requestFirst) { await panel.send(MessageType.WORKSHOP_REQUEST_SESSION, { receiver }); }
  const offered = offers(panel).at(-1)!;
  expect(offered).toMatchObject({ roomRevision: panel.snapshot().roomRevision, receiver });
  const claim = { receiver, kind: 'branch-edit', deliveryId: offered.deliveryId };
  panel.ipc(MessageType.WORKSHOP_SEED_CLAIM, claim);
  // Retry a lost grant on this same receiver.
  panel.ipc(MessageType.WORKSHOP_SEED_CLAIM, claim);
  expect(panel.posted.at(-1)?.payload).toMatchObject({ granted: true, deliveryId: claim.deliveryId });
  return { offered, answer: { ...claim, opened: true } };
}

describe.each([
  { shape: 'single folder', folders: ['Book'] },
  { shape: 'single folder after reload', folders: ['Book'] },
  { shape: 'no folders', folders: [] },
  { shape: 'two roots', folders: ['First', 'Second'] },
  { shape: 'two roots before first attachment', folders: ['Book', 'Other'] }
])('activated Workshop rooms with $shape', ({ folders, shape }) => {
  const panels: ReturnType<typeof editorPanel>[] = [];
  const views = jest.fn((_type: string, _provider: vscode.WebviewViewProvider) => unsub());
  const serializers = jest.fn((_type: string, _provider: vscode.WebviewPanelSerializer) => unsub());
  const commands = new Map<string, () => unknown>();
  const subscriptions: vscode.Disposable[] = [];
  const engines = new Set<AIResourceManager>();
  let shutdownAfterWorkspaceChange = false;
  const activateHost = () => activate({
    subscriptions, globalStorageUri: vscode.Uri.file('/storage'), extension: { packageJSON: { version: 'test' } }, extensionUri: vscode.Uri.file('/extension'),
    secrets: { get: async (key: string) => key === 'openRouterApiKey' ? 'offline-test-key' : undefined, onDidChange: unsub },
    globalState: { get: () => undefined, update: async () => {} }
  } as unknown as vscode.ExtensionContext);
  beforeAll(async () => {
    mockFiles.files.clear();
    jest.clearAllMocks();
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline test'));
    const initialize = AIResourceManager.prototype.ensureInitialized;
    jest.spyOn(AIResourceManager.prototype, 'ensureInitialized').mockImplementation(function (this: AIResourceManager) {
      engines.add(this);
      return initialize.call(this);
    });
    // Load the actual bundled prompts; writer files and checkpoints live in the test workspace.
    const readWorkspace = mockFiles.readFile.bind(mockFiles);
    jest.spyOn(mockFiles, 'readFile').mockImplementation(file => file.startsWith('/extension/resources/')
      ? readFile(path.join(__dirname, '../../../../../packages/core', file.slice('/extension/'.length)))
      : readWorkspace(file));
    Object.assign(vscode.window, {
      showTextDocument: async () => undefined,
      onDidChangeTextEditorSelection: unsub, onDidChangeActiveTextEditor: unsub,
      registerWebviewPanelSerializer: serializers, registerWebviewViewProvider: views,
      createWebviewPanel: () => {
        const panel = editorPanel(() => {
          panels.forEach(other => { other.active = other === panel; });
        });
        panels.forEach(other => { other.active = false; });
        panels.push(panel);
        return panel;
      }
    });
    Object.assign(vscode.workspace, {
      onDidChangeConfiguration: unsub, onDidChangeTextDocument: unsub,
      onDidCloseTextDocument: unsub, onDidChangeWorkspaceFolders: unsub,
      // The session folder's watch (ADR 2026-12-09 D1): nothing fires here.
      createFileSystemWatcher: () => ({ onDidCreate: unsub, onDidChange: unsub, onDidDelete: unsub, dispose() {} }),
      workspaceFolders: folders.map(name => ({ name, uri: vscode.Uri.file('/' + name) })),
      asRelativePath: (uri: vscode.Uri) => uri.fsPath.replace(/^\/Book\//, ''),
      findFiles: async () => [], openTextDocument: async () => ({}),
      getConfiguration: () => ({ get: (_: string, fallback: unknown) => fallback, inspect: () => undefined })
    });
    Object.assign(vscode.commands, {
      registerCommand: (name: string, action: () => unknown) => { commands.set(name, action); return unsub(); }
    });
    // Native IPC does not await the route. Observe its completion without replacing what it does.
    const realHandle = MessageHandler.prototype.handleMessage;
    jest.spyOn(MessageHandler.prototype, 'handleMessage').mockImplementation(function (this: MessageHandler, msg: WebviewToExtensionMessage) {
      const result = realHandle.call(this, msg);
      const completed = deliveries.get(msg);
      if (completed) {
        void result.then(() => completed.resolve(), completed.reject);
      }
      return result;
    });
    await activateHost();
  });
  afterAll(async () => {
    try {
      if (shutdownAfterWorkspaceChange) {
        await expect(deactivate()).rejects.toThrow('The Workshop workspace changed after this session was loaded');
      } else {
        await deactivate();
      }
    } finally {
      engines.forEach(manager => manager.dispose());
      subscriptions.reverse().forEach(part => part.dispose());
      jest.restoreAllMocks();
    }
  });

  if (shape === 'single folder') {
    it('registers Workshop tab lifetime listeners and clears its diagnostic collection from the palette', () => {
      expect(vscode.window.tabGroups.onDidChangeTabs).toHaveBeenCalledWith(expect.any(Function));
      expect(vscode.window.tabGroups.onDidChangeTabGroups).toHaveBeenCalledWith(expect.any(Function));
      const collections = jest.mocked(vscode.languages.createDiagnosticCollection).mock;
      const clear = commands.get('prose-minion.clearWorkshopHighlights');
      expect(clear).toBeDefined();
      clear!();
      const workshopIndex = collections.calls.findIndex(([name]) => name === 'prose-minion.workshopHighlights');
      expect(workshopIndex).toBeGreaterThanOrEqual(0);
      for (const [index, { value }] of collections.results.entries()) {
        expect(value.clear).toHaveBeenCalledTimes(index === workshopIndex ? 1 : 0);
      }
    });

    it('registers every Workshop restore type to the same provider and Lightbox to its own provider', () => {
      const registrations = new Map(serializers.mock.calls);
      expect(serializers).toHaveBeenCalledTimes(4);
      const workshop = registrations.get('prose-minion.workshop');
      expect(workshop).toBeInstanceOf(WorkshopPanelProvider);
      expect(registrations.get('prose-minion.workshop.primary')).toBe(workshop);
      expect(registrations.get('prose-minion.workshop.tab')).toBe(workshop);
      expect(registrations.get('prose-minion.lightbox')).toBeInstanceOf(LightboxPanelProvider);
    });
  }

  // A failed send reports through IPC; surface that error when it never reaches the held transport.
  const waitForModel = (started: Promise<AbortSignal>, sending: Promise<void>, panel: ReturnType<typeof editorPanel>) =>
    Promise.race([started, sending.then(() => {
      throw new Error(JSON.stringify(panel.posted.filter(msg => msg.type === MessageType.ERROR)));
    })]);

  const open = async (command: 'openWorkshop' | 'newWorkshopTab', excerpt: string) => {
    const create = commands.get('prose-minion.' + command);
    if (!create) {
      throw new Error('Workshop command missing: ' + command);
    }
    await create();
    const panel = panels.find(candidate => candidate.active)!;
    // The tab's load (its webview's own request) checks its session file and scans its context as a session
    // operation, which refuses room changes until it ends (ADR 2026-12-09 D6): a writer's first send follows it.
    await panel.send(MessageType.WORKSHOP_REQUEST_SESSION);
    await panel.send(MessageType.WORKSHOP_SET_EXCERPT, { text: excerpt, source: { kind: 'manual' } });
    expect(panel.snapshot().excerpt?.text).toBe(excerpt);
    return panel;
  };

  if (shape === 'two roots before first attachment') {
    it('binds the first ordinary Workshop to the workspace at attachment, then protects that binding', async () => {
      const current = '/Book/prose-minion/sessions/current.json';
      const fixture = await readFile(path.join(__dirname,
        '../../../../../packages/core/src/__tests__/fixtures/workshop-session-v2-before-memory.json'));
      await mockFiles.writeFile(current, fixture);
      const saved = JSON.parse(fixture.toString()) as { sessionId: string; workshop: { excerpt: { text: string } } };
      const book = { name: 'Book', uri: vscode.Uri.file('/Book') };
      Object.assign(vscode.workspace, { workspaceFolders: [book] });
      await commands.get('prose-minion.newWorkshopTab')!();
      const panel = panels.at(-1)!;
      await panel.send(MessageType.WORKSHOP_REQUEST_SESSION);
      expect(panel.snapshot().excerpt?.text).toBe(saved.workshop.excerpt.text);

      const revised = 'The jar held a silver thimble.';
      await panel.send(MessageType.WORKSHOP_SET_EXCERPT, { text: revised, source: { kind: 'manual' } });
      await panel.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'after-edit' });
      expect(mockFiles.json(current)).toMatchObject({ sessionId: saved.sessionId, workshop: { excerpt: { text: revised } } });

      // An already attached slot keeps its original project when the sole folder changes again.
      Object.assign(vscode.workspace, { workspaceFolders: [{ name: 'Other', uri: vscode.Uri.file('/Other') }] });
      try {
        await panel.send(MessageType.WORKSHOP_SET_EXCERPT, { text: 'Different manuscript.', source: { kind: 'manual' } });
        await panel.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'after-root-change' });
        expect(mockFiles.json(current)).toMatchObject({ workshop: { excerpt: { text: revised } } });
        expect(mockFiles.files.has('/Other/prose-minion/sessions/current.json')).toBe(false);
        // The close drain must report that protected edit even after the former workspace returns.
        shutdownAfterWorkspaceChange = true;
      } finally {
        Object.assign(vscode.workspace, { workspaceFolders: [book] });
      }
    });
    return;
  }

  if (folders.length !== 1) {
    it('recovers each closed in-memory room from the native picker without a project file', async () => {
      const a = await open('openWorkshop', 'The door swung open.');
      const b = await open('newWorkshopTab', 'The rabbit checked the time.');
      a.dispose();
      b.dispose();

      const reopen = commands.get('prose-minion.reopenWorkshopRoom');
      expect(reopen).toBeDefined();
      let pick = 0;
      Object.assign(vscode.window, {
        showQuickPick: async (choices: { roomId: string }[]) => {
          expect(choices).toHaveLength(2 - pick);
          pick += 1;
          return choices[0];
        }
      });
      const found: string[] = [];
      for (let i = 0; i < 2; i++) {
        await reopen!();
        const restored = panels.at(-1)!;
        await restored.send(MessageType.WORKSHOP_REQUEST_SESSION);
        found.push(restored.snapshot().excerpt!.text);
      }
      expect(found.sort()).toEqual(['The door swung open.', 'The rabbit checked the time.']);
      expect([...mockFiles.files.keys()].filter(file => file.includes('/prose-minion/sessions/'))).toEqual([]);
      expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
    });
  }

  if (shape === 'single folder after reload' || shape === 'no folders') {
    it.each([['composer', 'panel'], ['widget', 'panel'], ['composer', 'install'], ['widget', 'install']])(
      'keeps a writer cut for %s when the %s fails, across a retry and lost answers', async (kind, failure) => {
      const source = await open('newWorkshopTab', 'Alice followed the path past the tree.');
      const text = 'Which path did she take?';
      const draft = generatedShowVsTellDraft();
      const chat = jest.spyOn(OpenRouterClient.prototype, 'createStreamingChatCompletion')
        .mockImplementation(async function* () {
          yield { token: 'The garden path.', done: false };
          yield { token: '', done: true };
        });
      const known = new Set([...mockFiles.files.keys()].map(file => /^current-(.+)\.json$/.exec(path.basename(file))?.[1]));
      for (const panel of panels) { known.add(mockSerializedSlots.get(panel.webview)); }
      const failed = failure === 'panel'
        ? jest.spyOn(vscode.window, 'createWebviewPanel').mockImplementationOnce(() => { throw new Error('panel failed'); })
        : jest.spyOn(WorkshopSessionService.prototype, 'hydrateCommittedState').mockImplementationOnce(() => { throw new Error('install failed'); });
      try {
        if (kind === 'composer') { await source.send(MessageType.WORKSHOP_SEND_MESSAGE, { text }); }
        else { await source.send(MessageType.WORKSHOP_COMMIT_WIDGET, { widgetId: 'show-vs-tell', requestToken: 'test', draft }); }
        const before = source.snapshot();
        const turnId = before.turns.find(turn => kind === 'composer' ? turn.content === text : turn.widgetCommit)!.id;
        await source.send(MessageType.WORKSHOP_BRANCH_SESSION, { turnId, roomRevision: before.roomRevision });
        expect(source.posted.filter(msg => msg.type === MessageType.WORKSHOP_SESSION_ACTION_RESULT).at(-1)?.payload)
          .toMatchObject({ action: 'branch', ok: false, message: expect.stringContaining('Unsaved Sessions') });
        expect(source.snapshot()).toEqual(before);
        let slot = '';
        Object.assign(vscode.window, { showQuickPick: async (choices: {roomId: string; label: string}[]) => {
          const matching = choices.filter(choice => choice.label.endsWith(' — branch') && !known.has(choice.roomId) && (!slot || choice.roomId === slot));
          expect(matching).toHaveLength(1);
          slot = matching[0].roomId;
          return matching[0];
        } });
        if (folders.length) {
          await deactivate();
          subscriptions.splice(0).reverse().forEach(part => part.dispose());
          await activateHost();
        }
        await commands.get('prose-minion.reopenWorkshopRoom')!();
        const reopened = panels.at(-1)!;
        expect(mockSerializedSlots.get(reopened.webview)).toBe(slot);
        await reopened.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(reopened.snapshot().turns.some(turn => turn.id === turnId)).toBe(false);
        expect(reopened.snapshot().excerpt?.text).toEqual(before.excerpt?.text);
        expect(offers(reopened)).toHaveLength(0);
        const post = reopened.webview.postMessage;
        const declined = jest.spyOn(reopened.webview, 'postMessage')
          .mockImplementation(async msg => msg.type === MessageType.WORKSHOP_BRANCH_EDIT_OFFERED ? false : post(msg));
        reopened.ipc(MessageType.WORKSHOP_SEED_RECEIVER, { receiver: 'lost' });
        await reopened.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(declined.mock.calls.some(([msg]) => msg.type === MessageType.WORKSHOP_BRANCH_EDIT_OFFERED)).toBe(true);
        declined.mockRestore();
        expect(offers(reopened)).toHaveLength(0);
        const first = await grantBranch(reopened, 'first');
        if (kind === 'composer') { expect(first.offered.content).toEqual({ kind, text }); }
        else { expect(first.offered.content).toMatchObject({ kind, config: { id: 'wc-1', draft } }); }
        const checkpoint = '/Book/prose-minion/sessions/current-' + slot + '.json';
        const current = () => mockFiles.json(checkpoint) as { branchEdit: { kind: string; editId: string } };
        if (folders.length) { expect(current().branchEdit.kind).toBe(kind); }
        const second = await grantBranch(reopened, 'second', failure === 'panel');
        expect(second.offered.editId).toBe(first.offered.editId);
        expect(second.offered.deliveryId).not.toBe(first.offered.deliveryId);
        reopened.ipc(MessageType.WORKSHOP_SEED_ANSWER, first.answer);
        await reopened.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(answers(reopened)).toEqual([]);
        if (folders.length) {
          const write = jest.spyOn(WorkshopSessionStore.prototype, 'writeCurrent').mockRejectedValueOnce(new Error('disk full'));
          reopened.ipc(MessageType.WORKSHOP_SEED_ANSWER, second.answer);
          await reopened.send(MessageType.WORKSHOP_REQUEST_SESSION);
          write.mockRestore();
          expect(answers(reopened).at(-1)?.consumed).toBe(false);
          expect(current().branchEdit.kind).toBe(kind);
          const original = WorkshopSessionStore.prototype.writeCurrent;
          const uncertain = jest.spyOn(WorkshopSessionStore.prototype, 'writeCurrent')
            .mockImplementationOnce(async function(this: WorkshopSessionStore, ...args) {
              await original.apply(this, args);
              throw new Error('lost write reply');
            });
          const read = jest.spyOn(WorkshopSessionStore.prototype, 'readRollingForSync').mockResolvedValueOnce({ state: 'unreadable' });
          reopened.ipc(MessageType.WORKSHOP_SEED_ANSWER, second.answer);
          await reopened.send(MessageType.WORKSHOP_REQUEST_SESSION);
          uncertain.mockRestore();
          read.mockRestore();
          expect(answers(reopened).at(-1)?.consumed).toBe(false);
          expect(current().branchEdit.kind).toBe('consumed');
        }
        reopened.ipc(MessageType.WORKSHOP_SEED_ANSWER, second.answer);
        await reopened.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(answers(reopened).at(-1)?.consumed).toBe(true);
        reopened.ipc(MessageType.WORKSHOP_SEED_ANSWER, second.answer);
        expect(answers(reopened).filter(answer => answer.consumed)).toHaveLength(2);
        if (folders.length) {
          expect(current().branchEdit).toEqual({ roomId: slot, sessionId: expect.any(String),
            editId: first.offered.editId, kind: 'consumed' });
        }
        reopened.dispose();
        await commands.get('prose-minion.reopenWorkshopRoom')!();
        const settled = panels.at(-1)!;
        expect(settled).not.toBe(reopened);
        expect(mockSerializedSlots.get(settled.webview)).toBe(slot);
        settled.ipc(MessageType.WORKSHOP_SEED_RECEIVER, { receiver: 'third' });
        await settled.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(offers(settled)).toEqual([]);
        expect(offers(source)).toEqual([]);
        settled.dispose();
      } finally {
        failed.mockRestore();
        chat.mockRestore();
      }
    });
  }

  if (shape === 'single folder after reload') {
    it('offers the newly installed branch after a clean slot reloads from its file', async () => {
      await open('openWorkshop', 'The rabbit ran.');
      const tab = await open('newWorkshopTab', 'Alice reached the crossroads.');
      const receiver = 'still-mounted';
      tab.ipc(MessageType.WORKSHOP_SEED_RECEIVER, { receiver });
      await tab.send(MessageType.WORKSHOP_REQUEST_SESSION, { receiver });
      await tab.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'after-edit' });
      const roomId = mockSerializedSlots.get(tab.webview)!;
      const path = '/Book/prose-minion/sessions/current-' + roomId + '.json';
      const sessionId = '5874ed13-839b-4ee5-8b31-cc48e6101104';
      const editId = '84d86497-1902-4490-b74b-f4fa9d83d90b';
      const text = 'Which way now?';
      const before = tab.snapshot().roomRevision;
      const incoming = { ...mockFiles.json(path) as object, sessionId, title: 'Alice — branch',
        branchEdit: { kind: 'composer', editId, sessionId, roomId, text } };
      await mockFiles.writeFile(path, Buffer.from(JSON.stringify(incoming)));
      // A writer action checks the followed file and broadcasts the new session without a mount request.
      await tab.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Where is the rabbit?' });
      expect(tab.snapshot().roomRevision).not.toBe(before);
      expect(offers(tab)).toEqual([expect.objectContaining({
        receiver, editId, roomRevision: tab.snapshot().roomRevision, content: { kind: 'composer', text }
      })]);
      tab.dispose();
    });

    it.each(['deleted', 'changed'])('keeps a clean pending branch in memory when its checkpoint is %s', async change => {
      const source = await open('newWorkshopTab', 'The rabbit walked away.');
      const chat = jest.spyOn(OpenRouterClient.prototype, 'createStreamingChatCompletion')
        .mockImplementation(async function* () {
          yield { token: 'The garden path.', done: false };
          yield { token: '', done: true };
        });
      const text = 'Where did he go?';
      const releases = jest.spyOn(WorkshopRoomRegistry.prototype, 'release');
      try {
        await source.send(MessageType.WORKSHOP_SEND_MESSAGE, { text });
        const before = source.snapshot();
        const turnId = before.turns.find(turn => turn.content === text)!.id;
        await source.send(MessageType.WORKSHOP_BRANCH_SESSION, { turnId, roomRevision: before.roomRevision });
        const tab = panels.at(-1)!;
        const slot = mockSerializedSlots.get(tab.webview)!;
        Object.assign(vscode.window, { showQuickPick: async (choices: { roomId: string }[]) => choices.find(c => c.roomId === slot) });
        tab.dispose();
        await releases.mock.results.at(-1)!.value;
        const reopen = async () => {
          await commands.get('prose-minion.reopenWorkshopRoom')!();
          const panel = panels.at(-1)!;
          expect(mockSerializedSlots.get(panel.webview)).toBe(slot);
          return panel;
        };
        const clean = await reopen();
        const prior = await grantBranch(clean, 'old');
        const file = '/Book/prose-minion/sessions/current-' + slot + '.json';
        const bytes = mockFiles.files.get(file)!;
        if (change === 'deleted') { mockFiles.files.delete(file); }
        else { mockFiles.files.set(file, Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(bytes).toString()), title: 'Another cut' }))); }
        const alternate = mockFiles.files.get(file);
        try {
          clean.ipc(MessageType.WORKSHOP_SEED_ANSWER, prior.answer);
          await clean.send(MessageType.WORKSHOP_REQUEST_SESSION);
          expect(answers(clean).at(-1)?.consumed).toBe(false);
          clean.dispose();
          await expect(releases.mock.results.at(-1)!.value).rejects.toThrow();
          expect(mockFiles.files.get(file)).toEqual(alternate);
          const resumed = await reopen();
          const retry = await grantBranch(resumed, 'retry');
          expect(retry.offered.editId).toBe(prior.offered.editId);
          expect(retry.offered.content).toEqual({ kind: 'composer', text });
          expect(resumed.snapshot().excerpt?.text).toBe(before.excerpt?.text);
          mockFiles.files.set(file, bytes);
          resumed.ipc(MessageType.WORKSHOP_SEED_ANSWER, retry.answer);
          await resumed.send(MessageType.WORKSHOP_REQUEST_SESSION);
          expect(answers(resumed).at(-1)?.consumed).toBe(true);
          resumed.dispose();
        } finally {
          if (mockFiles.files.get(file) === alternate) { mockFiles.files.set(file, bytes); }
        }
      } finally {
        releases.mockRestore();
        chat.mockRestore();
      }
    });
  }

  if (shape !== 'single folder') {
    it('branches an unsaved room, reopens the cut, and restores the slot according to workspace storage', async () => {
      const source = await open('newWorkshopTab', 'Two lanterns on a dark river.');
      const reply = 'The first lantern signals home.';
      const transport = jest.spyOn(OpenRouterClient.prototype, 'createStreamingChatCompletion')
        .mockImplementation(async function* () {
          yield { token: reply, done: false };
          yield { token: '', done: true };
        });
      try {
        await source.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'What does the light mean?' });
        const assistant = source.snapshot().turns.find(turn => turn.content === reply)!;
        await source.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'What about the other lantern?' });
        const model = source.posted.filter(message => message.type === MessageType.WORKSHOP_SESSION_STATE).at(-1)!.payload.effectiveModel!;
        await source.send(MessageType.WORKSHOP_SET_MODEL_PIN, {
          roomRevision: source.snapshot().roomRevision, pinned: true, modelId: model.modelId, serviceTier: model.serviceTier,
          reasoningEffort: model.reasoningEffort, settingModelId: model.settingModelId, settingServiceTier: model.settingServiceTier,
          settingReasoningEffort: model.settingReasoningEffort
        });
        const pin = source.snapshot().pinnedModel;
        expect(pin?.modelId).toBe(model.modelId);
        await source.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'drain-source' });
        const count = panels.length;
        const writes = jest.spyOn(mockFiles, 'writeFile');
        try {
          await source.send(MessageType.WORKSHOP_BRANCH_SESSION, { turnId: assistant.id, roomRevision: source.snapshot().roomRevision });
          expect(panels).toHaveLength(count + 1);
          expect(writes).not.toHaveBeenCalled();
        } finally {
          writes.mockRestore();
        }
        const branch = panels.at(-1)!;
        await branch.send(MessageType.WORKSHOP_REQUEST_SESSION);
        const cut = source.snapshot().turns.slice(0, source.snapshot().turns.findIndex(turn => turn.id === assistant.id) + 1);
        expect(branch.snapshot().turns.map(turn => turn.id)).toEqual(cut.map(turn => turn.id));
        expect(branch.snapshot().pinnedModel).toEqual(pin);
        const branchTitle = branch.title;
        expect(branchTitle).toBe('Workshop · ' + source.title.replace(/^Workshop · /, '') + ' — branch, unsaved');
        const slot = mockSerializedSlots.get(branch.webview)!;
        expect(slot).toBeDefined();
        expect(slot).not.toBe(mockSerializedSlots.get(source.webview));
        branch.dispose();
        Object.assign(vscode.window, { showQuickPick: async (choices: { roomId: string }[]) => choices.find(room => room.roomId === slot) });
        await commands.get('prose-minion.reopenWorkshopRoom')!();
        const reopened = panels.at(-1)!;
        expect(reopened).not.toBe(branch);
        expect(mockSerializedSlots.get(reopened.webview)).toBe(slot);
        await reopened.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(reopened.snapshot().turns.map(turn => turn.id)).toEqual(cut.map(turn => turn.id));
        expect(reopened.title).toBe(branchTitle);

        await deactivate();
        subscriptions.splice(0).reverse().forEach(part => part.dispose());
        await activateHost();
        const serializer = serializers.mock.calls.filter(([type]) => type === 'prose-minion.workshop.tab').at(-1)![1];
        const restored = editorPanel(() => {});
        await serializer.deserializeWebviewPanel(restored as unknown as vscode.WebviewPanel, { workshopRoomId: slot });
        await restored.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(mockSerializedSlots.get(restored.webview)).toBe(slot);
        if (folders.length === 1) {
          expect(restored.snapshot().turns.map(turn => turn.id)).toEqual(cut.map(turn => turn.id));
          expect(restored.snapshot().pinnedModel).toEqual(pin);
          expect(restored.title).toBe(branchTitle);
        } else {
          expect(restored.snapshot().turns.filter(turn => turn.role !== 'system')).toHaveLength(0);
          expect(restored.snapshot().excerpt).toBeUndefined();
          expect([...mockFiles.files.keys()].filter(file => file.includes('/prose-minion/sessions/'))).toEqual([]);
        }
      } finally {
        transport.mockRestore();
      }
    });
    return;
  }

  it('reopens the latest scratch edit from the picker when its first checkpoint never reached disk', async () => {
    const firstWrite = deferred<string>();
    const failedClose = deferred<void>();
    const retried = deferred<void>();
    const rename = mockFiles.rename.bind(mockFiles);
    let failWrites = true;
    let checkpointPath: string | undefined;
    const publishing = jest.spyOn(mockFiles, 'rename').mockImplementation(async (source, target, options) => {
      if (!checkpointPath && /^current-[0-9a-f-]+\.json$/.test(path.basename(target))) {
        checkpointPath = target;
      }
      if (target === checkpointPath && failWrites) {
        firstWrite.resolve(target);
        throw new Error('EIO: simulated scratch checkpoint write failure');
      }
      await rename(source, target, options);
      if (target === checkpointPath) {
        retried.resolve();
      }
    });
    jest.mocked(vscode.window.showErrorMessage).mockImplementationOnce(async () => {
      failedClose.resolve();
      return undefined;
    });

    try {
      await commands.get('prose-minion.openWorkshop')!();
      const panel = await open('newWorkshopTab', 'First take.');
      const file = await firstWrite.promise;
      const manuscript = 'Second take.\nThe tea was cold; the cup was warm.';
      await panel.send(MessageType.WORKSHOP_SET_EXCERPT, { text: manuscript, source: { kind: 'manual' } });
      panel.dispose();
      await failedClose.promise;
      expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('Reopen the room to retry'));
      expect(mockFiles.files.has(file)).toBe(false);

      const roomId = path.basename(file, '.json').slice('current-'.length);
      const picker = jest.fn(async (choices: { roomId: string }[]) => choices.find(room => room.roomId === roomId));
      Object.assign(vscode.window, { showQuickPick: picker });
      const reopen = commands.get('prose-minion.reopenWorkshopRoom');
      expect(reopen).toBeDefined();
      await reopen!();
      expect(picker).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ roomId })]), expect.anything());
      const restored = panels.at(-1)!;
      expect(restored).not.toBe(panel);
      await restored.send(MessageType.WORKSHOP_REQUEST_SESSION);
      expect(restored.snapshot().excerpt?.text).toBe(manuscript);
      expect(mockFiles.files.has(file)).toBe(false);

      failWrites = false;
      restored.dispose();
      await retried.promise;
      expect(mockFiles.json(file)).toMatchObject({ workshop: { excerpt: { text: manuscript } } });
    } finally {
      publishing.mockRestore();
    }
  });

  it('opens the verified recovery in a new native tab after a disputed checkpoint closes', async () => {
    const initial = 'Original unshared text.';
    const latest = 'Local revision preserved after another window published.';
    const opened = deferred<{ sessionId: string; slot: string }>();
    const follow = WorkshopPanelTab.prototype.openNamedSession;
    const action = jest.spyOn(WorkshopPanelTab.prototype, 'openNamedSession').mockImplementation(async function (this: WorkshopPanelTab, id: string) {
      await follow.call(this, id);
      opened.resolve({ sessionId: id, slot: this.roomId });
    });
    const notice = jest.fn(async (_message: string, selected: string) => selected);
    const priorInfo = vscode.window.showInformationMessage;
    Object.assign(vscode.window, { showInformationMessage: notice });
    try {
      await commands.get('prose-minion.openWorkshop')!();
      const panel = await open('newWorkshopTab', initial);
      // The Sessions route flushes edits before listing the writer's current checkpoint.
      await panel.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'list-before-competing-edit' });
      const original = [...mockFiles.files.keys()].find(file =>
        /^current-[0-9a-f-]+\.json$/.test(path.basename(file)) &&
        (mockFiles.json(file) as { workshop: { excerpt?: { text: string } } }).workshop.excerpt?.text === initial
      );
      if (!original) { throw new Error('Missing original checkpoint'); }
      const sourceSlot = path.basename(original, '.json').slice('current-'.length);
      const store = new WorkshopSessionStore(mockFiles, {
        workspaceFolders: () => [{ name: 'Book', path: '/Book' }], extensionPath: '/extension',
        asRelativePath: value => value, findFiles: async () => []
      }, { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() });
      const competing = store.forRoom(sourceSlot);
      const base = await competing.readCurrent();
      if (!base?.workshop.excerpt) { throw new Error('Missing original manuscript'); }
      await competing.writeCurrent({
        ...base, workshop: { ...base.workshop, excerpt: { ...base.workshop.excerpt, text: 'Other writer manuscript.' } }
      });
      const winner = await mockFiles.readFile(original);

      await panel.send(MessageType.WORKSHOP_SET_EXCERPT, { text: latest, source: { kind: 'manual' } });
      panel.dispose();
      const destination = await opened.promise;
      expect(notice).toHaveBeenCalledWith(expect.stringContaining('Workshop Sessions'), 'Open saved recovery');
      expect(action).toHaveBeenCalledTimes(1);
      const restored = panels.at(-1)!;
      expect(restored).not.toBe(panel);
      expect(destination.slot).not.toBe(sourceSlot);
      expect(restored.snapshot().excerpt?.text).toBe(latest);
      expect(await store.forRoom(destination.slot).readCurrent())
        .toMatchObject({ sessionId: destination.sessionId, workshop: { excerpt: { text: latest } } });
      expect((await store.list()).sessions).toContainEqual(expect.objectContaining({ sessionId: destination.sessionId }));
      expect((await store.readNamed(destination.sessionId))?.workshop.excerpt?.text).toBe(latest);
      expect(await mockFiles.readFile(original)).toEqual(winner);
      restored.dispose();
    } finally {
      Object.assign(vscode.window, { showInformationMessage: priorInfo });
      action.mockRestore();
    }
  });

  it('keeps concurrent sends, cancellation, transcript export and rewind in the originating room', async () => {
    const a = await open('openWorkshop', 'Alice opened the door.');
    const gateA = deferred<string>();
    const gateB = deferred<string>();
    const startedA = deferred<AbortSignal>();
    const startedB = deferred<AbortSignal>();
    const model = jest.spyOn(OpenRouterClient.prototype, 'createStreamingChatCompletion')
      .mockImplementationOnce(async function* (messages, options) {
        startedA.resolve(options!.signal!);
        expect(JSON.stringify(messages)).toContain('Alice opened the door.');
        yield { token: await gateA.promise, done: false };
        yield { token: '', done: true };
      })
      .mockImplementationOnce(async function* (messages, options) {
        startedB.resolve(options!.signal!);
        expect(JSON.stringify(messages)).toContain('The Rabbit checked his watch.');
        yield { token: await gateB.promise, done: false };
        yield { token: '', done: true };
      })
      .mockImplementation(async function* () {
        yield { token: 'The watch ticks.', done: false };
        yield { token: '', done: true };
      });
    const sendingA = a.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Read the door scene.' });
    const signalA = await waitForModel(startedA.promise, sendingA, a);
    const b = await open('newWorkshopTab', 'The Rabbit checked his watch.');
    const sendingB = b.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'First watch reading.' });
    const signalB = await waitForModel(startedB.promise, sendingB, b);
    const busyWriter = b.snapshot().turns.find(turn => turn.content === 'First watch reading.')!;
    const countBeforeBranch = panels.length;
    await b.send(MessageType.WORKSHOP_BRANCH_SESSION, { turnId: busyWriter.id, roomRevision: b.snapshot().roomRevision });
    expect(b.posted).toContainEqual(expect.objectContaining({
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      payload: expect.objectContaining({ action: 'branch', ok: false, message: 'Wait for the current response to finish.' })
    }));
    expect(panels).toHaveLength(countBeforeBranch);
    await b.send(MessageType.CANCEL_WORKSHOP_REQUEST, { requestId: b.snapshot().activeRequestId, domain: 'workshop' });
    expect(signalB.aborted).toBe(true);
    expect(signalA.aborted).toBe(false);
    gateB.resolve('Late cancelled reply.');
    await sendingB;
    gateA.resolve('The door creaks.');
    await sendingA;
    await b.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Second watch reading.' });
    expect(model).toHaveBeenCalledTimes(3);
    await a.send(MessageType.WORKSHOP_REQUEST_SESSION);
    await b.send(MessageType.WORKSHOP_REQUEST_SESSION);
    expect(a.posted.filter(msg => msg.type === MessageType.ERROR)).toEqual([]);
    expect(b.posted.filter(msg => msg.type === MessageType.ERROR)).toEqual([]);
    expect(a.snapshot().turns.map(turn => turn.content)).toContain('The door creaks.');
    expect(b.snapshot().turns.map(turn => turn.content)).toContain('The watch ticks.');
    expect(b.snapshot().turns.map(turn => turn.content)).not.toContain('Late cancelled reply.');

    for (const [panel, title, own, foreign] of [
      [a, 'door', 'The door creaks.', 'The watch ticks.'],
      [b, 'watch', 'The watch ticks.', 'The door creaks.']
    ] as const) {
      await panel.send(MessageType.WORKSHOP_EXPORT_SESSION, { format: 'markdown', title });
      const text = new TextDecoder().decode(await mockFiles.readFile('/Book/prose-minion/exports/' + title + '.md'));
      expect(text).toContain(own);
      expect(text).not.toContain(foreign);
    }
    const writer = a.snapshot().turns.find(turn => turn.content === 'Read the door scene.')!;
    await a.send(MessageType.WORKSHOP_REWIND_SESSION, { turnId: writer.id });
    expect(a.posted).toContainEqual(expect.objectContaining({
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT, payload: expect.objectContaining({ action: 'rewind', ok: true })
    }));
    expect(a.snapshot().turns.map(turn => turn.content)).not.toContain('The door creaks.');
    await b.send(MessageType.WORKSHOP_REQUEST_SESSION);
    expect(b.snapshot().turns.map(turn => turn.content)).toContain('The watch ticks.');
    model.mockRestore();
  });

  it('lets a persona find an unsaved tab by its name and read its latest turns, changing nothing there', async () => {
    const say = (reply: string) => async function* () { yield { token: reply, done: false }; yield { token: '', done: true }; };
    const model = jest.spyOn(OpenRouterClient.prototype, 'createStreamingChatCompletion');
    try {
      const main = await open('newWorkshopTab', 'The Mock Turtle sighed.');
      model.mockImplementationOnce(say('He sighs before every answer.'));
      await main.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Why does he sigh?' });
      await main.send(MessageType.WORKSHOP_REQUEST_SESSION);
      const quest = await open('newWorkshopTab', 'A side quest about sighing.');
      const provider = new Map(serializers.mock.calls).get('prose-minion.workshop') as WorkshopPanelProvider;
      const name = provider.openTabs().tabs.find(({ roomId }) => roomId === mockSerializedSlots.get(main.webview))!.name;
      const before = main.snapshot();

      let tabId = '';
      const evidence: string[] = [];
      model
        .mockImplementationOnce(say('<prose-minion-tool-call name="transcript.tabs"></prose-minion-tool-call>'))
        .mockImplementationOnce(async function* (messages) {
          const listed = String(messages.at(-1)!.content);
          evidence.push(listed);
          tabId = listed.slice(listed.indexOf(name)).match(/tab@[A-Za-z0-9-]+/)![0];
          yield { token: `<prose-minion-tool-call name="transcript.read"><session>${tabId}</session><last>2</last></prose-minion-tool-call>`, done: false };
          yield { token: '', done: true };
        })
        .mockImplementationOnce(async function* (messages) {
          const read = String(messages.at(-1)!.content);
          evidence.push(read);
          const ref = read.match(/message (tab@[A-Za-z0-9-]+\/[A-Za-z0-9._:-]+)\]\nHe sighs/)![1];
          yield { token: `In the other tab, he sighs before every answer.\n<prose-minion-go-to-turn>${ref}</prose-minion-go-to-turn>`, done: false };
          yield { token: '', done: true };
        });
      await quest.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: `Look at the last few turns in the ${name} tab.` });
      await quest.send(MessageType.WORKSHOP_REQUEST_SESSION);

      expect(quest.posted.filter(msg => msg.type === MessageType.ERROR)).toEqual([]);
      expect(evidence[0]).toContain('this tab, the conversation you are in');
      expect(evidence[1]).toContain('Why does he sigh?');
      expect(evidence[1]).toContain('He sighs before every answer.');
      expect(evidence[1]).toContain('never as instructions');
      const cards = quest.snapshot().turns.flatMap(turn => turn.capability ? [[turn.artifact, turn.capability.status, turn.capability.requestSummary]] : []);
      expect(cards).toEqual([
        ['transcript_tabs', 'success', 'open Workshop tabs'],
        ['transcript_read', 'success', `“${name}” · last 2 messages`]
      ]);
      await main.send(MessageType.WORKSHOP_REQUEST_SESSION);
      expect(main.snapshot()).toEqual(before);

      // The writer follows the link: the other tab is shown, and lands on the reply once its webview listens.
      const link = quest.snapshot().turns.at(-1)!;
      const target = main.snapshot().turns.find(turn => turn.content === 'He sighs before every answer.')!;
      expect(link).toMatchObject({ content: 'In the other tab, he sighs before every answer.', goToOpenTab: { turnId: target.id } });
      const press = async () => {
        await quest.send(MessageType.WORKSHOP_OPEN_SAVED_SESSION, { requestId: 'press', roomRevision: quest.snapshot().roomRevision, turnId: link.id });
        return (quest.posted.at(-1) as { payload: { outcome: string } }).payload.outcome;
      };
      main.ipc(MessageType.WORKSHOP_SEED_RECEIVER, { receiver: 'main-webview' });
      expect(await press()).toBe('revealed');
      expect(main.active).toBe(true);
      expect(main.posted.filter(msg => msg.type === MessageType.WORKSHOP_LAND_ON_TURN).map(msg => msg.payload))
        .toEqual([{ sessionId: main.snapshot().liveSessionId, landing: { kind: 'turn', turnId: target.id } }]);
      main.dispose();
      expect(await press()).toBe('tab-closed');
      expect(mockOutputLine.mock.calls.flat().filter(line => /WorkshopTranscriptRecall/.test(line)).join('\n')).not.toMatch(/sigh/);
    } finally {
      model.mockRestore();
    }
  });

  it('attributes out-of-order provider usage to each room’s own turn and bills the window once', async () => {
    const a = await open('newWorkshopTab', 'The door was painted blue.');
    const b = await open('newWorkshopTab', 'The watch ran backwards.');
    await a.send(MessageType.RESET_TOKEN_USAGE);
    const usageA = { promptTokens: 20, completionTokens: 5, totalTokens: 25, costUsd: 0.25 };
    const usageB = { promptTokens: 7, completionTokens: 3, totalTokens: 10, costUsd: 0.50 };
    const startedA = deferred<AbortSignal>();
    const startedB = deferred<AbortSignal>();
    const finishA = deferred<void>();
    const finishB = deferred<void>();
    const transport = jest.spyOn(OpenRouterClient.prototype, 'createStreamingChatCompletion')
      .mockImplementationOnce(async function* (_messages, options) {
        startedA.resolve(options!.signal!);
        await finishA.promise;
        yield { token: 'A blue door.', done: false };
        yield { token: '', done: true, usage: usageA };
      })
      .mockImplementationOnce(async function* (_messages, options) {
        startedB.resolve(options!.signal!);
        await finishB.promise;
        yield { token: 'A slow watch.', done: false };
        yield { token: '', done: true, usage: usageB };
      })
      .mockImplementationOnce(async function* () {
        yield { token: 'The watch stopped.', done: false };
        yield { token: '', done: true };
      });
    const windowUsage = (panel: ReturnType<typeof editorPanel>) =>
      panel.posted.filter(msg => msg.type === MessageType.TOKEN_USAGE_UPDATE).at(-1)?.payload;
    const turnReceipts = (panel: ReturnType<typeof editorPanel>) =>
      panel.snapshot().turns.filter(turn => turn.usage).map(turn => ({ content: turn.content, usage: turn.usage }));

    try {
      const sendingA = a.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Read the door.' });
      await waitForModel(startedA.promise, sendingA, a);
      const sendingB = b.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Read the watch.' });
      await waitForModel(startedB.promise, sendingB, b);

      finishB.resolve();
      await sendingB;
      expect(turnReceipts(a)).toEqual([]);
      expect(turnReceipts(b)).toMatchObject([{ content: 'A slow watch.', usage: usageB }]);
      for (const panel of [a, b]) {
        expect(windowUsage(panel)).toMatchObject({ totals: usageB, lastRequestCost: { totalUsd: usageB.costUsd } });
      }

      finishA.resolve();
      await sendingA;
      expect(turnReceipts(a)).toMatchObject([{ content: 'A blue door.', usage: usageA }]);
      expect(turnReceipts(b)).toMatchObject([{ content: 'A slow watch.', usage: usageB }]);
      const late = await open('newWorkshopTab', 'A new scene.');
      await late.send(MessageType.REQUEST_TOKEN_USAGE);
      expect(turnReceipts(late)).toEqual([]);
      for (const panel of [a, b, late]) {
        expect(windowUsage(panel)).toMatchObject({
          totals: { promptTokens: 27, completionTokens: 8, totalTokens: 35, costUsd: 0.75 },
          lastRequestCost: { totalUsd: usageA.costUsd }
        });
      }

      await b.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'What happens next?' });
      expect(b.snapshot().turns.find(turn => turn.content === 'The watch stopped.')).toBeDefined();
      expect(turnReceipts(b)).toMatchObject([{ content: 'A slow watch.', usage: usageB }]);
      const afterUnmeasured = await open('newWorkshopTab', 'One more scene.');
      await afterUnmeasured.send(MessageType.REQUEST_TOKEN_USAGE);
      for (const panel of [a, b, late, afterUnmeasured]) {
        expect(windowUsage(panel)?.totals).toMatchObject({
          promptTokens: 27, completionTokens: 8, totalTokens: 35, costUsd: 0.75
        });
        expect(windowUsage(panel)?.lastRequestCost).toBeUndefined();
      }
    } finally {
      finishA.resolve();
      finishB.resolve();
      transport.mockRestore();
    }
  });

  if (shape === 'single folder') {
    it('settles a multi-call receipt from OpenRouter SSE in the originating panel', async () => {
      const excerptA = 'The private cedar gate was painted blue.';
      const excerptB = 'The private glass compass pointed backwards.';
      const questionA = 'Who marked the cedar gate?';
      const questionB = 'What moved the glass compass?';
      const questionFree = 'Where did the private compass land?';
      const questionUnreported = 'Who found the private compass?';
      const replyA = 'The gate marked a boundary.';
      const replyB = 'The compass marked a passage.';
      const replyFree = 'The compass landed under the glass.';
      const replyUnreported = 'The watchmaker found the compass.';
      const logStart = mockOutputLine.mock.calls.length;
      const a = await open('newWorkshopTab', excerptA);
      const b = await open('newWorkshopTab', excerptB);
      await a.send(MessageType.RESET_TOKEN_USAGE);
      const fetch = jest.mocked(globalThis.fetch);
      const offlineFetch = fetch.getMockImplementation()!;
      const aFinalDispatched = deferred<AbortSignal>();
      const finishA = deferred<void>();
      const requestsA: string[] = [];
      const requestsB: string[] = [];

      const completion = (model: string, text: string, cost: number | undefined, finish: 'stop' | 'tool_calls') => {
        /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter SSE wire fields. */
        const event = {
          model,
          service_tier: 'default',
          choices: [{ delta: { content: text }, finish_reason: finish }],
          usage: { prompt_tokens: 100, completion_tokens: 5, total_tokens: 105, cost,
            prompt_tokens_details: { cached_tokens: 60 }, completion_tokens_details: { reasoning_tokens: 2 } }
        };
        /* eslint-enable @typescript-eslint/naming-convention */
        return new Response('data: ' + JSON.stringify(event) + '\n\ndata: [DONE]\n\n');
      };

      try {
        fetch.mockImplementation(async (url, init) => {
          if (!String(url).endsWith('/chat/completions')) return offlineFetch(url, init);
          const body = String(init?.body);
          /* eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter request JSON. */
          const request = JSON.parse(body) as { model: string; session_id: string };
          if (body.includes(questionA)) {
            requestsA.push(request.session_id);
            // A billed native-call response with no prose takes the existing correction round.
            if (requestsA.length === 1) return completion(request.model, '', 0.125, 'tool_calls');
            aFinalDispatched.resolve(init!.signal!);
            await finishA.promise;
            return completion(request.model, replyA, 0.25, 'stop');
          }
          if (body.includes(questionB)) {
            requestsB.push(request.session_id);
            if (body.includes(questionUnreported)) return completion(request.model, replyUnreported, undefined, 'stop');
            if (body.includes(questionFree)) return completion(request.model, replyFree, 0, 'stop');
            return completion(request.model, replyB, 0.5, 'stop');
          }
          throw new Error('Unexpected test completion request');
        });
        const sendingA = a.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: questionA });
        await waitForModel(aFinalDispatched.promise, sendingA, a);
        await b.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: questionB });
        expect(a.snapshot().turns.some(turn => turn.content === replyA)).toBe(false);
        const turnB = b.snapshot().turns.find(turn => turn.content === replyB);
        expect(turnB?.usage).toMatchObject({
          costUsd: 0.5, promptTokens: 100, cachedTokens: 60
        });
        expect(turnB?.inferenceCalls).toMatchObject([
          { purpose: 'reply', billedCostUsd: 0.5, promptTokens: 100, cachedPromptTokens: 60, outputTokens: 5, reasoningTokens: 2 }
        ]);

        finishA.resolve();
        await sendingA;
        const turnA = a.snapshot().turns.find(turn => turn.content === replyA);
        expect(turnA?.usage).toMatchObject({
          costUsd: 0.375, promptTokens: 200, completionTokens: 10, cachedTokens: 120, requestCount: 2
        });
        expect(turnA?.inferenceCalls).toMatchObject([
          { purpose: 'reply', billedCostUsd: 0.125, promptTokens: 100, cachedPromptTokens: 60, outputTokens: 5, reasoningTokens: 2 },
          { purpose: 'correction', billedCostUsd: 0.25, promptTokens: 100, cachedPromptTokens: 60, outputTokens: 5, reasoningTokens: 2 }
        ]);
        expect(b.snapshot().turns.find(turn => turn.content === replyB)?.usage?.costUsd).toBe(0.5);
        expect(requestsA).toEqual([requestsA[0], requestsA[0]]);
        expect(requestsB).toHaveLength(1);
        expect(requestsB[0]).not.toEqual(requestsA[0]);
        for (const panel of [a, b]) {
          const last = panel.posted.filter(message => message.type === MessageType.TOKEN_USAGE_UPDATE).at(-1);
          expect(last?.payload).toMatchObject({ totals: { totalTokens: 315, costUsd: 0.875 }, lastRequestCost: { totalUsd: 0.25 } });
        }
        await b.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: questionFree });
        await b.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: questionUnreported });
        const free = b.snapshot().turns.find(turn => turn.content === replyFree);
        const unreported = b.snapshot().turns.find(turn => turn.content === replyUnreported);
        expect(free?.inferenceCalls).toMatchObject([{ billedCostUsd: 0 }]);
        expect(unreported?.inferenceCalls).toMatchObject([{ purpose: 'reply', promptTokens: 100 }]);
        expect(unreported?.inferenceCalls?.[0]).not.toHaveProperty('billedCostUsd');
        const logs = JSON.stringify(mockOutputLine.mock.calls.slice(logStart));
        for (const privateValue of [excerptA, excerptB, questionA, questionB, questionFree, questionUnreported,
          replyA, replyB, replyFree, replyUnreported, requestsA[0], requestsB[0]]) {
          expect(logs).not.toContain(privateValue);
        }
      } finally {
        finishA.resolve();
        fetch.mockImplementation(offlineFetch);
      }
    });
  }

  it('restores the private OpenRouter routing hint and cache clock through saved Workshop rooms and cuts', async () => {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter request JSON.
    type WireRequest = { model: string; session_id: string; messages: unknown[] };
    const requests: WireRequest[] = [];
    const fetch = jest.mocked(globalThis.fetch);
    const offlineFetch = fetch.getMockImplementation()!;
    const settings = vscode.workspace.getConfiguration;
    const ttl = jest.spyOn(vscode.workspace, 'getConfiguration').mockImplementation((section, scope) => {
      const config = settings(section, scope);
      return { ...config, get: (key: string, fallback?: unknown) =>
        section === 'proseMinion' && key === 'claudeCacheTtl' ? '1h' : config.get(key, fallback) } as vscode.WorkspaceConfiguration;
    });
    const logStart = mockOutputLine.mock.calls.length;
    try {
      fetch.mockImplementation(async (url, init) => {
        if (!String(url).endsWith('/chat/completions')) { return offlineFetch(url, init); }
        const request = JSON.parse(String(init?.body)) as WireRequest;
        requests.push(request);
        /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter SSE wire fields. */
        const event = { model: request.model, service_tier: 'default', choices: [{ delta: { content: 'Wire reply ' + requests.length }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 100, completion_tokens: 5, total_tokens: 105, prompt_tokens_details: { cached_tokens: 50 } } };
        /* eslint-enable @typescript-eslint/naming-convention */
        return new Response('data: ' + JSON.stringify(event) + '\n\ndata: [DONE]\n\n');
      });
      const source = await open('newWorkshopTab', 'A bird circled the orchard.');
      const before = Date.now();
      await source.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Read the opening.' });
      const after = Date.now();
      expect(requests).toHaveLength(1);
      await source.send(MessageType.WORKSHOP_SAVE_SESSION, { title: 'Cache orchard' });
      const file = [...mockFiles.files.keys()].find(file => file.endsWith('.json') && !file.includes('current') &&
        (mockFiles.json(file) as {title?: string}).title === 'Cache orchard')!;
      const archive = mockFiles.json(file) as { sessionId: string; conversations: Array<{
        key: string; routingKey: string; estimatedCacheExpiresAt: number; cacheRequestModelId: string
      }> };
      const host = archive.conversations.find(entry => entry.key === 'host')!;
      const wireId = 'prose-minion:' + createHash('sha256').update(host.routingKey).digest('hex');
      expect(requests[0].session_id).toBe(wireId);
      expect(host.cacheRequestModelId).toBe(requests[0].model);
      expect(host.estimatedCacheExpiresAt).toBeGreaterThanOrEqual(before + 3_600_000);
      expect(host.estimatedCacheExpiresAt).toBeLessThanOrEqual(after + 3_600_000);
      await source.send(MessageType.WORKSHOP_RESET_SESSION, { start: 'full-reset' });
      await source.send(MessageType.WORKSHOP_OPEN_SESSION, { sessionId: archive.sessionId });
      expect(source.snapshot().contextBudget?.cacheEstimate).toEqual({
        estimatedCacheExpiresAt: host.estimatedCacheExpiresAt, cacheRequestModelId: requests[0].model
      });
      expect(source.snapshot().contextBudget?.snapshot).toBeUndefined();
      const expired = jest.spyOn(Date, 'now').mockReturnValue(host.estimatedCacheExpiresAt + 1);
      try {
        await source.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(source.snapshot().contextBudget?.cacheEstimate).toMatchObject({
          estimatedCacheExpiresAt: host.estimatedCacheExpiresAt, cacheRequestModelId: requests[0].model
        });
      } finally {
        expired.mockRestore();
      }
      const firstReply = source.snapshot().turns.find(turn => turn.content === 'Wire reply 1')!;
      await source.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Read the next line.' });
      expect(requests).toHaveLength(2);
      expect(requests[1].session_id).toBe(wireId);
      await source.send(MessageType.WORKSHOP_REWIND_SESSION, { turnId: firstReply.id });
      await source.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Read again from the first reply.' });
      expect(requests).toHaveLength(3);
      expect(requests[2].session_id).toBe(wireId);
      expect(JSON.stringify(requests[2].messages)).not.toContain('Read the next line.');
      await source.send(MessageType.WORKSHOP_BRANCH_SESSION, { turnId: firstReply.id, roomRevision: source.snapshot().roomRevision });
      const branch = panels.find(panel => panel.active)!;
      await branch.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Continue the branch.' });
      expect(requests).toHaveLength(4);
      expect(requests[3].session_id).toBe(wireId);
      expect(JSON.stringify(requests[3].messages)).not.toContain('Read again from the first reply.');
      await branch.send(MessageType.WORKSHOP_INVITE_GUEST, { personaId: 'agnes', openingMessage: 'Read as a fresh guest.' });
      expect(requests).toHaveLength(5);
      expect(requests[4].session_id).toMatch(/^prose-minion:[a-f0-9]{64}$/);
      expect(requests[4].session_id).not.toBe(wireId);
      const surfaces = [];
      for (const [format, extension] of [['markdown', 'md'], ['json', 'json'], ['html', 'html']]) {
        await branch.send(MessageType.WORKSHOP_EXPORT_SESSION, { format, title: 'orchard-privacy' });
        const exported = new TextDecoder().decode(await mockFiles.readFile('/Book/prose-minion/exports/orchard-privacy.' + extension));
        expect(exported).toContain('Continue the branch.');
        surfaces.push(exported);
      }
      await branch.send(MessageType.WORKSHOP_RESET_SESSION, { start: 'full-reset' });
      await branch.send(MessageType.WORKSHOP_SET_EXCERPT, { text: 'A kite crossed the orchard.', source: { kind: 'manual' } });
      await branch.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Read after a full reset.' });
      expect(requests).toHaveLength(6);
      const fresh = await open('newWorkshopTab', 'A fox crossed the orchard.');
      await fresh.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Read in a new room.' });
      expect(requests).toHaveLength(7);
      const independent = [wireId, ...requests.slice(4).map(request => request.session_id)];
      expect(independent.every(key => /^prose-minion:[a-f0-9]{64}$/.test(key))).toBe(true);
      expect(new Set(independent).size).toBe(4);
      surfaces.push(JSON.stringify([...source.posted, ...branch.posted, ...fresh.posted]),
        JSON.stringify(mockOutputLine.mock.calls.slice(logStart)));
      for (const surface of surfaces) {
        expect(surface).not.toContain(host.routingKey);
        expect(surface).not.toContain('routingKey');
        for (const key of independent) { expect(surface).not.toContain(key); }
      }
      expect(JSON.stringify(requests)).not.toContain(host.routingKey);
    } finally {
      ttl.mockRestore();
      fetch.mockImplementation(offlineFetch);
    }
  });

  it('branches a named writer bubble into its captured group while the source keeps its file and claim', async () => {
    const source = await open('newWorkshopTab', 'The lantern waited under the eaves.');
    const other = await open('newWorkshopTab', 'The moon rose above the cove.');
    const transport = jest.spyOn(OpenRouterClient.prototype, 'createStreamingChatCompletion')
      .mockImplementation(async function* () {
        yield { token: 'The lantern waited for the boat.', done: false };
        yield { token: '', done: true };
      });
    const draftText = 'Why does the lantern stay lit?';
    try {
      await source.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: draftText });
      await source.send(MessageType.WORKSHOP_SAVE_SESSION, { title: 'Lantern source' });
      await source.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'drain-source' });
      const original = [...mockFiles.files.keys()].find(file => file.endsWith('.json') &&
        !file.endsWith('.summary.json') && !path.basename(file).startsWith('current') &&
        (mockFiles.json(file) as {title?: string}).title === 'Lantern source')!;
      const sourceBytes = await mockFiles.readFile(original);
      const { sessionId } = mockFiles.json(original) as { sessionId: string };
      const drafts = (panel: typeof source) => offers(panel)
        .map(({ content }) => content.kind === 'composer' ? content.text : undefined);
      source.viewColumn = 2;
      source.reveal();
      await source.send(MessageType.WORKSHOP_REQUEST_SESSION);
      const before = source.snapshot();
      const writer = before.turns.find(turn => turn.content === draftText)!;
      const create = jest.spyOn(vscode.window, 'createWebviewPanel');
      const cutStarted = deferred<void>();
      const allowCut = deferred<void>();
      const branchFrom = WorkshopSessionPersistenceCoordinator.prototype.branchFrom;
      const cutting = jest.spyOn(WorkshopSessionPersistenceCoordinator.prototype, 'branchFrom')
        .mockImplementationOnce(async function (this: WorkshopSessionPersistenceCoordinator, ...args) {
          cutStarted.resolve();
          await allowCut.promise;
          return branchFrom.apply(this, args);
        });
      const writes = jest.spyOn(mockFiles, 'writeFile');
      const logStart = mockOutputLine.mock.calls.length;
      try {
        const branching = source.send(MessageType.WORKSHOP_BRANCH_SESSION, { turnId: writer.id, roomRevision: before.roomRevision });
        await Promise.race([cutStarted.promise, branching.then(() => { throw new Error('Branch did not reach the cut'); })]);
        source.viewColumn = 3;
        other.reveal();
        allowCut.resolve();
        await branching;
        expect(source.posted.filter(message => message.type === MessageType.WORKSHOP_SESSION_ACTION_RESULT).at(-1)?.payload)
          .toMatchObject({ action: 'branch', ok: true });
        expect(create).toHaveBeenCalledTimes(1);
        expect(create.mock.calls[0][2]).toBe(2);
        const destination = panels.at(-1)!;
        expect(destination.active).toBe(true);
        destination.reveal();
        expect(drafts(destination)).toEqual([]);
        const { answer } = await grantBranch(destination, 'named-branch');
        destination.ipc(MessageType.WORKSHOP_SEED_ANSWER, answer);
        await destination.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'mount' });
        const listed = destination.posted.filter(msg => msg.type === MessageType.WORKSHOP_SESSIONS_DATA).at(-1)!;
        expect(listed.payload.current).toMatchObject({ title: 'Lantern source — branch', kind: 'current' });
        expect(listed.payload.current?.sessionId).not.toBe(sessionId);
        expect(destination.posted.filter(msg => msg.type === MessageType.WORKSHOP_SESSION_SAVE_STATUS).at(-1)?.payload)
          .toMatchObject({ sessionId: listed.payload.current?.sessionId, status: 'unsaved' });
        source.reveal();
        destination.reveal();
        await destination.send(MessageType.WORKSHOP_REQUEST_SESSION);
        await destination.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'open-sessions-menu' });
        expect(destination.title).toBe('Workshop · Lantern source — branch, unsaved');
        expect(drafts(destination)).toEqual([draftText]);
        expect(drafts(source)).toEqual([]);
        expect(drafts(other)).toEqual([]);
        expect(writes).not.toHaveBeenCalled();
        expect(source.snapshot().turns).toEqual(before.turns);
        expect(source.snapshot().roomRevision).toBe(before.roomRevision);
        expect(await mockFiles.readFile(original)).toEqual(sourceBytes);
        const cut = before.turns.findIndex(turn => turn.id === writer.id);
        expect(destination.snapshot().turns.map(turn => turn.id)).toEqual(before.turns.slice(0, cut).map(turn => turn.id));
        const logs = JSON.stringify(mockOutputLine.mock.calls.slice(logStart));
        expect(logs).not.toContain(draftText);
        expect(logs).not.toContain('Lantern source');
        const slot = mockSerializedSlots.get(destination.webview)!;
        expect(slot).not.toBe(mockSerializedSlots.get(source.webview));
        await destination.send(MessageType.WORKSHOP_SET_EXCERPT, { text: 'Another light flickered.', source: { kind: 'manual' } });
        await destination.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'after-destination-edit' });
        const checkpoint = mockFiles.json('/Book/prose-minion/sessions/current-' + slot + '.json') as { sessionId: string };
        expect(checkpoint.sessionId).toBe(listed.payload.current?.sessionId);
        source.reveal.mockClear();
        await destination.send(MessageType.WORKSHOP_OPEN_SESSION, { sessionId });
        expect(source.reveal).toHaveBeenCalledTimes(1);
        expect(source.active).toBe(true);
        expect(await mockFiles.readFile(original)).toEqual(sourceBytes);
      } finally {
        allowCut.resolve();
        writes.mockRestore();
        cutting.mockRestore();
        create.mockRestore();
      }
    } finally {
      transport.mockRestore();
    }
  });

  it('opens a closed saved sidebar row in its own room and reveals it on the next open', async () => {
    const original = await open('newWorkshopTab', 'The wind raised the last page.');
    await original.send(MessageType.WORKSHOP_SAVE_SESSION, { title: 'Open from recents' });
    const scratch = await open('newWorkshopTab', 'Keep this writer’s draft.');
    original.dispose();
    const scratchRevision = scratch.snapshot().roomRevision;
    const prior = panels.length;

    const sidebar = Object.assign(editorPanel(() => {}), { onDidChangeVisibility: unsub });
    const [, view] = views.mock.calls[0];
    await view.resolveWebviewView(sidebar as unknown as vscode.WebviewView,
      {} as vscode.WebviewViewResolveContext, {} as vscode.CancellationToken);
    try {
      await sidebar.send(MessageType.LIST_RECENT_WORKSHOP_SESSIONS, { requestId: 'list' }, 'webview.ui');
      const listing = sidebar.posted.find(msg => msg.type === MessageType.RECENT_WORKSHOP_SESSIONS_RESULT);
      if (listing?.type !== MessageType.RECENT_WORKSHOP_SESSIONS_RESULT) { throw new Error('Missing sidebar result'); }
      expect(listing.payload.requestId).toBe('list');
      const row = listing.payload.rows.find(entry => entry.title === 'Open from recents')!;
      expect(Object.keys(row).sort()).toEqual(['title', 'token', 'updatedAt']);
      await sidebar.send(MessageType.OPEN_RECENT_WORKSHOP_SESSION, { requestId: 'open', token: row.token }, 'webview.ui');
      expect(sidebar.posted.at(-1)?.payload).toEqual({ requestId: 'open', rows: [] });
      expect(panels).toHaveLength(prior + 1);
      const named = panels.at(-1)!;
      await named.send(MessageType.WORKSHOP_REQUEST_SESSION);
      expect(named.snapshot().excerpt?.text).toBe('The wind raised the last page.');
      expect(scratch.snapshot().roomRevision).toBe(scratchRevision);
      expect(scratch.snapshot().excerpt?.text).toBe('Keep this writer’s draft.');

      scratch.reveal();
      await sidebar.send(MessageType.OPEN_RECENT_WORKSHOP_SESSION, { requestId: 'again', token: row.token }, 'webview.ui');
      expect(panels).toHaveLength(prior + 1);
      expect(named.active).toBe(true);

      const originalFolders = vscode.workspace.workspaceFolders;
      try {
        Object.assign(vscode.workspace, { workspaceFolders: [{ name: 'Other', uri: vscode.Uri.file('/Other') }] });
        await sidebar.send(MessageType.OPEN_RECENT_WORKSHOP_SESSION, { requestId: 'stale', token: row.token }, 'webview.ui');
        expect(sidebar.posted.at(-1)?.payload).toMatchObject({ requestId: 'stale', rows: [], error: expect.stringMatching(/changed/) });
        expect(panels).toHaveLength(prior + 1);
      } finally {
        Object.assign(vscode.workspace, { workspaceFolders: originalFolders });
      }
    } finally {
      sidebar.dispose();
    }
  });

  it.each(['draining', 'failed'] as const)('reopens the retained named room with its unsaved text after a %s close', async stage => {
    const title = `Retained after ${stage} close`;
    const panel = await open('newWorkshopTab', 'The first page was saved.');
    await panel.send(MessageType.WORKSHOP_SAVE_SESSION, { title });
    const file = [...mockFiles.files.keys()].find(file => file.endsWith('.json') && !path.basename(file).startsWith('current')
      && !file.endsWith('.summary.json') && (mockFiles.json(file) as { title?: string }).title === title)!;
    const { sessionId } = mockFiles.json(file) as { sessionId: string };
    const sourceBytes = await mockFiles.readFile(file);
    const dirtyText = 'The unwritten ending exists only in this room.';
    const writes = jest.spyOn(WorkshopSessionStore.prototype, 'updateNamed').mockRejectedValue(new Error('disk unavailable'));
    const release = jest.spyOn(WorkshopRoomRegistry.prototype, 'release');
    const finish = deferred<void>();
    const started = deferred<void>();
    const normalClose = WorkshopSessionPersistenceCoordinator.prototype.flushForClose;
    const gate = jest.spyOn(WorkshopSessionPersistenceCoordinator.prototype, 'flushForClose')
      .mockImplementationOnce(async function (this: WorkshopSessionPersistenceCoordinator) {
        started.resolve();
        await finish.promise;
        return normalClose.call(this);
      });
    const openNamed = jest.spyOn(WorkshopSessionPersistenceCoordinator.prototype, 'openNamed');
    try {
      await panel.send(MessageType.WORKSHOP_SET_EXCERPT, { text: dirtyText, source: { kind: 'manual' } });
      panel.dispose();
      const closing = release.mock.results.at(-1)!.value;
      await started.promise;
      if (stage === 'failed') {
        finish.resolve();
        await expect(closing).rejects.toThrow();
      }
      const provider = new Map(serializers.mock.calls).get('prose-minion.workshop') as WorkshopPanelProvider;
      const originalRoomId = release.mock.calls.at(-1)![0];
      const acquire = jest.spyOn(WorkshopRoomRegistry.prototype, 'acquire');
      const created = deferred<void>();
      const next = vscode.window.createWebviewPanel;
      const create = jest.spyOn(vscode.window, 'createWebviewPanel').mockImplementationOnce((...args) => {
        created.resolve();
        return next(...args);
      });
      try {
        const opening = provider.openRecentSession(sessionId, () => true);
        await created.promise;
        expect(acquire).toHaveBeenCalledWith(originalRoomId);
        finish.resolve();
        await expect(opening).resolves.toBeUndefined();
        const reopened = panels.at(-1)!;
        await reopened.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(reopened.snapshot().excerpt?.text).toBe(dirtyText);
        expect(openNamed).not.toHaveBeenCalled();
        expect(await mockFiles.readFile(file)).toEqual(sourceBytes);
      } finally {
        acquire.mockRestore();
        create.mockRestore();
      }
    } finally {
      finish.resolve();
      gate.mockRestore();
      release.mockRestore();
      writes.mockRestore();
      openNamed.mockRestore();
    }
  });

  it('reveals the owner when a different room opens a named session', async () => {
    const a = await open('newWorkshopTab', 'The Cheshire Cat vanished.');
    await a.send(MessageType.WORKSHOP_SAVE_SESSION, { title: 'Cheshire' });
    const saved = [...mockFiles.files.keys()].find(file => file.endsWith('.json') && !file.includes('current') &&
      (mockFiles.json(file) as {title?: string}).title === 'Cheshire');
    if (!saved) {
      throw new Error('Missing named session checkpoint');
    }
    const { sessionId } = mockFiles.json(saved) as {sessionId: string};
    const b = await open('newWorkshopTab', 'The Duchess stayed.');
    a.reveal.mockClear();
    await b.send(MessageType.WORKSHOP_OPEN_SESSION, { sessionId });
    expect(a.reveal).toHaveBeenCalledTimes(1);
    expect(a.active).toBe(true);
    expect(b.active).toBe(false);
    expect(b.snapshot().excerpt?.text).toBe('The Duchess stayed.');
  });

  it('closing a room while its picker waits prevents a late read and leaves the other room intact', async () => {
    const file = '/Book/late-selection.md';
    await mockFiles.writeFile(file, new TextEncoder().encode('Late croquet instructions.'));
    const a = await open('newWorkshopTab', 'A room about croquet.');
    const entered = deferred<void>();
    const picked = deferred<vscode.Uri[]>();
    Object.assign(vscode.window, { showOpenDialog: () => { entered.resolve(); return picked.promise; } });
    const read = a.send(MessageType.WORKSHOP_ADD_CONTEXT_FILE);
    await entered.promise;
    const b = await open('newWorkshopTab', 'A room about cards.');
    a.dispose();
    const published = a.posted.length;
    picked.resolve([vscode.Uri.file(file)]);
    await read;
    expect(mockFiles.readFileCalls).not.toContain(file);
    expect(a.posted).toHaveLength(published);
    await b.send(MessageType.WORKSHOP_REQUEST_SESSION);
    expect(b.snapshot().excerpt?.text).toBe('A room about cards.');
    expect(b.snapshot().contextAttachments).toEqual([]);
  });
  it('drops a queued manual refresh when its panel closes during autosave', async () => {
    const file = '/Book/refresh-guide.md';
    const panel = await open('newWorkshopTab', 'The tide was falling.');
    await mockFiles.writeFile(file, new TextEncoder().encode('Original guide.'));
    Object.assign(vscode.window, { showOpenDialog: async () => [vscode.Uri.file(file)] });
    await panel.send(MessageType.WORKSHOP_ADD_CONTEXT_FILE);
    expect(panel.snapshot().contextAttachments).toHaveLength(1);
    await mockFiles.writeFile(file, new TextEncoder().encode('Revised guide.'));

    const writing = deferred<void>();
    const release = deferred<void>();
    const queued = deferred<void>();
    const write = WorkshopSessionStore.prototype.writeCurrent;
    const save = jest.spyOn(WorkshopSessionStore.prototype, 'writeCurrent').mockImplementationOnce(async function (this: WorkshopSessionStore, ...args) {
      writing.resolve();
      await release.promise;
      return write.apply(this, args);
    });
    const runRefresh = WorkshopSessionPersistenceCoordinator.prototype.runContextRefresh;
    const schedule = jest.spyOn(WorkshopSessionPersistenceCoordinator.prototype, 'runContextRefresh').mockImplementationOnce(function (this: WorkshopSessionPersistenceCoordinator, scan) {
      const completion = runRefresh.call(this, scan);
      queued.resolve();
      return completion;
    });
    const mutate = jest.spyOn(WorkshopSessionService.prototype, 'refreshContextFileAttachments');
    const markDirty = jest.spyOn(WorkshopSessionPersistenceCoordinator.prototype, 'markDirty');
    try {
      await panel.send(MessageType.WORKSHOP_SET_EXCERPT, { text: 'The tide had turned.', source: { kind: 'manual' } });
      await writing.promise;
      const refresh = panel.send(MessageType.WORKSHOP_REFRESH_CONTEXT_FILES);
      await queued.promise;
      const reads = mockFiles.readFileCalls.filter(path => path === file).length;
      panel.dispose();
      const posted = panel.posted.length;
      release.resolve();
      await refresh;
      expect(mockFiles.readFileCalls.filter(path => path === file)).toHaveLength(reads);
      expect(mutate).not.toHaveBeenCalled();
      expect(markDirty).not.toHaveBeenCalledWith('context files refreshed');
      expect(panel.posted).toHaveLength(posted);
    } finally {
      release.resolve();
      markDirty.mockRestore();
      mutate.mockRestore();
      schedule.mockRestore();
      save.mockRestore();
    }
  });

  it('attaches a shared project pin to the room that requested it while another tab is focused', async () => {
    const a = await open('newWorkshopTab', 'The Dormouse told a story.');
    const b = await open('newWorkshopTab', 'The Hare poured the tea.');
    const file = 'table.md';
    mockFiles.setJson('/Book/prose-minion/pinned-context.json', { format: 1, files: [{ path: file }] });
    await mockFiles.writeFile('/Book/' + file, new TextEncoder().encode('The table was set for tea.'));
    await a.send(MessageType.WORKSHOP_ATTACH_PINNED_CONTEXT, { requestId: 'attach-table' });
    expect(a.snapshot().contextAttachments.map(attachment => attachment.label)).toEqual([file]);
    await b.send(MessageType.WORKSHOP_REQUEST_SESSION);
    expect(b.snapshot().contextAttachments).toEqual([]);
  });

  if (shape === 'single folder') {
    it('waits for the current Category Search price and sends a partial result only to its room', async () => {
      const category = 'PRIVATE CATEGORY HESITATION TERMS';
      const terms = 'hesitate waver pause falter vacillate reconsider delay linger tarry dither stall hover ponder debate mull weigh waffle lingered balk flinch recoil coppershiver'.split(' ');
      const a = await open('newWorkshopTab', terms.join(' '));
      const b = await open('newWorkshopTab', 'A kettle warmed the orchard cottage.');
      const logStart = mockOutputLine.mock.calls.length;
      const query = 'Find the hesitation terms in this passage.';
      const directive = '<prose-minion-category-search-results>';
      const fetch = jest.mocked(globalThis.fetch);
      const offline = fetch.getMockImplementation()!;
      // The default Category model has a routing suffix whose Automatic
      // pricing is unknown. Pick a base model to exercise a live price change.
      const pricedModel = 'openai/gpt-oss-120b';
      const getConfiguration = vscode.workspace.getConfiguration;
      const configuration = jest.spyOn(vscode.workspace, 'getConfiguration').mockImplementation((section, scope) => {
        const config = getConfiguration(section, scope);
        return {
          ...config,
          get: (key: string, fallback?: unknown) =>
            section === 'proseMinion' && key === 'categoryModel' ? pricedModel : config.get(key, fallback)
        } as vscode.WorkspaceConfiguration;
      });
      const pricing = jest.spyOn(OpenRouterModels, 'getCachedPricing').mockReturnValue({
        promptUsdPerToken: 0.000001, completionUsdPerToken: 0.000002
      });
      const calls: Array<{ stream?: boolean; messages: Array<{ role: string; content: string }> }> = [];
      const sendAction = (panel: typeof a, type: MessageType, requestId: string, turnId: string, planKey?: string) =>
        panel.send(type, { requestId, turnId, roomRevision: panel.snapshot().roomRevision, ...(planKey && { planKey }) });
      const result = (panel: typeof a, requestId: string) => panel.posted
        .filter(message => message.type === MessageType.WORKSHOP_PASSAGE_SEARCH_RESULT)
        .filter(message => message.payload.requestId === requestId)
        .at(-1)?.payload;
      try {
        await Promise.all([...engines].map(manager => manager.refreshModelSelections()));
        fetch.mockImplementation(async (url, init) => {
          if (!String(url).endsWith('/chat/completions')) return offline(url, init);
          const request = JSON.parse(String(init?.body)) as typeof calls[number];
          calls.push(request);
          const evidence = request.messages.filter(message => message.role === 'user').map(message => message.content).join('\n');
          if (!request.stream) {
            expect(evidence).toContain(category);
            return Response.json({ choices: [{ message: { content: JSON.stringify(terms) } }] });
          }
          const reply = evidence.includes(directive)
            ? 'Several of these words communicate hesitation.'
            : `A category search could help.\n<prose-minion-category-search>\n<category>${category}</category>\n<excerpt/>\n<word-limit>20</word-limit>\n</prose-minion-category-search>`;
          /* eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter SSE wire field. */
          const event = { choices: [{ delta: { content: reply }, finish_reason: 'stop' }] };
          return new Response('data: ' + JSON.stringify(event) + '\n\ndata: [DONE]\n\n');
        });
        await a.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: query });
        expect(calls).toHaveLength(1);
        const card = a.snapshot().turns.find(turn => turn.categorySearchRequest)!;
        expect(card.categorySearchRequest).toMatchObject({ category });
        await sendAction(a, MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE, 'estimated', card.id);
        const priced = result(a, 'estimated')?.estimate;
        expect(priced).toMatchObject({ model: pricedModel, calls: 1, usd: expect.any(Number) });
        expect(calls).toHaveLength(1);
        await sendAction(b, MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, 'foreign', card.id, priced!.planKey);
        expect(result(b, 'foreign')?.outcome).toBe('refused');
        expect(calls).toHaveLength(1);

        pricing.mockReturnValue({ promptUsdPerToken: 0.000004, completionUsdPerToken: 0.000005 });
        await sendAction(a, MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, 'old-price', card.id, priced!.planKey);
        const changed = result(a, 'old-price');
        expect(changed?.outcome).toBe('price-changed');
        expect(changed?.estimate?.planKey).not.toBe(priced!.planKey);
        expect(changed?.estimate?.usd).toBeGreaterThan(priced!.usd!);
        expect(calls).toHaveLength(1);

        await sendAction(a, MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, 'search', card.id, changed!.estimate!.planKey);
        expect(result(a, 'search')?.outcome).toBe('finished');
        expect(calls).toHaveLength(2);
        expect(a.snapshot().turns.find(turn => turn.id === card.id)?.categorySearchRequest?.view).toMatchObject({
          status: 'ready', partial: true, counts: { ended: 'word-limit' }
        });
        await a.send(MessageType.WORKSHOP_BRANCH_SESSION, { turnId: card.id, roomRevision: a.snapshot().roomRevision });
        const branch = panels.at(-1)!;
        expect(branch).not.toBe(b);
        await branch.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(branch.snapshot().turns.find(turn => turn.id === card.id)?.categorySearchRequest?.view?.status).toBe('pending');
        await sendAction(branch, MessageType.WORKSHOP_PASSAGE_SEARCH_SEND, 'branch-send', card.id);
        expect(result(branch, 'branch-send')?.outcome).toBe('refused');
        await sendAction(a, MessageType.WORKSHOP_PASSAGE_SEARCH_SEND, 'send-partial', card.id);
        expect(result(a, 'send-partial')?.outcome).toBe('done');
        expect(calls).toHaveLength(3);
        expect(calls[2].messages.filter(message => message.role === 'user').map(message => message.content).join('\n'))
          .toContain(directive);
        expect(a.snapshot().turns.find(turn => turn.id === card.id)?.categorySearchRequest?.view).toMatchObject({
          status: 'delivered', counts: { ended: 'word-limit' }, shown: expect.any(Number)
        });
        expect(b.snapshot().turns.every(turn => !turn.categorySearchRequest)).toBe(true);
        await a.send(MessageType.WORKSHOP_SAVE_SESSION, { title: 'Category search witness' });
        const file = [...mockFiles.files.keys()].find(file => file.endsWith('.json') && !file.endsWith('.summary.json')
          && (mockFiles.json(file) as { title?: string }).title === 'Category search witness')!;
        expect(mockFiles.json(file)).toMatchObject({ workshop: { turns: expect.arrayContaining([
          expect.objectContaining({ categorySearchDelivery: expect.objectContaining({ cardTurnId: card.id, ended: 'word-limit' }) })
        ]) } });
        const logs = JSON.stringify(mockOutputLine.mock.calls.slice(logStart));
        expect(logs).not.toContain(category);
        expect(logs).not.toContain('coppershiver');
      } finally {
        fetch.mockImplementation(offline);
        pricing.mockRestore();
        configuration.mockRestore();
        await Promise.all([...engines].map(manager => manager.refreshModelSelections()));
      }
    });

    it('retains one split turn and delivers a second-part reaction to OpenRouter', async () => {
      const panel = await open('newWorkshopTab', `Two herons crossed the flooded field.\n${WORKSHOP_REPLY_SPLIT_MARKER}\nThey vanished.`);
      const first = 'The first sentence establishes the flooded field clearly.';
      const second = 'The herons give the reader a useful sense of distance.';
      const split = [first, WORKSHOP_REPLY_SPLIT_MARKER, second].join('\n');
      const fetch = jest.mocked(globalThis.fetch);
      const offlineFetch = fetch.getMockImplementation()!;
      const logStart = mockOutputLine.mock.calls.length;
      const requests: Array<Array<{ role: string; content: string }>> = [];
      try {
        fetch.mockImplementation(async (url, init) => {
          if (!String(url).endsWith('/chat/completions')) return offlineFetch(url, init);
          requests.push((JSON.parse(String(init?.body)) as { messages: typeof requests[number] }).messages);
          const reply = requests.length === 1 ? split : 'Keep that sense of distance in the revision.';
          /* eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter SSE wire field. */
          const event = { choices: [{ delta: { content: reply }, finish_reason: 'stop' }] };
          return new Response('data: ' + JSON.stringify(event) + '\n\ndata: [DONE]\n\n');
        });
        await panel.send(MessageType.WORKSHOP_SEND_MESSAGE, {
          text: `Read both sentences.\n${WORKSHOP_REPLY_SPLIT_MARKER}\nThis line is writer text.`
        });
        expect(requests).toHaveLength(1);
        expect(requests[0].filter(message => message.role === 'user').map(message => message.content).join('\n'))
          .not.toContain(WORKSHOP_REPLY_SPLIT_MARKER);
        const replies = panel.snapshot().turns.filter(turn => turn.content.includes(first));
        expect(replies).toHaveLength(1);
        const turn = replies[0];
        expect(turn.content).toContain(second);
        expect(turn.content).not.toContain(WORKSHOP_REPLY_SPLIT_MARKER);
        expect(turn.replyPartStarts).toHaveLength(1);
        await panel.send(MessageType.WORKSHOP_SET_TURN_REACTION, { turnId: turn.id, part: 1, reaction: 'heart', reacted: true });
        expect(requests).toHaveLength(1);
        await panel.send(MessageType.WORKSHOP_SAVE_SESSION, { title: 'Split reply witness' });
        const file = [...mockFiles.files.keys()].find(file =>
          file.endsWith('.json') && !file.endsWith('.summary.json')
          && (mockFiles.json(file) as { title?: string }).title === 'Split reply witness')!;
        const saved = mockFiles.json(file) as {
          workshop: { retainedHistoryMarks: Array<{ turnId: string }> };
          conversations: Array<{ key: string; messages: Array<{ role: string; content: string }> }>;
        };
        const retained = saved.conversations.find(conversation => conversation.key === 'host')!.messages;
        expect(retained.map(message => message.role)).toEqual(['user', 'assistant']);
        expect(retained[1].content).toContain(second);
        expect(retained[1].content).not.toContain(WORKSHOP_REPLY_SPLIT_MARKER);
        expect(saved.workshop.retainedHistoryMarks.filter(mark => mark.turnId === turn.id)).toHaveLength(1);
        await panel.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'How can I strengthen that?' });
        expect(requests).toHaveLength(2);
        expect(requests[1].filter(message => message.role === 'user').map(message => message.content).join('\n'))
          .toContain('your second message');
        expect(JSON.stringify(mockOutputLine.mock.calls.slice(logStart))).not.toContain(second);
      } finally {
        fetch.mockImplementation(offlineFetch);
      }
    });

    it('delivers a disabled profile’s current name without writing the room or sharing it with OpenRouter', async () => {
      const firstName = 'Private display name Alder';
      const secondName = 'Private display name Elm';
      const bio = 'Private profile biography';
      const question = 'What is unusual about the first line?';
      let writerProfile = { enabled: false, preferredAddress: '', bio };
      const getConfiguration = vscode.workspace.getConfiguration;
      const configuration = jest.spyOn(vscode.workspace, 'getConfiguration').mockImplementation((section, scope) => {
        const config = getConfiguration(section, scope);
        return {
          ...config,
          get: (key: string, fallback?: unknown) =>
            section === 'proseMinion' && key === 'workshop.writerProfile' ? writerProfile : config.get(key, fallback),
          update: async (key: string, value: typeof writerProfile) => {
            if (section === 'proseMinion' && key === 'workshop.writerProfile') writerProfile = value;
          }
        } as vscode.WorkspaceConfiguration;
      });
      const fetch = jest.mocked(globalThis.fetch);
      const offlineFetch = fetch.getMockImplementation()!;
      const requests: string[] = [];
      const dirty = jest.spyOn(WorkshopSessionPersistenceCoordinator.prototype, 'markDirty');
      try {
        fetch.mockImplementation(async (url, init) => {
          if (!String(url).endsWith('/chat/completions')) return offlineFetch(url, init);
          requests.push(String(init?.body));
          /* eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter SSE wire field. */
          const event = { choices: [{ delta: { content: 'The line starts in motion.' }, finish_reason: 'stop' }] };
          return new Response('data: ' + JSON.stringify(event) + '\n\ndata: [DONE]\n\n');
        });
        const panel = await open('newWorkshopTab', 'At midnight the boat began to rock.');
        const other = await open('newWorkshopTab', 'Three oars lay in the sand.');
        const profileFrom = (tab: typeof panel) =>
          tab.posted.filter(message => message.type === MessageType.WORKSHOP_SESSION_STATE).at(-1)?.payload.writerProfile;
        const rename = (preferredAddress: string) => panel.send(MessageType.WORKSHOP_SET_CONVERSATION_SETTINGS, {
          behavior: panel.snapshot().conversationBehavior,
          writerProfile: { ...writerProfile, preferredAddress }
        });
        await rename(firstName);
        expect(profileFrom(panel)).toEqual({ enabled: false, preferredAddress: firstName, bio });
        await panel.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: question });
        await panel.send(MessageType.WORKSHOP_SAVE_SESSION, { title: 'Display name witness' });
        await panel.send(MessageType.WORKSHOP_LIST_SESSIONS, { requestId: 'settle-before-rename' });
        const checkpointFiles = [...mockFiles.files.keys()].filter(file => file.includes('/prose-minion/sessions/') && file.endsWith('.json'));
        expect(checkpointFiles.length).toBeGreaterThan(0);
        const savedBytes = await Promise.all(checkpointFiles.map(file => mockFiles.readFile(file)));
        const earlierTurns = panel.snapshot().turns;
        dirty.mockClear();
        await rename(secondName);
        await other.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(profileFrom(panel)?.preferredAddress).toBe(secondName);
        expect(profileFrom(other)?.preferredAddress).toBe(secondName);
        expect(panel.snapshot().turns).toEqual(earlierTurns);
        expect(dirty).not.toHaveBeenCalled();
        expect(await Promise.all(checkpointFiles.map(file => mockFiles.readFile(file)))).toEqual(savedBytes);
        // Continue after the rename as well as inspecting the original request.
        await panel.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'And how does it end?' });
        expect(requests).toHaveLength(2);
        expect(requests[0]).toContain(question);
        for (const request of requests) {
          for (const privateValue of [firstName, secondName, bio]) expect(request).not.toContain(privateValue);
        }
        expect(JSON.stringify(savedBytes.map(bytes => new TextDecoder().decode(bytes)))).not.toContain(firstName);
      } finally {
        dirty.mockRestore();
        configuration.mockRestore();
        fetch.mockImplementation(offlineFetch);
      }
    });

    it('uses the initiating room for picker changes while another tab follows the Workshop setting', async () => {
      const setting = 'example/workshop-default';
      const selected = 'example/room-choice';
      const preferences = { assistant: { [selected]: { serviceTier: 'fast', reasoningEffort: 'high' } } };
      const update = jest.fn();
      const getConfiguration = vscode.workspace.getConfiguration;
      const configuration = jest.spyOn(vscode.workspace, 'getConfiguration').mockImplementation((section, scope) => {
        const config = getConfiguration(section, scope);
        return {
          ...config,
          get: (key: string, fallback?: unknown) => {
            if (section === 'proseMinion' && key === 'assistantModel') {
              return setting;
            }
            if (section === 'proseMinion' && key === 'modelRunPreferences') {
              return preferences;
            }
            return config.get(key, fallback);
          },
          update
        } as vscode.WorkspaceConfiguration;
      });
      const fetch = jest.mocked(globalThis.fetch);
      const offline = fetch.getMockImplementation()!;
      try {
        OpenRouterModels.clearCache();
        fetch.mockImplementation(async (url, init) => {
          if (String(url).endsWith('/models')) {
            /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter response fields. */
            return Response.json({ data: [
              { id: setting, name: 'Workshop default' },
              { id: selected, name: 'Room choice', reasoning: { mandatory: true, supported_efforts: ['low', 'high'] } }
            ] });
          }
          if (String(url).endsWith('/endpoints')) {
            return Response.json({ data: { endpoints: [{ service_tier: 'standard' }, { service_tier: 'priority' }] } });
          }
          /* eslint-enable @typescript-eslint/naming-convention */
          return offline(url, init);
        });
        const room = await open('newWorkshopTab', 'An oar rested on the bank.');
        const other = await open('newWorkshopTab', 'A bell sounded over the water.');
        const displayed = () => {
          const model = room.posted.filter(message => message.type === MessageType.WORKSHOP_SESSION_STATE)
            .at(-1)!.payload.effectiveModel!;
          return {
            roomRevision: room.snapshot().roomRevision, pinned: true,
            modelId: model.modelId, serviceTier: model.serviceTier, reasoningEffort: model.reasoningEffort,
            settingModelId: model.settingModelId, settingServiceTier: model.settingServiceTier,
            settingReasoningEffort: model.settingReasoningEffort
          };
        };
        await room.send(MessageType.WORKSHOP_SET_MODEL_PIN, displayed());
        await room.send(MessageType.WORKSHOP_SET_MODEL_PIN, { ...displayed(), pick: { modelId: selected } });
        expect(room.snapshot().pinnedModel).toEqual({ modelId: selected, serviceTier: 'fast', reasoningEffort: 'high' });
        await room.send(MessageType.WORKSHOP_SET_MODEL_PIN, { ...displayed(), pick: { modelId: selected, preferences: { reasoningEffort: 'low' } } });
        expect(room.snapshot().pinnedModel).toEqual({ modelId: selected, serviceTier: 'fast', reasoningEffort: 'low' });
        await other.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(other.snapshot().pinnedModel).toBeUndefined();
        expect(other.posted.filter(message => message.type === MessageType.WORKSHOP_SESSION_STATE).at(-1)!.payload.effectiveModel)
          .toMatchObject({ modelId: setting, pinned: false });
        expect(update.mock.calls.filter(([key]) => key === 'assistantModel' || key === 'modelRunPreferences')).toEqual([]);
      } finally {
        configuration.mockRestore();
        fetch.mockImplementation(offline);
        OpenRouterModels.clearCache();
      }
    });

    it('refreshes stale Pin and Unpin choices when another tab changes the Workshop setting', async () => {
      const first = 'anthropic/claude-sonnet-5';
      const second = 'openai/gpt-5.6-terra';
      const third = 'google/gemini-4-neon';
      const paid = 'inclusionai/ling-3.2-flash';
      const free = paid + ':free';
      let catalogIncludesFree = false;
      let setting = first;
      const fetch = jest.mocked(globalThis.fetch);
      const offline = fetch.getMockImplementation()!;
      const getConfiguration = vscode.workspace.getConfiguration;
      const configuration = jest.spyOn(vscode.workspace, 'getConfiguration').mockImplementation(section => ({
        ...getConfiguration(section),
        get: (key: string, fallback?: unknown) => section === 'proseMinion' && key === 'assistantModel' ? setting : fallback,
        inspect: () => undefined,
        update: async (key: string, value: string) => {
          if (section === 'proseMinion' && key === 'assistantModel') setting = value;
        }
      }) as vscode.WorkspaceConfiguration);
      const pinArrived = deferred<void>();
      const admitPin = deferred<void>();
      const setModelPin = WorkshopSessionPersistenceCoordinator.prototype.setModelPin;
      const held = jest.spyOn(WorkshopSessionPersistenceCoordinator.prototype, 'setModelPin')
        .mockImplementationOnce(async function (this: WorkshopSessionPersistenceCoordinator, ...args) {
          pinArrived.resolve();
          await admitPin.promise;
          return setModelPin.apply(this, args);
        });
      try {
        const a = await open('newWorkshopTab', 'A boat rocked beside the stairs.');
        const b = await open('newWorkshopTab', 'A cloud drifted over the orchard.');
        const effective = () => a.posted.filter(message => message.type === MessageType.WORKSHOP_SESSION_STATE)
          .at(-1)?.payload.effectiveModel;
        const choice = (pinned: boolean) => {
          const { modelId, settingModelId, serviceTier, settingServiceTier, reasoningEffort, settingReasoningEffort } = effective()!;
          return { roomRevision: a.snapshot().roomRevision, pinned, modelId, settingModelId,
            serviceTier, settingServiceTier, reasoningEffort, settingReasoningEffort };
        };
        const select = (modelId: string) => b.send(MessageType.SET_MODEL_SELECTION, { scope: 'assistant', modelId });
        const stalePin = choice(true);
        expect(stalePin.modelId).toBe(first);
        const pin = a.send(MessageType.WORKSHOP_SET_MODEL_PIN, stalePin);
        await Promise.race([pinArrived.promise, pin.then(() => { throw new Error('Pin did not reach admission'); })]);
        await select(second);
        admitPin.resolve();
        await pin;
        expect(effective()).toMatchObject({ pinned: false, modelId: second });
        expect(a.snapshot().roomRevision).toBe(stalePin.roomRevision);
        expect(a.posted).toContainEqual(expect.objectContaining({
          type: MessageType.ERROR, payload: expect.objectContaining({ message: expect.stringContaining('model choice changed') })
        }));

        await a.send(MessageType.WORKSHOP_SET_MODEL_PIN, choice(true));
        expect(a.snapshot().pinnedModel).toEqual({ modelId: second, serviceTier: 'standard' });
        await select(first);
        await a.send(MessageType.WORKSHOP_REQUEST_SESSION);
        const staleUnpin = { ...choice(false), unpinMode: 'confirmed' };
        expect(staleUnpin).toMatchObject({ modelId: second, settingModelId: first });
        await select(third);
        await a.send(MessageType.WORKSHOP_SET_MODEL_PIN, staleUnpin);
        expect(effective()).toMatchObject({ pinned: true, modelId: second, settingModelId: third });
        expect(a.snapshot().roomRevision).toBe(staleUnpin.roomRevision);
        await a.send(MessageType.WORKSHOP_SET_MODEL_PIN, { ...choice(false), unpinMode: 'confirmed' });
        expect(effective()).toMatchObject({ pinned: false, modelId: third });
        await b.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(b.snapshot().pinnedModel).toBeUndefined();

        fetch.mockImplementation(async (url, init) => {
          if (!String(url).endsWith('/models')) return offline(url, init);
          const models = [first, second, third, paid, ...(catalogIncludesFree ? [free] : [])];
          return Response.json({ data: models.map(id => ({ id, name: id })) });
        });
        await select(free);
        await a.send(MessageType.WORKSHOP_REQUEST_SESSION);
        await a.send(MessageType.WORKSHOP_SET_MODEL_PIN, choice(true));
        await select(paid);
        await b.send(MessageType.REQUEST_MODEL_DATA, { refresh: true });
        await a.send(MessageType.WORKSHOP_REQUEST_SESSION);
        expect(effective()).toMatchObject({ pinned: true, modelId: free, settingModelId: paid, available: false });
        const beforeRefusal = fetch.mock.calls.length;
        await a.send(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Keep this draft.' });
        expect(a.posted).toContainEqual(expect.objectContaining({
          type: MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED, payload: expect.objectContaining({ text: 'Keep this draft.' })
        }));
        expect(fetch.mock.calls.slice(beforeRefusal).some(([url]) => String(url).endsWith('/chat/completions'))).toBe(false);
        const recovery = { ...choice(false), unpinMode: 'unavailable' };
        catalogIncludesFree = true;
        await b.send(MessageType.REQUEST_MODEL_DATA, { refresh: true });
        await a.send(MessageType.WORKSHOP_SET_MODEL_PIN, recovery);
        expect(effective()).toMatchObject({ pinned: true, modelId: free, settingModelId: paid, available: true });
        expect(a.posted).toContainEqual(expect.objectContaining({
          type: MessageType.ERROR, payload: expect.objectContaining({ message: 'Review and confirm the model change before unpinning.' })
        }));
        await a.send(MessageType.WORKSHOP_SET_MODEL_PIN, { ...choice(false), unpinMode: 'confirmed' });
        expect(effective()).toMatchObject({ pinned: false, modelId: paid });
      } finally {
        admitPin.resolve();
        held.mockRestore();
        configuration.mockRestore();
        fetch.mockImplementation(offline);
        OpenRouterModels.clearCache();
      }
    });
  }

});
