/**
 * Every word about an image on a Workshop message, in one table (ADR
 * 2026-12-09 D8, D9). A model is named by its label; no one is named by
 * pronoun. The numbers come from `PROMPT_BUDGETS`, never from a string.
 */

import type { WorkshopImageFormat } from '@shared/constants/workshopImages';
import { workshopImageFormatAndSize } from '@shared/constants/workshopThreadArtifactKinds';

/** Why a model is sent a line in an image's place (D8): decided per request, never kept. */
export type WorkshopImageModelLineReason = 'model-cannot-see' | 'missing' | 'request-full' | 'unknown-ref';

type ImageFacts = { format: WorkshopImageFormat; width: number; height: number };

/** The one line a model is sent where an image would go (D8). */
export function workshopImageModelLine(reason: WorkshopImageModelLineReason, image?: ImageFacts): string {
  if (reason === 'unknown-ref' || !image) {
    return 'An image the writer attached; it can\'t be shown.';
  }
  const facts = workshopImageFormatAndSize(image);
  switch (reason) {
    case 'model-cannot-see':
      return `An image the writer attached (${facts}); this model can't see images.`;
    case 'missing':
      return `An image the writer attached (${facts}); its file is missing, so it can't be shown.`;
    case 'request-full':
      return `An image the writer attached earlier (${facts}); it was left out so this request stays within size, so it can't be shown.`;
  }
}

/** Why a send that carries an image is refused before dispatch (D9): a closed code the composer can read. */
export const WORKSHOP_IMAGE_SEND_REFUSAL_CODES = [
  'model-cannot-see-images',
  'model-images-unknown',
  'image-missing',
  'recipient-reads-text-only'
] as const;

export type WorkshopImageSendRefusalCode = (typeof WORKSHOP_IMAGE_SEND_REFUSAL_CODES)[number];

export interface WorkshopImageSendRefusalNames {
  /** The model's label, as the model browser shows it. */
  model?: string;
  /** The analysis tool the message was addressed to. */
  tool?: string;
  /** The room's host persona, who can see the message instead. */
  persona?: string;
}

/** The host's words for a refused send (D9). Each starts with what happened, then why, then what to do. */
export function workshopImageSendRefusalWords(code: WorkshopImageSendRefusalCode, names: WorkshopImageSendRefusalNames): string {
  const model = names.model ?? 'This model';
  switch (code) {
    case 'model-cannot-see-images':
      return `Not sent. ${model} can't see images. Choose a model that can, or remove the image, and send again.`;
    case 'model-images-unknown':
      return `Not sent. Prose Minion couldn't check whether ${model} can see images: the model list didn't load. `
        + 'Try again in a moment, or remove the image.';
    case 'image-missing':
      return 'Not sent. An image\'s file is no longer on this machine. Remove it to send.';
    case 'recipient-reads-text-only':
      return `Not sent. ${names.tool ?? 'That tool'} reads text only. Remove the image, or message ${names.persona ?? 'the host'} instead.`;
  }
}
