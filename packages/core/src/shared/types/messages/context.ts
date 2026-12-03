/**
 * Context domain messages
 * Context generation and project awareness
 */

import { MessageEnvelope, MessageType } from './base';
import { ContextPathGroup } from '../context';

/** The editor or host-resolved file behind an Assistant excerpt. Lines are 1-based and inclusive. */
export interface AssistantExcerptSource {
  readonly uri: string;
  readonly displayPath: string;
  readonly startLine?: number;
  readonly endLine?: number;
}

export interface GenerateContextPayload {
  excerpt: string;
  existingContext?: string;
  excerptSource?: AssistantExcerptSource;
  requestedGroups?: ContextPathGroup[];
}

export interface GenerateContextMessage extends MessageEnvelope<GenerateContextPayload> {
  type: MessageType.GENERATE_CONTEXT;
}

export interface ContextResultPayload {
  result: string;
  toolName: string;
  requestedResources?: string[];
}

export interface ContextResultMessage extends MessageEnvelope<ContextResultPayload> {
  type: MessageType.CONTEXT_RESULT;
}
