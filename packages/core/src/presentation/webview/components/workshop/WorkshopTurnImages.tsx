/**
 * The images a writer's message carried, above its bubble (ADR 2026-12-09
 * D11; design C17, C23, C27): a 96 px thumbnail each, right-aligned, each a
 * button that opens the viewer at that image. An image whose file isn't on
 * this machine keeps its place as a dashed tile with what the session still
 * knows of it. No caption: the tooltip and the accessible name carry the
 * format and size, never a file name.
 *
 * The bubble asks for its thumbnails when it draws (`ensureThumbnails`), so
 * a turn outside the snapshot window, read as an earlier page, gets them too.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { HostSuppliedImage } from '@components/shared/HostSuppliedImage';
import { writerImageSource } from '@components/shared/hostImageSource';
import { workshopImageFacts, workshopImageSaid } from '@components/workshop/workshopAttachmentPills';
import { WORKSHOP_IMAGE_THUMBNAIL_MISSING, workshopImageRefKey } from '@hooks/domain/workshop/useWorkshopImages';
import type { WorkshopViewerImage, WorkshopViewerOrigin } from '@hooks/domain/workshop/useWorkshopImageViewer';
import type { WorkshopImageRef, WorkshopMessageAttachmentSnapshot } from '@messages';

/** What a bubble and a pill are given to draw images and open the viewer. */
export interface WorkshopTurnImageControls {
  thumbnails: Readonly<Record<string, string>>;
  ensureThumbnails: (refs: readonly WorkshopImageRef[]) => void;
  openViewer: (images: readonly WorkshopViewerImage[], index: number, origin: WorkshopViewerOrigin) => void;
}

/** A turn's images, as the viewer steps through them. */
export function workshopTurnViewerImages(turnId: string, attachments: readonly WorkshopMessageAttachmentSnapshot[]): WorkshopViewerImage[] {
  return attachments.flatMap((attachment) => attachment.image
    ? [{ ref: { turnId, artifactId: attachment.id }, image: attachment.image }]
    : []);
}

export const WorkshopTurnImages: React.FC<{
  turnId: string;
  attachments: readonly WorkshopMessageAttachmentSnapshot[];
  controls: WorkshopTurnImageControls;
}> = ({ turnId, attachments, controls }) => {
  const images = React.useMemo(() => workshopTurnViewerImages(turnId, attachments), [turnId, attachments]);
  const { ensureThumbnails } = controls;
  React.useEffect(() => {
    ensureThumbnails(images.map((entry) => entry.ref));
  }, [ensureThumbnails, images]);
  if (images.length === 0) {
    return null;
  }
  return (
    <div className="pm-ws-turn-images" aria-label="Images sent with this message">
      {images.map((entry, index) => {
        const thumbnail = controls.thumbnails[workshopImageRefKey(entry.ref)];
        const open = () => controls.openViewer(images, index, 'sent');
        if (thumbnail === WORKSHOP_IMAGE_THUMBNAIL_MISSING) {
          return (
            <button key={workshopImageRefKey(entry.ref)} type="button" className="pm-ws-turn-image pm-ws-turn-image-missing" onClick={open}
              aria-label={`Image missing on this machine: ${workshopImageSaid(entry.image)}. Show what is known of it.`}>
              <Icon name="image" size={18} />
              <b>Image missing</b>
              <span>{workshopImageFacts(entry.image)}</span>
            </button>
          );
        }
        const source = thumbnail ? writerImageSource(thumbnail) : undefined;
        return (
          <button key={workshopImageRefKey(entry.ref)} type="button" className={`pm-ws-turn-image${source ? '' : ' pm-ws-turn-image-loading'}`}
            title={`Image · ${workshopImageFacts(entry.image)}`}
            aria-label={`Show the image that was sent: ${workshopImageSaid(entry.image)}`}
            onClick={open}>
            {source ? <HostSuppliedImage source={source} alt="" /> : <Icon name="image" size={18} />}
          </button>
        );
      })}
    </div>
  );
};
