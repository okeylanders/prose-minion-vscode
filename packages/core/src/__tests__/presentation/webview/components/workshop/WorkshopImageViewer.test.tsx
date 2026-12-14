/**
 * @jest-environment jsdom
 */

/**
 * The image viewer and a sent message's images (ADR 2026-12-09 D10, D11;
 * design C17, C19–C24, C27): thumbnails above the bubble that open the
 * viewer, the missing tile, the viewer's words, steps, keys and foot, and
 * the hook that asks for the image on screen. *Alice*.
 */

import * as React from 'react';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { WorkshopImageViewer } from '@components/workshop/WorkshopImageViewer';
import { WorkshopTurnBubble } from '@components/workshop/WorkshopTurnBubble';
import type { WorkshopTurn } from '@messages';
import { WorkshopTurnImages, type WorkshopTurnImageControls } from '@components/workshop/WorkshopTurnImages';
import { useWorkshopImageViewer, type UseWorkshopImageViewerReturn, type WorkshopViewerImage } from '@hooks/domain/workshop/useWorkshopImageViewer';
import { MessageType, type WorkshopImageAttachmentMeta, type WorkshopMessageAttachmentSnapshot } from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const THUMB = 'data:image/webp;base64,UklGRg==';
const meta = (asset: string, extra: Partial<WorkshopImageAttachmentMeta> = {}): WorkshopImageAttachmentMeta =>
  ({ asset: asset.repeat(64), format: 'png', width: 1568, height: 1018, bytes: 421_888, scaledFrom: { width: 3024, height: 1964 }, ...extra });
const attachment = (id: string, image?: WorkshopImageAttachmentMeta): WorkshopMessageAttachmentSnapshot =>
  image ? { id, label: 'Image', words: 0, image } : { id, label: 'alice-ch8.md', words: 2114 };

let vscode: ReturnType<typeof createMockVSCode>;
beforeEach(() => {
  vscode = createMockVSCode();
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
});
const posts = (type: MessageType) => vscode.postMessage.mock.calls
  .map(([posted]: [{ type: MessageType; payload: Record<string, any> }]) => posted)
  .filter((posted) => posted.type === type);
const roomState = (roomRevision: number) => ({ type: MessageType.WORKSHOP_SESSION_STATE, source: 'extension.workshop', timestamp: 1, payload: { session: { roomRevision } } }) as never;

describe('a sent message\'s images', () => {
  const controls = (thumbnails: Record<string, string> = {}): WorkshopTurnImageControls =>
    ({ thumbnails, ensureThumbnails: jest.fn(), openViewer: jest.fn() });

  it('draws a named thumbnail button per image, asks for its thumbnails, and opens the viewer at the one pressed', () => {
    const c = controls({ 'turn-3/ta-2': THUMB });
    render(<WorkshopTurnImages turnId="turn-3" attachments={[attachment('ta-1'), attachment('ta-2', meta('a')), attachment('ta-3', meta('b', { format: 'webp', width: 800, height: 800, scaledFrom: undefined }))]} controls={c} />);
    expect(c.ensureThumbnails).toHaveBeenCalledWith([{ turnId: 'turn-3', artifactId: 'ta-2' }, { turnId: 'turn-3', artifactId: 'ta-3' }]);
    const group = screen.getByLabelText('Images sent with this message');
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Show the image that was sent: PNG, 1568 by 1018',
      'Show the image that was sent: WebP, 800 by 800'
    ]);
    expect(buttons[0].querySelector('img')!.getAttribute('alt')).toBe('');
    fireEvent.click(buttons[1]);
    expect(c.openViewer).toHaveBeenCalledWith([
      { ref: { turnId: 'turn-3', artifactId: 'ta-2' }, image: meta('a') },
      { ref: { turnId: 'turn-3', artifactId: 'ta-3' }, image: meta('b', { format: 'webp', width: 800, height: 800, scaledFrom: undefined }) }
    ], 1, 'sent');
  });

  it('draws a message\'s images above its bubble and keeps them out of the chip row, with today\'s line for images alone', () => {
    const turn: WorkshopTurn = {
      id: 'turn-3', kind: 'message', role: 'user', participant: 'writer', artifact: 'persona_message',
      content: 'Shared 2 attachments', timestamp: 1, excerptVersion: 1,
      messageAttachments: [attachment('ta-1'), attachment('ta-2', meta('a'))]
    };
    render(<WorkshopTurnBubble turn={turn} quickActionToolId={null} onQuickAction={jest.fn()} onTalkDirectly={jest.fn()}
      onCopy={jest.fn()} onSave={jest.fn()} onOpenSentAttachment={jest.fn()} turnImages={controls({ 'turn-3/ta-2': THUMB })} />);
    expect(within(screen.getByLabelText('Images sent with this message')).getAllByRole('button')).toHaveLength(1);
    expect(within(screen.getByLabelText('Message attachments')).getAllByRole('button').map((chip) => chip.textContent)).toEqual([' alice-ch8.md · 2,114 words']);
    expect(screen.getByText('Shared 2 attachments')).toBeTruthy();
  });

  it('keeps a missing image\'s place as a dashed tile with what the session knows', () => {
    render(<WorkshopTurnImages turnId="turn-3" attachments={[attachment('ta-2', meta('a'))]} controls={controls({ 'turn-3/ta-2': 'missing' })} />);
    const tile = screen.getByRole('button', { name: 'Image missing on this machine: PNG, 1568 by 1018. Show what is known of it.' });
    expect(tile.textContent).toBe('Image missingPNG · 1568×1018');
    expect(tile.querySelector('img')).toBeNull();
  });
});

describe('useWorkshopImageViewer', () => {
  const images: WorkshopViewerImage[] = [
    { ref: { turnId: 'turn-3', artifactId: 'ta-2' }, image: meta('a') },
    { ref: { turnId: 'turn-3', artifactId: 'ta-3' }, image: meta('b') }
  ];
  const mount = () => {
    const hook = renderHook(() => useWorkshopImageViewer());
    act(() => hook.result.current.handleSessionState(roomState(5)));
    return hook;
  };
  const content = (requestId: string, payload: Record<string, unknown>) =>
    ({ type: MessageType.WORKSHOP_IMAGE_CONTENT, source: 'extension.workshop', timestamp: 2, payload: { requestId, roomRevision: 5, ...payload } }) as never;

  it('asks for the image on screen, and takes only the pending answer', () => {
    const { result } = mount();
    act(() => result.current.open(images, 0, 'sent'));
    const [first] = posts(MessageType.WORKSHOP_REQUEST_IMAGE);
    expect(first.payload).toEqual({ requestId: expect.any(String), roomRevision: 5, image: images[0].ref });
    act(() => result.current.step(1));
    const second = posts(MessageType.WORKSHOP_REQUEST_IMAGE)[1];
    expect(second.payload.image).toEqual(images[1].ref);
    act(() => result.current.handleContent(content(first.payload.requestId, { dataUrl: 'data:image/png;base64,AAAA' })));
    expect(result.current.viewer?.content).toBeUndefined();
    act(() => result.current.handleContent(content(second.payload.requestId, { missing: true })));
    expect(result.current.viewer).toMatchObject({ index: 1, content: { missing: true } });
    expect(result.current.persistedState).toEqual({});
  });

  it('opens the file in an editor tab, says when it could not, and closes for another room', () => {
    const { result } = mount();
    act(() => result.current.open(images, 1, 'staged'));
    act(() => result.current.openInEditor());
    const [open] = posts(MessageType.WORKSHOP_OPEN_IMAGE_FILE);
    expect(open.payload).toEqual({ requestId: expect.any(String), roomRevision: 5, image: images[1].ref });
    act(() => result.current.handleFileOpened({ type: MessageType.WORKSHOP_IMAGE_FILE_OPENED, source: 'extension.workshop', timestamp: 3,
      payload: { requestId: open.payload.requestId, roomRevision: 5, opened: false } } as never));
    expect(result.current.viewer?.openFailed).toBe(true);
    act(() => result.current.handleSessionState(roomState(6)));
    expect(result.current.viewer).toBeUndefined();
  });
});

describe('WorkshopImageViewer', () => {
  const controls = (viewer: UseWorkshopImageViewerReturn['viewer']): UseWorkshopImageViewerReturn => ({
    viewer, open: jest.fn(), step: jest.fn(), close: jest.fn(), openInEditor: jest.fn(),
    handleContent: jest.fn(), handleFileOpened: jest.fn(), handleSessionState: jest.fn(), persistedState: {}
  });
  const two: WorkshopViewerImage[] = [
    { ref: { turnId: 'turn-3', artifactId: 'ta-2' }, image: meta('a') },
    { ref: { turnId: 'turn-3', artifactId: 'ta-3' }, image: meta('b') }
  ];

  it('shows the sent image fitted to the sheet, its facts, and steps on the buttons and the arrow keys', () => {
    const c = controls({ images: two, index: 1, origin: 'sent', content: { dataUrl: 'data:image/png;base64,AAAA' } });
    render(<WorkshopImageViewer viewer={c} />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Sent attachment · Image 2 of 2')).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: 'Image' })).toBeTruthy();
    expect(within(dialog).getByText('The image as it was sent with this message.')).toBeTruthy();
    expect(within(dialog).getByRole('img', { name: 'The image sent with this message: PNG, 1568 by 1018' }).getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(within(dialog).getByText('PNG · 1568×1018 · 0.4 MB · scaled for sending, from 3024×1964')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Previous image' }));
    expect(c.step).toHaveBeenCalledWith(-1);
    fireEvent.keyDown(within(dialog).getByRole('img'), { key: 'ArrowRight' });
    expect(c.step).toHaveBeenCalledWith(1);
    fireEvent.click(within(dialog).getByRole('button', { name: /Open in editor tab/ }));
    expect(c.openInEditor).toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(c.close).toHaveBeenCalled();
  });

  it('says it is loading, then what the session knows of a missing file and where it would be', () => {
    const { rerender } = render(<WorkshopImageViewer viewer={controls({ images: two.slice(0, 1), index: 0, origin: 'sent' })} />);
    expect(screen.getByRole('status').textContent).toContain('Loading the image…');
    rerender(<WorkshopImageViewer viewer={controls({ images: two.slice(0, 1), index: 0, origin: 'sent', content: { missing: true } })} />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('This image’s file isn’t on this machine.')).toBeTruthy();
    const alert = within(dialog).getByRole('alert');
    expect(alert.textContent).toContain('The session remembers a PNG image, 1568×1018, but its file isn\'t here.');
    expect(alert.querySelector('code')!.textContent).toBe('prose-minion/sessions/assets/');
    expect(within(dialog).queryByRole('button', { name: /Open in editor tab/ })).toBeNull();
    expect(within(dialog).getByText('PNG · 1568×1018')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Previous image' })).toBeNull();
  });

  it('keeps the image and the button that has the focus when Open in editor tab could not open it (PR #449 P3-6)', () => {
    const shown = { images: two.slice(0, 1), index: 0, origin: 'sent' as const, content: { dataUrl: 'data:image/png;base64,AAAA' } };
    const { rerender } = render(<WorkshopImageViewer viewer={controls(shown)} />);
    const open = screen.getByRole('button', { name: /Open in editor tab/ });
    open.focus();
    rerender(<WorkshopImageViewer viewer={controls({ ...shown, openFailed: true })} />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('img')).toBeTruthy();
    expect(within(dialog).getByText('The image as it was sent with this message.')).toBeTruthy();
    expect(within(dialog).getByRole('status').textContent).toContain('The image couldn’t be opened in an editor tab. Try again.');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: /Open in editor tab/ }));
  });

  it('names a staged image as the message\'s, and draws nothing from anything but a raster data URL', () => {
    render(<WorkshopImageViewer viewer={controls({ images: two.slice(0, 1), index: 0, origin: 'staged', content: { dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' } })} />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Message attachment')).toBeTruthy();
    expect(within(dialog).queryByRole('img')).toBeNull();
    expect(within(dialog).getByRole('alert').textContent).toContain('Remove the image to send.');
  });
});
