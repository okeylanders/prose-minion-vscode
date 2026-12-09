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
 * - **The marker is resolved against the room's own ledger** (`imageOf`):
 *   it can only ever mean an image this room was sent.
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

/** What the resolver reads: the room's images and the window's store. */
export interface WorkshopImageContentPorts {
  /** The image a room artifact names, from the room's own ledger. */
  imageOf(artifactId: string): WorkshopImageAttachmentMeta | undefined;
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

class WorkshopImageContentParts implements AgentUserContentResolver {
  private readonly reads = new Map<string, Promise<WorkshopImageAssetRead>>();
  private readonly logged = new Set<string>();

  constructor(private readonly ports: WorkshopImageContentPorts, private readonly seesImages: boolean) {}

  extraTokens(content: string): number {
    if (!this.seesImages || !content.includes('<workshop-image ')) {
      return 0;
    }
    return workshopImageMarkerRefs(content).reduce((total, ref) => {
      const image = this.ports.imageOf(ref);
      return image ? total + workshopImageTokenEstimate(image) : total;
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
    const image = this.ports.imageOf(ref);
    if (!image) {
      return this.line('unknown-ref');
    }
    if (!this.seesImages) {
      return this.line('model-cannot-see', image);
    }
    const read = this.read(image);
    const result = await read;
    if (!result.ok) {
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
