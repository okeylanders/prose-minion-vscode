/**
 * The model gate for a send that carries images (ADR 2026-12-09 D9): unknown
 * means no, a tool reads text only, and a staged image whose file is gone
 * refuses its own send. Each refusal comes before dispatch, rides the send's
 * acknowledgement, consumes no pill and sends nothing.
 */

import { MessageType, type WorkshopImageAttachmentMeta } from '@messages';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { workshopImageAttachmentInput } from '@/application/services/workshop/WorkshopImageAttachment';
import { WorkshopImageAssetStore, workshopImageAssetId } from '@/infrastructure/storage/WorkshopImageAssetStore';
import { createWorkshopRouteTestHarness, type WorkshopRouteTestHarnessOptions } from './WorkshopRouteTestHarness';
import { MemoryFileSystem } from '../../../../mocks/MemoryFileSystem';
import { pngBytes, webpBytes } from '../../../../mocks/workshopImageBytes';
import { WORKSHOP_TEST_MODEL, seedImageCatalog } from '../../../../mocks/workshopImageCatalog';

const FOLDER = '/workspace/alice/prose-minion/sessions/assets';
const IMAGE = pngBytes(1200, 800);

async function storeWithImage() {
  const fs = new MemoryFileSystem();
  const store = new WorkshopImageAssetStore(fs, { imageAssetsFolder: () => ({ available: true, directory: FOLDER, root: '/workspace/alice' }) },
    { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() });
  const written = await store.write({ format: 'png', bytes: IMAGE, thumbnail: webpBytes(256, 171) });
  if (!written.ok) { throw new Error(written.fault); }
  const meta: WorkshopImageAttachmentMeta = { asset: written.asset, format: 'png', width: 1200, height: 800, bytes: IMAGE.length };
  return { fs, store, meta };
}

async function room(options: WorkshopRouteTestHarnessOptions = {}) {
  const { fs, store, meta } = await storeWithImage();
  const h = createWorkshopRouteTestHarness({ imageAssets: store, ...options });
  await h.pin();
  const staged = h.session.addMessageAttachment(workshopImageAttachmentInput(meta));
  if (!staged.ok) { throw new Error(staged.reason); }
  const send = (text = 'Does Alice\'s map match chapter one?') => h.handler.handleSendMessage({
    type: MessageType.WORKSHOP_SEND_MESSAGE, source: 'webview.workshop', timestamp: 1,
    payload: { text, roomRevision: h.session.readRoomRevision(), submissionId: 'send-1' }
  });
  const acknowledgement = () => h.posted(MessageType.WORKSHOP_SEND_ACKNOWLEDGED).at(-1)?.payload;
  const dispatched = () => h.service.startWorkshopPersonaConversation.mock.calls.length + h.service.continueConversation.mock.calls.length;
  return { ...h, fs, meta, attachmentId: staged.attachment.id, send, acknowledgement, dispatched };
}

afterEach(() => OpenRouterModels.clearCache());

describe('the image gate before dispatch (ADR 2026-12-09 D9)', () => {
  it('refuses a model the catalog says can\'t see images, in words naming it, and keeps the pill', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: false });
    const h = await room();
    await h.send();
    expect(h.acknowledgement()).toEqual({
      submissionId: 'send-1', roomRevision: expect.any(Number), accepted: false,
      refusal: {
        code: 'model-cannot-see-images',
        message: `Not sent. ${OpenRouterModels.getDisplayName(WORKSHOP_TEST_MODEL) ?? WORKSHOP_TEST_MODEL} can't see images. `
          + 'Choose a model that can, or remove the image, and send again.'
      }
    });
    expect(h.dispatched()).toBe(0);
    expect(h.session.collectMessageAttachments().map((attachment) => attachment.id)).toEqual([h.attachmentId]);
    expect(h.session.readRoomLedger().filter((turn) => turn.role === 'user')).toEqual([]);
    // The words ride the acknowledgement; no second error line is posted.
    expect(h.posted(MessageType.ERROR)).toEqual([]);
  });

  it('refuses when the catalog can\'t say: unknown means no', async () => {
    const h = await room();
    await h.send();
    expect(h.acknowledgement()?.refusal?.code).toBe('model-images-unknown');
    expect(h.acknowledgement()?.refusal?.message).toContain('the model list didn\'t load');
    expect(h.dispatched()).toBe(0);
  });

  it('refuses a message addressed to an analysis tool while it carries an image (P12)', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true });
    const h = await room();
    await h.runProse();
    h.session.setChatTarget({ kind: 'tool', toolId: 'prose' });
    const toolCalls = h.service.continueConversation.mock.calls.length;
    await h.send();
    expect(h.acknowledgement()?.refusal).toEqual({
      code: 'recipient-reads-text-only',
      message: 'Not sent. Prose reads text only. Remove the image, or message Jill instead.'
    });
    expect(h.service.continueConversation.mock.calls.length).toBe(toolCalls);
  });

  it('refuses a staged image whose file is gone, before anything else is checked', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true });
    const h = await room();
    h.fs.files.delete(`${FOLDER}/${workshopImageAssetId(IMAGE)}.png`);
    await h.send();
    expect(h.acknowledgement()?.refusal).toEqual({
      code: 'image-missing', message: 'Not sent. An image\'s file is no longer on this machine. Remove it to send.'
    });
    expect(h.dispatched()).toBe(0);
    expect(h.session.collectMessageAttachments()).toHaveLength(1);
  });

  it('keeps the error line and the draft restore for a send with no submission id', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: false });
    const h = await room();
    await h.handler.handleSendMessage({
      type: MessageType.WORKSHOP_SEND_MESSAGE, source: 'webview.workshop', timestamp: 1,
      payload: { text: 'Old client', roomRevision: h.session.readRoomRevision() }
    });
    expect(h.posted(MessageType.ERROR).at(-1)?.payload).toMatchObject({ message: expect.stringContaining('can\'t see images') });
    expect(h.posted(MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED).at(-1)?.payload).toMatchObject({ text: 'Old client' });
    expect(h.dispatched()).toBe(0);
  });

  it('sends to a model that sees images, with the content resolver beside the run\'s model', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true });
    const h = await room();
    await h.send();
    expect(h.acknowledgement()).toMatchObject({ accepted: true });
    const [, options] = h.service.startWorkshopPersonaConversation.mock.calls.at(-1)!;
    expect(options).toMatchObject({ model: WORKSHOP_TEST_MODEL, userContent: expect.any(Object) });
    const message = h.service.startWorkshopPersonaConversation.mock.calls.at(-1)![0].message as string;
    const parts = await options.userContent!.parts(message);
    expect(parts!.filter((part) => part.type === 'image')).toEqual([
      { type: 'image', mediaType: 'image/png', base64: Buffer.from(IMAGE).toString('base64') }
    ]);
    expect(parts!.map((part) => part.type === 'text' ? part.text : '').join('')).toContain(`<thread-artifact id="${h.attachmentId}" kind="image">`);
    expect(options.userContent!.extraTokens(message)).toBe(1280);
    expect(h.session.collectMessageAttachments()).toEqual([]);
  });
});

describe('the picture riding this send (ADR 2026-12-09 D6, D7)', () => {
  it('is sent as the picture while the run is in flight, before its artifact is recorded', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true });
    const h = await room();
    let during: readonly { type: string }[] | undefined;
    let recordedDuring: number | undefined;
    const reply = h.service.startWorkshopPersonaConversation.getMockImplementation();
    h.service.startWorkshopPersonaConversation.mockImplementationOnce(async (input, options) => {
      // What the client would build at dispatch: the room has not recorded this message's artifacts yet.
      recordedDuring = h.session.readRoomImageArtifacts().length;
      during = await options.userContent!.parts(input.message);
      return reply!(input, options);
    });
    await h.send();
    expect(recordedDuring).toBe(0);
    expect(during!.filter((part) => part.type === 'image')).toHaveLength(1);
    expect(h.session.readRoomImageArtifacts().map(({ artifactId }) => artifactId)).toEqual([h.attachmentId]);
  });
});

describe('the images a send captured (PR #449 P3-5)', () => {
  it('sends a pill removed while the send was prepared as its picture, never an unknown reference', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true });
    const h = await room();
    let during: readonly { type: string; text?: string }[] | undefined;
    const reply = h.service.startWorkshopPersonaConversation.getMockImplementation();
    h.service.startWorkshopPersonaConversation.mockImplementationOnce(async (input, options) => {
      // The writer's × lands after the send captured its attachments and before the resolver first reads.
      h.session.removeMessageAttachment(h.attachmentId);
      during = await options.userContent!.parts(input.message);
      return reply!(input, options);
    });
    await h.send();
    expect(during!.filter((part) => part.type === 'image')).toHaveLength(1);
    expect(during!.some((part) => part.text?.includes('can\'t be shown'))).toBe(false);
  });
});

describe('a run that carries no staged attachments (ADR 2026-12-09 P15)', () => {
  it('never counts the staged images, so they take nothing from the request\'s bytes', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true });
    const h = await room();
    await h.runProse();
    // The image is still staged: the tool run's synthesis does not carry it.
    expect(h.session.collectMessageAttachments()).toHaveLength(1);
    const [, , synthesis] = h.service.continueConversation.mock.calls.find(([conversationId]) => conversationId !== 'tool-conv')
      ?? [undefined, undefined, h.service.startWorkshopPersonaConversation.mock.calls.at(-1)![1]];
    const marker = `<workshop-image ref="${h.attachmentId}"/>`;
    expect(synthesis!.userContent!.extraTokens(marker)).toBe(0);
    expect(await synthesis!.userContent!.parts(marker)).toEqual([{ type: 'text', text: 'An image the writer attached; it can\'t be shown.' }]);
  });
});

describe('every run over a persona\'s conversation carries the resolver (ADR 2026-12-09 D7)', () => {
  it('passes it to the host\'s start and continuation, a guest\'s start and continuation, and a tool run\'s synthesis', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true });
    const h = await room();
    await h.send('First, with the map.');
    await h.send('And again.');
    await h.router.route({ type: MessageType.WORKSHOP_INVITE_GUEST, source: 'webview.workshop', timestamp: 1,
      payload: { personaId: 'margot', openingMessage: 'Margot, look with us.' } } as never);
    h.session.setChatTarget({ kind: 'personaGuest', personaId: 'margot' });
    await h.send('Margot, what do you see?');
    h.session.setChatTarget({ kind: 'host' });
    await h.runProse();
    const options = [
      ...h.service.startWorkshopPersonaConversation.mock.calls.map(([, streaming]) => streaming),
      ...h.service.startWorkshopGuestConversation.mock.calls.map(([, streaming]) => streaming),
      ...h.service.continueConversation.mock.calls
        // The prose tool's own sidecar is an instrument: it gets none (I8).
        .filter(([conversationId]) => conversationId !== 'tool-conv')
        .map(([, , streaming]) => streaming)
    ];
    expect([h.service.startWorkshopPersonaConversation.mock.calls.length, h.service.startWorkshopGuestConversation.mock.calls.length, options.length]).toEqual([1, 1, 5]);
    expect(options.every((streaming) => typeof streaming?.userContent?.parts === 'function')).toBe(true);
    expect(h.service.analyzeProse.mock.calls.every((call) => !JSON.stringify(call).includes('userContent'))).toBe(true);
  });
});

describe('an image reaches the other participant through room catch-up (PR #449 P2-3)', () => {
  const invite = (h: Awaited<ReturnType<typeof room>>) => h.router.route({ type: MessageType.WORKSHOP_INVITE_GUEST, source: 'webview.workshop', timestamp: 1,
    payload: { personaId: 'margot', openingMessage: 'Margot, join us.' } } as never);
  /** Every persona run's message and resolver, in order. */
  const runs = (h: Awaited<ReturnType<typeof room>>) => [
    ...h.service.startWorkshopPersonaConversation.mock.calls.map(([input, streaming]) => ({ message: input.message as string, streaming })),
    ...h.service.startWorkshopGuestConversation.mock.calls.map(([input, streaming]) => ({ message: (input as { message: string }).message, streaming })),
    ...h.service.continueConversation.mock.calls.map(([, message, streaming]) => ({ message: message as string, streaming }))
  ];

  /** The run that asked `ask`, its catch-up, and the parts its resolver sends. */
  const catchUpRun = async (h: Awaited<ReturnType<typeof room>>, ask: string) => {
    const run = runs(h).find(({ message }) => message.includes(ask) && message.includes('<workshop-room-catch-up>'));
    expect(run).toBeDefined();
    const catchUp = run!.message.slice(run!.message.indexOf('<workshop-room-catch-up>'), run!.message.indexOf('</workshop-room-catch-up>'));
    return { catchUp, parts: (await run!.streaming!.userContent!.parts(run!.message))! };
  };

  it('shows the host the picture the writer showed a guest', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true });
    const h = await room();
    await invite(h);
    h.session.setChatTarget({ kind: 'personaGuest', personaId: 'margot' });
    await h.send('Margot, look at the map.');
    h.session.setChatTarget({ kind: 'host' });
    await h.send('Jill, and you?');
    const { catchUp, parts } = await catchUpRun(h, 'Jill, and you?');
    expect(catchUp).toContain(`<workshop-image ref="${h.attachmentId}"/>`);
    expect(catchUp).not.toContain('&lt;workshop-image');
    expect(parts.filter((part) => part.type === 'image')).toEqual([
      { type: 'image', mediaType: 'image/png', base64: Buffer.from(IMAGE).toString('base64') }
    ]);
  });

  it('shows a joined guest the picture the writer showed the host', async () => {
    await seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true });
    const h = await room();
    await invite(h);
    // The invite turns the composer to the guest; the writer turns it back.
    h.session.setChatTarget({ kind: 'host' });
    await h.send('Jill, look at the map.');
    h.session.setChatTarget({ kind: 'personaGuest', personaId: 'margot' });
    await h.send('Margot, and you?');
    const { catchUp, parts } = await catchUpRun(h, 'Margot, and you?');
    expect(catchUp).toContain(`<workshop-image ref="${h.attachmentId}"/>`);
    expect(catchUp).not.toContain('&lt;workshop-image');
    expect(parts.filter((part) => part.type === 'image')).toHaveLength(1);
  });
});
