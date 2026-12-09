import { MessageType, type WorkshopImageResultPayload, type WorkshopStageImageItem } from '@messages';
import { createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';
import { workshopImageAssetId } from '@/infrastructure/storage/WorkshopImageAssetStore';
import { WorkshopImageStagedFiles } from '@/application/services/workshop/images/WorkshopImageStagedFiles';
import type { WorkshopImageAssetsFolder } from '@/infrastructure/storage/WorkshopImageAssetStore';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { WORKSHOP_TEST_MODEL, seedImageCatalog } from '../../../../mocks/workshopImageCatalog';
import { gifBytes, pngBytes, webpBytes } from '../../../../mocks/workshopImageBytes';

/** A store that keeps files in memory, by the same names the real one would give them. */
function fakeAssets(folder: WorkshopImageAssetsFolder = { available: true, directory: '/workspace/alice/prose-minion/sessions/assets', root: '/workspace/alice' }) {
  const files = new Map<string, { bytes: Uint8Array; thumbnail: Uint8Array }>();
  let holdWrite: Promise<void> | undefined;
  const assets = {
    files,
    holdNextWrite(until: Promise<void>) { holdWrite = until; },
    availability: jest.fn(() => folder),
    write: jest.fn(async ({ bytes, thumbnail }: { bytes: Uint8Array; thumbnail: Uint8Array }) => {
      const waiting = holdWrite;
      holdWrite = undefined;
      await waiting;
      const asset = workshopImageAssetId(bytes);
      const created = !files.has(asset);
      files.set(asset, { bytes, thumbnail });
      return { ok: true as const, asset, created };
    }),
    read: jest.fn(async (asset: string) => {
      const file = files.get(asset);
      return file ? { ok: true as const, bytes: file.bytes } : { ok: false as const, fault: 'missing' as const };
    }),
    readThumbnail: jest.fn(async (asset: string) => {
      const file = files.get(asset);
      return file ? { ok: true as const, bytes: file.thumbnail } : { ok: false as const, fault: 'missing' as const };
    }),
    remove: jest.fn(async (asset: string) => (files.delete(asset) ? 'removed' as const : 'missing' as const)),
    readPicked: jest.fn(),
    locate: jest.fn(async (asset: string) => files.has(asset)
      ? { ok: true as const, path: `/workspace/alice/prose-minion/sessions/assets/${asset}.png` }
      : { ok: false as const, fault: 'missing' as const })
  };
  return assets;
}

function item(width = 1200, height = 800, filler = 1, original = { width, height }): WorkshopStageImageItem {
  return { format: 'png', bytes: pngBytes(width, height, filler), thumbnail: webpBytes(256, 171), width, height, original };
}

/** One room; rooms of one window share its image files and its record of them. */
function room(folder?: WorkshopImageAssetsFolder, window?: { assets: ReturnType<typeof fakeAssets>; stagedFiles: WorkshopImageStagedFiles }) {
  const assets = window?.assets ?? fakeAssets(folder);
  const stagedFiles = window?.stagedFiles ?? new WorkshopImageStagedFiles();
  const h = createWorkshopRouteTestHarness({ imageAssets: assets, imageStagedFiles: stagedFiles });
  let sequence = 0;
  const stage = (images: unknown[], extra: Record<string, unknown> = {}) => h.router.route(message(MessageType.WORKSHOP_STAGE_IMAGE, {
    requestId: `stage-${(sequence += 1)}`, roomRevision: h.session.readRoomRevision(), images, ...extra
  }) as never);
  const result = (): WorkshopImageResultPayload => h.posted(MessageType.WORKSHOP_IMAGE_RESULT).at(-1)!.payload as WorkshopImageResultPayload;
  const pending = () => h.session.collectMessageAttachments();
  return { ...h, assets, stagedFiles, stage, result, pending };
}

beforeEach(() => seedImageCatalog({ [WORKSHOP_TEST_MODEL]: true }));
afterEach(() => OpenRouterModels.clearCache());

describe('WorkshopImageAttachmentHandler: the stage (ADR 2026-12-09 D3, D5)', () => {
  it('stages each image in order as a pill with its meta, and answers with what was staged', async () => {
    const h = room();
    await h.stage([item(1200, 800), item(1568, 1176, 2, { width: 4032, height: 3024 })]);
    const [first, second] = h.pending();
    expect(first.image).toEqual({ asset: workshopImageAssetId(item().bytes), format: 'png', width: 1200, height: 800, bytes: item().bytes.length });
    expect(second.image).toMatchObject({ width: 1568, height: 1176, scaledFrom: { width: 4032, height: 3024 } });
    expect(first).toMatchObject({ label: 'Image', words: 0, content: '' });
    expect(h.result()).toEqual({ requestId: 'stage-1', roomRevision: h.session.readRoomRevision(), staged: 2, refused: {} });
    expect(h.posted(MessageType.WORKSHOP_SESSION_STATE).length).toBeGreaterThan(0);
  });

  it('admits up to the bounds and counts the rest, with the webview\'s own refusals', async () => {
    const h = room();
    await h.stage([item(100, 100, 1), item(100, 100, 2), item(100, 100, 3)]);
    await h.stage([item(100, 100, 4), item(100, 100, 5)], { refused: { format: 1, bogus: 3, 'too-large': -1 } });
    expect(h.pending()).toHaveLength(4);
    expect(h.result()).toMatchObject({ staged: 1, refused: { format: 1, 'per-message': 1 } });
    // Only what was admitted is written.
    expect(h.assets.write).toHaveBeenCalledTimes(4);
  });

  it('keeps the conversation within twenty images, counting the sent ones', async () => {
    const h = room();
    jest.spyOn(h.session, 'readRoomImageArtifacts').mockReturnValue(Array.from({ length: 19 }, (_, index) => ({
      artifactId: `ta-${index + 1}`, image: { asset: `${index}`.padStart(64, 'c'), format: 'png' as const, width: 10, height: 10, bytes: 10 }
    })));
    await h.stage([item(100, 100, 1), item(100, 100, 2)]);
    expect(h.result()).toMatchObject({ staged: 1, refused: { 'per-room': 1 } });
  });

  it('takes the file a stage created with it when the message has no slot left (PR #449 P3-1)', async () => {
    const h = room();
    jest.spyOn(h.session, 'addMessageAttachment').mockReturnValue({ ok: false, reason: 'limit' });
    await h.stage([item()]);
    expect(h.result()).toMatchObject({ staged: 0, refused: { slots: 1 } });
    expect(h.assets.remove).toHaveBeenCalledWith(workshopImageAssetId(item().bytes), 'png');
    expect(h.assets.files.size).toBe(0);
  });

  it('is one pill for the same picture staged twice', async () => {
    const h = room();
    await h.stage([item()]);
    await h.stage([item()]);
    expect(h.pending()).toHaveLength(1);
    expect(h.result()).toMatchObject({ staged: 1, refused: {} });
  });

  it('refuses what it cannot verify: a size its header does not record, a scaled GIF, a bad thumbnail, no bytes', async () => {
    const h = room();
    const gif = { format: 'gif', bytes: gifBytes(300, 200), thumbnail: webpBytes(256, 171), width: 300, height: 200, original: { width: 600, height: 400 } };
    await h.stage([
      { ...item(), width: 1000 },
      gif,
      { ...item(100, 100, 7), thumbnail: pngBytes(100, 100) },
      { ...item(100, 100, 8), bytes: Array.from(pngBytes(100, 100, 8)) }
    ]);
    expect(h.pending()).toEqual([]);
    expect(h.result()).toMatchObject({ staged: 0, refused: { unreadable: 4 } });
    expect(h.assets.write).not.toHaveBeenCalled();
  });

  it('refuses a GIF, sent as it is, that holds more pixels than a scaled still (PR #449 P3-3)', async () => {
    const h = room();
    const size = { width: 2000, height: 1300 };
    await h.stage([{ format: 'gif', bytes: gifBytes(2000, 1300), thumbnail: webpBytes(256, 166), ...size, original: size }]);
    expect(h.result()).toMatchObject({ staged: 0, refused: { 'gif-too-many-pixels': 1 } });
    expect(h.assets.write).not.toHaveBeenCalled();
  });

  it('refuses everything for another room, and in a window with no project folder or several', async () => {
    const h = room();
    await h.router.route(message(MessageType.WORKSHOP_STAGE_IMAGE, {
      requestId: 'old', roomRevision: h.session.readRoomRevision() + 1, images: [item(), item(10, 10, 2)]
    }) as never);
    expect(h.result()).toMatchObject({ requestId: 'old', staged: 0, refused: { 'room-changed': 2 } });
    for (const reason of ['no-workspace', 'multi-root'] as const) {
      const other = room({ available: false, reason });
      await other.stage([item()]);
      expect(other.result()).toMatchObject({ staged: 0, refused: { [reason]: 1 } });
      expect(other.assets.write).not.toHaveBeenCalled();
    }
    expect(h.assets.write).not.toHaveBeenCalled();
  });

  it('refuses a stage while a session save or replacement is pending, in the stage\'s own answer', async () => {
    const h = room();
    (h.persistence.isSessionOperationPending as jest.Mock).mockReturnValue(true);
    await h.stage([item()]);
    expect(h.result()).toMatchObject({ staged: 0, refused: { 'room-busy': 1 } });
  });

  it('drops an image whose room was replaced during its write, and takes the new file with it', async () => {
    const h = room();
    let release!: () => void;
    h.assets.holdNextWrite(new Promise<void>((resolve) => { release = resolve; }));
    const revision = h.session.readRoomRevision();
    const spy = jest.spyOn(h.session, 'readRoomRevision');
    const staging = h.stage([item()]);
    await Promise.resolve();
    spy.mockReturnValue(revision + 1);
    release();
    await staging;
    expect(h.pending()).toEqual([]);
    expect(h.result()).toMatchObject({ staged: 0, refused: { 'room-changed': 1 } });
    expect(h.assets.files.size).toBe(0);
  });

  it('holds a send that arrives during the stage until the image is on the message', async () => {
    const h = room();
    await h.pin();
    let release!: () => void;
    h.assets.holdNextWrite(new Promise<void>((resolve) => { release = resolve; }));
    const staging = h.stage([item()]);
    const sending = h.handler.handleSendMessage({
      type: MessageType.WORKSHOP_SEND_MESSAGE, source: 'webview.workshop', timestamp: 1,
      payload: { text: 'Does the map match?', roomRevision: h.session.readRoomRevision() }
    });
    await Promise.resolve();
    expect(h.service.startWorkshopPersonaConversation).not.toHaveBeenCalled();
    release();
    await Promise.all([staging, sending]);
    const writer = h.session.readRoomLedger().filter((turn) => turn.role === 'user').at(-1)!;
    expect(writer.messageAttachments?.[0]).toMatchObject({ label: 'Image', image: { format: 'png' } });
  });

  it('logs counts and outcomes, never an asset\'s hash', async () => {
    const h = room();
    await h.stage([item()]);
    const lines = (h.log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line)).join('\n');
    expect(lines).toContain('Images staged (staged=1, refused=0, offered=1)');
    expect(lines).not.toContain(workshopImageAssetId(item().bytes));
  });
});

describe('WorkshopImageAttachmentHandler: a removed pill\'s file (ADR 2026-12-09 P10)', () => {
  const remove = (h: ReturnType<typeof room>, id: string) =>
    h.router.route(message(MessageType.WORKSHOP_REMOVE_MESSAGE_ATTACHMENT, { id }) as never);
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  it('takes the file a never-sent pill\'s stage created', async () => {
    const h = room();
    await h.stage([item()]);
    await remove(h, h.pending()[0].id);
    await flush();
    expect(h.assets.remove).toHaveBeenCalledWith(workshopImageAssetId(item().bytes), 'png');
    expect(h.assets.files.size).toBe(0);
  });

  it('leaves a file the stage found already there, one that was sent, and one another room holds', async () => {
    const reused = room();
    reused.assets.files.set(workshopImageAssetId(item().bytes), { bytes: item().bytes, thumbnail: item().thumbnail });
    await reused.stage([item()]);
    await remove(reused, reused.pending()[0].id);

    const sent = room();
    await sent.stage([item()]);
    sent.stagedFiles.noteSent([workshopImageAssetId(item().bytes)]);
    await remove(sent, sent.pending()[0].id);

    const held = room();
    await held.stage([item()]);
    held.stagedFiles.hold((asset) => asset === workshopImageAssetId(item().bytes));
    await remove(held, held.pending()[0].id);

    await flush();
    for (const h of [reused, sent, held]) {
      expect(h.assets.remove).not.toHaveBeenCalled();
      expect(h.assets.files.size).toBe(1);
    }
  });

  it('marks the images a send carries as sent, before any reply', async () => {
    const h = room();
    await h.pin();
    await h.stage([item()]);
    await h.handler.handleSendMessage({
      type: MessageType.WORKSHOP_SEND_MESSAGE, source: 'webview.workshop', timestamp: 1,
      payload: { text: 'Look at this.', roomRevision: h.session.readRoomRevision() }
    });
    expect(h.stagedFiles.noteCreated(workshopImageAssetId(item().bytes))).toBeUndefined();
  });

  describe('a stage\'s file belongs to its own pill, in its own room (PR #449 P2-1)', () => {
    const asset = workshopImageAssetId(item().bytes);

    it('keeps the file of a closed room\'s unsent pill when another room stages and removes the same picture', async () => {
      const first = room();
      await first.stage([item()]);
      // The tab closes with the pill unsent: its saved session keeps the pill, and no open room holds it.
      first.handler.dispose();
      const second = room(undefined, first);
      await second.stage([item()]);
      await remove(second, second.pending()[0].id);
      await flush();
      expect(first.assets.remove).not.toHaveBeenCalled();
      expect(first.assets.files.has(asset)).toBe(true);
    });

    it('keeps it when the same tab opens another session and stages the picture again', async () => {
      const h = room();
      await h.stage([item()]);
      // New, Open or a reload replaces the room; the unsent pill lives on in the saved session.
      h.session.reset();
      await h.stage([item()]);
      await remove(h, h.pending()[0].id);
      await flush();
      expect(h.assets.remove).not.toHaveBeenCalled();
      expect(h.assets.files.has(asset)).toBe(true);
    });

    it('keeps a file another open room holds, and never lets a room that found it there take it', async () => {
      const first = room();
      await first.stage([item()]);
      const second = room(undefined, first);
      await second.stage([item()]);
      // The other open room holds it: kept.
      await remove(first, first.pending()[0].id);
      await flush();
      expect(first.assets.files.has(asset)).toBe(true);
      // The second room's stage found it there: never its to take.
      await remove(second, second.pending()[0].id);
      await flush();
      expect(first.assets.remove).not.toHaveBeenCalled();
    });
  });
});

describe('WorkshopImageAttachmentHandler: thumbnails (ADR 2026-12-09 D10)', () => {
  const ask = (h: ReturnType<typeof room>, images: unknown[], roomRevision = h.session.readRoomRevision()) =>
    h.router.route(message(MessageType.WORKSHOP_REQUEST_IMAGE_THUMBNAILS, { requestId: 'thumbs-1', roomRevision, images }) as never);

  it('answers a staged and a sent image by reference, as data URLs, and a stranger as missing', async () => {
    const h = room();
    await h.pin();
    await h.stage([item(1200, 800, 1)]);
    await h.handler.handleSendMessage({
      type: MessageType.WORKSHOP_SEND_MESSAGE, source: 'webview.workshop', timestamp: 1,
      payload: { text: 'First.', roomRevision: h.session.readRoomRevision() }
    });
    const writer = h.session.readRoomLedger().filter((turn) => turn.role === 'user').at(-1)!;
    const sentId = writer.messageAttachments![0].id;
    await h.stage([item(800, 800, 2)]);
    const stagedId = h.pending()[0].id;
    await ask(h, [{ attachmentId: stagedId }, { turnId: writer.id, artifactId: sentId }, { attachmentId: 'ta-99' }]);
    const answer = h.posted(MessageType.WORKSHOP_IMAGE_THUMBNAILS).at(-1)!.payload as { thumbnails: Array<{ dataUrl?: string; missing?: true }> };
    const expected = `data:image/webp;base64,${Buffer.from(webpBytes(256, 171)).toString('base64')}`;
    expect(answer.thumbnails).toEqual([
      { ref: { attachmentId: stagedId }, dataUrl: expected },
      { ref: { turnId: writer.id, artifactId: sentId }, dataUrl: expected },
      { ref: { attachmentId: 'ta-99' }, missing: true }
    ]);
  });

  it('answers nothing for another room, and says a file that does not read is missing', async () => {
    const h = room();
    await h.stage([item()]);
    const id = h.pending()[0].id;
    await ask(h, [{ attachmentId: id }], h.session.readRoomRevision() + 1);
    expect(h.posted(MessageType.WORKSHOP_IMAGE_THUMBNAILS)).toEqual([]);
    h.assets.files.clear();
    await ask(h, [{ attachmentId: id }]);
    expect(h.posted(MessageType.WORKSHOP_IMAGE_THUMBNAILS).at(-1)!.payload).toMatchObject({ thumbnails: [{ ref: { attachmentId: id }, missing: true }] });
  });
});

describe('WorkshopImageAttachmentHandler: Attach image… (ADR 2026-12-09 D3)', () => {
  const pick = (h: ReturnType<typeof room>) => h.router.route(message(MessageType.WORKSHOP_PICK_IMAGE, {
    requestId: 'pick-1', roomRevision: h.session.readRoomRevision()
  }) as never);
  const prepared = (h: ReturnType<typeof room>) => h.posted(MessageType.WORKSHOP_PREPARE_IMAGE).at(-1)!.payload;
  const picker = (h: ReturnType<typeof room>) => jest.spyOn(h.shell, 'pickFile');

  it('hands the picked file\'s bytes to the webview, filtered to the four formats', async () => {
    const h = room();
    const pickFile = picker(h).mockResolvedValue({ fsPath: '/home/alice/garden-map.png', uri: 'file:///home/alice/garden-map.png' });
    h.assets.readPicked.mockResolvedValue({ ok: true, format: 'png', bytes: item().bytes });
    await pick(h);
    expect(pickFile.mock.calls[0][0]!.filters!.Images).toEqual(expect.arrayContaining(['png', 'jpg', 'jpeg', 'webp', 'gif']));
    expect(prepared(h)).toEqual({ requestId: 'pick-1', roomRevision: h.session.readRoomRevision(), image: { format: 'png', bytes: item().bytes } });
  });

  it('answers a dismissed picker with nothing, and a refused file with its reason and size', async () => {
    const h = room();
    const pickFile = picker(h).mockResolvedValue(undefined);
    await pick(h);
    expect(prepared(h)).toEqual({ requestId: 'pick-1', roomRevision: h.session.readRoomRevision() });
    pickFile.mockResolvedValue({ fsPath: '/home/alice/huge.png', uri: 'file:///home/alice/huge.png' });
    h.assets.readPicked.mockResolvedValue({ ok: false, fault: 'too-large', size: 14_000_000 });
    await pick(h);
    expect(prepared(h)).toMatchObject({ refused: { 'too-large': 1 }, size: 14_000_000 });
  });

  it('refuses before the picker opens in a window with no project folder', async () => {
    const h = room({ available: false, reason: 'no-workspace' });
    const pickFile = picker(h);
    await pick(h);
    expect(pickFile).not.toHaveBeenCalled();
    expect(prepared(h)).toMatchObject({ refused: { 'no-workspace': 1 } });
  });
});

describe('WorkshopImageAttachmentHandler: the viewer (ADR 2026-12-09 D10, D11)', () => {
  const ask = (h: ReturnType<typeof room>, type: MessageType, image: unknown, roomRevision = h.session.readRoomRevision()) =>
    h.router.route(message(type, { requestId: 'view-1', roomRevision, image }) as never);

  it('answers the viewer with the whole stored image as a data URL of its own type, or missing', async () => {
    const h = room();
    await h.stage([item()]);
    const id = h.pending()[0].id;
    await ask(h, MessageType.WORKSHOP_REQUEST_IMAGE, { attachmentId: id });
    expect(h.posted(MessageType.WORKSHOP_IMAGE_CONTENT).at(-1)!.payload).toEqual({
      requestId: 'view-1', roomRevision: h.session.readRoomRevision(),
      dataUrl: `data:image/png;base64,${Buffer.from(item().bytes).toString('base64')}`
    });
    h.assets.files.clear();
    await ask(h, MessageType.WORKSHOP_REQUEST_IMAGE, { attachmentId: id });
    expect(h.posted(MessageType.WORKSHOP_IMAGE_CONTENT).at(-1)!.payload).toMatchObject({ missing: true });
    await ask(h, MessageType.WORKSHOP_REQUEST_IMAGE, { attachmentId: 'ta-99' });
    expect(h.posted(MessageType.WORKSHOP_IMAGE_CONTENT).at(-1)!.payload).toMatchObject({ missing: true });
    const answered = h.posted(MessageType.WORKSHOP_IMAGE_CONTENT).length;
    await ask(h, MessageType.WORKSHOP_REQUEST_IMAGE, { attachmentId: id }, h.session.readRoomRevision() + 1);
    expect(h.posted(MessageType.WORKSHOP_IMAGE_CONTENT)).toHaveLength(answered);
  });

  it('opens the stored file in an editor tab once it re-proves, and says when it could not, logging no path', async () => {
    const h = room();
    const openFileInEditor = jest.spyOn(h.shell, 'openFileInEditor').mockResolvedValue(undefined);
    await h.stage([item()]);
    const id = h.pending()[0].id;
    await ask(h, MessageType.WORKSHOP_OPEN_IMAGE_FILE, { attachmentId: id });
    const asset = workshopImageAssetId(item().bytes);
    expect(openFileInEditor).toHaveBeenCalledWith(`/workspace/alice/prose-minion/sessions/assets/${asset}.png`);
    expect(h.posted(MessageType.WORKSHOP_IMAGE_FILE_OPENED).at(-1)!.payload).toEqual({ requestId: 'view-1', roomRevision: h.session.readRoomRevision(), opened: true });
    h.assets.files.clear();
    await ask(h, MessageType.WORKSHOP_OPEN_IMAGE_FILE, { attachmentId: id });
    expect(openFileInEditor).toHaveBeenCalledTimes(1);
    expect(h.posted(MessageType.WORKSHOP_IMAGE_FILE_OPENED).at(-1)!.payload).toMatchObject({ opened: false });
    const lines = (h.log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line)).join('\n');
    expect(lines).not.toContain('/workspace/alice');
    expect(lines).not.toContain(asset);
  });
});
