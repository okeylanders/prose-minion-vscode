import { hasSameWorkshopCheckpoint } from '@/application/services/workshop/WorkshopSessionCheckpointEquality';
import { WORKSHOP_NO_ROOM_SEED } from '@/application/services/workshop/pinnedContext/WorkshopRoomSeed';
import { WorkshopNamedSessionChangedError } from '@/infrastructure/storage/WorkshopSessionStore';
import {
  WorkshopSessionPersistenceCoordinator
} from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import {
  decodeWorkshopPersistedSessionCheckpoint,
  WorkshopPersistedSessionV2
} from '@/application/services/workshop/WorkshopPersistedSession';
import {
  builtInLexicalGravityLens
} from '@/application/services/workshop/widgets/lexicalGravity/LexicalGravityLenses';
import type { WorkshopConversationSettingsService } from '@/application/services/workshop/WorkshopConversationSettingsService';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import type {
  WorkshopSessionStore,
  WorkshopStoredSessionSummary
} from '@/infrastructure/storage/WorkshopSessionStore';
import {
  DEFAULT_WORKSHOP_WRITER_PROFILE
} from '@messages';
import type { LogSink } from '@/platform';

const deferred = <T = void>() => {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
};

const summary = (
  session: WorkshopPersistedSessionV2,
  fileName = 'saved.json'
): WorkshopStoredSessionSummary => ({
  sessionId: session.sessionId,
  title: session.title,
  createdAt: session.createdAt,
  updatedAt: session.updatedAt,
  savedAt: session.savedAt,
  startedAt: session.temporal.startedAt,
  timezone: session.temporal.timezone,
  hostPersonaId: session.summary.hostPersonaId,
  participantPersonaIds: [...session.summary.participantPersonaIds],
  turnCount: session.summary.turnCount,
  excerptWordCount: session.summary.excerptWordCount,
  excerptLabel: session.summary.excerptLabel,
  excerptIdentity: session.summary.excerptIdentity,
  preview: session.summary.preview,
  fileName
});

describe('WorkshopSessionPersistenceCoordinator', () => {
  let now: Date;
  let nextId: number;
  let current: WorkshopPersistedSessionV2 | undefined;
  let named: WorkshopPersistedSessionV2[];
  let session: WorkshopSessionService;
  let time: WorkshopSessionTimeService;
  let assistant: jest.Mocked<AssistantToolService>;
  let store: jest.Mocked<WorkshopSessionStore>;
  let settings: jest.Mocked<WorkshopConversationSettingsService>;
  let log: LogSink;

  const createCoordinator = (
    ensureAssistantReady: () => PromiseLike<unknown> = async () => undefined
  ): WorkshopSessionPersistenceCoordinator =>
    new WorkshopSessionPersistenceCoordinator(
      session,
      assistant,
      settings,
      time,
      store,
      WORKSHOP_NO_ROOM_SEED,
      log,
      {
        now: () => now,
        idFactory: () => `session-${++nextId}`,
        ensureAssistantReady
      }
    );

  const persistedSession = (
    id: string,
    title: string,
    excerpt: string
  ): WorkshopPersistedSessionV2 => {
    const source = new WorkshopSessionService(() => now.getTime());
    source.setExcerpt({ text: excerpt, source: { kind: 'manual' } });
    source.recordSessionMarker('start', 'Session started before restart.');
    const sourceTime = new WorkshopSessionTimeService({
      now: () => now,
      timezone: 'America/Chicago'
    });
    return {
      schemaVersion: 2,
      sessionId: id,
      title,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      temporal: sourceTime.exportState(),
      summary: {
        hostPersonaId: 'jill',
        participantPersonaIds: ['jill'],
        turnCount: 1,
        excerptWordCount: excerpt.split(/\s+/).length
      },
      workshop: source.exportCommittedState(),
      conversations: []
    };
  };

  beforeEach(() => {
    now = new Date('2026-07-23T14:00:00.000Z');
    nextId = 0;
    current = undefined;
    named = [];
    session = new WorkshopSessionService(() => now.getTime());
    time = new WorkshopSessionTimeService({
      now: () => now,
      timezone: 'America/Chicago'
    });
    assistant = {
      exportWorkshopConversationArchive: jest.fn().mockReturnValue([]),
      importWorkshopConversationArchive: jest.fn().mockResolvedValue([]),
      discardConversation: jest.fn()
    } as unknown as jest.Mocked<AssistantToolService>;
    settings = {
      getWriterProfile: jest.fn().mockReturnValue({
        ...DEFAULT_WORKSHOP_WRITER_PROFILE,
        enabled: true,
        preferredAddress: 'SECRET PROFILE NAME',
        bio: 'SECRET PROFILE BIO'
      }),
      adoptInstalledPrompts: jest.fn(),
      installedPromptsMark: jest.fn().mockReturnValue(0),
      forgetInstalledPrompts: jest.fn()
    } as unknown as jest.Mocked<WorkshopConversationSettingsService>;
    store = {
      availability: jest.fn().mockReturnValue({
        available: true,
        rootPath: '/workspace',
        sessionsDirectory: '/workspace/prose-minion/sessions',
        currentPath: '/workspace/prose-minion/sessions/current.json'
      }),
      readCurrent: jest.fn(async () => current),
      readCurrentWithRecovery: jest.fn(async () => {
        const restored = await store.readCurrent();
        return restored
          ? { session: restored, migrations: [], normalizations: [], recoveryNotices: [] }
          : undefined;
      }),
      writeCurrent: jest.fn(async (next: WorkshopPersistedSessionV2) => {
        current = JSON.parse(JSON.stringify(next)) as WorkshopPersistedSessionV2;
      }),
      saveNamed: jest.fn(async (next: WorkshopPersistedSessionV2) => {
        named.push(next);
        return summary(next);
      }),
      updateNamed: jest.fn(async (id: string, next: WorkshopPersistedSessionV2, expected: WorkshopPersistedSessionV2) => {
        const index = named.findIndex((entry) => entry.sessionId === id);
        if (index < 0) {
          throw new Error(`Named Workshop session ${id} was not found.`);
        }
        if (!hasSameWorkshopCheckpoint(named[index], expected)) {
          throw new WorkshopNamedSessionChangedError();
        }
        named[index] = next;
        return summary(next, `saved-${index}.json`);
      }),
      list: jest.fn(async () => ({
        current: current ? summary(current, 'current.json') : undefined,
        sessions: named.map((entry, index) => summary(entry, `saved-${index}.json`)),
        truncated: false,
        searchTruncated: false,
        unreadable: 0
      })),
      readNamed: jest.fn(async (id: string) =>
        named.find((entry) => entry.sessionId === id)
      ),
      readNamedWithRecovery: jest.fn(async (id: string) => {
        const restored = await store.readNamed(id);
        return restored
          ? { session: restored, migrations: [], normalizations: [], recoveryNotices: [] }
          : undefined;
      }),
      renameNamed: jest.fn(),
      duplicateNamed: jest.fn(),
      deleteNamed: jest.fn(),
      resolveRevealPath: jest.fn(),
      classifyRoomContents: jest.fn(async () => 'unsaved'),
      keepClosedRoom: jest.fn(async () => 'kept-room'),
      // The followed file's check (ADR 2026-12-09 D3): named reads decode every time; the slot reads as this room's own.
      rollingFileName: jest.fn(() => 'current.json'),
      namedFileNameOf: jest.fn((id: string) => `${id}.json`),
      namedBytesUnchanged: jest.fn(async () => false),
      readNamedWithRevision: jest.fn(async (id: string) => {
        const checkpoint = await store.readNamedWithRecovery(id);
        return checkpoint && { checkpoint };
      }),
      acceptNamedRevision: jest.fn(),
      readRollingForSync: jest.fn(async () => ({ state: 'unchanged' })),
      acceptRollingRevision: jest.fn(() => 'absent')
    } as unknown as jest.Mocked<WorkshopSessionStore>;
    log = {
      appendLine: jest.fn(),
      show: jest.fn(),
      clear: jest.fn()
    };
  });

  it('creates a visible start boundary and atomically captures full product state', async () => {
    session.setExcerpt({ text: 'A complete pinned excerpt.', source: { kind: 'manual' } });
    const coordinator = createCoordinator();

    await coordinator.initialize();
    await coordinator.flush();

    expect(coordinator.takeHighlightRestoreOpening()).toBeUndefined();
    expect(current?.workshop.excerpt?.text).toBe('A complete pinned excerpt.');
    expect(current?.workshop.turns.at(-1)?.artifact).toBe('session_start');
    expect(current?.summary.excerptWordCount).toBe(4);
    expect(current?.schemaVersion).toBe(2);
    expect(JSON.stringify(current)).not.toContain('SECRET PROFILE');
    expect(store.writeCurrent).toHaveBeenCalled();
  });

  it('restores without mutation and defers one resume boundary to actual interaction', async () => {
    const sourceSession = new WorkshopSessionService(() => now.getTime());
    sourceSession.setExcerpt({ text: 'The restored manuscript.', source: { kind: 'manual' } });
    sourceSession.recordSessionMarker('start', 'Session started before restart.');
    const sourceTime = new WorkshopSessionTimeService({
      now: () => now,
      timezone: 'America/Chicago'
    });
    current = {
      schemaVersion: 2,
      sessionId: 'persisted-id',
      title: 'Restored room',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      temporal: sourceTime.exportState(),
      summary: {
        hostPersonaId: 'jill',
        participantPersonaIds: ['jill'],
        turnCount: 1,
        excerptWordCount: 3
      },
      workshop: sourceSession.exportCommittedState(),
      conversations: []
    };
    const coordinator = createCoordinator();

    const first = await coordinator.initialize();
    const second = await coordinator.initialize();

    expect(first.restored).toBe(true);
    expect(second).toBe(first);
    expect(coordinator.takeHighlightRestoreOpening()).toMatchObject({ roomRevision: session.readRoomRevision(), excerptVersion: session.getExcerptVersion() });
    expect(coordinator.takeHighlightRestoreOpening()).toBeUndefined();
    expect(session.getExcerpt()?.text).toBe('The restored manuscript.');
    expect(session.getSnapshot().turns.map((turn) => turn.artifact))
      .toEqual(['session_start']);
    expect(store.writeCurrent).not.toHaveBeenCalled();
    expect(coordinator.beginInteraction()?.artifact).toBe('session_resume');
    expect(coordinator.beginInteraction()).toBeUndefined();
    // Exercise the actual persistence resume path named by ADR 2026-07-25,
    // not merely two marker primitives on one never-persisted aggregate.
    expect(session.hasRoomMemory()).toBe(false);
    expect(() => session.setSessionScope('open')).not.toThrow();
    expect(session.getScope()).toBe('open');
  });

  it('opens a new branch without a restore offer, preserving its highlights for an ordinary reopen and restart', async () => {
    const file = { sourceUri: 'file:///workspace/chapter.md', relativePath: 'chapter.md' };
    const inherited = new WorkshopSessionService(() => now.getTime());
    inherited.setExcerpt({ text: 'A lantern glowed.', source: { kind: 'file', ...file } });
    inherited.beginPersonaMessage('earlier-reply', 'Read the scene.');
    const reply = inherited.completeRun('earlier-reply', 'I marked the light.', undefined, false)!;
    const branch = persistedSession('lantern-branch', 'Lantern branch', 'A lantern glowed.');
    branch.workshop = inherited.exportCommittedState();
    branch.workshop.turns.find(turn => turn.id === reply.id)!.highlights = {
      source: file, set: { title: 'Light', places: [{ start: { quote: 'lantern' }, note: 'Recurs later.' }] }
    };
    branch.summary.turnCount = branch.workshop.turns.length;
    named.push(branch);
    const coordinator = createCoordinator();
    await coordinator.installBranch(branch);
    const candidates = [{ turnId: reply.id, source: file, count: 1 }];
    expect(session.readHighlightPromptCandidates()).toEqual(candidates);
    expect(coordinator.takeHighlightRestoreOpening()).toBeUndefined();
    await coordinator.openNamed(branch.sessionId);
    expect(coordinator.takeHighlightRestoreOpening()?.candidates).toEqual(candidates);
    const afterRestart = createCoordinator();
    await afterRestart.initialize();
    expect(afterRestart.takeHighlightRestoreOpening()?.candidates).toEqual(candidates);
  });

  it('logs a released schema migration separately from checkpoint normalization', async () => {
    current = persistedSession('migrated-room', 'Migrated room', 'The restored manuscript.');
    store.readCurrentWithRecovery.mockResolvedValue({
      session: current,
      migrations: ['v1-to-v2'],
      normalizations: [],
      recoveryNotices: []
    });
    const coordinator = createCoordinator();

    await coordinator.initialize();

    expect(log.appendLine).toHaveBeenCalledWith(
      expect.stringContaining('Released session schema migrated (migrations=v1-to-v2)')
    );
  });

  it('logs when hydration normalizes a legacy open session carrying an excerpt', async () => {
    current = persistedSession('legacy-hybrid', 'Legacy hybrid', 'The restored manuscript.');
    current.workshop.scope = 'open';
    const coordinator = createCoordinator();

    await coordinator.initialize();

    expect(session.getScope()).toBe('excerpt');
    expect(log.appendLine).toHaveBeenCalledWith(
      expect.stringContaining('normalized-open-session-with-excerpt')
    );
  });

  it('resumes the exact associated named checkpoint when current and named share an identity', async () => {
    current = persistedSession('named-current', 'Living room', 'The restored manuscript.');
    named.push(JSON.parse(JSON.stringify(current)) as WorkshopPersistedSessionV2);
    const statuses: string[] = [];
    const coordinator = createCoordinator();
    coordinator.addSessionSaveStatusListener(({ status }) => {
      statuses.push(status);
    });

    await coordinator.initialize();
    await coordinator.flush();

    expect(store.updateNamed).not.toHaveBeenCalled();
    expect(named[0].workshop.turns.at(-1)?.artifact).toBe('session_start');
    expect(statuses).toEqual([]);
  });

  it('does not ignore a noncanonical turn merely labeled as a resume marker', async () => {
    current = persistedSession('named-current', 'Living room', 'The restored manuscript.');
    const edited = JSON.parse(JSON.stringify(current)) as WorkshopPersistedSessionV2;
    edited.workshop.turns.push({
      ...edited.workshop.turns[0],
      id: 'turn-2-assistant-1784815200000',
      role: 'assistant',
      artifact: 'session_resume',
      content: 'Writer-authored content disguised as a resume marker.'
    });
    edited.workshop.counters.turn += 1;
    edited.summary.turnCount += 1;
    named.push(decodeWorkshopPersistedSessionCheckpoint(edited).session);
    const coordinator = createCoordinator();

    await coordinator.initialize();
    await coordinator.flush();

    expect(session.getSnapshot().turns.some((turn) =>
      turn.content === 'Writer-authored content disguised as a resume marker.'
    )).toBe(true);
    expect(named[0].workshop.turns.some((turn) =>
      turn.content === 'Writer-authored content disguised as a resume marker.'
    )).toBe(true);
  });

  it('promotes a divergent named checkpoint despite a newer current.json timestamp', async () => {
    current = persistedSession('shared-room', 'Shared room', 'The stale local excerpt.');
    current.updatedAt = '2026-07-23T15:00:00.000Z';
    current.temporal.lastActivityAt = current.updatedAt;

    const portable = decodeWorkshopPersistedSessionCheckpoint(
      persistedSession('shared-room', 'Shared room', 'The newer portable excerpt.')
    ).session;
    portable.updatedAt = '2026-07-23T14:00:00.000Z';
    portable.temporal.lastActivityAt = portable.updatedAt;
    portable.savedAt = portable.updatedAt;
    named.push(portable);

    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();

    expect(session.getExcerpt()?.text).toBe('The newer portable excerpt.');
    expect(current?.workshop.excerpt?.text).toBe('The newer portable excerpt.');
    expect(named[0].workshop.excerpt?.text).toBe('The newer portable excerpt.');
    await coordinator.openNamed('shared-room');
    expect(coordinator.takeHighlightRestoreOpening()?.roomRevision).toBe(session.readRoomRevision());
    expect(coordinator.takeHighlightRestoreOpening()).toBeUndefined();

    expect(session.getExcerpt()?.text).toBe('The newer portable excerpt.');
    expect(current?.workshop.excerpt?.text).toBe('The newer portable excerpt.');

    session = new WorkshopSessionService(() => now.getTime());
    time = new WorkshopSessionTimeService({
      now: () => now,
      timezone: 'America/Chicago'
    });
    store.updateNamed.mockClear();
    (log.appendLine as jest.Mock).mockClear();
    const restarted = createCoordinator();

    await restarted.initialize();
    await restarted.flush();

    expect(store.updateNamed).not.toHaveBeenCalled();
    expect(log.appendLine).not.toHaveBeenCalledWith(
      expect.stringContaining('Named checkpoint diverged from current.json')
    );
  });

  it('adopts a Git replacement when the tab loads after host initialization', async () => {
    current = persistedSession('shared-room', 'Local', 'Local excerpt.');
    named.push(JSON.parse(JSON.stringify(current)) as WorkshopPersistedSessionV2);
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    const incoming = persistedSession('shared-room', 'Incoming', 'Incoming excerpt.');
    for (let index = 1; index < 82; index += 1) {
      incoming.workshop.turns.push({
        ...incoming.workshop.turns[0],
        id: `turn-${index + 1}-system-${now.getTime() + index}`,
        content: `Incoming turn ${index + 1}`
      });
    }
    incoming.workshop.counters.turn = 82;
    incoming.summary.turnCount = 82;
    named[0] = incoming;

    expect(await coordinator.refreshNamedSession()).toBe(true);
    // A Git refresh replaced the prior initialized room before a webview read its opening.
    expect(coordinator.takeHighlightRestoreOpening()).toBeUndefined();

    expect(session.getExcerpt()?.text).toBe('Incoming excerpt.');
    expect(current?.title).toBe('Incoming');
    expect(current?.workshop.turns.slice(0, 82)).toEqual(incoming.workshop.turns);
    expect(current?.workshop.turns).toEqual(incoming.workshop.turns);
    expect(named[0]).toBe(incoming);
    expect(await coordinator.refreshNamedSession()).toBe(false);
    expect(current?.workshop.turns).toHaveLength(82);
  });

  it('keeps an unassociated room detached when a same-ID file arrives later', async () => {
    current = persistedSession('shared-room', 'Local', 'Local excerpt.');
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    named.push(persistedSession('shared-room', 'Incoming', 'Incoming excerpt.'));

    expect(await coordinator.refreshNamedSession()).toBe(false);
    expect(current?.workshop.excerpt?.text).toBe('Local excerpt.');
  });

  it.each(['autosave', 'save', 'rename'] as const)(
    'preserves a Git replacement before %s and permits saving after loading it', async (action) => {
      current = persistedSession('shared-room', 'Local', 'Local excerpt.');
      named.push(JSON.parse(JSON.stringify(current)) as WorkshopPersistedSessionV2);
      const coordinator = createCoordinator();
      await coordinator.initialize();
      await coordinator.flush();
      const previousCurrent = current;
      const incoming = persistedSession('shared-room', 'Incoming', 'Incoming excerpt.');
      named[0] = incoming;
      const statuses: string[] = [];
      coordinator.addSessionSaveStatusListener(({ status }) => statuses.push(status));

      if (action === 'autosave') {
        coordinator.markDirty('context files refreshed');
        await coordinator.flush();
      } else {
        await expect(action === 'save'
          ? coordinator.saveNamed('Stale title', 'shared-room')
          : coordinator.renameNamed('shared-room', 'Stale title'))
          .rejects.toThrow('changed on disk');
      }
      expect(named[0]).toBe(incoming);
      expect(current?.workshop).toEqual(decodeWorkshopPersistedSessionCheckpoint(previousCurrent).session.workshop);
      expect(current?.title).toBe('Local');
      expect(statuses.at(-1)).toBe('error');

      await coordinator.refreshNamedSession();
      if (action === 'autosave') {
        // #72 (ADR 2026-12-09 D5): the refused autosave left work the file doesn't hold, so the reveal asks; Reload loads.
        expect(coordinator.sessionFileBanner()?.state).toBe('changed');
        await expect(coordinator.resolveSessionFileBanner('reload')).resolves.toBe('done');
      }
      coordinator.markDirty('loaded named session');
      await coordinator.flush();
      expect(named[0].workshop.excerpt?.text).toBe('Incoming excerpt.');
      expect(statuses.at(-1)).toBe('saved');
    }
  );

  it('retains named association if named changes during startup and adopts it on reveal', async () => {
    current = persistedSession('shared-room', 'Local', 'Local excerpt.');
    named.push(JSON.parse(JSON.stringify(current)) as WorkshopPersistedSessionV2);
    const incoming = persistedSession('shared-room', 'Incoming', 'Incoming excerpt.');
    const readNamed = store.readNamed.getMockImplementation()!;
    store.readNamed.mockImplementationOnce(async (id) => {
      const first = await readNamed(id);
      named[0] = incoming;
      return first;
    });
    const coordinator = createCoordinator();

    await coordinator.initialize();
    await coordinator.flush();
    expect(named[0]).toBe(incoming);
    expect(coordinator.hasPendingWrite()).toBe(true);
    expect(session.getSnapshot().turns.map((turn) => turn.artifact)).toEqual(['session_start']);
    expect(store.updateNamed).not.toHaveBeenCalled();
    expect(await coordinator.refreshNamedSession()).toBe(true);
    expect(current?.workshop.excerpt?.text).toBe('Incoming excerpt.');
  });

  it('restores rolling state without authorizing named writes when lookup is inconclusive', async () => {
    current = persistedSession('shared-room', 'Local', 'Local excerpt.');
    store.readNamedWithRecovery.mockRejectedValue(new Error('Ambiguous named identity'));
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();

    expect(coordinator.isCurrentCheckpointProtected()).toBe(false);
    expect(store.writeCurrent).not.toHaveBeenCalled();
    expect(store.updateNamed).not.toHaveBeenCalled();
    expect(session.getExcerpt()?.text).toBe('Local excerpt.');
  });

  it('retains the named commit and retries its rolling mirror after a current write failure', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    const saved = await coordinator.saveNamed('Before');
    await coordinator.flush();
    store.writeCurrent.mockRejectedValueOnce(new Error('rolling write failed'));
    await expect(coordinator.saveNamed('After', saved.sessionId)).resolves.toMatchObject({ title: 'After' });
    expect(named[0].title).toBe('After');
    const namedWrites = store.updateNamed.mock.calls.length;
    const savedTime = named[0].savedAt;
    await coordinator.flush();
    expect(store.updateNamed).toHaveBeenCalledTimes(namedWrites);
    expect(named[0].savedAt).toBe(savedTime);
    expect(current?.title).toBe('After');
  });

  it('preflights a malformed aggregate before importing any provider history', async () => {
    const valid = new WorkshopSessionService(() => now.getTime()).exportCommittedState();
    current = {
      schemaVersion: 2,
      sessionId: 'bad-product',
      title: 'Bad product state',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      temporal: time.exportState(),
      summary: {
        hostPersonaId: 'jill',
        participantPersonaIds: ['jill'],
        turnCount: 0,
        excerptWordCount: 0
      },
      workshop: {
        ...valid,
        counters: { ...valid.counters, turn: -1 }
      },
      conversations: [{
        key: 'host',
        toolName: 'workshop_persona_jill',
        messages: [],
        lastActivity: now.getTime(),
        contextSources: [],
        nextArtifactNumber: 0
      }]
    };

    const coordinator = createCoordinator();
    await coordinator.initialize();
    coordinator.markDirty('must not replace unreadable current');
    await coordinator.flush();

    expect(assistant.importWorkshopConversationArchive).not.toHaveBeenCalled();
    expect(session.getSnapshot().turns.at(-1)?.artifact).toBe('session_start');
    expect(store.writeCurrent).not.toHaveBeenCalled();
    expect(coordinator.isCurrentCheckpointProtected()).toBe(true);
    expect(coordinator.getCurrentCheckpointError())
      .toContain('turn counter must be a non-negative safe integer');
  });

  it('allows a named rescue checkpoint while unreadable current autosave remains protected', async () => {
    store.readCurrent.mockRejectedValueOnce(new Error('current.json is malformed'));
    const coordinator = createCoordinator();
    await coordinator.initialize();

    session.setExcerpt({ text: 'Work recovered in memory.', source: { kind: 'manual' } });
    coordinator.markDirty('must remain in memory');
    const rescued = await coordinator.saveNamed('Recovered room');
    await coordinator.flush();

    expect(rescued.title).toBe('Recovered room');
    expect(named.at(-1)?.workshop.excerpt?.text).toBe('Work recovered in memory.');
    expect(store.writeCurrent).not.toHaveBeenCalled();
    expect(coordinator.isCurrentCheckpointProtected()).toBe(true);
    expect(coordinator.getCurrentCheckpointError()).toContain('current.json is malformed');
  });

  it('resumes rolling autosave only after an explicit session replacement succeeds', async () => {
    store.readCurrent.mockRejectedValueOnce(new Error('current.json is malformed'));
    named.push(persistedSession('healthy-room', 'Healthy room', 'A recoverable checkpoint.'));
    const coordinator = createCoordinator();
    await coordinator.initialize();

    await coordinator.openNamed('healthy-room');
    session.setExcerpt({ text: 'Changed after repair.', source: { kind: 'manual' } });
    coordinator.markDirty('rolling recovery repaired');
    await coordinator.flush();

    expect(coordinator.isCurrentCheckpointProtected()).toBe(false);
    expect(coordinator.getCurrentCheckpointError()).toBeUndefined();
    expect(current?.sessionId).toBe('healthy-room');
    expect(current?.workshop.excerpt?.text).toBe('Changed after repair.');
  });

  it('retains one recovery notice and converges current plus its named twin', async () => {
    const checkpoint = persistedSession(
      'legacy-room',
      'Legacy room',
      'A synthetic checkpoint excerpt.'
    );
    const { logic: _logic, ...legacyLens } = builtInLexicalGravityLens('music')!;
    checkpoint.workshop.counters.widgetConfig = 1;
    checkpoint.workshop.widgetConfigs = [{
      id: 'wc-1',
      widgetId: 'lexical-gravity',
      revision: 1,
      directiveId: 'pd-1',
      committedTurnId: checkpoint.workshop.turns[0]?.id,
      createdAt: now.getTime(),
      draft: {
        lensSlug: 'music',
        weight: 40,
        reach: 2,
        metaphorPull: false,
        resolvedLens: { ...legacyLens, version: 1 }
      }
    } as never];
    checkpoint.workshop.counters.standingDirective = 1;
    checkpoint.workshop.standingDirectives = [{
      id: 'pd-1',
      family: 'lexical-gravity',
      widgetId: 'lexical-gravity',
      widgetConfigId: 'wc-1',
      revision: 1,
      updatedAt: now.getTime()
    }];
    const recovered = decodeWorkshopPersistedSessionCheckpoint(
      JSON.parse(JSON.stringify(checkpoint))
    );
    expect(recovered.recoveryNotices).toHaveLength(1);
    current = checkpoint;
    named.push(checkpoint);
    store.readCurrentWithRecovery.mockResolvedValue(recovered);
    store.readNamedWithRecovery.mockResolvedValue(recovered);
    const coordinator = createCoordinator();

    const hydration = await coordinator.initialize();
    expect(hydration.restored).toBe(true);
    expect(store.readCurrentWithRecovery).toHaveBeenCalledTimes(1);
    expect(coordinator.consumeRecoveryNotices()).toEqual([
      expect.objectContaining({
        code: 'recovered-widget-lexical-gravity-v1',
        configId: 'wc-1'
      })
    ]);
    expect(coordinator.consumeRecoveryNotices()).toEqual([]);
    await coordinator.flush();

    expect((log.appendLine as jest.Mock).mock.calls.filter(([line]) => line.includes('Autosave failed'))).toEqual([]);
    const currentDraft = current?.workshop.widgetConfigs?.[0].draft as never;
    const namedDraft = named[0].workshop.widgetConfigs?.[0].draft as never;
    expect(currentDraft).toMatchObject({
      applicationMode: 'lexical',
      evidenceMode: 'blend',
      resolvedLens: { version: 1 }
    });
    // Loading normalizes the rolling/runtime view without rewriting named.
    expect(namedDraft).not.toEqual(currentDraft);
    expect(store.updateNamed).not.toHaveBeenCalled();
    coordinator.markDirty('explicit author edit');
    await coordinator.flush();
    expect(named[0].workshop.widgetConfigs?.[0]?.draft).toEqual(currentDraft);
    expect(current?.workshop.standingDirectives).toEqual([
      expect.objectContaining({ id: 'pd-1', widgetConfigId: 'wc-1' })
    ]);
    expect(current?.workshop.widgetConfigs?.[0]).toMatchObject({
      committedTurnId: checkpoint.workshop.turns[0]?.id,
      directiveId: 'pd-1'
    });
    expect(named[0].workshop.standingDirectives).toEqual(
      current?.workshop.standingDirectives
    );
  });

  it('refuses to serialize the aggregate/provider seam while a run is active', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    store.writeCurrent.mockClear();
    session.setExcerpt({ text: 'Pinned.', source: { kind: 'manual' } });
    session.beginPersonaMessage('request-1', 'An uncommitted writer turn.');

    coordinator.markDirty('should defer');
    await coordinator.flush();

    expect(store.writeCurrent).not.toHaveBeenCalled();
    expect(coordinator.hasPendingWrite()).toBe(true);
  });

  it('associates the live room with the first named checkpoint identity', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();

    const saved = await coordinator.saveNamed('My named workshop');
    await coordinator.flush();

    expect(saved.title).toBe('My named workshop');
    expect(named).toHaveLength(1);
    expect(named[0].sessionId).toBe(current?.sessionId);
    expect(named[0].savedAt).toBe(now.toISOString());
  });

  it('reports an unnamed rolling autosave failure with its session identity', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    const events: Array<{ sessionId: string; status: string; error?: string }> = [];
    coordinator.addSessionSaveStatusListener((event) => {
      events.push(event);
    });
    store.writeCurrent.mockRejectedValueOnce(new Error('disk full'));

    session.setExcerpt({ text: 'Still needs a checkpoint.', source: { kind: 'manual' } });
    coordinator.markDirty('unnamed room changed');
    await coordinator.flush();

    expect(events.slice(0, 2)).toEqual([
      expect.objectContaining({ status: 'saving' }),
      expect.objectContaining({ status: 'error', error: 'disk full' })
    ]);
    expect(events[0].sessionId).toBe(events[1].sessionId);
    expect(log.appendLine).toHaveBeenCalledWith(
      expect.stringContaining(
        `Autosave failed (id=${events[0].sessionId}, revision=`
      )
    );
  });

  it('updates the associated named session after each committed autosave', async () => {
    const coordinator = createCoordinator();
    const statuses: Array<{ sessionId: string; status: string }> = [];
    coordinator.addSessionSaveStatusListener(({ sessionId, status }) => {
      statuses.push({ sessionId, status });
    });
    await coordinator.initialize();
    const saved = await coordinator.saveNamed('Living room');
    await coordinator.flush();
    store.updateNamed.mockClear();
    statuses.length = 0;

    session.setExcerpt({ text: 'A named-room excerpt.', source: { kind: 'manual' } });
    session.beginPersonaMessage('turn-1', 'Keep this in the named room.');
    session.completeRun('turn-1', 'I will.', undefined, false, 'host-conversation');
    coordinator.markDirty('persona turn committed');
    await coordinator.flush();

    expect(store.updateNamed).toHaveBeenCalledWith(
      saved.sessionId,
      expect.objectContaining({
        sessionId: saved.sessionId,
        title: 'Living room',
        savedAt: now.toISOString()
      }),
      expect.objectContaining({ sessionId: saved.sessionId }),
      // The written revision comes back to this write alone (PR #445 release review P3-3).
      expect.any(Function)
    );
    expect(named).toHaveLength(1);
    expect(named[0].workshop.turns.at(-1)?.content).toBe('I will.');
    expect(statuses[0]).toEqual({ sessionId: saved.sessionId, status: 'saving' });
    expect(statuses.at(-1)).toEqual({ sessionId: saved.sessionId, status: 'saved' });
  });

  it('does not report Saved while a newer named-room revision is still queued', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    const saved = await coordinator.saveNamed('Living room');
    await coordinator.flush();
    const statuses: string[] = [];
    coordinator.addSessionSaveStatusListener(({ status }) => {
      statuses.push(status);
    });
    const firstWrite = deferred();
    store.writeCurrent.mockImplementationOnce(async () => firstWrite.promise);

    coordinator.markDirty('first queued mutation');
    coordinator.markDirty('newer queued mutation');
    await Promise.resolve();

    expect(statuses).toEqual(['saving', 'saving']);
    firstWrite.resolve();
    await coordinator.flush();

    expect(statuses).toEqual(['saving', 'saving', 'saved']);
    expect(named).toHaveLength(1);
    expect(named[0].sessionId).toBe(saved.sessionId);
  });

  it('updates an associated checkpoint by identity and never by matching title', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    const saved = await coordinator.saveNamed('Draft name');
    await coordinator.flush();
    store.writeCurrent.mockClear();
    store.updateNamed.mockClear();

    const updated = await coordinator.saveNamed('Deliberate name', saved.sessionId);
    await coordinator.flush();

    expect(updated).toMatchObject({
      sessionId: saved.sessionId,
      title: 'Deliberate name'
    });
    expect(named).toHaveLength(1);
    expect(named[0].title).toBe('Deliberate name');
    expect(store.writeCurrent.mock.invocationCallOrder[0])
      .toBeGreaterThan(store.updateNamed.mock.invocationCallOrder[0]);
    await expect(coordinator.saveNamed('Wrong target', 'some-other-id'))
      .rejects.toThrow('saved session changed');
  });

  it('keeps both checkpoints unchanged when the authoritative named update fails', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    const saved = await coordinator.saveNamed('Before');
    await coordinator.flush();
    const statuses: string[] = [];
    coordinator.addSessionSaveStatusListener(({ status }) => {
      statuses.push(status);
    });
    store.updateNamed.mockRejectedValueOnce(new Error('named mirror unavailable'));

    await expect(coordinator.saveNamed('After', saved.sessionId))
      .rejects.toThrow('named mirror unavailable');

    expect(current?.title).toBe('Before');
    expect(named[0].title).toBe('Before');
    expect(statuses).toEqual(['saving', 'error']);

    await coordinator.saveNamed('After', saved.sessionId);
    await coordinator.flush();

    expect(named[0].title).toBe('After');
    expect(statuses.at(-1)).toBe('saved');
  });

  it('renames an active named room through the same named-first snapshot update', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    const saved = await coordinator.saveNamed('Before');
    await coordinator.flush();
    store.writeCurrent.mockClear();
    store.updateNamed.mockClear();

    const renamed = await coordinator.renameNamed(saved.sessionId, 'After');

    expect(renamed.title).toBe('After');
    expect(store.renameNamed).not.toHaveBeenCalled();
    expect(store.writeCurrent.mock.invocationCallOrder[0])
      .toBeGreaterThan(store.updateNamed.mock.invocationCallOrder[0]);
    expect(current?.title).toBe('After');
    expect(named[0].title).toBe('After');
  });

  it('settles assistant readiness before reading either half of a coherent snapshot', async () => {
    let readiness: PromiseLike<unknown> = Promise.resolve();
    let onReadiness = (): void => undefined;
    const coordinator = createCoordinator(() => {
      onReadiness();
      return readiness;
    });
    await coordinator.initialize();
    await coordinator.flush();

    session.setExcerpt({ text: 'Initial pinned excerpt.', source: { kind: 'manual' } });
    session.beginPersonaMessage('host-run', 'Remember this.');
    session.completeRun('host-run', 'I will.', undefined, false, 'host-conversation');
    const ready = deferred();
    const readinessEntered = deferred();
    readiness = ready.promise;
    onReadiness = () => readinessEntered.resolve();
    const exportAggregate = jest.spyOn(session, 'exportCommittedState');
    const exportTemporal = jest.spyOn(time, 'exportState');
    assistant.exportWorkshopConversationArchive.mockImplementation(() => {
      expect(exportAggregate).toHaveBeenCalled();
      expect(exportTemporal).not.toHaveBeenCalled();
      return [];
    });

    coordinator.markDirty('coherent capture');
    await readinessEntered.promise;
    session.setExcerpt({ text: 'Changed before readiness settled.', source: { kind: 'manual' } });
    ready.resolve();
    await coordinator.flush();

    expect(current?.workshop.excerpt?.text).toBe('Changed before readiness settled.');
    expect(exportAggregate.mock.invocationCallOrder[0])
      .toBeLessThan(assistant.exportWorkshopConversationArchive.mock.invocationCallOrder[0]);
    expect(assistant.exportWorkshopConversationArchive.mock.invocationCallOrder[0])
      .toBeLessThan(exportTemporal.mock.invocationCallOrder[0]);
  });

  it('preserves participant-local conversation degradation reasons for the UI', async () => {
    const source = new WorkshopSessionService(() => now.getTime());
    source.setExcerpt({ text: 'A room with memory.', source: { kind: 'manual' } });
    source.beginPersonaMessage('host-run', 'Remember this room.');
    source.completeRun('host-run', 'I remember.', undefined, false, 'old-host');
    current = {
      ...persistedSession('degraded-room', 'Degraded room', 'A room with memory.'),
      workshop: source.exportCommittedState(),
      conversations: [{
        key: 'host',
        toolName: 'workshop_persona_jill',
        messages: [{ role: 'assistant', content: 'I remember.' }],
        lastActivity: now.getTime(),
        contextSources: [],
        nextArtifactNumber: 0
      }]
    };
    assistant.importWorkshopConversationArchive.mockResolvedValueOnce([{
      key: 'host',
      status: 'degraded',
      reason: 'The provider no longer recognizes that conversation.'
    }]);
    const coordinator = createCoordinator();

    const result = await coordinator.initialize();

    expect(result.degradedConversations).toEqual([{
      key: 'host',
      reason: 'The provider no longer recognizes that conversation.'
    }]);
    expect(coordinator.getDegradedConversations()).toEqual(
      result.degradedConversations
    );
    expect(log.appendLine).toHaveBeenCalledWith(
      expect.stringContaining(
        'degraded=host: The provider no longer recognizes that conversation.'
      )
    );
  });

  it('does not mutate the live title when a named save fails', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    const originalTitle = current?.title;
    store.saveNamed.mockRejectedValueOnce(new Error('disk full'));

    await expect(coordinator.saveNamed('A title that must not leak')).rejects.toThrow('disk full');
    coordinator.markDirty('subsequent live mutation');
    await coordinator.flush();

    expect(current?.title).toBe(originalTitle);
  });

  it('uses the filtered list result as the sole source of the current summary', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    store.readCurrent.mockClear();
    const filtered = persistedSession('filtered-current', 'Filtered current', 'Matched words.');
    store.list.mockResolvedValueOnce({
      current: summary(filtered, 'current.json'),
      sessions: [],
      truncated: false,
      searchTruncated: false,
      unreadable: 0
    });

    const result = await coordinator.list('matched');

    expect(store.list).toHaveBeenCalledWith('matched', undefined, undefined);
    expect(store.readCurrent).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({
      sessionId: 'filtered-current',
      title: 'Filtered current',
      kind: 'current',
      fileName: 'current.json'
    });
  });

  it('flushes a pending rolling checkpoint before listing sessions', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    session.setExcerpt({
      text: 'The browser should see this immediately.',
      source: { kind: 'manual' }
    });
    coordinator.markDirty('immediate browser open');

    const result = await coordinator.list();

    expect(result.current?.excerptWordCount).toBe(6);
    expect(store.writeCurrent.mock.invocationCallOrder.at(-1))
      .toBeLessThan(store.list.mock.invocationCallOrder.at(-1)!);
  });

  it('never retargets a live room when the workspace root changes', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    store.writeCurrent.mockClear();

    store.availability.mockReturnValue({
      available: false,
      reason: 'multi-root'
    });
    session.setExcerpt({ text: 'Still belongs to workspace A.', source: { kind: 'manual' } });
    coordinator.markDirty('workspace became multi-root');
    await coordinator.flush();

    store.availability.mockReturnValue({
      available: true,
      rootPath: '/workspace-b',
      sessionsDirectory: '/workspace-b/prose-minion/sessions',
      currentPath: '/workspace-b/prose-minion/sessions/current.json'
    });
    coordinator.markDirty('workspace became single-root B');
    await coordinator.flush();

    expect(store.writeCurrent).not.toHaveBeenCalled();
    expect(coordinator.isCurrentCheckpointProtected()).toBe(true);
    await expect(coordinator.saveNamed('Must not cross roots'))
      .rejects.toThrow('workspace changed');
    expect(store.saveNamed).not.toHaveBeenCalled();
  });

  describe('recallScope (session recall, ADR 2026-10-05 §2)', () => {
    const workspaceB = {
      available: true as const,
      rootPath: '/workspace-b',
      sessionsDirectory: '/workspace-b/prose-minion/sessions',
      currentPath: '/workspace-b/prose-minion/sessions/current.json'
    };

    it('fails closed until hydration settles the live identity, without starting it', () => {
      const coordinator = createCoordinator();

      expect(coordinator.recallScope()).toEqual({ available: false, reason: 'not-ready' });
      expect(store.readCurrentWithRecovery).not.toHaveBeenCalled();
      expect(store.readCurrent).not.toHaveBeenCalled();
      expect(store.writeCurrent).not.toHaveBeenCalled();
    });

    it('names the live room once initialized, and follows it into a named save', async () => {
      const coordinator = createCoordinator();
      await coordinator.initialize();

      expect(coordinator.recallScope()).toEqual({ available: true, liveSessionId: 'session-1' });

      const saved = await coordinator.saveNamed('Lighthouse');
      expect(coordinator.recallScope()).toEqual({
        available: true,
        liveSessionId: saved.sessionId
      });
    });

    it('answers synchronously: no flush, no write, and no wait on a session operation', async () => {
      const coordinator = createCoordinator();
      await coordinator.initialize();
      await coordinator.flush();
      const writes = store.writeCurrent.mock.calls.length;
      const blocked = deferred();
      store.saveNamed.mockImplementationOnce(async (next) => {
        await blocked.promise;
        named.push(next);
        return summary(next);
      });
      session.setExcerpt({ text: 'Unsaved work in the live room.', source: { kind: 'manual' } });
      coordinator.markDirty('pending autosave');
      const pendingSave = coordinator.saveNamed('Held open');

      const scope = coordinator.recallScope();

      expect(scope).toEqual({ available: true, liveSessionId: 'session-1' });
      expect(coordinator.hasPendingWrite()).toBe(true);
      expect(store.writeCurrent.mock.calls.length).toBe(writes);
      expect(store.list).not.toHaveBeenCalled();
      blocked.resolve();
      await pendingSave;
    });

    it('reports a changed root or a lost workspace as workspace-changed, never the new root', async () => {
      const coordinator = createCoordinator();
      await coordinator.initialize();

      store.availability.mockReturnValue(workspaceB);
      expect(coordinator.recallScope()).toEqual({ available: false, reason: 'workspace-changed' });

      store.availability.mockReturnValue({ available: false, reason: 'multi-root' });
      expect(coordinator.recallScope()).toEqual({ available: false, reason: 'workspace-changed' });
    });

    it('keeps an initially unavailable workspace unavailable, and a later root changed', async () => {
      store.availability.mockReturnValue({ available: false, reason: 'no-workspace' });
      const coordinator = createCoordinator();
      await coordinator.initialize();

      expect(coordinator.recallScope()).toEqual({ available: false, reason: 'no-workspace' });

      store.availability.mockReturnValue(workspaceB);
      expect(coordinator.recallScope()).toEqual({ available: false, reason: 'workspace-changed' });
    });
  });

  it('rolls back a failed named promotion without retiring old history', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    session.setExcerpt({ text: 'The live room.', source: { kind: 'manual' } });
    session.beginPersonaMessage('old-run', 'Stay with this.');
    session.completeRun('old-run', 'Still here.', undefined, false, 'old-host');
    time.hydrate(time.exportState(), ['host']);
    named.push(persistedSession('other-room', 'Other room', 'A different room.'));
    store.writeCurrent.mockRejectedValueOnce(new Error('promotion failed'));

    await expect(coordinator.openNamed('other-room')).rejects.toThrow('promotion failed');
    expect(coordinator.takeHighlightRestoreOpening()).toBeUndefined();

    expect(session.getExcerpt()?.text).toBe('The live room.');
    expect(session.getHostConversationId()).toBe('old-host');
    expect(assistant.discardConversation).not.toHaveBeenCalledWith('old-host');
    expect(time.prepareNotice('host')).toMatchObject({ reason: 'session_resume' });
  });

  it('retires prior histories only after an opened session is durably promoted', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    session.setExcerpt({ text: 'The live room.', source: { kind: 'manual' } });
    session.beginPersonaMessage('old-run', 'Stay with this.');
    session.completeRun('old-run', 'Still here.', undefined, false, 'old-host');
    named.push(persistedSession('other-room', 'Other room', 'A different room.'));
    const writeStarted = deferred();
    const allowWrite = deferred();
    store.writeCurrent.mockImplementationOnce(async (next) => {
      writeStarted.resolve();
      await allowWrite.promise;
      current = JSON.parse(JSON.stringify(next)) as WorkshopPersistedSessionV2;
    });

    const opening = coordinator.openNamed('other-room');
    await writeStarted.promise;
    expect(assistant.discardConversation).not.toHaveBeenCalledWith('old-host');

    allowWrite.resolve();
    await opening;
    expect(assistant.discardConversation).toHaveBeenCalledWith('old-host');
  });

  it('rolls back New when durable current promotion fails', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    session.setExcerpt({ text: 'Keep this workspace.', source: { kind: 'manual' } });
    session.beginPersonaMessage('old-run', 'Keep this thread.');
    session.completeRun('old-run', 'Kept.', undefined, false, 'old-host');
    store.writeCurrent.mockRejectedValueOnce(new Error('new promotion failed'));

    await expect(coordinator.resetSession({ start: 'carry' })).rejects.toThrow('new promotion failed');

    expect(session.getExcerpt()?.text).toBe('Keep this workspace.');
    expect(session.getHostConversationId()).toBe('old-host');
    expect(assistant.discardConversation).not.toHaveBeenCalledWith('old-host');
  });

  it('rolls back New when the reset itself fails, before anything is written', async () => {
    // New shares the room-replacement transaction (ADR 2026-09-30, Sprint 03
    // kickoff decision 1): a throw anywhere inside it restores the prior room.
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    session.setExcerpt({ text: 'Keep this workspace.', source: { kind: 'manual' } });
    session.beginPersonaMessage('old-run', 'Keep this thread.');
    session.completeRun('old-run', 'Kept.', undefined, false, 'old-host');
    const turnsBefore = session.readRoomLedger().map((turn) => turn.id);
    const writes = store.writeCurrent.mock.calls.length;
    jest.spyOn(time, 'reset').mockImplementationOnce(() => {
      throw new Error('clock reset failed');
    });

    await expect(coordinator.resetSession({ start: 'carry' })).rejects.toThrow('clock reset failed');

    expect(session.readRoomLedger().map((turn) => turn.id)).toEqual(turnsBefore);
    expect(session.getHostConversationId()).toBe('old-host');
    expect(assistant.discardConversation).not.toHaveBeenCalledWith('old-host');
    expect(store.writeCurrent.mock.calls).toHaveLength(writes);
  });

  it('rolls back a FULL reset when durable current promotion fails', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    session.setExcerpt({ text: 'Keep this workspace.', source: { kind: 'manual' } });
    session.addContextAttachment({
      kind: 'text', origin: 'writer', label: 'Kayla', words: 3, content: 'She lies here.'
    });
    session.beginPersonaMessage('old-run', 'Keep this thread.');
    session.completeRun('old-run', 'Kept.', undefined, false, 'old-host');
    store.writeCurrent.mockRejectedValueOnce(new Error('full reset promotion failed'));

    await expect(coordinator.resetSession({ start: 'full-reset' }))
      .rejects.toThrow('full reset promotion failed');

    // A failed destructive reset must not have destroyed anything.
    expect(session.getExcerpt()?.text).toBe('Keep this workspace.');
    expect(session.getContextAttachments()).toHaveLength(1);
    expect(session.getHostConversationId()).toBe('old-host');
    expect(assistant.discardConversation).not.toHaveBeenCalledWith('old-host');
  });

  it('promotes an empty room and leaves named sessions alone on a full reset', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    named.push(persistedSession('keep-me', 'Keep me', 'A saved room.'));
    session.setExcerpt({ text: 'Discard this.', source: { kind: 'manual' } });
    session.addContextAttachment({
      kind: 'text', origin: 'writer', label: 'Kayla', words: 3, content: 'She lies here.'
    });

    await coordinator.resetSession({ start: 'full-reset' });

    const promoted = store.writeCurrent.mock.calls.at(-1)![0];
    expect(promoted.workshop.excerpt).toBeUndefined();
    expect(promoted.workshop.contextAttachments).toEqual([]);
    expect(promoted.workshop.scope).toBeNull();
    expect(promoted.summary.excerptWordCount).toBe(0);
    // Destructive to the LIVE room only: nothing on disk was deleted.
    expect(store.deleteNamed).not.toHaveBeenCalled();
    expect(named.map((entry) => entry.sessionId)).toContain('keep-me');
  });

  it('waits for initialization before beginning a session mutation', async () => {
    const initialRead = deferred<WorkshopPersistedSessionV2 | undefined>();
    store.readCurrent.mockImplementationOnce(() => initialRead.promise);
    const coordinator = createCoordinator();

    const saving = coordinator.saveNamed('After initialization');
    expect(coordinator.isSessionOperationPending()).toBe(true);
    await Promise.resolve();
    expect(store.saveNamed).not.toHaveBeenCalled();

    initialRead.resolve(undefined);
    await saving;
    expect(coordinator.isSessionOperationPending()).toBe(false);
    expect(store.saveNamed).toHaveBeenCalledTimes(1);
  });

  it('serializes named and replacement operations against one another', async () => {
    const coordinator = createCoordinator();
    await coordinator.initialize();
    await coordinator.flush();
    named.push(persistedSession('other-room', 'Other room', 'A different room.'));
    const saveStarted = deferred();
    const allowSave = deferred();
    store.saveNamed.mockImplementationOnce(async (next) => {
      saveStarted.resolve();
      await allowSave.promise;
      return summary(next);
    });

    const saving = coordinator.saveNamed('First operation');
    await saveStarted.promise;
    const opening = coordinator.openNamed('other-room');
    await Promise.resolve();
    expect(store.readNamed).not.toHaveBeenCalled();

    allowSave.resolve();
    await saving;
    await opening;
    expect(store.readNamed).toHaveBeenCalledWith('other-room');
  });
});
