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
 * - **Thumbnails** are asked for by reference: a staged image's after each
 *   session state, a sent one's when its bubble draws (`ensureThumbnails`),
 *   each once a room; held in memory only, never in `setState` (D10).
 * - **A new room** drops every request in flight, the line and the
 *   thumbnails.
 */

import * as React from 'react';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { workshopImageIntakeWords } from '@shared/constants/workshopImageWords';
import { workshopImageAdmission } from '@shared/utils/workshopImageAdmission';
import { checkWorkshopImageBytes, checkWorkshopImageFile } from '@utils/workshop/workshopImageIntake';
import { browserWorkshopImagePixels, type WorkshopImagePixels } from '@utils/workshop/workshopImagePixels';
import {
  MessageType,
  type WorkshopImageRef,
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
  /** Each image's thumbnail by `workshopImageRefKey`: a `data:` URL, or `missing`. */
  thumbnails: Readonly<Record<string, string>>;
  /** How many images the room has sent (the host's count, C26). */
  sentImages: number;
}

export interface WorkshopImagesActions {
  addFiles: (files: readonly File[]) => void;
  /** A paste of images while the composer is locked: said in the host's own words for a busy room, nothing staged (PR #449 P3-6). */
  refuseLocked: (count: number) => void;
  /** A sent image's bubble asks for its thumbnails; each is asked for once a room. */
  ensureThumbnails: (refs: readonly WorkshopImageRef[]) => void;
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

/** A thumbnail's key: a staged image's attachment id, or a sent one's turn and artifact. */
export function workshopImageRefKey(ref: WorkshopImageRef): string {
  return 'attachmentId' in ref ? ref.attachmentId : `${ref.turnId}/${ref.artifactId}`;
}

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
  const thumbnailRequests = React.useRef(new Set<string>());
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
          : checkWorkshopImageBytes(file.bytes, file.format);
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
      // A room replaced meanwhile reset the count to its own; this gesture's share left with the old room (PR #449 P3-4).
      if (room.current.revision === revision) {
        setAdding((count) => Math.max(0, count - admitted.length));
      }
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

  const askThumbnails = React.useCallback((revision: number | undefined, refs: readonly WorkshopImageRef[]) => {
    const fresh = refs.filter((ref) => !asked.current.has(workshopImageRefKey(ref)));
    if (revision === undefined || fresh.length === 0) {
      return;
    }
    fresh.forEach((ref) => asked.current.add(workshopImageRefKey(ref)));
    const requestId = nextId();
    thumbnailRequests.current.add(requestId);
    post(MessageType.WORKSHOP_REQUEST_IMAGE_THUMBNAILS, { requestId, roomRevision: revision, images: fresh });
  }, [post]);

  const ensureThumbnails = React.useCallback((refs: readonly WorkshopImageRef[]) => {
    askThumbnails(room.current.revision, refs);
  }, [askThumbnails]);

  const handleSessionState = React.useCallback(({ payload }: WorkshopSessionStateMessage) => {
    const revision = payload.session.roomRevision;
    const pending = payload.session.pendingMessageAttachments ?? [];
    if (room.current.revision !== revision) {
      gestures.current.clear();
      picks.current.clear();
      asked.current.clear();
      thumbnailRequests.current.clear();
      setAdding(0);
      setLine(undefined);
      setThumbnails({});
    }
    room.current = { revision, pending, sentImages: payload.sentImages ?? 0 };
    setSentImages(payload.sentImages ?? 0);
    const images = pending.filter((attachment) => attachment.image);
    // A staged pill that left is forgotten; a sent image's thumbnail stays for its bubble.
    const held = new Set(images.map((attachment) => attachment.id));
    const kept = (key: string) => key.includes('/') || held.has(key);
    for (const key of [...asked.current]) {
      if (!kept(key)) {
        asked.current.delete(key);
      }
    }
    setThumbnails((current) => {
      const keep = Object.entries(current).filter(([key]) => kept(key));
      return keep.length === Object.keys(current).length ? current : Object.fromEntries(keep);
    });
    askThumbnails(revision, images.map((attachment) => ({ attachmentId: attachment.id })));
  }, [askThumbnails]);

  const handleThumbnails = React.useCallback(({ payload }: WorkshopImageThumbnailsMessage) => {
    if (!thumbnailRequests.current.delete(payload.requestId) || payload.roomRevision !== room.current.revision) {
      return;
    }
    setThumbnails((current) => {
      const next = { ...current };
      for (const thumbnail of payload.thumbnails) {
        next[workshopImageRefKey(thumbnail.ref)] = thumbnail.dataUrl ?? WORKSHOP_IMAGE_THUMBNAIL_MISSING;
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

  const refuseLocked = React.useCallback((count: number) => {
    const refused: WorkshopImageRefusalCounts = {};
    add(refused, 'room-busy', count);
    say(count, refused);
  }, [say]);

  return {
    adding, line, thumbnails, sentImages,
    addFiles, ensureThumbnails, pick, dismissLine, refuseLocked,
    handleSessionState, handlePrepare, handleResult, handleThumbnails, handleSendAcknowledged,
    persistedState: {}
  };
}

/** What the composer reads and does with images. */
export type WorkshopComposerImages = Pick<UseWorkshopImagesReturn,
  'adding' | 'line' | 'thumbnails' | 'sentImages' | 'addFiles' | 'pick' | 'dismissLine' | 'refuseLocked'>;
