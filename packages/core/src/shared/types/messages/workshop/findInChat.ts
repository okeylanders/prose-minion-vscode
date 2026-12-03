import { MessageEnvelope, MessageType } from '../base';

export interface WorkshopFindInChatMessage extends MessageEnvelope<{
  requestId: string;
  roomRevision: number;
  query: string;
}> {
  type: MessageType.WORKSHOP_FIND_IN_CHAT;
}

export interface WorkshopFindInChatHit {
  turnId: string;
  matchCount: number;
}

export type WorkshopFindInChatResultPayload = {
  requestId: string;
  roomRevision: number;
} & (
  | { outcome: 'found'; hits: WorkshopFindInChatHit[]; truncated: boolean }
  | { outcome: 'refused'; reason: 'malformed' | 'room-changed' | 'unavailable' }
);

export interface WorkshopFindInChatResultMessage extends MessageEnvelope<WorkshopFindInChatResultPayload> {
  type: MessageType.WORKSHOP_FIND_IN_CHAT_RESULT;
}
