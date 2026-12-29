/**
 * Everything the writer was shown when they pressed, in one object (ADR
 * 2026-12-29 D5). A reading, a sample, the word picking and the voice call
 * after it are each sent from it, and compared with it last thing before
 * they go. A new input to what is sent or paid is a new field here.
 */
import { createHash } from 'node:crypto';
import type { SpeechAudioFormat } from '@/infrastructure/api/speech/speechAudio';
import type { SpeechRoute } from '@/infrastructure/api/speech/SpeechCatalog';
import type { ReadAloudKeeps } from '@shared/constants/readAloud';
import type { HelperApproval } from '@services/helper/HelperAgentService';

export interface ReadAloudApproval {
  /** Who pays, by the key's fingerprint. */
  readonly account: string;
  readonly model: string;
  readonly voice: string;
  readonly format: SpeechAudioFormat;
  /** Where the text may go, at what rates, and whether it's kept there. */
  readonly route: SpeechRoute;
  /** Whether the provider may keep the text, or only what its safety checks flag. */
  readonly keeps?: ReadAloudKeeps;
  /** What is said, and what is sent before any words are weighted. */
  readonly text: string;
  readonly sent: { readonly text: string; readonly instructions?: string };
  /** The passage's rhythm and report, by fingerprint, and the words weighted when they're already known. */
  readonly rhythm?: { readonly key: string; readonly picks?: readonly number[] };
  /** The word-picking call, whole. */
  readonly pick?: HelperApproval;
  /** Absent when no price could be worked out. */
  readonly usd?: number;
}

/** Fields in one order, whatever order they were given in. An absent field is not the same as an empty one. */
function ordered(value: unknown): unknown {
  if (Array.isArray(value)) { return value.map(ordered); }
  if (value === null || typeof value !== 'object') { return value; }
  return Object.entries(value).filter(([, held]) => held !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([name, held]) => [name, ordered(held)]);
}

/** One name for one approval. The view hands it back with a press. */
export const approvalKey = (approval: ReadAloudApproval): string => createHash('sha256').update(JSON.stringify(ordered(approval))).digest('hex');

export const sameApproval = (a: ReadAloudApproval, b: ReadAloudApproval): boolean => approvalKey(a) === approvalKey(b);

/** A sample's price is shown for the whole list, so only the voice may differ. */
export const sameForAnyVoice = (a: ReadAloudApproval, b: ReadAloudApproval): boolean => sameApproval(a, { ...b, voice: a.voice });
