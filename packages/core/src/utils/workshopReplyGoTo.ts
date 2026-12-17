import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import { parseWorkshopSavedTurnRef } from '@shared/utils/workshopSavedTurnRef';
import { workshopReplyTrailerStructureRejection, type WorkshopReplyTrailerFrame } from './workshopReplyTrailerFrames';

export const WORKSHOP_GO_TO_TAG = 'prose-minion-go-to-turn';
export interface WorkshopReplyGoToControl {
  ref?: string;
  rejections: ('malformed' | 'cut-off' | 'misplaced' | 'duplicate')[];
}

/**
 * One well-formed ref per reply: a message in this conversation
 * (`current@…`) or a saved session's (ADR 2026-12-04 D12). Every dropped
 * frame contributes exactly one reason.
 */
export function judgeWorkshopReplyGoTo(frames: readonly {frame: WorkshopReplyTrailerFrame; atTail: boolean}[]): WorkshopReplyGoToControl {
  const control: WorkshopReplyGoToControl = { rejections: [] };
  for (const { frame, atTail } of frames) {
    const structural = workshopReplyTrailerStructureRejection(frame, atTail);
    const ref = frame.inner?.trim() ?? '';
    if (structural || !(parseWorkshopCurrentTurnRef(ref) ?? parseWorkshopSavedTurnRef(ref))) {
      control.rejections.push(structural === 'misplaced' || structural === 'cut-off' ? structural : 'malformed');
    } else if (control.ref) {
      control.rejections.push('duplicate');
    } else {
      control.ref = ref;
    }
  }
  return control;
}
