/**
 * What a message attachment's pill says, above the composer and on its sent
 * turn. A file says its path and size; a Lightbox tile (Lightbox Slice 4)
 * says it came from the Lightbox, which chapter, and how many quotes it
 * carries. Selected Text (ADR 2026-11-14 D9) says its file, lines and words,
 * and how much was kept when it was cut. Pure: display-safe snapshot fields
 * only.
 */

import type { WorkshopImageAttachmentMeta, WorkshopMessageAttachmentSnapshot } from '@messages';
import { WORKSHOP_IMAGE_FORMAT_TABLE, workshopImageByteWords } from '@shared/constants/workshopImages';

/** An image's facts as the pill shows them (design C3): "PNG · 1200×800". Never a file name. */
export function workshopImageFacts(image: Pick<WorkshopImageAttachmentMeta, 'format' | 'width' | 'height'>): string {
  return `${WORKSHOP_IMAGE_FORMAT_TABLE[image.format].label} · ${image.width}×${image.height}`;
}

/** The same, as a screen reader hears it (C27): "PNG, 1200 by 800". */
export function workshopImageSaid(image: Pick<WorkshopImageAttachmentMeta, 'format' | 'width' | 'height'>): string {
  return `${WORKSHOP_IMAGE_FORMAT_TABLE[image.format].label}, ${image.width} by ${image.height}`;
}

/** The pill's tooltip (C4): facts and bytes, and the size it was scaled from. */
export function workshopImageTitle(image: WorkshopImageAttachmentMeta): string {
  const scaled = image.scaledFrom ? `\nScaled for sending, from ${image.scaledFrom.width}×${image.scaledFrom.height}.` : '';
  return `Image · ${workshopImageFacts(image)} · ${workshopImageByteWords(image.bytes)}${scaled}`;
}

/** What a Selected Text pill says of its selection, staged, sent or live. */
export interface WorkshopSelectedTextPillFacts {
  /** Display path; the pill shows its file name. */
  path?: string;
  startLine: number;
  endLine: number;
  words: number;
  truncation?: { keptWords: number; totalWords: number };
}

/** "alice-ch3.md · lines 40–44 · 62 words", or "… · first 5,000 of 8,120 words" when it was cut. */
export function workshopSelectedTextDetail(facts: WorkshopSelectedTextPillFacts): string {
  const file = facts.path?.split(/[\\/]/).filter((part) => part.length > 0).pop();
  const lines = facts.startLine === facts.endLine ? `line ${facts.startLine}` : `lines ${facts.startLine}–${facts.endLine}`;
  const words = facts.truncation
    ? `first ${facts.truncation.keptWords.toLocaleString('en-US')} of ${facts.truncation.totalWords.toLocaleString('en-US')} words`
    : `${facts.words.toLocaleString('en-US')} ${facts.words === 1 ? 'word' : 'words'}`;
  return [file, lines, words].filter((part): part is string => !!part).join(' · ');
}

const selectedTextFacts = (attachment: WorkshopMessageAttachmentSnapshot): WorkshopSelectedTextPillFacts | undefined =>
  attachment.selectedText && {
    path: attachment.relativePath,
    startLine: attachment.selectedText.startLine,
    endLine: attachment.selectedText.endLine,
    words: attachment.words,
    truncation: attachment.truncation
  };

/** The pill's tooltip. */
export function workshopAttachmentTitle(attachment: WorkshopMessageAttachmentSnapshot): string {
  if (attachment.image) {
    return workshopImageTitle(attachment.image);
  }
  const selection = selectedTextFacts(attachment);
  if (selection) {
    const where = attachment.relativePath ? `${attachment.relativePath} · ` : '';
    return `${where}${workshopSelectedTextDetail({ ...selection, path: undefined })}`;
  }
  const tile = attachment.lightboxTile;
  if (tile) {
    const from = tile.sourceLabel ? ` of ${tile.sourceLabel}` : '';
    return `${tile.kindLabel} from the Lightbox's reading${from}: the claim and the quotes found in the chapter`;
  }
  return attachment.relativePath ?? attachment.label;
}

/** The pill's size note, as the composer or a sent turn writes a file's head-slice mark. */
export function workshopAttachmentSize(
  attachment: WorkshopMessageAttachmentSnapshot,
  surface: 'composer' | 'turn'
): string {
  if (attachment.image) {
    return `${workshopImageFacts(attachment.image)}${attachment.image.scaledFrom ? ' · scaled' : ''}`;
  }
  const selection = selectedTextFacts(attachment);
  if (selection) {
    return workshopSelectedTextDetail(selection);
  }
  const tile = attachment.lightboxTile;
  if (tile) {
    return `from the Lightbox · ${tile.quotes} ${tile.quotes === 1 ? 'quote' : 'quotes'}`;
  }
  if (attachment.pastedText) {
    const size = `${attachment.words.toLocaleString()} ${attachment.words === 1 ? 'word' : 'words'}`;
    const cut = attachment.pastedText.truncation;
    if (cut) {
      if (cut.keptWords < cut.totalWords) {
        return `first ${cut.keptWords.toLocaleString()} of ${cut.totalWords.toLocaleString()} words`;
      }
      return `${size} · first ${cut.keptCharacters.toLocaleString()} of ${cut.totalCharacters.toLocaleString()} characters`;
    }
    return attachment.pastedText.truncated ? `${size} · shortened` : size;
  }
  const words = `${attachment.words.toLocaleString()} words`;
  if (!attachment.truncation) {
    return words;
  }
  return surface === 'composer' ? `${words} · head slice` : `${words} (head slice)`;
}
