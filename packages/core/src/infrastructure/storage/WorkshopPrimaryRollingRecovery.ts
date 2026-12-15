/** A captured claim is authority for one confirmed operation in the same primary slot (Tabs D9). */
import { randomUUID } from 'node:crypto';
import type { FileSystem, PrimaryRollingGuard } from '@/platform';
import { PRIMARY_WORKSHOP_ROOM_ID } from '@/application/services/workshop/WorkshopRoomSlot';
import { withoutRollingProvenance } from '@/application/services/workshop/WorkshopRollingCheckpoint';
import { hasSameWorkshopCheckpoint } from '@/application/services/workshop/WorkshopSessionCheckpointEquality';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import { STORED_FILE_CLAIM_LEASE_MS } from './StoredFileClaims';
import { needsCheckpointRecovery } from './WorkshopCheckpointProtection';
import type { WorkshopSessionStore } from './WorkshopSessionStore';

export interface PrimaryRecoveryEvidence {
  file: string;
  claimToken: string;
  revision: string;
  owner?: string;
  copy?: { roomId: string; session: WorkshopPersistedSessionV2 };
}

type Claim = { state: 'none' | 'busy' } | { state: 'recovery-required'; token: string };
/** Only these closed outcomes may travel back to the panel. */
export class PrimaryRecoveryStopped extends Error {}

const changed = () => new PrimaryRecoveryStopped('The workspace, room or checkpoint changed. Make a new save attempt before recovering.');
const busy = () => new PrimaryRecoveryStopped('Another window is writing this checkpoint. Close it and try again.');

export class WorkshopPrimaryRollingRecovery {
  constructor(
    private readonly store: WorkshopSessionStore,
    private readonly files: FileSystem,
    private readonly now: () => Date,
    private readonly limit: number,
    private readonly claim: (file: string) => Promise<Claim>,
    private readonly accepted: (file: string) => string
  ) {}

  private owner(guard: PrimaryRollingGuard): string | undefined {
    const owner = guard.observe();
    return owner && this.now().getTime() - owner.at >= STORED_FILE_CLAIM_LEASE_MS ? owner.identity : undefined;
  }

  /** A legacy claim supports only the original copy action. The picker token alone never authorizes removal. */
  async observe(): Promise<PrimaryRecoveryEvidence | undefined> {
    const paths = this.store.availability();
    if (!paths.available || this.store.rollingFileName() !== 'current.json') { return; }
    const file = paths.currentPath;
    const claim = await this.claim(file);
    if (claim.state !== 'recovery-required') { return; }
    const revision = await this.store.rollingRevisionNow();
    const captured: PrimaryRecoveryEvidence = { file, claimToken: claim.token, revision };
    try {
      const guard = this.files.tryPrimaryRollingGuard?.(file);
      if (guard && guard !== 'busy') {
        try {
          if (this.accepted(file) === revision && guard.revision(this.limit) === revision) {
            captured.owner = this.owner(guard);
          }
        } finally { guard.close(); }
      }
    } catch { /* No proof of exclusion. Keep every original claim in place. */ }
    return captured.owner || revision !== 'absent' ? captured : undefined;
  }

  private check(evidence: PrimaryRecoveryEvidence, current: () => boolean, guard?: PrimaryRollingGuard): void {
    const paths = this.store.availability();
    if (!current() || !paths.available || paths.currentPath !== evidence.file || this.store.rollingFileName() !== 'current.json') {
      throw changed();
    }
    if (evidence.owner && (!guard || this.owner(guard) !== evidence.owner ||
        this.accepted(evidence.file) !== evidence.revision || guard.revision(this.limit) !== evidence.revision)) {
      throw changed();
    }
  }

  private async readProtected(roomId: string): Promise<WorkshopPersistedSessionV2 | undefined> {
    const decoded = await this.store.forRoom(roomId).readCurrentWithRecovery();
    if (decoded && needsCheckpointRecovery(decoded)) {
      throw new PrimaryRecoveryStopped('Workshop could not verify the entire checkpoint. The stalled claim and original were kept.');
    }
    return decoded?.session;
  }

  async confirm(evidence: PrimaryRecoveryEvidence, current: () => boolean, verifyLive: () => Promise<void>): Promise<void> {
    const guard = evidence.owner ? this.files.tryPrimaryRollingGuard?.(evidence.file) : undefined;
    if (guard === 'busy') { throw busy(); }
    const check = () => this.check(evidence, current, guard);
    const verify = async () => {
      const claim = await this.claim(evidence.file);
      if (claim.state !== 'recovery-required' || claim.token !== evidence.claimToken ||
          await this.store.rollingRevisionNow() !== evidence.revision) { throw changed(); }
      check();
    };
    let step = 'check the stalled save';
    try {
      check();
      await verify();
      if (evidence.revision !== 'absent') {
        step = 'read the previous checkpoint';
        // A fresh view must never advance this tab's optimistic write baseline.
        const previous = await this.readProtected(PRIMARY_WORKSHOP_ROOM_ID);
        if (!previous) { throw changed(); }
        step = 'keep a copy of the previous checkpoint';
        if (!evidence.copy) {
          evidence.copy = {
            roomId: randomUUID(), session: { ...withoutRollingProvenance(previous), sessionId: randomUUID() }
          };
        }
        const { roomId, session } = evidence.copy;
        const found = await this.readProtected(roomId);
        if (found) {
          if (!hasSameWorkshopCheckpoint(found, session)) { throw changed(); }
        } else {
          await this.store.forRoom(roomId).writeCurrent(session, {
            beforeCommit: verify, canCommit: () => { check(); return true; }
          });
        }
      }
      step = 'verify the open room’s changes';
      await verifyLive();
      step = 'verify the recovery copy';
      if (evidence.copy) {
        const actual = await this.readProtected(evidence.copy.roomId);
        if (!actual || !hasSameWorkshopCheckpoint(actual, evidence.copy.session)) {
          throw new PrimaryRecoveryStopped('The recovery copy could not be verified. The stalled claim was kept.');
        }
      }
      step = 'clear the stalled claim';
      await verify();
      check();
      if (guard && evidence.owner) { guard.retire(evidence.owner); }
    } catch (error) {
      if (error instanceof PrimaryRecoveryStopped) { throw error; }
      throw new PrimaryRecoveryStopped(`Workshop could not ${step}. The stalled claim was kept.`);
    } finally { guard?.close(); }
  }
}
