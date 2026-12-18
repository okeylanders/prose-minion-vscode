import { createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { ContextResourceResolver } from '@/infrastructure/context/ContextResourceResolver';
import { WorkshopContextIntakeService } from '@/application/services/workshop/WorkshopContextIntakeService';
import { FileType } from '@/platform';
import { authorizeDraftEditPress, resolveWorkshopReplyDraftEdit } from '@/application/services/workshop/draftEdit/WorkshopReplyDraftEdit';

it('scans counts-only catalogs for a Draft Edit request and each press through the ordinary room intake', async () => {
  const lines: string[] = [];
  const log = { appendLine: (line: string) => lines.push(line), show: () => undefined, clear: () => undefined };
  const workspace = createFakeWorkspace({
    workspaceFolders: () => [{ path: '/workspace', name: 'workspace' }],
    asRelativePath: path => path.replace('/workspace/', ''),
    findFiles: async () => { throw new Error('failed /private/SecretSentinel.md'); }
  });
  const files = createFakeFileSystem({ stat: async () => ({ type: FileType.File, size: 10, ctime: 0, mtime: 0 }) });
  const resolver = new ContextResourceResolver(
    createFakeSettings(Object.fromEntries([['contextPaths.general', 'GlobSentinel/*.md']])), files, workspace, log
  );
  const intake = new WorkshopContextIntakeService(resolver, files, workspace, resolver);
  const source = { kind: 'file' as const, sourceUri: 'file:///workspace/ChapterSentinel.md', relativePath: 'ChapterSentinel.md' };
  const room = { intake, getExcerpt: () => ({ text: 'QuoteSentinel.', version: 1, pinnedAt: 0, source }) };
  const ask = '<prose-minion-draft-edit-run><pass>proofread</pass><group>excerpt</group></prose-minion-draft-edit-run>';
  const signal = new AbortController().signal;
  const card = (await resolveWorkshopReplyDraftEdit(ask, room, signal))?.card;
  expect(card).toBeDefined();
  await expect(authorizeDraftEditPress(card!, 'document', room)).resolves.toMatchObject({ uri: source.sourceUri });
  await resolveWorkshopReplyDraftEdit(ask.replace('<group>excerpt</group>', '<group>general</group><path>ChapterSentinel.md</path>'), room, signal);
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.join('\n')).not.toMatch(/Sentinel|\/private|\/workspace|file:/);
  await resolver.createProvider(['general']);
  expect(lines.join('\n')).toMatch(/Sentinel/);
});
