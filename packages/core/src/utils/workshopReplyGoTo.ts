import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import { workshopReplyTrailerStructureRejection, type WorkshopReplyTrailerFrame } from './workshopReplyTrailerFrames';

export const WORKSHOP_GO_TO_TAG = 'prose-minion-go-to-turn';
export interface WorkshopReplyGoToControl {
  ref?: string;
  rejections: ('malformed' | 'misplaced' | 'duplicate')[];
}

/** One well-formed search ref per reply. Every dropped frame contributes exactly one reason. */
export function judgeWorkshopReplyGoTo(frames: readonly {frame: WorkshopReplyTrailerFrame; atTail: boolean}[]): WorkshopReplyGoToControl {
  const control: WorkshopReplyGoToControl = { rejections: [] };
  for (const { frame, atTail } of frames) {
    const structural = workshopReplyTrailerStructureRejection(frame, atTail);
    const ref = frame.inner?.trim() ?? '';
    if (structural || !parseWorkshopCurrentTurnRef(ref)) {
      control.rejections.push(structural === 'misplaced' ? 'misplaced' : 'malformed');
    } else if (control.ref) {
      control.rejections.push('duplicate');
    } else {
      control.ref = ref;
    }
  }
  return control;
}
