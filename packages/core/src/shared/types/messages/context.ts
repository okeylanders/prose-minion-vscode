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
  /** A sidebar handoff valid only in the window that supplied this excerpt. */
  readonly reportSourceRef?: string;
  /** The file picker read a whole saved file. Editing the excerpt invalidates that provenance. */
  readonly wholeFile?: true;
  readonly startLine?: number;
  readonly endLine?: number;
  /** False when the file range is known but excerpt offsets cannot identify sentence lines. */
  readonly lineLayoutVerified?: boolean;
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
