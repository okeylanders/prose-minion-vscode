/** The window's one owner of project file creation and guarded removal (File Edits D15–D19). */
import { createHash, randomUUID } from 'crypto';
import type { ContextResourceResolver } from '@/infrastructure/context/ContextResourceResolver';
import type { FileEditAuthorityEpoch } from '@/platform/FileEditAuthorityEpoch';
import type { SettingsStore } from '@/platform/SettingsStore';
import { WORKSHOP_FILE_EDITS_SETTING, coerceWorkshopFileEditsMode } from '@messages/workshop/fileEdits';
import type {
  ProjectFileAuthority, ProjectFileFault, ProjectFileHost, ProjectFilePress, ProjectFilePublication, ProjectFileReceipt,
  ProjectFileRefusal, ProjectFileRemoval, ProjectFileRequest, ProjectFileStaging, ProjectFileTicket, StagedProjectFile
} from './ProjectFileCreate';
import { projectFileFault } from './projectFileRequest';

export interface ProjectFileCreateDependencies {
  readonly resolver: Pick<ContextResourceResolver, 'prospective'>;
  readonly settings: Pick<SettingsStore, 'get'>;
  readonly epoch: FileEditAuthorityEpoch;
  readonly host: ProjectFileHost;
  readonly memory: {
    get(key: string): string | undefined;
    update(key: string, digest: string | undefined): PromiseLike<void>;
  };
}

const refuse = (reason: ProjectFileFault): ProjectFileRefusal => ({ kind: 'refused', reason });
const proof = (id: string) => 'projectCreation.' + id;
const recovery = (id: string) => 'projectRecovery.' + id;
const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(id);

/** Editable sessions cannot grant ownership. Bind every relevant target and receipt field to the private host proof. */
function evidence(file: StagedProjectFile, receipt: ProjectFileReceipt, attempt?: string): string {
  return createHash('sha256').update(JSON.stringify([
    file.group, file.root, file.path, file.parents, file.missing, file.text,
    receipt.id, receipt.parents, receipt.identity, receipt.byteLength, receipt.digest, receipt.retained, attempt
  ])).digest('hex');
}

export class ProjectFileCreateService {
  private busy = false;

  constructor(private readonly deps: ProjectFileCreateDependencies) { }

  providerLimited(): boolean { return this.deps.host.providerLimited(); }

  stage(input: ProjectFileRequest): ProjectFileStaging {
    try {
      const result = this.resolve(input);
      if (result.kind === 'refused') { return result; }
      const chain = this.deps.host.inspect(result.root, input.path);
      if (chain.kind === 'refused') { return chain; }
      const { group, path, text } = input;
      return { kind: 'staged', file: { group, path, text, root: result.root, parents: chain.parents, missing: chain.missing } };
    } catch { return refuse('unavailable'); }
  }

  async create(file: StagedProjectFile, press: ProjectFilePress): Promise<ProjectFilePublication> {
    return this.mutate('create', file, press, async (attempt, current) => {
      const result = this.deps.host.publish(file, attempt, current);
      if (result.kind !== 'created') { return result; }
      // A lost receipt or editor failure can never undo or retry a proved publication.
      try {
        const digest = evidence(file, result.receipt);
        const key = proof(attempt);
        await this.deps.memory.update(key, digest);
        if (this.deps.memory.get(key) !== digest) { return { ...result, proofUnavailable: true }; }
      } catch { return { ...result, proofUnavailable: true }; }
      return result;
    });
  }

  async remove(file: StagedProjectFile, receipt: ProjectFileReceipt, press: ProjectFilePress): Promise<ProjectFileRemoval> {
    const owns = () => validId(receipt.id) && this.deps.memory.get(proof(receipt.id)) === evidence(file, receipt);
    return this.mutate('remove', file, press, async (attempt, current) => {
      if (!owns()) { return refuse('ownership'); }
      // A private recovery record conveys read-only reveal authority for this attempt.
      const key = recovery(attempt);
      const digest = evidence(file, receipt, attempt);
      try {
        await this.deps.memory.update(key, digest);
        if (this.deps.memory.get(key) !== digest) { return refuse('checkpoint'); }
      } catch { return refuse('checkpoint'); }
      if (!current() || !owns()) { return refuse('changed'); }
      // Reserve the private proof before dispatch. A lost answer or failed retirement must never rearm Remove.
      const proofKey = proof(receipt.id);
      const original = evidence(file, receipt);
      const reservation = 'removing.' + digest;
      try {
        await this.deps.memory.update(proofKey, reservation);
      } catch { return refuse('checkpoint'); }
      const authorized = () => current() && this.deps.memory.get(proofKey) === reservation && evidence(file, receipt) === original;
      const result = authorized()
        ? await this.deps.host.trash(file, receipt, attempt, authorized)
        : refuse('changed');
      try {
        if (result.kind !== 'unknown' && this.deps.memory.get(proofKey) === reservation) {
          await this.deps.memory.update(proofKey, result.kind === 'removed' ? undefined : original);
        }
        if (result.kind === 'refused') { await this.deps.memory.update(key, undefined); }
      } catch { /* An unretired reservation still blocks a second removal. The verified disk result stands. */ }
      return result;
    }, owns);
  }

  /** The room persists the created result before asking for the first Open. */
  async open(file: StagedProjectFile, receipt: ProjectFileReceipt, current: ProjectFileAuthority): Promise<boolean> {
    try {
      const { allowed } = this.authority(file, current);
      return validId(receipt.id) && allowed() && this.deps.memory.get(proof(receipt.id)) === evidence(file, receipt) &&
        await this.deps.host.open(file, receipt, allowed);
    } catch { return false; }
  }

  /** Read-only advice for the card. Removal repeats every check at dispatch. */
  checkRemoval(file: StagedProjectFile, receipt: ProjectFileReceipt, current: ProjectFileAuthority): ProjectFileFault | undefined {
    try {
      const { allowed, fault } = this.authority(file, current);
      const blocked = fault();
      if (blocked) { return blocked; }
      if (!this.deps.host.checkRemoval) { return 'unavailable'; }
      if (!validId(receipt.id) || this.deps.memory.get(proof(receipt.id)) !== evidence(file, receipt)) { return 'ownership'; }
      return this.deps.host.checkRemoval(file, receipt, allowed);
    } catch { return 'unavailable'; }
  }

  async reveal(file: StagedProjectFile, receipt: ProjectFileReceipt, attempt: string, current: ProjectFileAuthority, checkOnly = false): Promise<boolean> {
    try {
      const { allowed } = this.authority(file, current);
      if (!validId(attempt) || !validId(receipt.id) || !allowed() || this.busy) { return false; }
      const expected = evidence(file, receipt, attempt);
      if (this.deps.memory.get(recovery(attempt)) !== expected) { return false; }
      const interrupted = this.deps.memory.get(proof(receipt.id)) === 'removing.' + expected;
      return await this.deps.host.reveal(file, receipt, attempt, allowed, interrupted, checkOnly);
    } catch { return false; }
  }

  private resolve(file: ProjectFileRequest): { kind: 'matched'; root: string } | ProjectFileRefusal {
    const fault = projectFileFault(file);
    if (fault) { return refuse(fault); }
    const { section, key } = WORKSHOP_FILE_EDITS_SETTING;
    if (coerceWorkshopFileEditsMode(this.deps.settings.get(section, key)) !== 'ask') { return refuse('off'); }
    if (this.providerLimited()) { return refuse('provider-limit'); }
    if (!this.deps.host.available()) { return refuse('unavailable'); }
    const membership = this.deps.resolver.prospective(file.group, file.path);
    if (membership.kind === 'matched') { return membership; }
    return refuse(membership.kind === 'unmatched' ? 'not-in-group' : membership.kind === 'ambiguous' ? 'one-folder' : 'unavailable');
  }

  private authority(file: StagedProjectFile, current: ProjectFileAuthority) {
    const epoch = this.deps.epoch.current();
    const original = JSON.stringify(file);
    const fault = (): ProjectFileFault | undefined => {
      try {
        if (!current() || this.deps.epoch.current() !== epoch || JSON.stringify(file) !== original) { return 'changed'; }
        const result = this.resolve(file);
        if (result.kind === 'refused') { return result.reason; }
        return result.root === file.root ? undefined : 'changed';
      } catch { return 'unavailable'; }
    };
    return { fault, allowed: () => !fault() };
  }

  /** The claim owner joins duplicates. Across rooms a second press never queues behind a disk effect. */
  private async mutate<T extends ProjectFilePublication | ProjectFileRemoval>(
    action: ProjectFileTicket['action'], file: StagedProjectFile, press: ProjectFilePress,
    dispatch: (attempt: string, current: ProjectFileAuthority) => Promise<T>,
    owns?: ProjectFileAuthority
  ): Promise<T | ProjectFileRefusal | { kind: 'unknown'; attempt: string }> {
    if (this.busy) { return refuse('busy'); }
    this.busy = true;
    const attempt = randomUUID();
    let dispatched = false;
    try {
      const { allowed: current, fault } = this.authority(file, () => press.current());
      const before = fault();
      if (before) { return refuse(before); }
      if (owns && !owns()) { return refuse('ownership'); }
      const durable = await press.checkpoint({ action, attempt });
      if (durable?.attempt !== attempt || durable.action !== action) { return refuse('checkpoint'); }
      const after = fault();
      if (after) { return refuse(after); }
      dispatched = true;
      return await dispatch(attempt, current);
    } catch {
      return dispatched ? { kind: 'unknown', attempt } : refuse('checkpoint');
    } finally {
      this.busy = false;
    }
  }
}

export type ProjectFileCreation = Pick<ProjectFileCreateService, 'providerLimited' | 'stage' | 'create' | 'remove' | 'open' | 'reveal' | 'checkRemoval'>;
