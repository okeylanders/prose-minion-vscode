/**
 * What an image stage's message is read as on the host (ADR 2026-12-09 D3):
 * the webview's own refusal counts, each prepared image's shape, and the
 * tally the one `WORKSHOP_IMAGE_RESULT` answers with. Shape only: the bytes
 * are proved by `checkWorkshopStoredImage` and the thumbnail check after.
 */

import { isWorkshopImageFormat } from '@shared/constants/workshopImages';
import { isWorkshopImageIntakeRefusal, type WorkshopImageIntakeRefusal } from '@shared/constants/workshopImageWords';
import type { WorkshopStageImageItem } from '@messages';

const REQUEST_ID_CHARACTERS = 128;
/** No gesture holds more images than this: a count past it is not the webview's. */
const REFUSALS_PER_REASON = 1_000;

/** Refusals by reason, as the result counts them. */
export type WorkshopImageRefusalTally = Partial<Record<WorkshopImageIntakeRefusal, number>>;

export function addWorkshopImageRefusal(tally: WorkshopImageRefusalTally, reason: WorkshopImageIntakeRefusal, count = 1): void {
  if (count > 0) {
    tally[reason] = (tally[reason] ?? 0) + count;
  }
}

export function workshopImageRefusalTotal(tally: WorkshopImageRefusalTally): number {
  return Object.values(tally).reduce((sum, count) => sum + (count ?? 0), 0);
}

export const isWorkshopImageRequestId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= REQUEST_ID_CHARACTERS;

const isDimension = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

/** The webview's own refusals, as sent: known reasons and whole counts, never more than a gesture's images could be. */
export function readWorkshopImageWebviewRefusals(value: unknown): WorkshopImageRefusalTally {
  const tally: WorkshopImageRefusalTally = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return tally;
  }
  for (const [reason, count] of Object.entries(value as Record<string, unknown>)) {
    if (isWorkshopImageIntakeRefusal(reason) && Number.isSafeInteger(count) && (count as number) > 0
      && (count as number) <= REFUSALS_PER_REASON) {
      addWorkshopImageRefusal(tally, reason, count as number);
    }
  }
  return tally;
}

/** One prepared image's shape: a known format, typed bytes, whole sizes, the original no smaller than the image. */
export function readWorkshopImageStageItem(value: unknown): WorkshopStageImageItem | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const item = value as Partial<WorkshopStageImageItem>;
  const original = item.original;
  if (!isWorkshopImageFormat(item.format) || !(item.bytes instanceof Uint8Array) || !(item.thumbnail instanceof Uint8Array)
    || !isDimension(item.width) || !isDimension(item.height) || typeof original !== 'object' || original === null
    || !isDimension(original.width) || !isDimension(original.height)
    || original.width < item.width || original.height < item.height) {
    return undefined;
  }
  return item as WorkshopStageImageItem;
}
