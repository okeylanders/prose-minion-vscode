/**
 * An image above the composer (ADR 2026-12-09 D11; design C1–C5, C8, C9–C11,
 * C27, C28): its pill, the pill of one on its way in, and the line under the
 * pills that says why one was not attached or a send was not sent.
 *
 * The pill is a group named by what the host knows of the picture; its
 * thumbnail is the viewer's button (C2), the picture drawn only through
 * lane D's `HostSuppliedImage`. A thumbnail the host could not read draws
 * the missing tile.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { HostSuppliedImage } from '@components/shared/HostSuppliedImage';
import { writerImageSource } from '@components/shared/hostImageSource';
import { workshopImageFacts, workshopImageSaid, workshopImageTitle } from '@components/workshop/workshopAttachmentPills';
import { WORKSHOP_IMAGE_THUMBNAIL_MISSING, type WorkshopComposerImages } from '@hooks/domain/workshop/useWorkshopImages';
import { workshopImageHistoryNote, workshopImageModelBlindLine } from '@shared/constants/workshopImageWords';
import { workshopImageLineParts } from '@shared/constants/workshopImageWords';
import type { WorkshopImageAttachmentMeta } from '@messages';

interface WorkshopComposerImagePillProps {
  image: WorkshopImageAttachmentMeta;
  /** The thumbnail's `data:` URL, `missing`, or nothing yet. */
  thumbnail?: string;
  ridesId: string;
  ridesNote: string;
  onRemove: () => void;
  /** Opens the viewer at this image (C2); absent, the thumbnail is only a picture. */
  onView?: () => void;
}

export const WorkshopComposerImagePill: React.FC<WorkshopComposerImagePillProps> = ({ image, thumbnail, ridesId, ridesNote, onRemove, onView }) => {
  const missing = thumbnail === WORKSHOP_IMAGE_THUMBNAIL_MISSING;
  const source = thumbnail && !missing ? writerImageSource(thumbnail) : undefined;
  const label = missing ? 'Image missing' : 'Image';
  return (
    <span
      className={`pm-ws-comp-attachment pm-ws-comp-attachment-image${missing ? ' is-missing' : ''}`}
      role="group"
      aria-label={`Attachment: ${label}, ${workshopImageSaid(image)}`}
      title={`${workshopImageTitle(image)}\n${ridesNote}`}
    >
      {onView ? (
        <button type="button" className={`pm-ws-comp-attachment-thumb${source ? '' : ' pm-ws-comp-attachment-thumb-empty'}`}
          aria-label={`View the image: ${workshopImageSaid(image)}`} onClick={onView}>
          {source ? <HostSuppliedImage source={source} alt="" /> : <Icon name="image" size={16} />}
        </button>
      ) : (
        <span className={`pm-ws-comp-attachment-thumb${source ? '' : ' pm-ws-comp-attachment-thumb-empty'}`}>
          {source ? <HostSuppliedImage source={source} alt="" /> : <Icon name="image" size={16} />}
        </span>
      )}
      <span className="pm-ws-comp-attachment-facts">
        <span className="pm-ws-comp-attachment-label">{label}</span>
        <span className="pm-ws-comp-attachment-size">{workshopImageFacts(image)}{image.scaledFrom ? ' · scaled' : ''}</span>
      </span>
      <button
        type="button"
        className="pm-ws-comp-attachment-remove"
        title="Remove the image from this message"
        aria-label="Remove the image from this message"
        aria-describedby={ridesId}
        onClick={onRemove}
      >
        <Icon name="x" size={10} />
      </button>
    </span>
  );
};

/** One image being read, checked and stored (C8): Send waits for it. */
export const WorkshopComposerAddingImage: React.FC = () => (
  <span className="pm-ws-comp-attachment pm-ws-comp-attachment-image pm-ws-comp-attachment-pending" role="status">
    <span className="pm-ws-comp-attachment-thumb pm-ws-comp-attachment-thumb-empty"><Icon name="image" size={16} /></span>
    <span className="pm-ws-comp-attachment-label">Adding image…</span>
  </span>
);

interface WorkshopComposerAttachmentLineProps {
  text: string;
  id?: string;
  /** A note, not a refusal (C26): no box, muted, no ×. */
  quiet?: boolean;
  /** Said as a status, not an alert: a line the writer can act on before sending (C13). */
  status?: boolean;
  action?: { label: string; onClick: () => void };
  onDismiss?: () => void;
}

/** A line under the pills (C9–C11): its lead in bold, then why, then what to do. */
export const WorkshopComposerAttachmentLine: React.FC<WorkshopComposerAttachmentLineProps> = ({ text, id, quiet, status, action, onDismiss }) => {
  const { lead, rest } = workshopImageLineParts(text);
  return (
    <span
      className={`pm-ws-comp-attachment-line${quiet ? ' pm-ws-comp-attachment-line-quiet' : ''}`}
      role={quiet || status ? 'status' : 'alert'}
    >
      <Icon name={quiet ? 'info' : 'alert'} size={13} />
      <span id={id}>{lead && <b>{lead}</b>}{lead && rest ? ' ' : ''}{rest}</span>
      {action && (
        <button type="button" className="pm-ws-comp-attachment-line-action" onClick={action.onClick}>{action.label}</button>
      )}
      {onDismiss && (
        <button type="button" className="pm-ws-comp-attachment-line-dismiss" aria-label="Dismiss" title="Dismiss" onClick={onDismiss}>
          <Icon name="x" size={11} />
        </button>
      )}
    </span>
  );
};

/** What the composer is given for images: the hook's state and actions, and the room's model as the header names it. */
export interface WorkshopComposerImageControls extends WorkshopComposerImages {
  /** The room's model, and whether it sees images (absent: the catalog can't tell). */
  model?: { label: string; seesImages?: boolean };
  /** Opens the header's model browser (C14). */
  onChooseModel: () => void;
  /** Opens the viewer at a staged image (C2). */
  onView?: (attachmentId: string) => void;
}

/**
 * Where the webview knows the room's model can't see images (C13): the line
 * before a send, while images are staged. Unknown says nothing here; the
 * host's gate at the send refuses it in words.
 */
export function workshopComposerImagesBlind(images: WorkshopComposerImageControls | undefined, staged: number): string | undefined {
  return images?.model?.seesImages === false && staged > 0 ? workshopImageModelBlindLine(images.model.label, staged) : undefined;
}

/** The lines under the pills: the refusal (with its ×), the line before a send, then the quiet note (C9, C13, C26). */
export const WorkshopComposerImageLines: React.FC<{ images: WorkshopComposerImageControls; blind?: string; blindId: string }> = ({
  images, blind, blindId
}) => {
  const chooseModel = { label: 'Choose a model…', onClick: images.onChooseModel };
  const note = images.model?.seesImages === false && images.sentImages > 0
    ? workshopImageHistoryNote(images.model.label, images.sentImages)
    : undefined;
  return (
    <>
      {images.line && (
        <WorkshopComposerAttachmentLine
          text={images.line.text}
          action={images.line.chooseModel ? chooseModel : undefined}
          onDismiss={images.dismissLine}
        />
      )}
      {blind && !images.line && <WorkshopComposerAttachmentLine id={blindId} text={blind} status action={chooseModel} />}
      {/* One line shows at a time; Send still says why it won't send (PR #449 P3-6). */}
      {blind && images.line && <span id={blindId} hidden>{blind}</span>}
      {note && <WorkshopComposerAttachmentLine text={note} quiet />}
    </>
  );
};
