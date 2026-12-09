/**
 * The Workshop's answer to the engine's content seam (ADR 2026-12-09 D7,
 * D8): what a persona's retained user messages are sent as.
 *
 * A message is split at each marker the host wrote (`<workshop-image
 * ref="ta-N"/>`). A marker becomes the picture when the run's model sees
 * images and the file reads; otherwise it becomes one host line in its
 * place, decided per request and never kept. The text around a marker is
 * unchanged, so its frame still wraps the picture. A message with no marker
 * is sent as its text.
 *
 * - **The marker is resolved against the room's own images** (`images`):
 *   its ledger's, and those riding this send. It can only ever mean an
 *   image this room was sent.
 * - **One request carries at most `requestBytes` of images** (P15): the
 *   newest first; an older one past it is sent as a line.
 * - **Base64 exists only here, on its way into the request;** the retained
 *   message stays a string, and nothing is kept past the run.
 * - **One read per picture per run:** a run's rounds share its reads.
 * - **Logs** carry counts and closed reasons once per run, never a name, a
 *   path, an asset's hash or pixels.
 */

import type { WorkshopImageAttachmentMeta } from '@messages';
import type { LogSink } from '@/platform';
import type { AgentContentPart, AgentUserContentResolver } from '@orchestration/AgentRunContracts';
import type { WorkshopImageAssetRead } from '@/infrastructure/storage/WorkshopImageAssetStore';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_IMAGE_FORMAT_TABLE, WORKSHOP_IMAGE_MARKER_PATTERN } from '@shared/constants/workshopImages';
import { workshopImageModelLine, type WorkshopImageModelLineReason } from '@shared/constants/workshopImageWords';

const LOG = '[WorkshopImageContent]';

/** One image a marker may name, by its artifact. */
export interface WorkshopRoomImage {
  artifactId: string;
  image: WorkshopImageAttachmentMeta;
}

/** What the resolver reads: the room's images and the window's store. */
export interface WorkshopImageContentPorts {
  /**
   * Every image a marker in this run may name, oldest first: the room's sent
   * images, from its own ledger, then the ones riding this send, whose
   * artifacts are recorded only when the run completes.
   */
  images(): readonly WorkshopRoomImage[];
  /** The window's asset store; absent, every picture reads as missing. */
  readImage?: (asset: string, format: WorkshopImageAttachmentMeta['format']) => Promise<WorkshopImageAssetRead>;
  log?: LogSink;
}

/** One image's estimate (D7): one provider's published rule, used as an estimate and never as a bill. */
export function workshopImageTokenEstimate(image: Pick<WorkshopImageAttachmentMeta, 'width' | 'height'>): number {
  return Math.min(Math.ceil((image.width * image.height) / 750), PROMPT_BUDGETS.workshopImages.tokensPerImage);
}

/** The artifact ids a message's markers name, in order. */
export function workshopImageMarkerRefs(content: string): string[] {
  return [...content.matchAll(WORKSHOP_IMAGE_MARKER_PATTERN)].map((match) => match[1]);
}

/**
 * A resolver for one run: `seesImages` is the run's model's catalog answer
 * (true, false or unknown; unknown means no).
 */
export function workshopImageContentResolver(
  ports: WorkshopImageContentPorts,
  seesImages: boolean | undefined
): AgentUserContentResolver {
  return new WorkshopImageContentParts(ports, seesImages === true);
}

/** Base64's size for `bytes`, as the request carries it. */
function base64Bytes(bytes: number): number {
  return Math.ceil(bytes / 3) * 4;
}

/**
 * The images one request may carry (P15): the newest first, while their
 * base64 fits `requestBytes`; an older image past it is sent as a line.
 */
export function workshopImagesWithinRequest(images: readonly WorkshopRoomImage[], requestBytes: number): Set<string> {
  const within = new Set<string>();
  let total = 0;
  for (let index = images.length - 1; index >= 0; index -= 1) {
    total += base64Bytes(images[index].image.bytes);
    if (total > requestBytes) {
      break;
    }
    within.add(images[index].artifactId);
  }
  return within;
}

class WorkshopImageContentParts implements AgentUserContentResolver {
  private readonly reads = new Map<string, Promise<WorkshopImageAssetRead>>();
  private readonly logged = new Set<string>();
  /** Read once, at the run's first use, so every round and estimate agrees. */
  private room: { byId: Map<string, WorkshopImageAttachmentMeta>; within: Set<string> } | undefined;

  constructor(private readonly ports: WorkshopImageContentPorts, private readonly seesImages: boolean) {}

  private roomImages(): { byId: Map<string, WorkshopImageAttachmentMeta>; within: Set<string> } {
    if (!this.room) {
      const images = this.ports.images();
      this.room = {
        byId: new Map(images.map(({ artifactId, image }) => [artifactId, image])),
        within: workshopImagesWithinRequest(images, PROMPT_BUDGETS.workshopImages.requestBytes)
      };
    }
    return this.room;
  }

  extraTokens(content: string): number {
    if (!this.seesImages || !content.includes('<workshop-image ')) {
      return 0;
    }
    const { byId, within } = this.roomImages();
    return workshopImageMarkerRefs(content).reduce((total, ref) => {
      const image = byId.get(ref);
      return image && within.has(ref) ? total + workshopImageTokenEstimate(image) : total;
    }, 0);
  }

  async parts(content: string): Promise<readonly AgentContentPart[] | undefined> {
    if (!content.includes('<workshop-image ')) {
      return undefined;
    }
    const markers = [...content.matchAll(WORKSHOP_IMAGE_MARKER_PATTERN)];
    if (markers.length === 0) {
      return undefined;
    }
    const parts: AgentContentPart[] = [];
    const pushText = (text: string) => {
      const last = parts.at(-1);
      if (last?.type === 'text') {
        parts[parts.length - 1] = { type: 'text', text: last.text + text };
      } else if (text.length > 0) {
        parts.push({ type: 'text', text });
      }
    };
    let cursor = 0;
    for (const marker of markers) {
      pushText(content.slice(cursor, marker.index));
      cursor = (marker.index ?? 0) + marker[0].length;
      const part = await this.partFor(marker[1]);
      if (part.type === 'image') {
        parts.push(part);
      } else {
        pushText(part.text);
      }
    }
    pushText(content.slice(cursor));
    return parts;
  }

  private async partFor(ref: string): Promise<AgentContentPart> {
    const { byId, within } = this.roomImages();
    const image = byId.get(ref);
    if (!image) {
      return this.line('unknown-ref');
    }
    if (!this.seesImages) {
      return this.line('model-cannot-see', image);
    }
    if (!within.has(ref)) {
      return this.line('request-full', image);
    }
    const read = this.read(image);
    const result = await read;
    // The budget counted the reference's `bytes` (P15): a file of another size is not the image it names (PR #449 P3-6).
    if (!result.ok || result.bytes.length !== image.bytes) {
      return this.line('missing', image);
    }
    this.note(`sent:${image.asset}`, `${LOG} An image is sent with this run (format=${image.format}, bytes=${result.bytes.length}, `
      + `width=${image.width}, height=${image.height})`);
    return {
      type: 'image',
      mediaType: WORKSHOP_IMAGE_FORMAT_TABLE[image.format].mediaType,
      base64: Buffer.from(result.bytes).toString('base64')
    };
  }

  private read(image: WorkshopImageAttachmentMeta): Promise<WorkshopImageAssetRead> {
    const key = `${image.asset}.${image.format}`;
    let read = this.reads.get(key);
    if (!read) {
      read = this.ports.readImage
        ? this.ports.readImage(image.asset, image.format)
        : Promise.resolve<WorkshopImageAssetRead>({ ok: false, fault: 'missing' });
      this.reads.set(key, read);
    }
    return read;
  }

  private line(reason: WorkshopImageModelLineReason, image?: WorkshopImageAttachmentMeta): AgentContentPart {
    this.note(`line:${reason}`, `${LOG} An image is sent as a line this run (reason=${reason}${image ? `, format=${image.format}` : ''})`);
    return { type: 'text', text: workshopImageModelLine(reason, image) };
  }

  /** One line per kind of outcome per run, never one per round. */
  private note(key: string, line: string): void {
    if (!this.logged.has(key)) {
      this.logged.add(key);
      this.ports.log?.appendLine(line);
    }
  }
}
