/**
 * About you turned off while an install builds prompts (tabs follow-ups item 0).
 *
 * Open, Rewind, Branch and checkpoint hydration build the installed
 * conversations' prompts from the writer profile they read before their await.
 * A settings apply in that window rebuilt only the conversations being
 * replaced, so the installed ones kept the bio and every later send carried
 * it. The first send after the install must carry no bio; a rebuild that fails
 * refuses the send; a rolled-back replacement rebuilds the room it restored.
 *
 * Real pieces throughout: the conversation-settings service, the writer
 * profile service, the room's assistant facade over a real ConversationManager,
 * the persistence coordinator and its store over an in-memory workspace. Only
 * the provider call is local, and it records the system prompt each send holds.
 */

import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { createFakeSettings } from '@/__tests__/mocks/platform';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { scriptedCheckpoint } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { WORKSHOP_NO_ROOM_SEED } from '@/application/services/workshop/pinnedContext/WorkshopRoomSeed';
import { WorkshopConversationSettingsService } from '@/application/services/workshop/WorkshopConversationSettingsService';
import { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import { WorkshopWriterProfileService } from '@/application/services/workshop/WorkshopWriterProfileService';
import { WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION } from '@/application/services/workshop/widgets/WorkshopWidgetRecommendationOperations';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import { AssistantToolService } from '@services/analysis/AssistantToolService';
import type { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import type { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { ConversationManager } from '@orchestration/ConversationManager';
import type { ResourceLoaderService } from '@orchestration/ResourceLoaderService';
import { WORKSHOP_WRITER_PROFILE_SETTING } from '@messages';
import type { LogSink, Workspace } from '@/platform';

const root = '/workspace/novel';
const now = () => new Date('2026-12-09T12:00:00.000Z');
const workspace: Workspace = {
  workspaceFolders: () => [{ name: 'novel', path: root }],
  extensionPath: '/extension',
  asRelativePath: (value) => value,
  findFiles: async () => []
};
const bio = 'Alice writes about a rabbit who is always late.';
const aboutYouOn = { enabled: true, preferredAddress: 'Alice', bio };

interface Hold { entered: Promise<void>; release: () => void }

function hold(): Hold & { enter: () => Promise<void> } {
  let entered!: () => void;
  let release!: () => void;
  const enteredPromise = new Promise<void>((resolve) => { entered = resolve; });
  const released = new Promise<void>((resolve) => { release = resolve; });
  return { entered: enteredPromise, release, enter: () => { entered(); return released; } };
}

function setup() {
  const values: Record<string, unknown> = { [WORKSHOP_WRITER_PROFILE_SETTING.key]: aboutYouOn };
  const settings = createFakeSettings(values);
  settings.update = async (_section, key, value) => { values[key] = value; };
  const log: LogSink = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const manager = new ConversationManager();
  const sentPrompts: string[] = [];
  const engine = {
    replaceSystemMessagesBetweenRuns: jest.fn((batch) => manager.replaceSystemMessages(batch)),
    exportConversationsBetweenRuns: jest.fn((targets) => manager.exportConversations(targets)),
    importConversationsBetweenRuns: jest.fn((targets) => manager.importConversations(targets)),
    discardConversation: jest.fn((id: string) => manager.deleteConversation(id)),
    getConversationHistoryCounts: jest.fn((id: string) => manager.getCommittedHistoryCounts(id)),
    continueConversation: jest.fn(async (request: { conversationId: string }) => {
      sentPrompts.push(manager.getMessages(request.conversationId)[0].content);
      return {
        content: 'The rabbit checks the watch.', usedGuides: [], requestedResources: [], artifacts: [],
        finishReason: 'stop', conversationId: request.conversationId
      };
    })
  } as unknown as jest.Mocked<AgentRunEngine>;
  const resources = {
    ensureInitialized: jest.fn().mockResolvedValue(undefined),
    getEngine: jest.fn(() => engine),
    setStatusCallback: jest.fn()
  } as unknown as AIResourceManager;

  // One prompt build can be held: the install's, while About you changes.
  let promptHold: ReturnType<typeof hold> | undefined;
  const loadPrompts = jest.fn(async () => {
    const held = promptHold;
    promptHold = undefined;
    if (held) {
      await held.enter();
    }
    return 'Persona prompt.';
  });
  const loader = {
    getPromptLoader: () => ({ loadSharedPrompts: jest.fn().mockResolvedValue('Shared prompt.'), loadPrompts })
  } as unknown as ResourceLoaderService;
  const toolOptions = {
    getOptions: jest.fn().mockReturnValue({ includeCraftGuides: false, temperature: 0.7, maxTokens: 1000 })
  } as unknown as ToolOptionsProvider;
  const assistant = new AssistantToolService(resources, loader, toolOptions, WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION, log)
    .forWorkshopRoom();

  const session = new WorkshopSessionService(() => now().getTime());
  const profile = new WorkshopWriterProfileService(settings, log);
  const roomSettings = new WorkshopConversationSettingsService(session, assistant, settings, log, profile);
  assistant.setWorkshopWriterProfileSync((id) => roomSettings.syncWriterProfile(id));

  const fs = new MemoryFileSystem();
  const store = new WorkshopSessionStore(fs, workspace, log, now);
  let nextId = 0;
  const coordinator = new WorkshopSessionPersistenceCoordinator(
    session, assistant, roomSettings, new WorkshopSessionTimeService({ now }), store, WORKSHOP_NO_ROOM_SEED, log,
    { now, idFactory: () => `alice-${++nextId}`, ensureAssistantReady: async () => undefined }
  );

  return {
    fs, store, session, manager, engine, coordinator, log, sentPrompts,
    holdNextPromptBuild: (): Hold => (promptHold = hold()),
    turnAboutYouOff: async (): Promise<void> => {
      values[WORKSHOP_WRITER_PROFILE_SETTING.key] = { ...aboutYouOn, enabled: false };
      await roomSettings.syncFromSettings();
    },
    hostPrompt: (): string => manager.getMessages(session.getHostConversationId()!)[0].content,
    send: () => assistant.continueConversation(session.getHostConversationId()!, 'Read the next paragraph.')
  };
}

/** A saved session of two host exchanges, and the turn after the first reply. */
function savedRoom(): { checkpoint: ReturnType<typeof scriptedCheckpoint>; firstReplyId: string } {
  const scripted = new ScriptedWorkshopRoom().start();
  const first = scripted.hostMessage('Who is late?');
  scripted.hostMessage('Late for what?');
  return { checkpoint: scriptedCheckpoint('alice-session', scripted), firstReplyId: first.id };
}

describe('About you off during a Workshop install (tabs follow-ups item 0)', () => {
  it('sends no bio after an Open whose prompts were built while About you turned off', async () => {
    const room = setup();
    const { checkpoint } = savedRoom();
    await room.store.saveNamed(checkpoint);
    await room.coordinator.initialize();

    const building = room.holdNextPromptBuild();
    const opening = room.coordinator.openNamed('alice-session');
    await building.entered;
    await room.turnAboutYouOff();
    building.release();
    await opening;

    await room.send();
    expect(room.sentPrompts).toHaveLength(1);
    expect(room.sentPrompts[0]).not.toContain(bio);
    expect(room.hostPrompt()).not.toContain(bio);
    const lines = (room.log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line));
    expect(lines.some((line) => line.includes('Installed conversations hold an earlier writer profile'))).toBe(true);
    expect(lines.some((line) => line.includes(bio))).toBe(false);
  });

  it('keeps the bio when About you stays on through the Open, with no rebuild after it', async () => {
    const room = setup();
    const { checkpoint } = savedRoom();
    await room.store.saveNamed(checkpoint);
    await room.coordinator.initialize();
    await room.coordinator.openNamed('alice-session');
    const rebuildsAfterOpen = room.engine.replaceSystemMessagesBetweenRuns.mock.calls.length;

    await room.send();
    expect(room.sentPrompts[0]).toContain(bio);
    expect(room.engine.replaceSystemMessagesBetweenRuns.mock.calls.length).toBe(rebuildsAfterOpen);
  });

  it('sends no bio after a Rewind whose prompts were built while About you turned off', async () => {
    const room = setup();
    const { checkpoint, firstReplyId } = savedRoom();
    await room.store.saveNamed(checkpoint);
    await room.coordinator.initialize();
    await room.coordinator.openNamed('alice-session');
    expect(room.hostPrompt()).toContain(bio);
    const beforeRewind = room.session.getHostConversationId();

    const building = room.holdNextPromptBuild();
    const rewinding = room.coordinator.rewindTo({ kind: 'afterTurn', turnId: firstReplyId }, { origin: 'writer' });
    await building.entered;
    // The apply in this window rebuilds the conversation the Rewind is about to replace.
    await room.turnAboutYouOff();
    building.release();
    await rewinding;
    expect(room.session.getHostConversationId()).not.toBe(beforeRewind);

    await room.send();
    expect(room.sentPrompts).toHaveLength(1);
    expect(room.sentPrompts[0]).not.toContain(bio);
  });

  it('refuses the send while the rebuild fails, then sends without the bio once it succeeds', async () => {
    const room = setup();
    const { checkpoint } = savedRoom();
    await room.store.saveNamed(checkpoint);
    await room.coordinator.initialize();
    // The install's own rebuild and the first send's both fail.
    room.engine.replaceSystemMessagesBetweenRuns
      .mockImplementationOnce(() => { throw new Error('engine unavailable'); })
      .mockImplementationOnce(() => { throw new Error('engine unavailable'); });

    const building = room.holdNextPromptBuild();
    const opening = room.coordinator.openNamed('alice-session');
    await building.entered;
    await room.turnAboutYouOff();
    building.release();
    await opening;

    await expect(room.send()).rejects.toThrow('engine unavailable');
    expect(room.engine.continueConversation).not.toHaveBeenCalled();
    expect(room.hostPrompt()).toContain(bio);

    await room.send();
    expect(room.sentPrompts).toEqual([expect.not.stringContaining(bio)]);
  });

  it('rebuilds the restored room when a Rewind rolls back after About you turned off', async () => {
    const room = setup();
    const { checkpoint, firstReplyId } = savedRoom();
    await room.store.saveNamed(checkpoint);
    await room.coordinator.initialize();
    await room.coordinator.openNamed('alice-session');
    const restoredHost = room.session.getHostConversationId();
    expect(room.hostPrompt()).toContain(bio);

    // Hold the Rewind's durable write, then fail it, so the Rewind rolls back.
    const writing = hold();
    const rename = room.fs.rename.bind(room.fs);
    let armed = true;
    room.fs.rename = async (from, to, options) => {
      if (armed) {
        armed = false;
        await writing.enter();
        throw new Error('disk full');
      }
      return rename(from, to, options);
    };
    const rewinding = room.coordinator.rewindTo({ kind: 'afterTurn', turnId: firstReplyId }, { origin: 'writer' });
    await writing.entered;
    // The install is bound: this apply rebuilds only the Rewind's conversations.
    await room.turnAboutYouOff();
    writing.release();
    await expect(rewinding).rejects.toThrow();
    expect(room.session.getHostConversationId()).toBe(restoredHost);
    expect(room.hostPrompt()).toContain(bio);

    await room.send();
    expect(room.sentPrompts).toHaveLength(1);
    expect(room.sentPrompts[0]).not.toContain(bio);
  });
});
