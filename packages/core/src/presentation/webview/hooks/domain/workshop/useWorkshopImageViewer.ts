/**
 * The image viewer (ADR 2026-12-09 D10, D11; design C19–C24): which images
 * it steps through, the one on screen, its bytes by request id, and Open in
 * editor tab. Transport-owning, room-bound, and persisting nothing: the
 * image is asked for each time it is shown, and only the pending answer is
 * taken.
 */

import * as React from 'react';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import {
  MessageType,
  type WorkshopImageAttachmentMeta,
  type WorkshopImageContentMessage,
  type WorkshopImageFileOpenedMessage,
  type WorkshopImageRef,
  type WorkshopSessionStateMessage
} from '@messages';

/** One image the viewer can show: what the room holds it by, and what the session knows of it. */
export interface WorkshopViewerImage {
  ref: WorkshopImageRef;
  image: WorkshopImageAttachmentMeta;
}

/** Sent with a message, or staged for the next one: the viewer's words differ (C19). */
export type WorkshopViewerOrigin = 'sent' | 'staged';

export interface WorkshopImageViewerState {
  /** Nothing while the viewer is closed. */
  viewer?: {
    images: readonly WorkshopViewerImage[];
    index: number;
    origin: WorkshopViewerOrigin;
    /** The image's `data:` URL once it reads; `missing` when it doesn't; nothing while it loads. */
    content?: { dataUrl: string } | { missing: true };
    /** Open in editor tab could not open the file. */
    openFailed?: boolean;
  };
}

export interface WorkshopImageViewerActions {
  open: (images: readonly WorkshopViewerImage[], index: number, origin: WorkshopViewerOrigin) => void;
  step: (delta: 1 | -1) => void;
  close: () => void;
  openInEditor: () => void;
  handleContent: (message: WorkshopImageContentMessage) => void;
  handleFileOpened: (message: WorkshopImageFileOpenedMessage) => void;
  handleSessionState: (message: WorkshopSessionStateMessage) => void;
}

export type WorkshopImageViewerPersistence = Record<string, never>;

export type UseWorkshopImageViewerReturn = WorkshopImageViewerState & WorkshopImageViewerActions & {
  persistedState: WorkshopImageViewerPersistence;
};

type Viewer = NonNullable<WorkshopImageViewerState['viewer']>;

export function useWorkshopImageViewer(): UseWorkshopImageViewerReturn {
  const vscode = useVSCodeApi();
  const revision = React.useRef<number>();
  const pending = React.useRef<string>();
  const opening = React.useRef<string>();
  const sequence = React.useRef(0);
  const prefix = React.useRef(`viewer-${Math.random().toString(36).slice(2)}`);
  const [viewer, setViewer] = React.useState<Viewer>();

  const post = React.useCallback((type: MessageType, payload: unknown) => {
    vscode.postMessage({ type, source: 'webview.workshop.images', timestamp: Date.now(), payload });
  }, [vscode]);

  /** Ask for the image now on screen; an earlier answer is no longer taken. */
  const request = React.useCallback((image: WorkshopViewerImage) => {
    if (revision.current === undefined) {
      return;
    }
    const requestId = `${prefix.current}-${(sequence.current += 1)}`;
    pending.current = requestId;
    post(MessageType.WORKSHOP_REQUEST_IMAGE, { requestId, roomRevision: revision.current, image: image.ref });
  }, [post]);

  const open = React.useCallback((images: readonly WorkshopViewerImage[], index: number, origin: WorkshopViewerOrigin) => {
    const at = Math.max(0, Math.min(index, images.length - 1));
    if (images.length === 0) {
      return;
    }
    opening.current = undefined;
    setViewer({ images, index: at, origin });
    request(images[at]);
  }, [request]);

  const step = React.useCallback((delta: 1 | -1) => {
    if (!viewer || viewer.images.length < 2) {
      return;
    }
    const index = (viewer.index + delta + viewer.images.length) % viewer.images.length;
    setViewer({ images: viewer.images, index, origin: viewer.origin });
    request(viewer.images[index]);
  }, [request, viewer]);

  const close = React.useCallback(() => {
    pending.current = undefined;
    opening.current = undefined;
    setViewer(undefined);
  }, []);

  const openInEditor = React.useCallback(() => {
    if (!viewer || revision.current === undefined) {
      return;
    }
    const requestId = `${prefix.current}-${(sequence.current += 1)}`;
    opening.current = requestId;
    setViewer((current) => current && { ...current, openFailed: undefined });
    post(MessageType.WORKSHOP_OPEN_IMAGE_FILE, { requestId, roomRevision: revision.current, image: viewer.images[viewer.index].ref });
  }, [post, viewer]);

  const handleContent = React.useCallback(({ payload }: WorkshopImageContentMessage) => {
    if (payload.requestId !== pending.current || payload.roomRevision !== revision.current) {
      return;
    }
    pending.current = undefined;
    setViewer((current) => current && {
      ...current,
      content: payload.dataUrl ? { dataUrl: payload.dataUrl } : { missing: true }
    });
  }, []);

  const handleFileOpened = React.useCallback(({ payload }: WorkshopImageFileOpenedMessage) => {
    if (payload.requestId !== opening.current || payload.roomRevision !== revision.current) {
      return;
    }
    opening.current = undefined;
    setViewer((current) => current && { ...current, ...(payload.opened ? {} : { openFailed: true }) });
  }, []);

  /** Another room closes the viewer: its images were this room's. */
  const handleSessionState = React.useCallback(({ payload }: WorkshopSessionStateMessage) => {
    if (revision.current !== payload.session.roomRevision) {
      revision.current = payload.session.roomRevision;
      pending.current = undefined;
      opening.current = undefined;
      setViewer(undefined);
    }
  }, []);

  return { viewer, open, step, close, openInEditor, handleContent, handleFileOpened, handleSessionState, persistedState: {} };
}
