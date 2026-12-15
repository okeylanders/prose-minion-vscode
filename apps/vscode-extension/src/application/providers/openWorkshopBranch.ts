/** A validated cut belongs to the reserved room even when VS Code cannot create its panel (Tabs D8). */
import { randomUUID } from 'node:crypto';
import { MessageType, parseWorkshopPersistedSession, type WorkshopBranchDraftMessage,
  type WorkshopPersistedSessionV2 } from '@prose-minion/core';
import type { WorkshopPanelRooms } from './WorkshopPanelProvider';
import type { WorkshopPanelOpening, WorkshopPanelTab } from './WorkshopPanelTab';

export async function openWorkshopBranch(
  rooms: WorkshopPanelRooms, roomId: string, cut: WorkshopPersistedSessionV2,
  drafts: readonly WorkshopBranchDraftMessage[], create: (opening: WorkshopPanelOpening) => WorkshopPanelTab,
  current: () => WorkshopPanelTab | undefined
): Promise<void> {
  if (drafts.length > 1) { throw new Error('A Branch has at most one editor.'); }
  const [draft] = drafts;
  const identity = { roomId, sessionId: cut.sessionId, editId: randomUUID() };
  const checkpoint = parseWorkshopPersistedSession(!draft ? cut : {
    ...cut, branchEdit: draft.type === MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED
      ? { ...identity, kind: 'composer', text: draft.payload.text }
      : { ...identity, kind: 'widget', widgetConfigId: draft.payload.widgetConfigId }
  });
  const acquired = rooms.acquire(roomId, checkpoint);
  try {
    const tab = create({ purpose: 'branch', checkpoint, acquired });
    await tab.ready;
    if (current() === tab) { return; }
  } catch {
    // A synchronous shell failure has no tab to join the install.
    await acquired.ready.catch(() => undefined);
  }
  // Join a close already started by the panel. A failed flush keeps this same slot in memory.
  if (!current()) { await rooms.release(roomId).catch(() => undefined); }
  throw Object.assign(new Error('Workshop branch kept.'), { name: 'WorkshopBranchKeptError' });
}
