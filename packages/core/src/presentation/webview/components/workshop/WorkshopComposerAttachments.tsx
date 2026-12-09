/**
 * The pills above the Workshop composer: what rides the next message. Staged
 * attachments (host truth) each with a remove button, then the live Selected
 * Text pill when the toggle is on (ADR 2026-11-14 D14).
 *
 * Every staged pill draws alike: icon, label, muted size, then its controls.
 * A Pasted text pill's label opens its sheet, and an icon button moves its
 * text into the draft (ADR 2026-11-27). That a staged attachment rides the
 * next message only is each pill's tooltip and its control's description.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { workshopAttachmentSize, workshopAttachmentTitle } from '@components/workshop/workshopAttachmentPills';
import {
  WorkshopLiveSelectedTextPill,
  type WorkshopComposerSelectedText
} from '@components/workshop/WorkshopSelectedTextControls';
import type { WorkshopComposerPastedText } from '@hooks/domain/workshop/useWorkshopPastedText';
import { WorkshopComposerAddingImage, WorkshopComposerImagePill } from '@components/workshop/WorkshopComposerImages';
import type { WorkshopMessageAttachmentSnapshot } from '@messages';

interface WorkshopComposerAttachmentsProps {
  /** Staged one-shot attachments for the next message (host truth). */
  attachments: readonly WorkshopMessageAttachmentSnapshot[];
  livePill: WorkshopComposerSelectedText['livePill'];
  onRemove: (id: string) => void;
  pastedText?: WorkshopComposerPastedText;
  locked?: boolean;
  onInsert?: (id: string) => void;
  focusDraft?: () => void;
  /** Images (ADR 2026-12-09): each staged image's thumbnail by attachment id, and how many are on their way in. */
  imageThumbnails?: Readonly<Record<string, string>>;
  addingImages?: number;
  /** Opens the viewer at a staged image (ADR 2026-12-09 D11). */
  onViewImage?: (id: string) => void;
  /** Lines under the pills: a refusal, or a note about the model (design C9, C13, C26). */
  lines?: React.ReactNode;
}

const INSERT_INTO_MESSAGE = 'Insert into message';
/** A staged attachment is one-shot: said in each pill's tooltip and description, never as a loose line. */
const RIDES_NEXT_MESSAGE = 'Rides the next message only.';
const RIDES_ID = 'workshop-attachments-ride';

export const WorkshopComposerAttachments: React.FC<WorkshopComposerAttachmentsProps> = ({
  attachments,
  livePill,
  onRemove, pastedText, locked, onInsert, focusDraft, imageThumbnails, addingImages = 0, onViewImage, lines
}) => {
  if (attachments.length === 0 && !livePill && !pastedText?.pendingStages.length && !pastedText?.error && addingImages === 0 && !lines) {
    return null;
  }
  return (
    <div className="pm-ws-comp-attachments" aria-label="Attachments for this message">
      {attachments.map((attachment, index) => {
        if (attachment.image) {
          return (
            <WorkshopComposerImagePill
              key={attachment.id}
              image={attachment.image}
              thumbnail={imageThumbnails?.[attachment.id]}
              ridesId={RIDES_ID}
              ridesNote={RIDES_NEXT_MESSAGE}
              onRemove={() => onRemove(attachment.id)}
              onView={onViewImage && (() => onViewImage(attachment.id))}
            />
          );
        }
        const paste = attachment.pastedText ? pastedText : undefined;
        const size = workshopAttachmentSize(attachment, 'composer');
        return (
          <span
            key={attachment.id}
            role={attachment.pastedText ? 'group' : undefined}
            aria-label={attachment.pastedText ? `Attachment ${index + 1}: ${attachment.label}` : undefined}
            className={`pm-ws-comp-attachment${attachment.pastedText ? ' pm-ws-comp-attachment-paste' : ''}${attachment.lightboxTile ? ' pm-ws-comp-attachment-lightbox' : ''}${attachment.selectedText ? ' pm-ws-comp-attachment-selected' : ''}`}
            title={`${workshopAttachmentTitle(attachment)}\n${RIDES_NEXT_MESSAGE}`}
          >
            {paste ? (
              <button
                type="button"
                className="pm-ws-comp-attachment-open"
                onClick={() => paste.inspect(attachment.id)}
                title={`${attachment.label} · ${size}\nInspect or edit. ${RIDES_NEXT_MESSAGE}`}
                aria-label={`Inspect or edit ${attachment.label}`}
                aria-describedby={`workshop-paste-size-${attachment.id} ${RIDES_ID}`}
                disabled={paste.isBusy(attachment.id)}
              >
                <Icon name="doc" size={11} />
                <span className="pm-ws-comp-attachment-label">{attachment.label}</span>
                <span className="pm-ws-comp-attachment-size" aria-hidden="true">·</span>
                <span className="pm-ws-comp-attachment-size" id={`workshop-paste-size-${attachment.id}`}>{size}</span>
              </button>
            ) : (
              <>
                <Icon name={attachment.lightboxTile ? 'pin' : 'doc'} size={11} />
                <span className="pm-ws-comp-attachment-label">{attachment.label}</span>
                <span className="pm-ws-comp-attachment-size">{size}</span>
              </>
            )}
            {paste && (
              <button
                type="button"
                className="pm-ws-comp-attachment-action"
                title={INSERT_INTO_MESSAGE}
                aria-label={INSERT_INTO_MESSAGE}
                disabled={locked || paste.isBusy(attachment.id) || paste.inserting()}
                onClick={() => onInsert?.(attachment.id)}
              >
                {/* The sidebar's paste icon: the text goes into the draft as if pasted there. */}
                <Icon name="clipboard" size={11} />
              </button>
            )}
            <button
              type="button"
              disabled={attachment.pastedText && (locked || pastedText?.isBusy(attachment.id))}
              className="pm-ws-comp-attachment-remove"
              title={`Remove ${attachment.label} from this message`}
              aria-label={`Remove ${attachment.label} from this message`}
              aria-describedby={paste ? undefined : RIDES_ID}
              onClick={(event) => {
                if (!paste) {
                  onRemove(attachment.id);
                  return;
                }
                const button = event.currentTarget;
                paste.remove(attachment.id, () => {
                  if (document.activeElement === button || document.activeElement === document.body) {
                    focusDraft?.();
                  }
                });
              }}
            >
              <Icon name="x" size={10} />
            </button>
          </span>
        );
      })}
      {pastedText?.pendingStages.map((id) => (
        <span key={id} className="pm-ws-comp-attachment pm-ws-comp-attachment-pending" role="status">
          <Icon name="doc" size={11} />
          <span className="pm-ws-comp-attachment-label">Staging pasted text…</span>
        </span>
      ))}
      {Array.from({ length: addingImages }, (_, index) => <WorkshopComposerAddingImage key={`adding-${index}`} />)}
      {pastedText?.error && (
        <span className="pm-ws-comp-attachment pm-ws-comp-attachment-refused" role="alert">{pastedText.error}</span>
      )}
      {/* What every staged pill's tooltip says, for assistive technology: each pill's control is described by it. */}
      {attachments.length > 0 && <span className="pm-ws-visually-hidden" id={RIDES_ID}>{RIDES_NEXT_MESSAGE}</span>}
      {livePill && <WorkshopLiveSelectedTextPill live={livePill} />}
      {lines}
    </div>
  );
};
