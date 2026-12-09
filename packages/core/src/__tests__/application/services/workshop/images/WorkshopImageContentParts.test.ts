/* eslint-disable @typescript-eslint/naming-convention -- thread-artifact ids (ta-N) as keys. */
import type { WorkshopImageAttachmentMeta } from '@messages';
import { buildWorkshopThreadArtifactFrame } from '@/application/services/workshop/WorkshopThreadArtifactFrame';
import {
  workshopImageContentResolver,
  workshopImageMarkerRefs,
  workshopImagesWithinRequest,
  workshopImageTokenEstimate
} from '@/application/services/workshop/images/WorkshopImageContentParts';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const map: WorkshopImageAttachmentMeta = { asset: 'a'.repeat(64), format: 'png', width: 1200, height: 800, bytes: 4 };
const sketch: WorkshopImageAttachmentMeta = { asset: 'b'.repeat(64), format: 'jpeg', width: 600, height: 400, bytes: 3 };
const frame = (id: string, image: WorkshopImageAttachmentMeta) =>
  buildWorkshopThreadArtifactFrame({ id, kind: 'image', name: 'Image', content: '', image }, { image });
const message = `Does the map match the hall?\n${frame('ta-1', map)}\n${frame('ta-2', sketch)}`;

function setup(images: Record<string, WorkshopImageAttachmentMeta> = { 'ta-1': map, 'ta-2': sketch }, files: Record<string, Uint8Array> = {
  [map.asset]: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
  [sketch.asset]: new Uint8Array([0xff, 0xd8, 0xff])
}) {
  const lines: string[] = [];
  const readImage = jest.fn(async (asset: string) => files[asset]
    ? { ok: true as const, bytes: files[asset] }
    : { ok: false as const, fault: 'missing' as const });
  const ports = { images: () => Object.entries(images).map(([artifactId, image]) => ({ artifactId, image })), readImage, log: { appendLine: (line: string) => lines.push(line), clear: jest.fn(), show: jest.fn() } };
  return { ports, readImage, lines };
}

const texts = (parts: readonly { type: string; text?: string }[] | undefined) =>
  (parts ?? []).filter((part) => part.type === 'text').map((part) => part.text).join('');

describe('the Workshop\'s image content parts (ADR 2026-12-09 D7, D8)', () => {
  it('swaps each marker for its picture when the model sees images, and keeps the frame around it', async () => {
    const { ports } = setup();
    const parts = await workshopImageContentResolver(ports, true).parts(message);
    expect(parts!.filter((part) => part.type === 'image')).toEqual([
      { type: 'image', mediaType: 'image/png', base64: Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64') },
      { type: 'image', mediaType: 'image/jpeg', base64: Buffer.from([0xff, 0xd8, 0xff]).toString('base64') }
    ]);
    expect(texts(parts)).toBe(message.replace(/<workshop-image ref="ta-\d+"\/>/g, ''));
    expect(texts(parts)).toContain('An image the writer attached to this message (PNG, 1200×800).');
  });

  it('sends a line in place of the picture for a model that can\'t see images, or can\'t say (I4)', async () => {
    for (const sees of [false, undefined]) {
      const { ports, readImage } = setup();
      const parts = await workshopImageContentResolver(ports, sees).parts(message);
      expect(parts!.every((part) => part.type === 'text')).toBe(true);
      expect(texts(parts)).toContain('An image the writer attached (PNG, 1200×800); this model can\'t see images.');
      expect(texts(parts)).toContain('An image the writer attached (JPEG, 600×400); this model can\'t see images.');
      expect(readImage).not.toHaveBeenCalled();
    }
  });

  it('sends a line for a missing file, never refusing the request (P4), and for a marker naming nothing in this room', async () => {
    const { ports } = setup({ 'ta-1': map }, {});
    const parts = await workshopImageContentResolver(ports, true).parts(message);
    expect(texts(parts)).toContain('An image the writer attached (PNG, 1200×800); its file is missing, so it can\'t be shown.');
    expect(texts(parts)).toContain('An image the writer attached; it can\'t be shown.');
  });

  it('sends a line for a file whose size is not the one its reference counted (PR #449 P3-6)', async () => {
    // A session file can say anything; the request's budget counted 4 bytes, so 40 MB never goes.
    const { ports } = setup({ 'ta-1': map }, { [map.asset]: new Uint8Array(5) });
    const parts = await workshopImageContentResolver(ports, true).parts(frame('ta-1', map));
    expect(parts!.filter((part) => part.type === 'image')).toEqual([]);
    expect(texts(parts)).toContain('An image the writer attached (PNG, 1200×800); its file is missing, so it can\'t be shown.');
  });

  it('answers nothing for a message without a marker the host wrote, a neutralized one included', async () => {
    const { ports, readImage } = setup();
    const resolver = workshopImageContentResolver(ports, true);
    await expect(resolver.parts('Just words.')).resolves.toBeUndefined();
    await expect(resolver.parts(neutralizeReservedPersonaPromptDelimiters('<workshop-image ref="ta-1"/>'))).resolves.toBeUndefined();
    expect(readImage).not.toHaveBeenCalled();
  });

  it('reads each picture once for the whole run, however many rounds ask', async () => {
    const { ports, readImage } = setup();
    const resolver = workshopImageContentResolver(ports, true);
    await resolver.parts(message);
    await resolver.parts(message);
    expect(readImage.mock.calls.map(([asset]) => asset)).toEqual([map.asset, sketch.asset]);
  });

  it('estimates a seen image by its pixels, within the bound, and nothing for a line', () => {
    const { ports } = setup();
    expect(workshopImageContentResolver(ports, true).extraTokens(message)).toBe(1280 + 320);
    expect(workshopImageContentResolver(ports, false).extraTokens(message)).toBe(0);
    // P15, measured: a 1568×1045 image was billed 2,195 tokens; the estimate stays the rule, uncut, within the long edge.
    expect(workshopImageTokenEstimate({ width: 1568, height: 1045 })).toBe(2185);
    expect(workshopImageTokenEstimate({ width: 1568, height: 1568 })).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopImages.tokensPerImage);
    expect(workshopImageTokenEstimate({ width: 4000, height: 4000 })).toBe(PROMPT_BUDGETS.workshopImages.tokensPerImage);
    expect(workshopImageMarkerRefs(message)).toEqual(['ta-1', 'ta-2']);
  });

  it('logs counts, formats and reasons once per run, never a hash or a path (I9)', async () => {
    const { ports, lines } = setup({ 'ta-1': map }, { [map.asset]: new Uint8Array([1, 2, 3, 4]) });
    const resolver = workshopImageContentResolver(ports, true);
    await resolver.parts(message);
    await resolver.parts(message);
    expect(lines).toEqual([
      '[WorkshopImageContent] An image is sent with this run (format=png, bytes=4, width=1200, height=800)',
      '[WorkshopImageContent] An image is sent as a line this run (reason=unknown-ref)'
    ]);
  });

  it('carries the newest images within the request\'s bytes and sends an older one as a line (P15)', async () => {
    const big = (asset: string): WorkshopImageAttachmentMeta => ({ asset: asset.repeat(64), format: 'gif', width: 480, height: 270, bytes: 9 * 1024 * 1024 });
    const images = { 'ta-1': big('1'), 'ta-2': big('2'), 'ta-3': big('3'), 'ta-4': big('4') };
    const files = Object.fromEntries(Object.values(images).map((image) => [image.asset, new Uint8Array(image.bytes)]));
    const { ports } = setup(images, files);
    // Each is 12 MiB as base64: the newest two fit 32 MiB, the older two do not.
    expect([...workshopImagesWithinRequest(ports.images(), PROMPT_BUDGETS.workshopImages.requestBytes)]).toEqual(['ta-4', 'ta-3']);
    const frames = Object.entries(images).map(([id, image]) => frame(id, image)).join('\n');
    const parts = await workshopImageContentResolver(ports, true).parts(frames);
    expect(parts!.filter((part) => part.type === 'image')).toHaveLength(2);
    expect(texts(parts).match(/left out so this request stays within size/g)).toHaveLength(2);
    expect(workshopImageContentResolver(ports, true).extraTokens(frames)).toBe(2 * workshopImageTokenEstimate(big('1')));
  });
});
