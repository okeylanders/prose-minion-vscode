/**
 * Images on the next Workshop message, as the webview handles them (ADR
 * 2026-12-09 D3, D4, D10; design C6–C12). Transport-owning, room-bound,
 * correlated by request id, and persisting nothing.
 *
 * - **Three ways in, one stage:** a paste or a drop hands files here; Attach
 *   image… asks the host's picker, whose answer brings the file's bytes. Each
 *   file is checked (size, format), the room's bounds applied in order
 *   (`workshopImageAdmission`, the host's own rule), the admitted ones
 *   prepared by the pixel port, and all of them posted in one stage with
 *   what was refused here. The host's one answer counts both.
 * - **"Adding image…"** shows one pill per image on its way in; the composer
 *   keeps Send off until they settle (C8).
 * - **One line under the pills** (C9–C11): an intake refusal, or the host's
 *   refusal of a send that carried an image. It clears on the next attach,
 *   remove or send, or its ×.
 * - **Thumbnails** are asked for by attachment id after each session state
 *   and held in memory only, never in `setState` (D10).
 * - **A new room** drops every request in flight, the line and the
 *   thumbnails.
 */

import * as React from 'react';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { workshopImageIntakeWords } from '@shared/constants/workshopImageWords';
import { workshopImageAdmission } from '@shared/utils/workshopImageAdmission';
import { checkWorkshopImageFile } from '@utils/workshop/workshopImageIntake';
import { browserWorkshopImagePixels, type WorkshopImagePixels } from '@utils/workshop/workshopImagePixels';
import {
  MessageType,
  type WorkshopImageRefusalCounts,
  type WorkshopImageResultMessage,
  type WorkshopImageThumbnailsMessage,
  type WorkshopMessageAttachmentSnapshot,
  type WorkshopPrepareImageMessage,
  type WorkshopSendAcknowledgedMessage,
  type WorkshopSessionStateMessage,
  type WorkshopStageImageItem
} from '@messages';

/** The line under the pills: a refusal in the host's words, and whether it offers the model browser (C14). */
export interface WorkshopImageLine {
  text: string;
  chooseModel?: boolean;
}

export interface WorkshopImagesState {
  /** Images on their way in: one "Adding image…" pill each. */
  adding: number;
  line?: WorkshopImageLine;
  /** Each staged image's thumbnail by attachment id: a `data:` URL, or `missing`. */
  thumbnails: Readonly<Record<string, string>>;
  /** How many images the room has sent (the host's count, C26). */
  sentImages: number;
}

export interface WorkshopImagesActions {
  addFiles: (files: readonly File[]) => void;
  pick: () => void;
  dismissLine: () => void;
  handleSessionState: (message: WorkshopSessionStateMessage) => void;
  handlePrepare: (message: WorkshopPrepareImageMessage) => void;
  handleResult: (message: WorkshopImageResultMessage) => void;
  handleThumbnails: (message: WorkshopImageThumbnailsMessage) => void;
  handleSendAcknowledged: (message: WorkshopSendAcknowledgedMessage) => void;
}

/** The host owns every image; nothing here is persisted. */
export type WorkshopImagesPersistence = Record<string, never>;

export type UseWorkshopImagesReturn = WorkshopImagesState & WorkshopImagesActions & { persistedState: WorkshopImagesPersistence };

/** A thumbnail the host could not read. */
export const WORKSHOP_IMAGE_THUMBNAIL_MISSING = 'missing';

type Gesture = { total: number; images: number; bytes?: number };

const add = (counts: WorkshopImageRefusalCounts, reason: keyof WorkshopImageRefusalCounts, count = 1) => {
  if (count > 0) {
    counts[reason] = (counts[reason] ?? 0) + count;
  }
};

export function useWorkshopImages(options: { pixels?: WorkshopImagePixels } = {}): UseWorkshopImagesReturn {
  const vscode = useVSCodeApi();
  const pixels = React.useMemo(() => options.pixels ?? browserWorkshopImagePixels(), [options.pixels]);
  const room = React.useRef<{ revision?: number; pending: WorkshopMessageAttachmentSnapshot[]; sentImages: number }>({ pending: [], sentImages: 0 });
  const gestures = React.useRef(new Map<string, Gesture>());
  const picks = React.useRef(new Set<string>());
  const thumbnailRequest = React.useRef<string>();
  const asked = React.useRef(new Set<string>());
  const sequence = React.useRef(0);
  const prefix = React.useRef(`image-${Math.random().toString(36).slice(2)}`);
  const [adding, setAdding] = React.useState(0);
  const [line, setLine] = React.useState<WorkshopImageLine>();
  const [thumbnails, setThumbnails] = React.useState<Record<string, string>>({});
  const [sentImages, setSentImages] = React.useState(0);

  const nextId = () => `${prefix.current}-${(sequence.current += 1)}`;
  const post = React.useCallback((type: MessageType, payload: unknown) => {
    vscode.postMessage({ type, source: 'webview.workshop.images', timestamp: Date.now(), payload });
  }, [vscode]);

  const say = React.useCallback((total: number, refused: WorkshopImageRefusalCounts, bytes?: number) => {
    const text = workshopImageIntakeWords(total, refused, { bytes });
    setLine(text ? { text } : undefined);
  }, []);

  /** One gesture's files: checked, bounded, prepared, then posted in one stage with what was refused here. */
  const stageFiles = React.useCallback(async (files: ReadonlyArray<Blob | { format: WorkshopStageImageItem['format']; bytes: Uint8Array }>) => {
    const revision = room.current.revision;
    if (revision === undefined || files.length === 0) {
      return;
    }
    setLine(undefined);
    const refused: WorkshopImageRefusalCounts = {};
    const pending = room.current.pending;
    const admission = workshopImageAdmission(files.length, {
      attachments: pending.length,
      images: pending.filter((attachment) => attachment.image).length,
      sentImages: room.current.sentImages
    });
    for (const [reason, count] of Object.entries(admission.refused)) {
      add(refused, reason as keyof WorkshopImageRefusalCounts, count);
    }
    const admitted = files.slice(0, admission.admitted);
    setAdding((count) => count + admitted.length);
    let tooLargeBytes: number | undefined;
    const images: WorkshopStageImageItem[] = [];
    try {
      for (const file of admitted) {
        const checked = file instanceof Blob
          ? await checkWorkshopImageFile(file, PROMPT_BUDGETS.workshopImages.intakeBytes)
          : { ok: true as const, ...file };
        if (!checked.ok) {
          add(refused, checked.reason);
          tooLargeBytes = checked.bytes ?? tooLargeBytes;
          continue;
        }
        const prepared = await pixels.prepare(checked.bytes, checked.format);
        if (prepared.ok) {
          images.push(prepared.image);
        } else {
          add(refused, prepared.fault);
        }
      }
    } finally {
      setAdding((count) => Math.max(0, count - admitted.length));
    }
    if (room.current.revision !== revision) {
      return;
    }
    if (images.length === 0) {
      say(files.length, refused, tooLargeBytes);
      return;
    }
    const requestId = nextId();
    gestures.current.set(requestId, { total: files.length, images: images.length, bytes: tooLargeBytes });
    setAdding((count) => count + images.length);
    post(MessageType.WORKSHOP_STAGE_IMAGE, { requestId, roomRevision: revision, images, refused });
  }, [pixels, post, say]);

  const addFiles = React.useCallback((files: readonly File[]) => {
    void stageFiles(files);
  }, [stageFiles]);

  const pick = React.useCallback(() => {
    const revision = room.current.revision;
    if (revision === undefined) {
      return;
    }
    setLine(undefined);
    const requestId = nextId();
    picks.current.add(requestId);
    post(MessageType.WORKSHOP_PICK_IMAGE, { requestId, roomRevision: revision });
  }, [post]);

  const handlePrepare = React.useCallback(({ payload }: WorkshopPrepareImageMessage) => {
    if (!picks.current.delete(payload.requestId) || payload.roomRevision !== room.current.revision) {
      return;
    }
    if (payload.image) {
      void stageFiles([payload.image]);
    } else if (payload.refused) {
      say(1, payload.refused, payload.size);
    }
  }, [say, stageFiles]);

  const handleResult = React.useCallback(({ payload }: WorkshopImageResultMessage) => {
    const gesture = gestures.current.get(payload.requestId);
    if (!gesture) {
      return;
    }
    gestures.current.delete(payload.requestId);
    setAdding((count) => Math.max(0, count - gesture.images));
    if (payload.roomRevision === room.current.revision) {
      say(gesture.total, payload.refused, gesture.bytes);
    }
  }, [say]);

  const requestThumbnails = React.useCallback((revision: number, pendingImages: readonly WorkshopMessageAttachmentSnapshot[]) => {
    const missing = pendingImages.filter((attachment) => !asked.current.has(attachment.id));
    if (missing.length === 0) {
      return;
    }
    missing.forEach((attachment) => asked.current.add(attachment.id));
    const requestId = nextId();
    thumbnailRequest.current = requestId;
    post(MessageType.WORKSHOP_REQUEST_IMAGE_THUMBNAILS, {
      requestId, roomRevision: revision, images: pendingImages.map((attachment) => ({ attachmentId: attachment.id }))
    });
  }, [post]);

  const handleSessionState = React.useCallback(({ payload }: WorkshopSessionStateMessage) => {
    const revision = payload.session.roomRevision;
    const pending = payload.session.pendingMessageAttachments ?? [];
    if (room.current.revision !== revision) {
      gestures.current.clear();
      picks.current.clear();
      asked.current.clear();
      thumbnailRequest.current = undefined;
      setAdding(0);
      setLine(undefined);
      setThumbnails({});
    }
    room.current = { revision, pending, sentImages: payload.sentImages ?? 0 };
    setSentImages(payload.sentImages ?? 0);
    const images = pending.filter((attachment) => attachment.image);
    const held = new Set(images.map((attachment) => attachment.id));
    for (const id of [...asked.current]) {
      if (!held.has(id)) {
        asked.current.delete(id);
      }
    }
    setThumbnails((current) => {
      const kept = Object.entries(current).filter(([id]) => held.has(id));
      return kept.length === Object.keys(current).length ? current : Object.fromEntries(kept);
    });
    requestThumbnails(revision, images);
  }, [requestThumbnails]);

  const handleThumbnails = React.useCallback(({ payload }: WorkshopImageThumbnailsMessage) => {
    if (payload.requestId !== thumbnailRequest.current || payload.roomRevision !== room.current.revision) {
      return;
    }
    setThumbnails((current) => {
      const next = { ...current };
      for (const thumbnail of payload.thumbnails) {
        if ('attachmentId' in thumbnail.ref) {
          next[thumbnail.ref.attachmentId] = thumbnail.dataUrl ?? WORKSHOP_IMAGE_THUMBNAIL_MISSING;
        }
      }
      return next;
    });
  }, []);

  const handleSendAcknowledged = React.useCallback(({ payload }: WorkshopSendAcknowledgedMessage) => {
    if (payload.roomRevision !== room.current.revision) {
      return;
    }
    setLine(payload.refusal
      ? { text: payload.refusal.message, ...(payload.refusal.code === 'model-cannot-see-images' ? { chooseModel: true } : {}) }
      : undefined);
  }, []);

  const dismissLine = React.useCallback(() => setLine(undefined), []);

  return {
    adding, line, thumbnails, sentImages,
    addFiles, pick, dismissLine,
    handleSessionState, handlePrepare, handleResult, handleThumbnails, handleSendAcknowledged,
    persistedState: {}
  };
}

/** What the composer reads and does with images. */
export type WorkshopComposerImages = Pick<UseWorkshopImagesReturn,
  'adding' | 'line' | 'thumbnails' | 'sentImages' | 'addFiles' | 'pick' | 'dismissLine'>;
