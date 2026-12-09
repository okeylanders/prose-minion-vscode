/**
 * Images on a Workshop message (ADR 2026-12-09 D3, D5, D10, D11): the 36th
 * composed route owner. It owns the picker, the stage, the thumbnails, the
 * viewer's image and Open in editor tab.
 *
 * - **Attach image…** (`WORKSHOP_PICK_IMAGE`, a read): the host's picker,
 *   the store's bounded read and format proof, then the bytes to the asking
 *   webview for the pixel work (`WORKSHOP_PREPARE_IMAGE`).
 * - **The stage** (`WORKSHOP_STAGE_IMAGE`, behind the mutation gate): every
 *   image of one paste, drop or pick, in order, admitted up to the bounds,
 *   verified (`checkWorkshopStoredImage`), written, then staged as a pill.
 *   It joins the room's message-attachment reads, so a send waits for it.
 *   The room is checked before and after each await; an image whose room
 *   was replaced, or whose room started a reply, is dropped and its new
 *   file removed. One answer counts what was staged and why the rest was
 *   not (`WORKSHOP_IMAGE_RESULT`).
 * - **Thumbnails** (`WORKSHOP_REQUEST_IMAGE_THUMBNAILS`, a read): named by
 *   attachment or by turn and artifact, resolved against this room only,
 *   answered as `data:` URLs or `missing`.
 * - **The viewer's image** (`WORKSHOP_REQUEST_IMAGE`, a read): one image a
 *   request, by the same references, as a `data:` URL or `missing`.
 * - **Open in editor tab** (`WORKSHOP_OPEN_IMAGE_FILE`, a read): the stored
 *   file, once it re-proves its reference, through the host's shell (P3).
 * - **A removed pill** takes its file only when its own stage, in this
 *   room, created it and the window's record says it may
 *   (`WorkshopImageStagedFiles`, P10; PR #449 P2-1). A stage's claim ends
 *   when its pill leaves the room any other way: a room replaced or closed
 *   keeps its unsent pill in a saved session, so its file is kept.
 *
 * Logs carry formats, counts, byte sizes and outcomes: never an asset's
 * hash, a name or a path.
 */

import type { LogSink } from '@/platform';
import type { ShellService } from '@/platform/ShellService';
import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { WorkshopMutationRouteRegistrar } from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type {
  WorkshopImageCreatedClaim,
  WorkshopImageStagedFiles
} from '@/application/services/workshop/images/WorkshopImageStagedFiles';
import { workshopImageAttachmentInput } from '@/application/services/workshop/WorkshopImageAttachment';
import type { WorkshopMessageAttachment } from '@/application/services/workshop/WorkshopSessionRecords';
import type { WorkshopImageAssetStore } from '@/infrastructure/storage/WorkshopImageAssetStore';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_IMAGE_FORMAT_TABLE } from '@shared/constants/workshopImages';
import type { WorkshopImageIntakeRefusal } from '@shared/constants/workshopImageWords';
import { checkWorkshopImageThumbnail, checkWorkshopStoredImage } from '@shared/utils/workshopImageHeader';
import { workshopImageAdmission, type WorkshopImageRoomCounts } from '@shared/utils/workshopImageAdmission';
import {
  addWorkshopImageRefusal,
  isWorkshopImageRequestId,
  readWorkshopImageStageItem,
  readWorkshopImageWebviewRefusals,
  workshopImageRefusalTotal,
  type WorkshopImageRefusalTally
} from '@handlers/domain/workshop/WorkshopImageStagePayload';
import {
  MessageType,
  type WorkshopImageAttachmentMeta,
  type WorkshopImageRef,
  type WorkshopImageRefusalCounts,
  type WorkshopImageThumbnail,
  type WorkshopOpenImageFileMessage,
  type WorkshopPickImageMessage,
  type WorkshopRequestImageMessage,
  type WorkshopRequestImageThumbnailsMessage,
  type WorkshopStageImageMessage
} from '@messages';

const LOG = '[WorkshopImageAttachmentHandler]';

export type WorkshopImageAssets = Pick<WorkshopImageAssetStore,
  'availability' | 'write' | 'read' | 'readThumbnail' | 'remove' | 'readPicked' | 'locate'>;

/** The window's image files and the record of which a removed pill may take (built in `extension.ts`). */
export interface WorkshopImagePorts {
  assets: WorkshopImageAssets;
  stagedFiles?: WorkshopImageStagedFiles;
}

type ImageSession = Pick<WorkshopSessionService,
  'readRoomRevision' | 'collectMessageAttachments' | 'addMessageAttachment' | 'readRoomImageArtifacts' | 'readRoomLedger'>;

export interface WorkshopImageAttachmentEffects {
  postSessionState: () => void;
  markDirty: (reason: string) => void;
  isRoomRunActive: () => boolean;
  /** Join the room's message-attachment reads, so a send that arrives meanwhile waits (D3; PR #271 F-01). */
  trackStage: (room: number, stage: Promise<string | undefined>) => Promise<string | undefined>;
}

/** A pill this room's stage created a file for: the room it was staged in, and its stage's claim. */
interface StagedClaim {
  room: number;
  claim: WorkshopImageCreatedClaim;
}

export class WorkshopImageAttachmentHandler {
  private disposed = false;
  private readonly releaseHolder: () => void;
  /** By pending attachment id: the claims of this room's own stages (PR #449 P2-1). */
  private readonly claims = new Map<string, StagedClaim>();

  constructor(
    private readonly session: ImageSession,
    private readonly images: WorkshopImagePorts,
    private readonly shell: Pick<ShellService, 'pickFile' | 'openFileInEditor'>,
    private readonly postMessage: MessageTransport,
    private readonly log: LogSink,
    private readonly effects: WorkshopImageAttachmentEffects
  ) {
    this.releaseHolder = images.stagedFiles?.hold((asset) => this.holds(asset)) ?? (() => undefined);
  }

  registerRoutes(router: MessageRouter, registerMutation: WorkshopMutationRouteRegistrar): void {
    router.register(MessageType.WORKSHOP_PICK_IMAGE, (message) => this.handlePick(message as WorkshopPickImageMessage));
    registerMutation(
      MessageType.WORKSHOP_STAGE_IMAGE,
      (message: WorkshopStageImageMessage) => this.handleStage(message),
      undefined,
      (_reason, message: WorkshopStageImageMessage) => { void this.handleStage(message, 'room-busy'); }
    );
    router.register(
      MessageType.WORKSHOP_REQUEST_IMAGE_THUMBNAILS,
      (message) => this.handleThumbnails(message as WorkshopRequestImageThumbnailsMessage)
    );
    router.register(MessageType.WORKSHOP_REQUEST_IMAGE, (message) => this.handleImage(message as WorkshopRequestImageMessage));
    router.register(MessageType.WORKSHOP_OPEN_IMAGE_FILE, (message) => this.handleOpenFile(message as WorkshopOpenImageFileMessage));
  }

  dispose(): void {
    this.disposed = true;
    // The room closes: its unsent pills live on in its saved session, so their files are no one's to delete.
    for (const { claim } of this.claims.values()) {
      this.images.stagedFiles?.relinquish(claim);
    }
    this.claims.clear();
    this.releaseHolder();
  }

  /** Attach image… (D3): the picker, the bounded read, then the bytes to the webview for the pixel work. */
  async handlePick(message: WorkshopPickImageMessage): Promise<void> {
    const request = message.payload;
    if (!request || !isWorkshopImageRequestId(request.requestId) || !Number.isSafeInteger(request.roomRevision)) {
      return;
    }
    const { requestId, roomRevision } = request;
    const refuse = (reason: WorkshopImageIntakeRefusal, size?: number) =>
      this.postPrepare(requestId, roomRevision, { refused: { [reason]: 1 }, ...(size === undefined ? {} : { size }) });
    const before = this.roomRefusal(roomRevision);
    if (before) {
      return refuse(before);
    }
    const picked = await this.shell.pickFile({
      title: 'Attach image',
      openLabel: 'Attach',
      // eslint-disable-next-line @typescript-eslint/naming-convention -- the picker's filter label, shown to the writer.
      filters: { Images: [...new Set(Object.values(WORKSHOP_IMAGE_FORMAT_TABLE).flatMap((row) => row.pickerExtensions))] }
    });
    if (this.disposed) {
      return;
    }
    if (!picked) {
      return this.postPrepare(requestId, roomRevision, {});
    }
    const read = await this.images.assets.readPicked(picked.fsPath);
    if (this.disposed) {
      return;
    }
    const after = this.roomRefusal(roomRevision);
    if (after) {
      return refuse(after);
    }
    if (!read.ok) {
      return refuse(read.fault, read.size);
    }
    return this.postPrepare(requestId, roomRevision, { image: { format: read.format, bytes: read.bytes } });
  }

  /** The one stage (D3): tracked before anything awaits, so a send waits for it. */
  async handleStage(message: WorkshopStageImageMessage, blocked?: WorkshopImageIntakeRefusal): Promise<void> {
    const request = message.payload;
    if (!request || !isWorkshopImageRequestId(request.requestId) || !Number.isSafeInteger(request.roomRevision) || !Array.isArray(request.images)) {
      return;
    }
    const counts = readWorkshopImageWebviewRefusals(request.refused);
    const items = request.images.slice(0, PROMPT_BUDGETS.workshopImages.perMessage);
    addWorkshopImageRefusal(counts, 'per-message', request.images.length - items.length);
    const refusal = blocked ?? this.roomRefusal(request.roomRevision);
    if (refusal) {
      addWorkshopImageRefusal(counts, refusal, items.length);
      return this.answerStage(request.requestId, request.roomRevision, 0, counts);
    }
    const room = request.roomRevision;
    let staged = 0;
    await this.effects.trackStage(room, (async () => {
      staged = await this.stageItems(room, items, counts);
      return staged < items.length ? 'An image picked for this message was not attached.' : undefined;
    })());
    if (staged > 0 && !this.disposed) {
      this.effects.markDirty('image attachment staged');
      this.effects.postSessionState();
    }
    return this.answerStage(request.requestId, room, staged, counts);
  }

  /** Each admitted image in order: checked, written, then staged while the room is still the one that asked. */
  private async stageItems(room: number, items: readonly unknown[], counts: WorkshopImageRefusalTally): Promise<number> {
    const admission = workshopImageAdmission(items.length, this.roomCounts());
    for (const [reason, count] of Object.entries(admission.refused)) {
      addWorkshopImageRefusal(counts, reason as WorkshopImageIntakeRefusal, count);
    }
    let staged = 0;
    for (const value of items.slice(0, admission.admitted)) {
      const reason = await this.stageItem(room, value);
      if (reason) {
        addWorkshopImageRefusal(counts, reason);
      } else {
        staged += 1;
      }
    }
    this.log.appendLine(`${LOG} Images staged (staged=${staged}, refused=${workshopImageRefusalTotal(counts)}, offered=${items.length})`);
    return staged;
  }

  private async stageItem(room: number, value: unknown): Promise<WorkshopImageIntakeRefusal | undefined> {
    const item = readWorkshopImageStageItem(value);
    if (!item) {
      return 'unreadable';
    }
    const bounds = PROMPT_BUDGETS.workshopImages;
    const checked = checkWorkshopStoredImage(item.bytes, { format: item.format, width: item.width, height: item.height }, bounds);
    const scaled = item.original.width !== item.width || item.original.height !== item.height;
    if (!checked.ok) {
      return checked.fault;
    }
    // A GIF is stored as given (P9), so it is never scaled.
    if ((item.format === 'gif' && scaled) || !checkWorkshopImageThumbnail(item.thumbnail, bounds).ok) {
      return 'unreadable';
    }
    const written = await this.images.assets.write({ format: item.format, bytes: item.bytes, thumbnail: item.thumbnail });
    if (!written.ok) {
      return written.fault;
    }
    const claim = written.created ? this.images.stagedFiles?.noteCreated(written.asset) : undefined;
    const meta: WorkshopImageAttachmentMeta = {
      asset: written.asset,
      format: item.format,
      width: item.width,
      height: item.height,
      bytes: item.bytes.length,
      ...(scaled ? { scaledFrom: { width: item.original.width, height: item.original.height } } : {})
    };
    // Nothing is awaited from here to the stage: the room, the run and the bounds are read as they stand.
    const reason = this.disposed ? 'room-changed' : this.roomRefusal(room) ?? this.boundRefusal(meta.asset);
    if (reason) {
      await this.release(claim, meta.format);
      return reason;
    }
    const result = this.session.addMessageAttachment(workshopImageAttachmentInput(meta));
    if (result.ok) {
      this.pruneClaims();
      if (claim) {
        this.claims.set(result.attachment.id, { room, claim });
      }
      return undefined;
    }
    if (result.reason === 'duplicate') {
      // The same picture already staged is one pill (ADR 2026-12-09 D1): the message carries it, and that pill keeps its own claim or none.
      if (claim) {
        this.images.stagedFiles?.relinquish(claim);
      }
      return undefined;
    }
    // No slot left (PR #449 P3-1): the file this stage created goes with it.
    await this.release(claim, meta.format);
    return 'slots';
  }

  /** Thumbnails (D10): resolved against this room only, read, and answered as `data:` URLs or `missing`. */
  async handleThumbnails(message: WorkshopRequestImageThumbnailsMessage): Promise<void> {
    const request = message.payload;
    if (!request || !isWorkshopImageRequestId(request.requestId) || !Number.isSafeInteger(request.roomRevision) || !Array.isArray(request.images)
      || request.roomRevision !== this.session.readRoomRevision()) {
      return;
    }
    const refs = request.images.slice(0, PROMPT_BUDGETS.workshopImages.perRoom);
    const thumbnails: WorkshopImageThumbnail[] = [];
    for (const ref of refs) {
      const image = this.resolve(ref);
      if (!image) {
        thumbnails.push({ ref, missing: true });
        continue;
      }
      const read = await this.images.assets.readThumbnail(image.asset);
      if (this.disposed) {
        return;
      }
      thumbnails.push(read.ok
        ? { ref, dataUrl: `data:image/webp;base64,${Buffer.from(read.bytes).toString('base64')}` }
        : { ref, missing: true });
    }
    if (request.roomRevision !== this.session.readRoomRevision()) {
      return;
    }
    const missing = thumbnails.filter((thumbnail) => thumbnail.missing).length;
    this.log.appendLine(`${LOG} Thumbnails read (asked=${refs.length}, missing=${missing})`);
    await this.postMessage({
      type: MessageType.WORKSHOP_IMAGE_THUMBNAILS,
      source: 'extension.workshop',
      timestamp: Date.now(),
      payload: { requestId: request.requestId, roomRevision: request.roomRevision, thumbnails }
    });
  }

  /** The viewer's image (D10): this room's, read and re-proved, answered whole as a `data:` URL, or `missing`. */
  async handleImage(message: WorkshopRequestImageMessage): Promise<void> {
    const request = message.payload;
    if (!request || !isWorkshopImageRequestId(request.requestId) || !Number.isSafeInteger(request.roomRevision)
      || request.roomRevision !== this.session.readRoomRevision()) {
      return;
    }
    const image = this.resolve(request.image);
    const read = image ? await this.images.assets.read(image.asset, image.format) : undefined;
    if (this.disposed || request.roomRevision !== this.session.readRoomRevision()) {
      return;
    }
    const answer = image && read?.ok
      ? { dataUrl: `data:${WORKSHOP_IMAGE_FORMAT_TABLE[image.format].mediaType};base64,${Buffer.from(read.bytes).toString('base64')}` }
      : { missing: true as const };
    this.log.appendLine(`${LOG} An image was read for the viewer (format=${image?.format ?? 'unknown'}, outcome=${answer.dataUrl ? 'read' : 'missing'})`);
    await this.postMessage({
      type: MessageType.WORKSHOP_IMAGE_CONTENT,
      source: 'extension.workshop',
      timestamp: Date.now(),
      payload: { requestId: request.requestId, roomRevision: request.roomRevision, ...answer }
    });
  }

  /** Open in editor tab (D11, P3): the stored file, re-proved, in VS Code's own image preview. */
  async handleOpenFile(message: WorkshopOpenImageFileMessage): Promise<void> {
    const request = message.payload;
    if (!request || !isWorkshopImageRequestId(request.requestId) || !Number.isSafeInteger(request.roomRevision)
      || request.roomRevision !== this.session.readRoomRevision()) {
      return;
    }
    const image = this.resolve(request.image);
    const located = image ? await this.images.assets.locate(image.asset, image.format) : undefined;
    let opened = false;
    if (!this.disposed && located?.ok) {
      try {
        await this.shell.openFileInEditor(located.path);
        opened = true;
      } catch {
        opened = false;
      }
    }
    this.log.appendLine(`${LOG} An image was opened in an editor tab (outcome=${opened ? 'opened' : located?.ok === false ? located.fault : 'failed'})`);
    if (this.disposed) {
      return;
    }
    await this.postMessage({
      type: MessageType.WORKSHOP_IMAGE_FILE_OPENED,
      source: 'extension.workshop',
      timestamp: Date.now(),
      payload: { requestId: request.requestId, roomRevision: request.roomRevision, opened }
    });
  }

  /**
   * A pill removed before it was ever sent takes its file (P10): only when
   * its own stage, in this room, created it, it was never sent, and no open
   * room holds it. The context handler calls this once the pill is gone.
   */
  async releaseRemoved(attachment: WorkshopMessageAttachment): Promise<void> {
    this.pruneClaims();
    const staged = this.claims.get(attachment.id);
    if (!attachment.image || !staged) {
      return;
    }
    this.claims.delete(attachment.id);
    if (staged.claim.asset !== attachment.image.asset) {
      this.images.stagedFiles?.relinquish(staged.claim);
      return;
    }
    await this.release(staged.claim, attachment.image.format);
  }

  private async release(claim: WorkshopImageCreatedClaim | undefined, format: WorkshopImageAttachmentMeta['format']): Promise<void> {
    const files = this.images.stagedFiles;
    if (!claim || !files) {
      return;
    }
    if (!files.removable(claim)) {
      files.relinquish(claim);
      return;
    }
    const outcome = await this.images.assets.remove(claim.asset, format);
    files.relinquish(claim);
    this.log.appendLine(`${LOG} An unsent image's file was released (format=${format}, outcome=${outcome})`);
  }

  /**
   * Claims staged in an earlier room end (PR #449 P2-1): New, Open, a
   * restore or a reload replaced it, and its unsent pills live on in its
   * saved session, so their files are kept.
   */
  private pruneClaims(): void {
    const room = this.session.readRoomRevision();
    for (const [id, staged] of this.claims) {
      if (staged.room !== room) {
        this.images.stagedFiles?.relinquish(staged.claim);
        this.claims.delete(id);
      }
    }
  }

  /** Why nothing may be staged in this room now: another room, a reply running, or no folder for the files (P11). */
  private roomRefusal(roomRevision: number): WorkshopImageIntakeRefusal | undefined {
    if (roomRevision !== this.session.readRoomRevision()) {
      return 'room-changed';
    }
    if (this.effects.isRoomRunActive()) {
      return 'room-busy';
    }
    const folder = this.images.assets.availability();
    return folder.available ? undefined : folder.reason;
  }

  /** The bounds again, as the room stands just before the stage: another stage may have landed meanwhile. */
  private boundRefusal(asset: string): WorkshopImageIntakeRefusal | undefined {
    if (this.session.collectMessageAttachments().some((attachment) => attachment.image?.asset === asset)) {
      return undefined;
    }
    const admission = workshopImageAdmission(1, this.roomCounts());
    return admission.admitted === 1 ? undefined : (Object.keys(admission.refused)[0] as WorkshopImageIntakeRefusal);
  }

  private roomCounts(): WorkshopImageRoomCounts {
    const pending = this.session.collectMessageAttachments();
    return {
      attachments: pending.length,
      images: pending.filter((attachment) => attachment.image).length,
      sentImages: this.session.readRoomImageArtifacts().length
    };
  }

  /** A staged pill or a sent reference of this room names the file. */
  private holds(asset: string): boolean {
    return this.session.collectMessageAttachments().some((attachment) => attachment.image?.asset === asset)
      || this.session.readRoomLedger().some((turn) => turn.messageAttachments?.some((ref) => ref.image?.asset === asset));
  }

  private resolve(ref: WorkshopImageRef): WorkshopImageAttachmentMeta | undefined {
    if (typeof ref !== 'object' || ref === null) {
      return undefined;
    }
    if ('attachmentId' in ref && typeof ref.attachmentId === 'string') {
      return this.session.collectMessageAttachments().find((attachment) => attachment.id === ref.attachmentId)?.image;
    }
    if ('turnId' in ref && typeof ref.turnId === 'string' && typeof ref.artifactId === 'string') {
      const turn = this.session.readRoomLedger().find((candidate) => candidate.id === ref.turnId);
      return turn?.role === 'user' && turn.participant === 'writer'
        ? turn.messageAttachments?.find((attachment) => attachment.id === ref.artifactId)?.image
        : undefined;
    }
    return undefined;
  }

  private async postPrepare(
    requestId: string,
    roomRevision: number,
    answer: { image?: { format: WorkshopImageAttachmentMeta['format']; bytes: Uint8Array }; refused?: WorkshopImageRefusalCounts; size?: number }
  ): Promise<void> {
    if (this.disposed) {
      return;
    }
    await this.postMessage({
      type: MessageType.WORKSHOP_PREPARE_IMAGE,
      source: 'extension.workshop',
      timestamp: Date.now(),
      payload: { requestId, roomRevision, ...answer }
    });
  }

  private async answerStage(requestId: string, roomRevision: number, staged: number, refused: WorkshopImageRefusalTally): Promise<void> {
    if (this.disposed) {
      return;
    }
    await this.postMessage({
      type: MessageType.WORKSHOP_IMAGE_RESULT,
      source: 'extension.workshop',
      timestamp: Date.now(),
      payload: { requestId, roomRevision, staged, refused }
    });
  }
}
