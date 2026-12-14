/**
 * Every word about an image on a Workshop message, in one table (ADR
 * 2026-12-09 D8, D9). A model is named by its label; no one is named by
 * pronoun. The numbers come from `PROMPT_BUDGETS`, never from a string.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  WORKSHOP_IMAGE_FORMATS, WORKSHOP_IMAGE_FORMAT_TABLE, workshopImageByteWords, type WorkshopImageFormat
} from '@shared/constants/workshopImages';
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

/**
 * Why an image was not staged (D3, D5, D2). Some are found in the webview
 * before anything is posted (`format`, `unreadable`, `too-large`, and the
 * two pixel bounds), the rest on the host; one answer counts both. The order
 * is the order a line names them in.
 */
export const WORKSHOP_IMAGE_INTAKE_REFUSALS = [
  'format',
  'unreadable',
  'too-large',
  'too-many-pixels',
  'gif-too-many-pixels',
  'failed',
  'per-message',
  'slots',
  'per-room',
  'no-workspace',
  'multi-root',
  'room-busy',
  'room-changed'
] as const;

export type WorkshopImageIntakeRefusal = (typeof WORKSHOP_IMAGE_INTAKE_REFUSALS)[number];

export function isWorkshopImageIntakeRefusal(value: unknown): value is WorkshopImageIntakeRefusal {
  return typeof value === 'string' && (WORKSHOP_IMAGE_INTAKE_REFUSALS as readonly string[]).includes(value);
}

interface WorkshopImageIntakeBounds {
  intakeBytes: number;
  perMessage: number;
  perRoom: number;
  attachmentsPerMessage: number;
  decodePixels: number;
  gifPixels: number;
}

const INTAKE_BOUNDS: WorkshopImageIntakeBounds = {
  intakeBytes: PROMPT_BUDGETS.workshopImages.intakeBytes,
  perMessage: PROMPT_BUDGETS.workshopImages.perMessage,
  perRoom: PROMPT_BUDGETS.workshopImages.perRoom,
  attachmentsPerMessage: PROMPT_BUDGETS.workshopThreadArtifacts.itemsPerMessage,
  decodePixels: PROMPT_BUDGETS.workshopImages.decodePixels,
  gifPixels: PROMPT_BUDGETS.workshopImages.gifPixels
};

/** "50 megapixels", "2.5 megapixels": a pixel bound in the writer's words. */
export function workshopImagePixelWords(pixels: number): string {
  const megapixels = Math.round(pixels / 100_000) / 10;
  return `${Number.isInteger(megapixels) ? megapixels.toFixed(0) : megapixels.toFixed(1)} megapixels`;
}

/** "PNG, JPEG, WebP or GIF", from the format table. */
const FORMAT_NAMES = (() => {
  const labels = WORKSHOP_IMAGE_FORMATS.map((format) => WORKSHOP_IMAGE_FORMAT_TABLE[format].label);
  return `${labels.slice(0, -1).join(', ')} or ${labels[labels.length - 1]}`;
})();

/** One image refused (C10): what happened, why, then what to do when there is something to do. */
export function workshopImageIntakeRefusalWords(
  reason: WorkshopImageIntakeRefusal,
  facts: { bytes?: number } = {},
  bounds: WorkshopImageIntakeBounds = INTAKE_BOUNDS
): string {
  const most = workshopImageByteWords(bounds.intakeBytes);
  switch (reason) {
    case 'format':
      return `Not attached. That file isn't a ${FORMAT_NAMES} image.`;
    case 'unreadable':
      return 'Not attached. That image couldn\'t be read. It may be damaged, or not the kind of file its name says.';
    case 'too-large':
      return facts.bytes !== undefined && facts.bytes > bounds.intakeBytes
        ? `Not attached. That image is ${workshopImageByteWords(facts.bytes)}, and an image can be at most ${most}.`
        : `Not attached. That image is over ${most}, the most an image can be.`;
    case 'too-many-pixels':
      return `Not attached. That image is over ${workshopImagePixelWords(bounds.decodePixels)}, the most an image can be.`;
    case 'gif-too-many-pixels':
      return `Not attached. A GIF is sent as it is, and that one is over ${workshopImagePixelWords(bounds.gifPixels)}, the most a GIF can be.`;
    case 'failed':
      return 'Not attached. The image couldn\'t be saved in the project\'s folder. Try again.';
    case 'per-message':
      return `Not attached. A message can carry ${bounds.perMessage} images. Remove one to attach another.`;
    case 'slots':
      return `Not attached. A message can carry ${bounds.attachmentsPerMessage} attachments. Remove one to attach another.`;
    case 'per-room':
      return `Not attached. This conversation already holds ${bounds.perRoom} images, the most it can.`;
    case 'no-workspace':
      return 'Not attached. Images are kept in the project\'s folder, and this window has none open.';
    case 'multi-root':
      return 'Not attached. Images are kept in the project\'s folder, and this window has several open.';
    case 'room-busy':
      return 'Not attached. Wait for the reply to finish, then attach the image again.';
    case 'room-changed':
      return 'Not attached. The room changed while the image was being added.';
  }
}

/** One reason's clause in a line about several images: a count where it says how many, a bound where that is the reason. */
function intakeClause(reason: WorkshopImageIntakeRefusal, count: number, bounds: WorkshopImageIntakeBounds): string {
  const one = count === 1;
  switch (reason) {
    case 'format':
      return one ? `1 wasn't a ${FORMAT_NAMES} image` : `${count} weren't ${FORMAT_NAMES} images`;
    case 'unreadable':
      return `${count} couldn't be read`;
    case 'too-large':
      return `${count} ${one ? 'was' : 'were'} over ${workshopImageByteWords(bounds.intakeBytes)}`;
    case 'too-many-pixels':
      return `${count} ${one ? 'was' : 'were'} over ${workshopImagePixelWords(bounds.decodePixels)}`;
    case 'gif-too-many-pixels':
      return `${count} ${one ? 'GIF was' : 'GIFs were'} over ${workshopImagePixelWords(bounds.gifPixels)}`;
    case 'failed':
      return `${count} couldn't be saved`;
    case 'per-message':
      return `a message can carry ${bounds.perMessage}`;
    case 'slots':
      return `a message can carry ${bounds.attachmentsPerMessage} attachments`;
    case 'per-room':
      return `this conversation can hold ${bounds.perRoom}`;
    case 'no-workspace':
      return 'this window has no project folder open';
    case 'multi-root':
      return 'this window has several project folders open';
    case 'room-busy':
      return 'a reply was running';
    case 'room-changed':
      return 'the room changed meanwhile';
  }
}

/** "a", "a, and b", "a, b, and c". */
function joinClauses(clauses: readonly string[]): string {
  return clauses.length === 1 ? clauses[0] : `${clauses.slice(0, -1).join(', ')}, and ${clauses[clauses.length - 1]}`;
}

/**
 * What one paste, drop or pick came to, as one line (C12), or nothing when
 * every image was staged. One image: its refusal's words. Several: counts
 * first, then each reason.
 */
export function workshopImageIntakeWords(
  total: number,
  refused: Partial<Record<WorkshopImageIntakeRefusal, number>>,
  facts: { bytes?: number } = {},
  bounds: WorkshopImageIntakeBounds = INTAKE_BOUNDS
): string | undefined {
  const reasons = WORKSHOP_IMAGE_INTAKE_REFUSALS.filter((reason) => (refused[reason] ?? 0) > 0);
  const count = reasons.reduce((sum, reason) => sum + (refused[reason] ?? 0), 0);
  if (count === 0) {
    return undefined;
  }
  if (total <= 1 && count === 1) {
    return workshopImageIntakeRefusalWords(reasons[0], facts, bounds);
  }
  const of = Math.max(total, count);
  return `${count} of ${of} images weren't attached: ${joinClauses(reasons.map((reason) => intakeClause(reason, refused[reason] ?? 0, bounds)))}.`;
}

/**
 * Said under the pills before a send, where the webview knows the room's
 * model can't see images (C13). Send is off while it shows; the host's
 * refusal at the send is the authority either way.
 */
export function workshopImageModelBlindLine(model: string, images: number): string {
  return `${model} can't see images. Choose a model that can, or remove the ${images === 1 ? 'image' : 'images'}, to send.`;
}

/**
 * The quiet note above the composer when the conversation holds images its
 * model can't see (C26, I4). Nothing is refused: the model is told what was
 * attached.
 */
export function workshopImageHistoryNote(model: string, images: number): string {
  const which = images === 1 ? 'the image' : `the ${images} images`;
  return `${model} can't see ${which} in this conversation. It's told what was attached.`;
}

/**
 * A line's lead, drawn bold (C10): "Not sent.", "Not attached.", "2 of 5
 * images weren't attached:", or "{Model} can't see images.". A line with no
 * known lead is all `rest`.
 */
export function workshopImageLineParts(text: string): { lead: string; rest: string } {
  const lead = /^(?:Not sent\.|Not attached\.|\d+ of \d+ images weren't attached:|.+? can't see images\.)(?= |$)/.exec(text)?.[0];
  return lead ? { lead, rest: text.slice(lead.length).trimStart() } : { lead: '', rest: text };
}

/** Where a writer finds the image files, as the viewer names the folder (C24). */
export const WORKSHOP_IMAGE_FOLDER_WORDS = 'prose-minion/sessions/assets/';

/**
 * The viewer of an image whose file isn't here (C24): what the session
 * still knows, where the file would be, and what happens meanwhile. A sent
 * image is told to the model as attached; a staged one refuses its send.
 */
/** Open in editor tab did not open the file (D11): the image itself is still here (PR #449 P3-6). */
export const WORKSHOP_IMAGE_OPEN_FAILED_WORDS = 'The image couldn\u2019t be opened in an editor tab. Try again.';

export function workshopImageMissingWords(image: ImageFacts, staged: boolean): string {
  const facts = workshopImageFormatAndSize(image).replace(', ', ' image, ');
  const where = `Images are kept beside the sessions, in ${WORKSHOP_IMAGE_FOLDER_WORDS}.`;
  return staged
    ? `This message carries a ${facts}, but its file isn't here. ${where} Remove the image to send.`
    : `The session remembers a ${facts}, but its file isn't here. ${where} If this session came from another machine, `
      + 'bring that folder along too. Until then the image isn\'t sent with later messages, and the model is told an image was attached here.';
}
