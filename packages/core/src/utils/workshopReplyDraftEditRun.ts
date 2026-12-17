/** Read one request. The host still has to authorize the file before offering a card. */
import { isContextPathGroup } from '@shared/types/context';
import type { WorkshopDraftEditRequest } from '@shared/types/messages/workshop/draftEditRun';
import type { WorkshopDraftEditRunTrailerDropReason } from '@shared/types/workshopTrailerOutcomes';
import { isCraftFlagCategory, type CraftFlagCategory } from '@/domain/models/CraftFlag';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import { workshopReplyTrailerStructureRejection, type WorkshopReplyTrailerFrame } from '@/utils/workshopReplyTrailerFrames';
import { decodeXmlCharacterReferences } from '@/utils/xmlCharacterReferences';

export const WORKSHOP_DRAFT_EDIT_RUN_TAG = 'prose-minion-draft-edit-run';
export const WORKSHOP_DRAFT_EDIT_RUN_ONLY_REPLY_LINE = 'Asked for a Draft Edit run.';
export const WORKSHOP_DRAFT_EDIT_RUN_REDACTION = '[Draft Edit request removed]';

export interface WorkshopReplyDraftEditRunControl {
  request?: WorkshopDraftEditRequest;
  rejections: WorkshopDraftEditRunTrailerDropReason[];
}

function decodeRequest(inner: string): WorkshopDraftEditRequest | 'malformed' | 'unknown-group' {
  const field = /\s*<(pass|group|path|category)>([^<>]*)<\/\1>\s*/y;
  const values = new Map<string, string>();
  const categories: CraftFlagCategory[] = [];
  while (field.lastIndex < inner.length) {
    const match = field.exec(inner);
    if (!match) {
      return 'malformed';
    }
    const [, name, raw] = match;
    const value = decodeXmlCharacterReferences(raw).trim();
    if (!value || /[<>\u0000-\u001f\u007f-\u009f]/u.test(value) || values.has(name)) {
      return 'malformed';
    }
    if (name === 'category') {
      if (!isCraftFlagCategory(value) || categories.includes(value)) {
        return 'malformed';
      }
      categories.push(value);
    } else {
      values.set(name, value);
    }
  }
  const group = values.get('group');
  const path = values.get('path');
  const pass = values.get('pass');
  if (!group || (pass !== 'proofread' && pass !== 'craft-flags') || (pass === 'proofread' && categories.length)) {
    return 'malformed';
  }
  let file: WorkshopDraftEditRequest['file'];
  if (group === 'excerpt') {
    if (path) {
      return 'malformed';
    }
    file = { kind: 'excerpt' };
  } else {
    if (!isContextPathGroup(group)) {
      return 'unknown-group';
    }
    if (!path || !isSafeConfiguredResourcePath(path)) {
      return 'malformed';
    }
    file = { kind: 'configured', group, path };
  }
  return pass === 'proofread' ? { pass, file } : { pass, file, ...(categories.length ? { categories } : {}) };
}

export function judgeWorkshopReplyDraftEditRun(
  frames: readonly { frame: WorkshopReplyTrailerFrame; atTail: boolean }[]
): WorkshopReplyDraftEditRunControl {
  const result: WorkshopReplyDraftEditRunControl = { rejections: [] };
  for (const { frame, atTail } of frames) {
    const fault = workshopReplyTrailerStructureRejection(frame, atTail);
    if (fault) {
      result.rejections.push(fault === 'misplaced' || fault === 'cut-off' ? fault : 'malformed');
      continue;
    }
    const decoded = decodeRequest(frame.inner ?? '');
    if (typeof decoded === 'string') {
      result.rejections.push(decoded);
    } else if (result.request) {
      result.rejections.push('extra-run');
    } else {
      result.request = decoded;
    }
  }
  return result;
}
