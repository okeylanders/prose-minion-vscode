/**
 * A window with several Workshop tabs over real rooms: each its own session
 * service, coordinator and time service on one in-memory workspace, as
 * `extension.ts` builds them. A tab closes by leaving `tabs`.
 */

import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { setupCoordinator } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { WorkshopOpenTabs, type WorkshopOpenTab } from '@/application/services/workshop/openTabs/WorkshopOpenTabs';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { WorkshopTranscriptRecallCapability } from '@/application/services/workshop/recall/WorkshopTranscriptRecallCapability';

export const TABS_NOW = Date.parse('2026-12-29T18:00:00.000Z');
const ROOM_IDS = ['3f0c9a52-6d1e-4b7a-9c35-1a2b3c4d5e01', '3f0c9a52-6d1e-4b7a-9c35-1a2b3c4d5e02', '3f0c9a52-6d1e-4b7a-9c35-1a2b3c4d5e03'];

export function openTabsWindow(workspace: 'single' | 'none' = 'single') {
  const fileSystem = new MemoryFileSystem();
  const tabs: WorkshopOpenTab[] = [];
  let notLoadedNames: string[] = [];
  let clock = Date.parse('2026-12-29T17:00:00.000Z');
  const openTabs = new WorkshopOpenTabs({ openTabs: () => ({ tabs, notLoaded: notLoadedNames.length, notLoadedNames }) });

  const addTab = async (name: string, options: { initialize?: boolean } = {}) => {
    const roomId = ROOM_IDS[tabs.length];
    const session = new WorkshopSessionService(() => (clock += 60_000));
    const harness = setupCoordinator({ fileSystem, roomId, session, workspace });
    const room = {
      workshopSessionService: session,
      workshopSessionPersistenceCoordinator: harness.coordinator,
      workshopSessionTimeService: harness.time
    };
    const tab = { roomId, name, room };
    tabs.push(tab);
    if (options.initialize !== false) { await harness.coordinator.initialize(); }
    const recall = new WorkshopTranscriptRecallService(harness.store, harness.coordinator, harness.log, {
      openTabs: openTabs.forRoom(roomId, room)
    });
    const capability = () => new WorkshopTranscriptRecallCapability(
      recall, harness.log, { requestId: 'r', personaId: 'jill', owner: { kind: 'host' }, signal: new AbortController().signal }, () => TABS_NOW
    );
    let exchange = 0;
    /** One settled exchange with the host. */
    const say = (text: string, reply: string) => {
      const id = `${roomId}-${++exchange}`;
      session.beginPersonaMessage(id, text);
      const conversation = session.getHostConversationId() ?? harness.manager.startConversation('workshop_persona_jill', 'Jill system');
      harness.manager.addMessages(conversation, [{ role: 'user', content: text }, { role: 'assistant', content: reply }]);
      return session.completeRun(id, reply, undefined, false, conversation)!;
    };
    return { ...harness, ...tab, tab, recall, capability, say, tabId: () => `tab@${harness.coordinator.openRoomIdentity().sessionId}` };
  };

  return {
    fileSystem,
    tabs,
    addTab,
    close: (tab: WorkshopOpenTab) => { tabs.splice(tabs.indexOf(tab), 1); },
    setNotLoaded: (...names: string[]) => { notLoadedNames = names; }
  };
}

export type OpenTabHarness = Awaited<ReturnType<ReturnType<typeof openTabsWindow>['addTab']>>;
