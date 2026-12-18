/** The rolling slot alone carries the edit returned by a Branch (Tabs D8). */
import { workshopWidgetDescriptor } from '@shared/constants/workshopWidgets';
import type { WorkshopBranchEditContent } from '@messages';
import { exactKeys, isRecord } from './persistedValidation';
import { isWorkshopRoomId, PRIMARY_WORKSHOP_ROOM_ID } from './WorkshopRoomSlot';
import type { WorkshopSessionStateV1 } from './WorkshopSessionStateV1';

export type WorkshopBranchEdit = {
  editId: string;
  roomId: string;
  sessionId: string;
} & (WorkshopBranchEditContent | { kind: 'consumed' });

function uuid(value: unknown): value is string {
  return isWorkshopRoomId(value) && value !== PRIMARY_WORKSHOP_ROOM_ID;
}

export function parseWorkshopBranchEdit(
  value: unknown, sessionId: string, workshop: WorkshopSessionStateV1
): WorkshopBranchEdit {
  if (!isRecord(value) || !uuid(value.editId) || !uuid(value.roomId) || value.sessionId !== sessionId) {
    throw new Error('Invalid Workshop branch edit identity.');
  }
  const { editId, roomId, kind } = value;
  const keys = ['editId', 'roomId', 'sessionId', 'kind'];
  const identity = { editId, roomId, sessionId };
  if (kind === 'consumed') {
    exactKeys(value, 'Workshop branch receipt', keys);
    return { ...identity, kind };
  }
  // A writer turn may consist solely of attachments. The ordinary exact-file byte limit also applies.
  if (kind === 'composer' && typeof value.text === 'string' && value.text.length <= 25 * 1024 * 1024) {
    exactKeys(value, 'Workshop branch composer', [...keys, 'text']);
    return { ...identity, kind, text: value.text };
  }
  if (kind === 'widget' && typeof value.widgetConfigId === 'string' &&
      workshop.widgetConfigs?.some(config => config.id === value.widgetConfigId &&
        workshopWidgetDescriptor(config.widgetId)?.rail === 'oneshot' && !config.directiveId && !config.artifactId && !config.committedTurnId)) {
    exactKeys(value, 'Workshop branch widget', [...keys, 'widgetConfigId']);
    return { ...identity, kind, widgetConfigId: value.widgetConfigId };
  }
  throw new Error('Invalid Workshop branch edit.');
}
