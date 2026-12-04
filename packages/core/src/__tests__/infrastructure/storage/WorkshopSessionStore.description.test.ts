/**
 * A saved session's description in the store (ADR 2026-12-04 D4, D5):
 * written in place through the named-session lock, refused while another
 * window holds it or left it mid-save, carried by the search index, searched
 * by the browser, and marked when only the topics matched.
 */

import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { STORED_FILE_CLAIM_LEASE_MS } from '@/infrastructure/storage/StoredFileClaims';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import {
  WorkshopNamedSessionBusyError,
  WorkshopNamedSessionRecoveryRequiredError
} from '@/infrastructure/storage/WorkshopNamedSessionLock';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import { workshopDescriptionAfterWriterText } from '@/application/services/workshop/session/WorkshopSessionDescription';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import type { LogSink, Workspace } from '@/platform';

const root = '/workspace/novel';
const folder = `${root}/prose-minion/sessions`;
let clock = Date.parse('2026-11-05T10:00:00.000Z');
const now = () => new Date(clock);
const workspace: Workspace = { workspaceFolders: () => [{ name: 'novel', path: root }], extensionPath: '/extension', asRelativePath: (value) => value, findFiles: async () => [] };
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value, undefined, 2));

function checkpoint(sessionId: string, title: string, extra: Partial<WorkshopPersistedSessionV2> = {}): WorkshopPersistedSessionV2 {
  const session = new WorkshopSessionService(() => clock);
  session.setExcerpt({ text: 'Alice was beginning to get very tired.', source: { kind: 'manual' } });
  session.beginPersonaMessage('r1', 'Does the rabbit’s watch run backward?');
  session.completeRun('r1', 'Only after the fall.', undefined, false, 'runtime-host');
  return {
    schemaVersion: 2, sessionId, title,
    createdAt: now().toISOString(), updatedAt: now().toISOString(),
    temporal: new WorkshopSessionTimeService({ now }).exportState(),
    summary: { hostPersonaId: 'jill', participantPersonaIds: ['jill'], turnCount: 2, excerptWordCount: 6 },
    workshop: session.exportCommittedState(), conversations: [],
    ...extra
  };
}

const helperTopics = {
  topics: { text: 'Whether the White Rabbit’s watch runs backward from the start.', by: 'helper' as const, turnCount: 2, writtenAt: '2026-11-05T09:00:00.000Z' }
};

function setup() {
  const fs = new MemoryFileSystem();
  fs.listsFolders = true;
  const log: LogSink = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  return { fs, log, store: new WorkshopSessionStore(fs, workspace, log, now) };
}

const writerText = (text: string) => (current: WorkshopPersistedSessionV2) =>
  workshopDescriptionAfterWriterText(current.description, text, { turnCount: current.summary.turnCount, now: now().toISOString() });

describe('a saved session’s description in the store', () => {
  it('writes the topics in place, keeping the file and the id, and the row carries them and the changes', async () => {
    const { store } = setup();
    const saved = await store.saveNamed(checkpoint('alice-watch', 'alice-ch3.md - Jill - Nov 4, 2026'));
    const described = await store.describeNamed('alice-watch', writerText('The watch, and how much Alice notices.'));
    expect(described).toMatchObject({ sessionId: 'alice-watch', fileName: saved.fileName });
    expect(described.description).toEqual({ topics: { text: 'The watch, and how much Alice notices.', by: 'writer', turnCount: 2, writtenAt: now().toISOString() } });
    expect((await store.readNamed('alice-watch'))?.description).toEqual(described.description);
    const [listed] = (await store.list()).sessions;
    expect(listed.description).toEqual(described.description);
    expect(listed.changes).toEqual({
      fileEdits: { count: 0, files: [], moreFiles: 0 },
      todos: { added: 0, completed: 0, dismissed: 0 },
      memory: { saved: 0, updated: 0 },
      searches: { passage: 0, category: 0 }
    });
  });

  it('keeps the helper’s provenance when its text comes back unchanged, and clears on empty text', async () => {
    const { store } = setup();
    await store.saveNamed(checkpoint('alice-watch', 'Watch', { description: helperTopics }));
    expect((await store.describeNamed('alice-watch', writerText(helperTopics.topics.text))).description).toEqual(helperTopics);
    const cleared = await store.describeNamed('alice-watch', writerText(''));
    expect(cleared.description).toBeUndefined();
    expect(await store.readNamed('alice-watch')).not.toHaveProperty('description');
  });

  it('refuses while another window holds the lock, and when one was left mid-save, changing nothing', async () => {
    const { fs, store } = setup();
    const saved = await store.saveNamed(checkpoint('alice-watch', 'Watch'));
    const lock = `${folder}/.${saved.fileName}.lock`;
    const before = fs.files.get(`${folder}/${saved.fileName}`);

    fs.files.set(`${lock}/owner-other-window.json`, encode({ token: 'other-window', at: clock }));
    await expect(store.describeNamed('alice-watch', writerText('Mine.'))).rejects.toBeInstanceOf(WorkshopNamedSessionBusyError);

    clock += STORED_FILE_CLAIM_LEASE_MS + 1;
    await expect(store.describeNamed('alice-watch', writerText('Mine.'))).rejects.toBeInstanceOf(WorkshopNamedSessionRecoveryRequiredError);
    expect(fs.files.get(`${folder}/${saved.fileName}`)).toBe(before);
  });

  it('searches the topics from the index, and marks a row found by them alone', async () => {
    const { store } = setup();
    await store.saveNamed(checkpoint('by-topics', 'Croquet ground notes', { description: helperTopics }));
    await store.saveNamed(checkpoint('by-title', 'The watch runs backward', { description: helperTopics }));
    const found = (await store.list('watch runs backward')).sessions;
    expect(found.map((row) => [row.sessionId, row.matchedIn])).toEqual(
      expect.arrayContaining([['by-topics', 'summary'], ['by-title', undefined]])
    );
    expect((await store.list()).sessions.every((row) => row.matchedIn === undefined)).toBe(true);
  });

  it('reads an index written before the keys as a row with neither: the preview stays until the next write', async () => {
    const { fs, store } = setup();
    const saved = await store.saveNamed(checkpoint('old-index', 'Old index', { description: helperTopics }));
    const indexPath = `${folder}/${saved.fileName.replace(/\.json$/, '.summary.json')}`;
    const index = JSON.parse(new TextDecoder().decode(fs.files.get(indexPath)!));
    delete index.description;
    delete index.changes;
    fs.files.set(indexPath, encode(index));
    const [row] = (await store.list()).sessions;
    expect(row).not.toHaveProperty('description');
    expect(row).not.toHaveProperty('changes');
    await store.renameNamed('old-index', 'Old index, saved again');
    const [rebuilt] = (await store.list()).sessions;
    expect(rebuilt.description).toEqual(helperTopics);
    expect(rebuilt.changes).toBeDefined();
  });
});
