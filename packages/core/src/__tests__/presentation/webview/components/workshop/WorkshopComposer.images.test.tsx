/**
 * @jest-environment jsdom
 */

/**
 * Images above the Workshop composer (ADR 2026-12-09 D3, D11; design C1–C15,
 * C26–C28): the pill, the pill of one on its way in, the line under the
 * pills, Attach image…, a paste of images alone, a drop, and Send while the
 * room's model can't see the images.
 */

import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { WorkshopComposer } from '@components/workshop/WorkshopComposer';
import type { WorkshopComposerImageControls } from '@components/workshop/WorkshopComposerImages';
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR, type WorkshopMessageAttachmentSnapshot } from '@messages';

const THUMB = 'data:image/webp;base64,UklGRg==';
const image = (id: string, extra: Partial<NonNullable<WorkshopMessageAttachmentSnapshot['image']>> = {}): WorkshopMessageAttachmentSnapshot => ({
  id, label: 'Image', words: 0,
  image: { asset: 'a'.repeat(64), format: 'png', width: 1200, height: 800, bytes: 1_887_437, ...extra }
});

function renderComposer(
  images: Partial<WorkshopComposerImageControls> = {},
  attachments: WorkshopMessageAttachmentSnapshot[] = [],
  overrides: { canMessage?: boolean } = {}
) {
  const controls: WorkshopComposerImageControls = {
    adding: 0, thumbnails: {}, sentImages: 0,
    addFiles: jest.fn(), pick: jest.fn(), dismissLine: jest.fn(), refuseLocked: jest.fn(), onChooseModel: jest.fn(),
    model: { label: 'Claude Sonnet 5.5', seesImages: true },
    ...images
  };
  const props = {
    canMessage: true, scope: 'excerpt' as const, hasExcerpt: true, roomHasMemory: false, onAddExcerpt: jest.fn(),
    hasConversation: true, windowStats: { usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }, openrouter: null },
    recipientLabel: 'Jill', isRunning: false, sessionReady: true,
    conversationBehavior: { ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR }, writerProfileShared: false,
    messageAttachments: attachments, images: controls,
    onSend: jest.fn(), onCancel: jest.fn(), onOpenContext: jest.fn(), onAttachToMessage: jest.fn(),
    onRemoveMessageAttachment: jest.fn(), onOpenTools: jest.fn(), onOpenWidgets: jest.fn(), onOpenConversationSettings: jest.fn(),
    ...overrides
  };
  render(<WorkshopComposer {...props} />);
  return { ...props, controls };
}

/** What the tray above the composer says as a status: an image on its way in, a line, a note. */
const trayStatuses = () => Array.from(document.querySelectorAll('.pm-ws-comp-attachments [role="status"]')) as HTMLElement[];

describe('images above the Workshop composer', () => {
  it('draws a staged image as a group with its thumbnail, "Image", and its format and size, never a file name', () => {
    renderComposer({ thumbnails: { 'ta-1': THUMB } }, [image('ta-1', { scaledFrom: { width: 3024, height: 2016 } })]);
    const pill = screen.getByRole('group', { name: 'Attachment: Image, PNG, 1200 by 800' });
    expect(within(pill).getByText('Image')).toBeTruthy();
    expect(within(pill).getByText('PNG · 1200×800 · scaled')).toBeTruthy();
    expect(pill.getAttribute('title')).toBe('Image · PNG · 1200×800 · 1.8 MB\nScaled for sending, from 3024×2016.\nRides the next message only.');
    const thumbnail = pill.querySelector('img')!;
    expect(thumbnail.getAttribute('src')).toBe(THUMB);
    expect(thumbnail.getAttribute('alt')).toBe('');
  });

  it('opens the viewer from a staged image\'s thumbnail', () => {
    const onView = jest.fn();
    renderComposer({ thumbnails: { 'ta-1': THUMB }, onView }, [image('ta-1')]);
    fireEvent.click(screen.getByRole('button', { name: 'View the image: PNG, 1200 by 800' }));
    expect(onView).toHaveBeenCalledWith('ta-1');
  });

  it('draws no picture from anything but a raster data URL, and the missing tile when the file is gone', () => {
    renderComposer({ thumbnails: { 'ta-1': 'data:image/svg+xml;base64,PHN2Zz4=', 'ta-2': 'missing' } }, [image('ta-1'), image('ta-2', { asset: 'b'.repeat(64) })]);
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByRole('group', { name: 'Attachment: Image missing, PNG, 1200 by 800' })).toBeTruthy();
  });

  it('removes an image with its ×, clearing the line', () => {
    const { onRemoveMessageAttachment, controls } = renderComposer({ line: { text: 'Not attached. That image couldn\'t be read.' } }, [image('ta-1')]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove the image from this message' }));
    expect(onRemoveMessageAttachment).toHaveBeenCalledWith('ta-1');
    expect(controls.dismissLine).toHaveBeenCalled();
  });

  it('shows an image on its way in, and keeps Send off until it settles', () => {
    renderComposer({ adding: 1 });
    expect(trayStatuses().map((status) => status.textContent)).toEqual(['Adding image…']);
    fireEvent.change(screen.getByRole('textbox', { name: 'Message Jill' }), { target: { value: 'Does this match?' } });
    expect((screen.getByRole('button', { name: 'Send message to Jill' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('says a refusal on a line of its own, its lead in bold, with a × that dismisses it', () => {
    const { controls } = renderComposer({ line: { text: '2 of 5 images weren\'t attached: 1 was over 10 MB, and a message can carry 4.' } });
    const line = screen.getByRole('alert');
    expect(line.querySelector('b')!.textContent).toBe('2 of 5 images weren\'t attached:');
    fireEvent.click(within(line).getByRole('button', { name: 'Dismiss' }));
    expect(controls.dismissLine).toHaveBeenCalled();
  });

  it('offers the model browser on a send refused for the model', () => {
    const { controls } = renderComposer({ line: { text: 'Not sent. Llama can\'t see images. Choose a model that can, or remove the image, and send again.', chooseModel: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Choose a model…' }));
    expect(controls.onChooseModel).toHaveBeenCalled();
  });

  it('keeps Send off but focusable while the room\'s model can\'t see the staged image, described by the line', () => {
    const { onSend, controls } = renderComposer({ model: { label: 'Llama 3.3 70B', seesImages: false } }, [image('ta-1')]);
    const [line] = trayStatuses();
    expect(line.textContent).toContain('Llama 3.3 70B can\'t see images. Choose a model that can, or remove the image, to send.');
    const send = screen.getByRole('button', { name: 'Send message to Jill' }) as HTMLButtonElement;
    expect(send.disabled).toBe(false);
    expect(send.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(send.getAttribute('aria-describedby')!)!.textContent).toContain('can\'t see images.');
    fireEvent.click(send);
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.click(within(line).getByRole('button', { name: 'Choose a model…' }));
    expect(controls.onChooseModel).toHaveBeenCalled();
  });

  it('keeps Send described by why it won\'t send while another line takes the place under the pills (PR #449 P3-6)', () => {
    renderComposer({
      model: { label: 'Llama 3.3 70B', seesImages: false },
      line: { text: 'Not attached. That image is over 10 MB, the most an image can be.' }
    }, [image('ta-1')]);
    expect(screen.getByRole('alert').textContent).toContain('over 10 MB');
    const send = screen.getByRole('button', { name: 'Send message to Jill' });
    expect(send.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(send.getAttribute('aria-describedby')!)!.textContent).toContain('Llama 3.3 70B can\'t see images.');
  });

  it('says nothing before the send when the catalog can\'t tell: the host decides', () => {
    renderComposer({ model: { label: 'Custom model' } }, [image('ta-1')]);
    expect(trayStatuses()).toEqual([]);
    expect((screen.getByRole('button', { name: 'Send message to Jill' }) as HTMLButtonElement).getAttribute('aria-disabled')).toBeNull();
  });

  it('notes quietly when the conversation holds images its model can\'t see', () => {
    renderComposer({ model: { label: 'Llama 3.3 70B', seesImages: false }, sentImages: 3 });
    expect(trayStatuses()[0].textContent).toBe('Llama 3.3 70B can\'t see the 3 images in this conversation. It\'s told what was attached.');
  });

  it('puts Attach image… second in the + menu', () => {
    const { controls } = renderComposer();
    fireEvent.click(screen.getByRole('button', { name: 'Add context' }));
    const items = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(items).toEqual([
      'Attach to this messagerides one message, then becomes history',
      'Attach image…rides one message; or paste or drop one',
      'Add to standing contextstays attached for the whole session'
    ]);
    fireEvent.click(screen.getAllByRole('menuitem')[1]);
    expect(controls.pick).toHaveBeenCalled();
  });

  it('stages a paste of images alone, and leaves a paste with text to the textarea', () => {
    const { controls } = renderComposer();
    const textarea = screen.getByRole('textbox', { name: 'Message Jill' });
    const png = new File([new Uint8Array([0x89, 0x50])], 'image.png', { type: 'image/png' });
    fireEvent.paste(textarea, { clipboardData: { getData: () => '', files: [png] } });
    expect(controls.addFiles).toHaveBeenCalledWith([png]);
    (controls.addFiles as jest.Mock).mockClear();
    fireEvent.paste(textarea, { clipboardData: { getData: () => 'A1\tB1', files: [png] } });
    expect(controls.addFiles).not.toHaveBeenCalled();
  });

  it('says why a paste of images took nothing while the composer is locked (PR #449 P3-6)', () => {
    const { controls } = renderComposer({}, [], { canMessage: false });
    const textarea = screen.getByRole('textbox', { name: 'Message Jill' });
    const png = new File([new Uint8Array([0x89, 0x50])], 'image.png', { type: 'image/png' });
    fireEvent.paste(textarea, { clipboardData: { getData: () => '', files: [png, png] } });
    expect(controls.addFiles).not.toHaveBeenCalled();
    expect(controls.refuseLocked).toHaveBeenCalledWith(2);
  });

  it('becomes a drop target while files are held over it, and hands the dropped files in', () => {
    const { controls } = renderComposer();
    const wrap = document.querySelector('.pm-ws-composer-wrap')!;
    const png = new File([new Uint8Array([1])], 'map.png', { type: 'image/png' });
    act(() => { fireEvent.dragEnter(wrap, { dataTransfer: { types: ['Files'], files: [png] } }); });
    expect(wrap.classList.contains('is-drop-target')).toBe(true);
    expect(screen.getByText('Drop to attach the image to this message')).toBeTruthy();
    act(() => { fireEvent.drop(wrap, { dataTransfer: { types: ['Files'], files: [png] } }); });
    expect(controls.addFiles).toHaveBeenCalledWith([png]);
    expect(wrap.classList.contains('is-drop-target')).toBe(false);
    act(() => { fireEvent.dragEnter(wrap, { dataTransfer: { types: ['text/plain'], files: [] } }); });
    expect(wrap.classList.contains('is-drop-target')).toBe(false);
  });
});
