/**
 * The model gate for a send that carries images (ADR 2026-12-09 D9). Pure
 * but for the store read it is handed.
 *
 * - **Unknown means no.** A persona's model that the live catalog does not
 *   say sees images refuses the send: `false` as "can't see images", unknown
 *   as "the model list didn't load".
 * - **A message to an analysis tool is refused while it carries an image**
 *   (P12): tools read text only.
 * - **A staged image whose file no longer reads refuses its own send.**
 *
 * Nothing is sent, the pills are never consumed, and the draft comes back:
 * the room handler checks before the first await and again before dispatch.
 */

import type { WorkshopImageAttachmentMeta } from '@messages';
import type { WorkshopImageAssetRead } from '@/infrastructure/storage/WorkshopImageAssetStore';
import {
  workshopImageSendRefusalWords,
  type WorkshopImageSendRefusalCode
} from '@shared/constants/workshopImageWords';

export interface WorkshopImageSendRefusal {
  code: WorkshopImageSendRefusalCode;
  message: string;
}

export type WorkshopImageSendRecipient =
  | { kind: 'persona'; modelLabel: string; seesImages: boolean | undefined }
  | { kind: 'tool'; toolLabel: string; personaLabel: string };

/** Why a send carrying `images` may not go to `recipient`, or undefined when it may. */
export function workshopImageSendRefusal(
  images: readonly WorkshopImageAttachmentMeta[],
  recipient: WorkshopImageSendRecipient
): WorkshopImageSendRefusal | undefined {
  if (images.length === 0) {
    return undefined;
  }
  if (recipient.kind === 'tool') {
    return refusal('recipient-reads-text-only', { tool: recipient.toolLabel, persona: recipient.personaLabel });
  }
  if (recipient.seesImages === true) {
    return undefined;
  }
  return refusal(recipient.seesImages === false ? 'model-cannot-see-images' : 'model-images-unknown', { model: recipient.modelLabel });
}

/** The send's refusal when a staged image's file no longer reads, or undefined when every one does. */
export async function workshopStagedImagesRefusal(
  images: readonly WorkshopImageAttachmentMeta[],
  readImage: ((asset: string, format: WorkshopImageAttachmentMeta['format']) => Promise<WorkshopImageAssetRead>) | undefined
): Promise<WorkshopImageSendRefusal | undefined> {
  for (const image of images) {
    const read = readImage ? await readImage(image.asset, image.format) : undefined;
    if (!read?.ok) {
      return refusal('image-missing', {});
    }
  }
  return undefined;
}

function refusal(code: WorkshopImageSendRefusalCode, names: Parameters<typeof workshopImageSendRefusalWords>[1]): WorkshopImageSendRefusal {
  return { code, message: workshopImageSendRefusalWords(code, names) };
}
