import { WorkshopContextHandler } from '@handlers/domain/workshop/WorkshopContextHandler';
import { WorkshopContextIntakeService } from '@/application/services/workshop/WorkshopContextIntakeService';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { ContextAssistantService } from '@services/analysis/ContextAssistantService';
import type { ContextResourceSummary } from '@/domain/models/ContextGeneration';
import { MessageType, type WorkshopExcerptSource } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createFakeFileSystem, createFakeSettings, createFakeShellService, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { UNLISTED_GROUP_FILES } from '@/__tests__/mocks/configuredGroupFiles';

const filename = '/private-library/act-one.md';
const uri = 'file://' + filename;
const text = 'Alice reached the gate.';
const chapter = 'A bell rang first. ' + text + ' The dog followed.';
const catalogRow: ContextResourceSummary = { absolutePath: filename, group: 'chapters', label: 'Act one',
  path: 'chapters/act-one.md', sizeBytes: Buffer.byteLength(chapter) };
const source = { kind: 'file', sourceUri: uri, relativePath: 'untrusted-label.md' } as const;
const envelope = { type: MessageType.WORKSHOP_RUN_CONTEXT_WIZARD, source: 'webview.workshop', timestamp: 1 } as const;

function setup(held: WorkshopExcerptSource, catalog = [catalogRow], body = chapter) {
  const read = jest.fn(async (_path: string, _limit: number): Promise<Uint8Array | 'too-large'> => Buffer.from(body));
  const files = createFakeFileSystem({ readFileBounded: read }, { [filename]: body });
  const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'Story', path: '/story' }] });
  const intake = new WorkshopContextIntakeService({
    createProvider: async () => ({ listResources: () => catalog, loadResources: async () => [] })
  }, files, workspace, UNLISTED_GROUP_FILES);
  const runInitial = jest.fn(async (_request: { userMessage: string }) => ({ content: 'A brief.', requestedResources: [] }));
  const log = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const service = new ContextAssistantService(
    { ensureInitialized: async () => {}, getEngine: () => ({ runInitial }), createContextFileCapability: () => ({}) } as never,
    { getPromptLoader: () => ({ loadSharedPrompts: async () => '', loadPrompts: async () => 'Brief the writer.' }) } as never,
    { getOptions: () => ({}) } as never, createFakeSettings(), files, workspace, log);
  const session = new WorkshopSessionService();
  session.setExcerpt({ text, source: held });
  const handler = new WorkshopContextHandler(service, session, createFakeShellService(), intake, async () => {}, log, {
    postSessionState: jest.fn(), postTurn: jest.fn(), markDirty: jest.fn(), reportError: jest.fn(),
    sendStatus: jest.fn(), findReadInRecord: jest.fn(), runRoomOperation: async work => work()
  });
  return { read, runInitial, service, session, log, run: () => handler.handleRunContextWizard({ ...envelope, payload: {} }) };
}

it.each(['file', 'editor-selection'] as const)('uses the room’s exact authorized external %s, while the sidebar refuses its URI', async kind => {
  const h = setup({ ...source, kind });
  await h.run();
  expect(h.read.mock.calls).toEqual([[filename, PROMPT_BUDGETS.sourceDocument.bytes]]);
  const prompt = h.runInitial.mock.calls[0][0].userMessage;
  expect(prompt).toContain('The excerpt comes from: chapters/act-one.md');
  expect(prompt).toContain(chapter);
  expect(prompt).not.toMatch(/private-library|untrusted-label|file:\/\//);
  expect(h.log.appendLine.mock.calls.flat().join(' ')).not.toMatch(/private-library|untrusted-label/);
  await h.service.generateContext({ excerpt: text, excerptSource: { uri, displayPath: catalogRow.path } });
  expect(h.read).toHaveBeenCalledTimes(1);
  expect(h.runInitial.mock.calls[1][0].userMessage).toContain('outside the open workspace folders');
  expect(h.runInitial.mock.calls[1][0].userMessage).not.toContain(chapter);
});

it('keeps the excerpt and omits an external source whose saved catalog stamp no longer matches', async () => {
  const h = setup({ ...source, configuredResource: { group: 'chapters', path: catalogRow.path } }, []);
  await h.run();
  expect(h.read).not.toHaveBeenCalled();
  const prompt = h.runInitial.mock.calls[0][0].userMessage;
  expect(prompt).toContain(text);
  expect(prompt).toContain('could not be verified');
  expect(prompt).not.toMatch(/private-library|untrusted-label|file:\/\//);
});

it('keeps a bounded read failure in host words and withholds provider details', async () => {
  const h = setup(source);
  h.read.mockRejectedValueOnce(new Error('PRIVATE_PROVIDER: ' + filename));
  await h.run();
  const prompt = h.runInitial.mock.calls[0][0].userMessage;
  expect(prompt).toContain('the room’s source file could not be opened');
  expect(prompt).toContain(text);
  expect(prompt).not.toMatch(/PRIVATE_PROVIDER|private-library|file:\/\//);
  expect(h.log.appendLine.mock.calls.flat().join(' ')).not.toMatch(/PRIVATE_PROVIDER|private-library/);
});

it('enforces the source byte limit before reading an authorized external file', async () => {
  const h = setup(source, [catalogRow], 'x'.repeat(PROMPT_BUDGETS.sourceDocument.bytes + 1));
  await h.run();
  expect(h.read).not.toHaveBeenCalled();
  expect(h.runInitial.mock.calls[0][0].userMessage).toContain('source-document byte limit');
});

it.each(['catalog removal', 'room change'] as const)('discards an in-flight file read on %s', async change => {
  const rows = [catalogRow];
  const h = setup(source, rows);
  h.read.mockImplementationOnce(async () => {
    if (change === 'catalog removal') { rows.pop(); }
    else { h.session.setExcerpt({ text: 'Replacement excerpt.', source: { kind: 'manual' } }); }
    return Buffer.from(chapter);
  });
  await h.run();
  expect(h.read).toHaveBeenCalledTimes(1);
  if (change === 'room change') { expect(h.runInitial).not.toHaveBeenCalled(); }
  else {
    const prompt = h.runInitial.mock.calls[0][0].userMessage;
    expect(prompt).toContain('could not be verified');
    expect(prompt).not.toContain(chapter);
  }
});
