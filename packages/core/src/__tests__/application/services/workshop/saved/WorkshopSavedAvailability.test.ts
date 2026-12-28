import { pathToFileURL } from 'node:url';
import { WorkshopSavedCapability } from '@/application/services/workshop/saved/WorkshopSavedCapability';
import { savedReportReference } from '@/application/services/workshop/saved/WorkshopSavedXmlCodec';
import { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
import { SavedReports } from '@/application/services/savedReports/SavedReports';
import type { WorkshopSavedRequest } from '@shared/types/workshopCapabilities';
import { SavedReportFileSystem } from '@/__tests__/mocks/SavedReportFileSystem';
import { createFakeEditorContext, createFakeSettings, createFakeShellService, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { groupListingOver } from '../resource/groupListingFixtures';

const group = 'chapters' as const;
const path = 'tea.md';
const absolutePath = '/novel/' + path;
const uri = pathToFileURL(absolutePath).href;
const file = { group, path, absolutePath, sizeBytes: 11 };
const entry = { uri, displayPath: path, startLine: 1, endLine: 1 };
const saved = 'Alice read.';
const live = 'Alice read quickly.';
const analysis = {
  toolName: 'Fresh', content: 'The pace shifts.', timestamp: new Date(0), replySource: 'provider' as const,
  model: { scope: 'assistant' as const, requestedModelId: 'reader', servedModelIds: ['reader'] }
};

function fixture(virtual: boolean) {
  const source = new TextEncoder().encode(saved);
  const root = 'vscode-remote://wsl+book/novel';
  const remote = root + '/' + path;
  const folders = [{ name: 'Novel', path: '/novel', ...(virtual && { nonLocal: true as const, providerRoot: root }) }];
  const fileSystem = new SavedReportFileSystem();
  fileSystem.files.set(absolutePath, source);
  const storage = jest.fn().mockReturnValue('remote');
  Object.assign(fileSystem, { reportStorage: storage });
  const workspace = createFakeWorkspace({
    workspaceFolders: () => folders,
    reportSource: value => value === remote ? {
      uri: remote, root, relativePath: path, size: async () => source.byteLength, read: async () => source
    } : undefined
  });
  const reports = new SavedReports(new SavedReportStore(fileSystem, workspace, { appendLine: jest.fn() }), {
    workspace, fileSystem, settings: createFakeSettings(), shell: createFakeShellService(), editor: createFakeEditorContext(),
    log: { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() }
  }, () => virtual ? undefined : { text: live });
  const createProvider = jest.fn().mockResolvedValue({ listResources: () => [file] });
  const capability = new WorkshopSavedCapability({
    ...groupListingOver(() => [file]), openWorkspaceFolders: () => folders, createProvider
  }, reports, undefined, new AbortController().signal);
  const run = (request: WorkshopSavedRequest) =>
    capability.fulfill(request, undefined, result => JSON.stringify(result).length, record => record());
  return { reports, run, fileSystem, storage, createProvider, remote };
}

it('reopens session reports from a file-scheme Remote host, including versions captured from unsaved editor text', async () => {
  const { reports, fileSystem, run, storage } = fixture(false);
  const receipt = await reports.completed(await reports.assistant('fresh', entry, 'quickly'), analysis);
  if (receipt?.kind !== 'session') { throw new Error('Expected a session report'); }
  expect((await run({ capability: 'reports.catalog', group })).content).toContain('tea.md · 1 report');
  const catalog = await run({ capability: 'reports.catalog', group, path });
  const id = savedReportReference(group, path, receipt.id);
  expect(catalog.content).toContain(id);
  expect(catalog.content).toContain('from unsaved text');
  const request = { capability: 'reports.read' as const, ids: [id] };
  const original = await run(request);
  expect(original.content).toContain('from unsaved text');
  expect(original.content).toContain(analysis.content);
  expect(original.content).not.toMatch(/file:|\/novel/);
  fileSystem.files.set(absolutePath, new TextEncoder().encode(live));
  expect((await run(request)).content).toContain('current');
  expect(storage).toHaveBeenCalledTimes(1);
  expect(fileSystem.files.size).toBe(1);
  reports.workspaceChanged();
  expect((await run(request)).status).toBe('failed');
});

it('keeps a virtual report available to the writer by its verified URI while refusing path-only private discovery', async () => {
  const { reports, run, createProvider, remote, fileSystem } = fixture(true);
  const receipt = await reports.completed(await reports.assistant('fresh', { ...entry, uri: remote }, saved), analysis);
  if (receipt?.kind !== 'session') { throw new Error('Expected a session report'); }
  expect((await reports.browserSource(remote))?.total).toBe(1);
  expect((await reports.open(remote, receipt.id))?.report.markdown).toBe(analysis.content);
  expect((await run({ capability: 'reports.catalog', group, path })).status).toBe('failed');
  const id = savedReportReference(group, path, receipt.id);
  expect((await run({ capability: 'reports.read', ids: [id] })).status).toBe('failed');
  expect(createProvider).not.toHaveBeenCalled();
  expect(fileSystem.readFileCalls).toEqual([]);
});
