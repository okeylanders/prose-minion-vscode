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
  const legacyBytes = fs.files.get(legacyPath)!.byteLength;
  const budget = Math.max(...sessions.map(session => fs.files.get(path.join(directory, session.fileName))!.byteLength));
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
    metadata: { outcome: 'todos', sessionCount: 1, parsedBytes: legacyBytes, truncated: true }
  });
  expect(result.content).toContain('List three quiet endings you admire.');
  expect(result.content).toContain('Sessions 1–1 of 3, newest first; stopped at the reading budget.');
  expect(result.content).toContain('<recent>200</recent><page>');
});
