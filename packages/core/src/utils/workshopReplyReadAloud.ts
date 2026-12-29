/**
 * A reply's request to hear a passage (ADR 2026-12-29 D9). It names a place
 * and nothing else: a voice, a model or a price is an unknown element, and
 * drops the frame. Whether the place exists is the host's to settle.
 */
import type { WorkshopReadAloudTrailerDropReason as Drop } from '@shared/types/workshopTrailerOutcomes';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { decodeXmlCharacterReferences } from './xmlCharacterReferences';
import { decodeWorkshopSearchFields } from './workshopReplyPassageSearch';
import { workshopReplyTrailerStructureRejection, type WorkshopReplyTrailerFrame } from './workshopReplyTrailerFrames';

export const WORKSHOP_READ_ALOUD_TAG = 'prose-minion-read-aloud';
export const WORKSHOP_READ_ALOUD_ONLY_REPLY_LINE = 'Asked to have a passage read aloud.';
export const WORKSHOP_READ_ALOUD_REDACTION = '[Read aloud request removed]';

export type WorkshopReadAloudDraft =
  | { readonly kind: 'excerpt'; readonly quote?: string }
  | { readonly kind: 'file'; readonly group: string; readonly path: string; readonly startLine?: number; readonly endLine?: number };

export interface WorkshopReplyReadAloudControl {
  request?: WorkshopReadAloudDraft;
  rejections: Drop[];
}

function decode(inner: string): WorkshopReadAloudDraft | undefined {
  const written = new Map<string, string>();
  const fields = decodeWorkshopSearchFields(inner, ['quote', 'startline', 'endline'], (name, text) => {
    if (written.has(name)) { return 'repeated' as const; }
    written.set(name, decodeXmlCharacterReferences(text).trim());
  });
  if (fields.kind === 'rejected' || fields.scopes.length !== 1) { return undefined; }
  const [place] = fields.scopes;
  const quote = written.get('quote');
  const lines = ['startline', 'endline'].map(name => written.get(name));
  if (place.kind === 'excerpt') {
    if (lines.some(line => line !== undefined) || quote === '' || (quote?.length ?? 0) > PROMPT_BUDGETS.readAloud.quoteCharacters) { return undefined; }
    return { kind: 'excerpt', ...(quote !== undefined && { quote }) };
  }
  if (place.kind !== 'file' || quote !== undefined) { return undefined; }
  const { group, path } = place;
  if (lines.every(line => line === undefined)) { return { kind: 'file', group, path }; }
  if (!lines.every(line => line !== undefined && /^[1-9]\d{0,6}$/.test(line))) { return undefined; }
  const [startLine, endLine] = lines.map(Number);
  return startLine <= endLine ? { kind: 'file', group, path, startLine, endLine } : undefined;
}

export function judgeWorkshopReplyReadAloud(
  frames: readonly { frame: WorkshopReplyTrailerFrame; atTail: boolean }[]
): WorkshopReplyReadAloudControl {
  const result: WorkshopReplyReadAloudControl = { rejections: [] };
  for (const { frame, atTail } of frames) {
    const fault = workshopReplyTrailerStructureRejection(frame, atTail);
    if (fault) {
      result.rejections.push(fault === 'misplaced' || fault === 'cut-off' ? fault : 'malformed');
      continue;
    }
    const request = decode(frame.inner ?? '');
    if (!request) { result.rejections.push('malformed'); }
    else if (result.request) { result.rejections.push('extra-reading'); }
    else { result.request = request; }
  }
  return result;
}
