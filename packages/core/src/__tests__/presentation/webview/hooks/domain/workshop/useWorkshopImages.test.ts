/** @jest-environment jsdom */

/**
 * useWorkshopImages (ADR 2026-12-09 D3, D10; design C8–C12): one stage per
 * gesture, the room's bounds applied before any pixel work, the host's
 * answer said as one line, thumbnails by attachment id, and nothing kept
 * across rooms. *Alice*.
 */

import { act, renderHook, waitFor } from '@testing-library/react';
import { useWorkshopImages } from '@hooks/domain/workshop/useWorkshopImages';
import type { WorkshopImagePixels } from '@utils/workshop/workshopImagePixels';
import { MessageType, type WorkshopMessageAttachmentSnapshot } from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { pngBytes, webpBytes } from '../../../../../mocks/workshopImageBytes';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const png = (filler = 1) => new File([pngBytes(1200, 800, filler) as BlobPart], 'map.png', { type: 'image/png' });
const notes = () => new File(['# notes'], 'notes.md', { type: 'text/markdown' });
const pixels: WorkshopImagePixels = {
  prepare: jest.fn(async (bytes, format) => ({
    ok: true as const,
    image: { format, bytes, thumbnail: webpBytes(256, 171), width: 1200, height: 800, original: { width: 1200, height: 800 } }
  }))
};
const imageAttachment = (id: string): WorkshopMessageAttachmentSnapshot => ({
  id, label: 'Image', words: 0, image: { asset: id.padStart(64, 'a'), format: 'png', width: 1200, height: 800, bytes: 100 }
});
const state = (roomRevision: number, pending: WorkshopMessageAttachmentSnapshot[] = [], sentImages?: number) => ({
  type: MessageType.WORKSHOP_SESSION_STATE, source: 'extension.workshop', timestamp: 1,
  payload: { session: { roomRevision, pendingMessageAttachments: pending }, ...(sentImages ? { sentImages } : {}) }
}) as never;

describe('useWorkshopImages', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const posts = (type: MessageType) => vscode.postMessage.mock.calls
    .map(([posted]: [{ type: MessageType; payload: Record<string, any> }]) => posted)
    .filter((posted) => posted.type === type);

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  });

  const mount = () => {
    const hook = renderHook(() => useWorkshopImages({ pixels }));
    act(() => hook.result.current.handleSessionState(state(3)));
    return hook;
  };

  it('stages a gesture\'s images in one message with what it refused itself, then says the host\'s answer as one line', async () => {
    const { result } = mount();
    act(() => result.current.addFiles([png(1), notes(), png(2)]));
    await waitFor(() => expect(posts(MessageType.WORKSHOP_STAGE_IMAGE)).toHaveLength(1));
    const [stage] = posts(MessageType.WORKSHOP_STAGE_IMAGE);
    expect(stage.payload).toMatchObject({ roomRevision: 3, refused: { format: 1 } });
    expect(stage.payload.images).toHaveLength(2);
    expect(stage.payload.images[0].bytes).toBeInstanceOf(Uint8Array);
    expect(result.current.adding).toBe(2);
    act(() => result.current.handleResult({
      type: MessageType.WORKSHOP_IMAGE_RESULT, source: 'extension.workshop', timestamp: 2,
      payload: { requestId: stage.payload.requestId, roomRevision: 3, staged: 2, refused: { format: 1 } }
    }));
    expect(result.current.adding).toBe(0);
    expect(result.current.line).toEqual({ text: '1 of 3 images weren\'t attached: 1 wasn\'t a PNG, JPEG, WebP or GIF image.' });
  });

  it('prepares nothing the room cannot take, and says so without the host', async () => {
    const { result } = mount();
    act(() => result.current.handleSessionState(state(3, ['ta-1', 'ta-2', 'ta-3', 'ta-4'].map(imageAttachment))));
    (pixels.prepare as jest.Mock).mockClear();
    await act(async () => { result.current.addFiles([png()]); });
    expect(pixels.prepare).not.toHaveBeenCalled();
    expect(posts(MessageType.WORKSHOP_STAGE_IMAGE)).toEqual([]);
    expect(result.current.line).toEqual({ text: 'Not attached. A message can carry 4 images. Remove one to attach another.' });
  });

  it('says a paste the locked composer could not take in the host\'s words for a busy room (PR #449 P3-6)', () => {
    const { result } = mount();
    act(() => result.current.refuseLocked(1));
    expect(result.current.line).toEqual({ text: 'Not attached. Wait for the reply to finish, then attach the image again.' });
    expect(posts(MessageType.WORKSHOP_STAGE_IMAGE)).toEqual([]);
  });

  it('says a too-large file\'s size, read from the file before anything else', async () => {
    const { result } = mount();
    const huge = new File([new Uint8Array(11 * 1024 * 1024)], 'huge.png', { type: 'image/png' });
    await act(async () => { result.current.addFiles([huge]); });
    expect(result.current.line).toEqual({ text: 'Not attached. That image is 11 MB, and an image can be at most 10 MB.' });
  });

  it('asks the host\'s picker, prepares its bytes, and takes only its own answer', async () => {
    const { result } = mount();
    act(() => result.current.pick());
    const [request] = posts(MessageType.WORKSHOP_PICK_IMAGE);
    expect(request.payload).toEqual({ requestId: expect.any(String), roomRevision: 3 });
    const prepare = (payload: Record<string, unknown>) => ({ type: MessageType.WORKSHOP_PREPARE_IMAGE, source: 'extension.workshop', timestamp: 2, payload }) as never;
    act(() => result.current.handlePrepare(prepare({ requestId: 'someone-else', roomRevision: 3, refused: { format: 1 } })));
    expect(result.current.line).toBeUndefined();
    act(() => result.current.handlePrepare(prepare({ requestId: request.payload.requestId, roomRevision: 3, image: { format: 'png', bytes: pngBytes(1200, 800) } })));
    await waitFor(() => expect(posts(MessageType.WORKSHOP_STAGE_IMAGE)).toHaveLength(1));
    act(() => result.current.pick());
    const second = posts(MessageType.WORKSHOP_PICK_IMAGE)[1];
    act(() => result.current.handlePrepare(prepare({ requestId: second.payload.requestId, roomRevision: 3, refused: { 'too-large': 1 }, size: 14.2 * 1024 * 1024 })));
    expect(result.current.line).toEqual({ text: 'Not attached. That image is 14.2 MB, and an image can be at most 10 MB.' });
  });

  it('asks for staged images\' thumbnails and holds only the newest answer, in memory', () => {
    const { result } = mount();
    act(() => result.current.handleSessionState(state(3, [imageAttachment('ta-1'), { id: 'ta-2', label: 'notes.md', words: 9 }])));
    const [request] = posts(MessageType.WORKSHOP_REQUEST_IMAGE_THUMBNAILS);
    expect(request.payload).toMatchObject({ roomRevision: 3, images: [{ attachmentId: 'ta-1' }] });
    const answer = (requestId: string) => ({
      type: MessageType.WORKSHOP_IMAGE_THUMBNAILS, source: 'extension.workshop', timestamp: 2,
      payload: { requestId, roomRevision: 3, thumbnails: [{ ref: { attachmentId: 'ta-1' }, dataUrl: 'data:image/webp;base64,AAAA' }] }
    }) as never;
    act(() => result.current.handleThumbnails(answer('stale')));
    expect(result.current.thumbnails).toEqual({});
    act(() => result.current.handleThumbnails(answer(request.payload.requestId)));
    expect(result.current.thumbnails).toEqual({ 'ta-1': 'data:image/webp;base64,AAAA' });
    // The same staged image is asked for once.
    act(() => result.current.handleSessionState(state(3, [imageAttachment('ta-1')], 2)));
    expect(posts(MessageType.WORKSHOP_REQUEST_IMAGE_THUMBNAILS)).toHaveLength(1);
    expect(result.current.sentImages).toBe(2);
    expect(result.current.persistedState).toEqual({});
  });

  it('asks for a sent image\'s thumbnail once, keyed by its turn and artifact, and keeps it across states', () => {
    const { result } = mount();
    act(() => result.current.ensureThumbnails([{ turnId: 'turn-3', artifactId: 'ta-2' }]));
    act(() => result.current.ensureThumbnails([{ turnId: 'turn-3', artifactId: 'ta-2' }]));
    const requests = posts(MessageType.WORKSHOP_REQUEST_IMAGE_THUMBNAILS);
    expect(requests).toHaveLength(1);
    act(() => result.current.handleThumbnails({
      type: MessageType.WORKSHOP_IMAGE_THUMBNAILS, source: 'extension.workshop', timestamp: 2,
      payload: { requestId: requests[0].payload.requestId, roomRevision: 3, thumbnails: [{ ref: { turnId: 'turn-3', artifactId: 'ta-2' }, missing: true }] }
    } as never));
    act(() => result.current.handleSessionState(state(3)));
    expect(result.current.thumbnails).toEqual({ 'turn-3/ta-2': 'missing' });
  });

  it('says a send the host refused for its images, offering the model browser when the model is why', () => {
    const { result } = mount();
    const ack = (payload: Record<string, unknown>) => ({ type: MessageType.WORKSHOP_SEND_ACKNOWLEDGED, source: 'extension.workshop', timestamp: 2, payload }) as never;
    act(() => result.current.handleSendAcknowledged(ack({
      submissionId: 's-1', roomRevision: 3, accepted: false,
      refusal: { code: 'model-cannot-see-images', message: 'Not sent. Llama can\'t see images. Choose a model that can, or remove the image, and send again.' }
    })));
    expect(result.current.line).toMatchObject({ chooseModel: true });
    act(() => result.current.handleSendAcknowledged(ack({ submissionId: 's-2', roomRevision: 3, accepted: true })));
    expect(result.current.line).toBeUndefined();
  });

  it('keeps a new room\'s images in its count when an old room\'s preparation ends late (PR #449 P3-4)', async () => {
    let finish!: () => void;
    const held: WorkshopImagePixels = {
      prepare: jest.fn(async (bytes, format) => {
        if (!finish) {
          await new Promise<void>((resolve) => { finish = resolve; });
        }
        return pixels.prepare(bytes, format);
      })
    };
    const hook = renderHook(() => useWorkshopImages({ pixels: held }));
    act(() => hook.result.current.handleSessionState(state(3)));
    act(() => hook.result.current.addFiles([png(1)]));
    await waitFor(() => expect(held.prepare).toHaveBeenCalledTimes(1));
    // New, Open or a reload: the room changes while the old gesture still prepares.
    act(() => hook.result.current.handleSessionState(state(4)));
    act(() => hook.result.current.addFiles([png(2)]));
    await waitFor(() => expect(posts(MessageType.WORKSHOP_STAGE_IMAGE)).toHaveLength(1));
    expect(hook.result.current.adding).toBe(1);
    await act(async () => { finish(); });
    // The old gesture's end leaves the new room's image counted, so Send stays held for it.
    expect(hook.result.current.adding).toBe(1);
    expect(posts(MessageType.WORKSHOP_STAGE_IMAGE)).toHaveLength(1);
  });

  it('drops a new room\'s predecessor: its answers, its line and its thumbnails', async () => {
    const { result } = mount();
    act(() => result.current.addFiles([png()]));
    await waitFor(() => expect(posts(MessageType.WORKSHOP_STAGE_IMAGE)).toHaveLength(1));
    const [stage] = posts(MessageType.WORKSHOP_STAGE_IMAGE);
    act(() => result.current.handleSessionState(state(4)));
    expect(result.current.adding).toBe(0);
    act(() => result.current.handleResult({
      type: MessageType.WORKSHOP_IMAGE_RESULT, source: 'extension.workshop', timestamp: 2,
      payload: { requestId: stage.payload.requestId, roomRevision: 3, staged: 0, refused: { 'room-changed': 1 } }
    }));
    expect(result.current.line).toBeUndefined();
  });
});
