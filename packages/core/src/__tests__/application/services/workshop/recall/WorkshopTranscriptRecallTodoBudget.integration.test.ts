import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import * as path from 'path';
import { WorkshopTranscriptRecallCapability } from '@/application/services/workshop/recall/WorkshopTranscriptRecallCapability';
import { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { workshopSessionSearchIndexFileName } from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';
import { RECALL_ROOT } from '@/__tests__/application/services/workshop/recall/workshopRecallFixtures';
import { saveTodoCorpus } from '@/__tests__/application/services/workshop/recall/workshopRecallTodoFixtures';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

afterEach(() => jest.restoreAllMocks());

it('charges an unindexed session once across discovery and the persona to-do result', async () => {
  const { fs, store, coordinator, log, sessionIds } = await saveTodoCorpus();
  const directory = path.join(RECALL_ROOT, 'prose-minion', 'sessions');
  const { sessions } = await store.list();
  const newest = sessions.find(session => session.sessionId === sessionIds[2])!;
  const legacyPath = path.join(directory, newest.fileName);
  const currentPath = path.join(directory, 'current.json');
  expect(fs.files.has(currentPath)).toBe(true);

  // Force the oldest on-disk format's discovery path while a rolling room is present.
  await fs.delete(path.join(directory, workshopSessionSearchIndexFileName(newest.fileName)));
  fs.files.delete(path.join(directory, workshopSessionSearchIndexFileName('current.json')));
  const budget = fs.files.get(legacyPath)!.byteLength;
  jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', {
    ...PROMPT_BUDGETS.workshopTranscriptRecall, readSourceBytes: budget
  });

  fs.readFileCalls.length = 0;
  const recall = new WorkshopTranscriptRecallService(store, coordinator, log);
  const capability = new WorkshopTranscriptRecallCapability(recall, log, {
    requestId: 'todo-budget', personaId: 'jill', signal: new AbortController().signal
  });
  const result = await capability.fulfill({ capability: 'transcript.todos', recent: 200 });

  const bodyPaths = new Set([currentPath, ...sessions.map(session => path.join(directory, session.fileName))]);
  expect(fs.readFileCalls.filter(file => bodyPaths.has(file))).toEqual([legacyPath]);
  expect(result).toMatchObject({
    status: 'success',
    metadata: { outcome: 'todos', sessionCount: 1, parsedBytes: budget, truncated: true }
  });
  expect(result.content).toContain('List three quiet endings you admire.');
  expect(result.content).toContain('Sessions 1–1 of 3, newest first.');
  expect(result.content).toContain('Stopped at the reading budget.');
  const next = result.content!.match(/<prose-minion-tool-call .*<\/prose-minion-tool-call>/)![0];
  const decoded = new WorkshopCapabilityXmlCodec().inspect(next);
  if (decoded.kind !== 'request' || decoded.request.capability !== 'transcript.todos') { throw new Error('Expected a continuation'); }
  const last = await capability.fulfill(decoded.request);
  expect(last.content).toContain('Identifying older session files left too little reading budget to continue. Indexing is under way in the background; ask again shortly.');
  expect(last.content).not.toContain('<cursor>');

  // Once the backfill has only files it can't index left, the stop says asking again won't help (PR #443 review P3-4).
  store.attachIndexBackfill({ ask: () => undefined, status: () => ({ pending: false, unindexable: 1 }) });
  const stuck = await capability.fulfill(decoded.request);
  expect(stuck.content).toContain(
    "Identifying older session files left too little reading budget to continue. Some of them couldn't be read to index, so asking again won't help until they are fixed or removed."
  );
  expect(stuck.content).not.toContain('ask again shortly');
});
