/**
 * The image viewer (ADR 2026-12-09 D11; design C19–C24): the Workshop's
 * text sheet with the image where the text would be. The image fits the
 * sheet; there is no zoom of its own (P3): **Open in editor tab** opens the
 * stored file in VS Code's image preview. Previous and Next step through
 * the message's images, also on the arrow keys. Escape or Close returns
 * focus to the thumbnail that opened it (`WorkshopModalShell`).
 *
 * The picture draws only through lane D's `HostSuppliedImage`, from the
 * host's `data:` URL. Nothing here names a file.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { HostSuppliedImage } from '@components/shared/HostSuppliedImage';
import { writerImageSource } from '@components/shared/hostImageSource';
import { WorkshopModalShell } from '@components/workshop/WorkshopModalShell';
import { workshopImageFacts, workshopImageSaid } from '@components/workshop/workshopAttachmentPills';
import type { UseWorkshopImageViewerReturn } from '@hooks/domain/workshop/useWorkshopImageViewer';
import { WORKSHOP_IMAGE_FOLDER_WORDS, WORKSHOP_IMAGE_OPEN_FAILED_WORDS, workshopImageMissingWords } from '@shared/constants/workshopImageWords';
import { workshopImageByteWords } from '@shared/constants/workshopImages';

const TITLE_ID = 'workshop-image-viewer-title';

/** The words, with the folder set as code (C24). */
const MissingWords: React.FC<{ text: string }> = ({ text }) => {
  const [before, after] = text.split(WORKSHOP_IMAGE_FOLDER_WORDS);
  return after === undefined ? <span>{text}</span> : <span>{before}<code>{WORKSHOP_IMAGE_FOLDER_WORDS}</code>{after}</span>;
};

export const WorkshopImageViewer: React.FC<{ viewer: UseWorkshopImageViewerReturn }> = ({ viewer: controls }) => {
  const { viewer } = controls;
  if (!viewer) {
    return null;
  }
  const { image } = viewer.images[viewer.index];
  const staged = viewer.origin === 'staged';
  const many = viewer.images.length > 1;
  const source = viewer.content && 'dataUrl' in viewer.content ? writerImageSource(viewer.content.dataUrl) : undefined;
  // A failed Open in editor tab is not a missing file: the image, and the button that has the focus, stay (PR #449 P3-6).
  const missing = (viewer.content && 'missing' in viewer.content) || (viewer.content && !source);
  const loading = !viewer.content;
  const sub = missing
    ? 'This image’s file isn’t on this machine.'
    : staged ? 'The image that will go with your next message.' : 'The image as it was sent with this message.';
  const facts = [
    workshopImageFacts(image),
    ...(missing ? [] : [workshopImageByteWords(image.bytes)]),
    ...(image.scaledFrom && !missing ? [`scaled for sending, from ${image.scaledFrom.width}×${image.scaledFrom.height}`] : [])
  ].join(' · ');
  const stepKeys = (event: React.KeyboardEvent) => {
    if (many && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      controls.step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  return (
    <WorkshopModalShell open titleId={TITLE_ID} closeLabel="Close the image" className="pm-ws-text-sheet pm-ws-image-viewer" onClose={controls.close}>
      <div className="pm-ws-image-viewer-frame" onKeyDown={stepKeys}>
        <div className="pm-ws-session-sheet-head">
          <div>
            <div className="pm-ws-eyebrow">
              {staged ? 'Message attachment' : 'Sent attachment'}{many ? ` · Image ${viewer.index + 1} of ${viewer.images.length}` : ''}
            </div>
            <h2 id={TITLE_ID}>Image</h2>
            <p>{sub}</p>
          </div>
          <WorkshopModalShell.CloseButton />
        </div>
        <div className="pm-ws-text-sheet-body pm-ws-image-viewer-body">
          {loading ? (
            <div className="pm-ws-text-sheet-notice" role="status"><Icon name="history" size={14} /> Loading the image…</div>
          ) : missing || !source ? (
            <div className="pm-ws-text-sheet-notice" role="alert">
              <Icon name="alert" size={14} />
              <MissingWords text={workshopImageMissingWords(image, staged)} />
            </div>
          ) : (
            <HostSuppliedImage
              source={source}
              alt={`${staged ? 'The image for your next message' : 'The image sent with this message'}: ${workshopImageSaid(image)}`}
            />
          )}
          {viewer.openFailed && !missing && (
            <div className="pm-ws-text-sheet-notice" role="status"><Icon name="alert" size={14} /> {WORKSHOP_IMAGE_OPEN_FAILED_WORDS}</div>
          )}
        </div>
        <footer className="pm-ws-session-sheet-foot">
          <span>{facts}</span>
          {many && (
            <span className="pm-ws-image-viewer-steps">
              <button className="pm-ws-session-secondary" type="button" aria-label="Previous image" title="Previous image" onClick={() => controls.step(-1)}>
                <Icon name="chevLeft" size={14} />
              </button>
              <button className="pm-ws-session-secondary" type="button" aria-label="Next image" title="Next image" onClick={() => controls.step(1)}>
                <Icon name="chevRight" size={14} />
              </button>
            </span>
          )}
          {!missing && (
            <button className="pm-ws-session-secondary" type="button" disabled={loading} onClick={controls.openInEditor}>
              <Icon name="doc" size={13} /> Open in editor tab
            </button>
          )}
          <button className="pm-ws-session-secondary" type="button" onClick={controls.close}>Close</button>
        </footer>
      </div>
    </WorkshopModalShell>
  );
};
