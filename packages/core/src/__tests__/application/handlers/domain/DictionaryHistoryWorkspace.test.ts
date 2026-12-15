import { DictionaryHandler } from '@/application/handlers/domain/DictionaryHandler';
import { DictionaryHistoryStore } from '@/infrastructure/storage/DictionaryHistoryStore';
import { createFakeWorkspace } from '@/__tests__/mocks/platform';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { MessageType } from '@/shared/types/messages';

const flush = () => new Promise<void>(resolve => setImmediate(resolve));

it.each(['standard', 'fast'])('refreshes the popup and leaves a late %s answer out of the new history', async mode => {
  const folders = [{ name: 'a', path: '/a' }, { name: 'b', path: '/b' }];
  const workspace = createFakeWorkspace({ workspaceFolders: () => folders });
  const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const history = new DictionaryHistoryStore(new MemoryFileSystem(), workspace, log);
  const service = {
    lookupWordStreaming: jest.fn().mockResolvedValue({
      content: 'A drink', toolName: 'dictionary_lookup', finishReason: 'stop', outcome: 'entry', modelId: 'reader'
    }),
    generateParallelDictionary: jest.fn().mockResolvedValue({
      word: 'tea', result: 'A drink', metadata: { successCount: 1 }, modelIds: ['reader']
    })
  };
  const post = jest.fn().mockResolvedValue(undefined);
  const handler = new DictionaryHandler(service as never, history, post, log);
  const posted = (type: MessageType) => post.mock.calls.filter(([m]) => m.type === type).map(([m]) => m.payload);
  const resultType = mode === 'standard' ? MessageType.DICTIONARY_RESULT : MessageType.FAST_GENERATE_DICTIONARY_RESULT;
  const lookup = () => mode === 'standard'
    ? handler.handleLookupDictionary({
      type: MessageType.LOOKUP_DICTIONARY, source: 'webview.dictionary', timestamp: 1,
      payload: { word: 'tea', contextText: 'A cup', includeEncyclopedia: true, includePalettes: false }
    })
    : handler.handleFastGenerate({
      type: MessageType.FAST_GENERATE_DICTIONARY, source: 'webview.dictionary', timestamp: 1, payload: { word: 'tea' }
    });

  await lookup();
  await flush();
  const prior = posted(resultType)[0].historyEntryId;
  expect(await history.get(prior)).toBeDefined();
  post.mockClear();

  const pending = lookup();
  folders.push({ name: 'c', path: '/c' });
  history.workspaceChanged();
  await pending;
  await flush();
  expect(posted(resultType)[0]).toMatchObject({ result: 'A drink' });
  expect(posted(resultType)[0]).not.toHaveProperty('historyEntryId');
  expect(posted(MessageType.DICTIONARY_HISTORY)).toMatchObject([{ entries: [] }]);
  expect(await history.get(prior)).toBeUndefined();

  await lookup();
  await flush();
  const fresh = posted(resultType)[1].historyEntryId;
  expect(posted(MessageType.DICTIONARY_HISTORY)[1]).toMatchObject({ entries: [{ id: fresh, word: 'tea' }] });
  expect(await history.get(fresh)).toMatchObject({ result: 'A drink' });
  expect((await history.searchDefinitions('drink')).matches.map(hit => hit.id)).toEqual([fresh]);
  handler.dispose();
});
