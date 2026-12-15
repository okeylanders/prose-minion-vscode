/** A single new-file press, inside the file edit handler's existing claim. File Edits D17–D19. */
import { isDeepStrictEqual } from 'util';
import type {
  WorkshopCreateFileProposal, WorkshopFileEditAction, WorkshopFileEditPreview, WorkshopFileEditResultPayload
} from '@messages';
import type { ProjectFileCreation } from '@/application/services/fileCreation/ProjectFileCreateService';
import type {
  ProjectFilePress, ProjectFilePublication, ProjectFileRemoval, StagedProjectFile
} from '@/application/services/fileCreation/ProjectFileCreate';

type Card = WorkshopCreateFileProposal;
type Result = Pick<WorkshopFileEditResultPayload, 'answer' | 'state' | 'reason'>;

export interface WorkshopCreationPress {
  service?: ProjectFileCreation;
  ownsClaim(): boolean;
  allowed(): boolean;
  read(): Card | undefined;
  record(next: Card, dirty: boolean): void;
  persist(next: Card): Promise<boolean>;
}

const changed: Result = { answer: 'room-changed', reason: 'room-changed' };
const refused = (card: Card, reason: string): Result => ({ answer: 'refused', state: card.state, reason });

function stagedFile({ requested, creation, operations }: Card): StagedProjectFile | undefined {
  const { root, parents, missing } = creation;
  return root && parents ? { group: requested.group, path: requested.path, text: operations[0].text, root, parents, missing } : undefined;
}

/** Preview is advisory and read-only. The writer's next press still goes through the full service checks. */
export async function previewWorkshopCreation(
  card: Card, service: ProjectFileCreation | undefined, current: () => boolean
): Promise<WorkshopFileEditPreview> {
  const file = stagedFile(card);
  const { receipt, removal, attempt } = card.creation;
  const disabled = { kind: 'creation', reason: 'unavailable' } as const;
  if (!file || !receipt || !service || !current() || card.state !== 'created') { return disabled; }
  try {
    if (removal) {
      const recovered = removal !== 'removing' && !!attempt && await service.reveal(file, receipt, attempt, current, true);
      return { kind: 'creation', recovered };
    }
    return { kind: 'creation', reason: service.checkRemoval(file, receipt, current) };
  } catch { return disabled; }
}

export async function actOnWorkshopCreation(action: WorkshopFileEditAction, card: Card, context: WorkshopCreationPress): Promise<Result> {
  const replay: Result = { answer: 'replayed', state: card.state };
  const { service } = context;
  const { receipt, removal, attempt } = card.creation;
  const file = stagedFile(card);
  let expected = card;
  const held = () => context.ownsClaim() && isDeepStrictEqual(context.read(), expected);
  const current = () => held() && context.allowed();
  if (!held()) { return changed; }
  if (action === 'decline' && card.state === 'pending') {
    context.record({ ...card, state: 'declined' }, true);
    return { answer: 'settled', state: 'declined' };
  }
  if (action === 'apply' || action === 'review') { return refused(card, 'no-card'); }
  const pending = action === 'create' && card.state === 'pending';
  const created = card.state === 'created' && !!receipt;
  const recovering = removal === 'removed' || removal === 'unknown';
  if (!pending && !(created && ((action === 'reveal' && recovering) ||
    ((action === 'open' || action === 'remove') && !removal)))) { return replay; }
  if (!file || !service || !current()) { return refused(card, 'creation-unavailable'); }
  if (service.providerLimited()) { return refused(card, 'provider-limit'); }
  if (action === 'open' || action === 'reveal') {
    const ok = receipt && (action === 'open' ? await service.open(file, receipt, current) :
      attempt && await service.reveal(file, receipt, attempt, current));
    if (!held()) { return changed; }
    return ok ? { answer: 'settled', state: card.state } : refused(card, action === 'open' ? 'open-failed' : 'reveal-failed');
  }
  if (action !== 'create' && action !== 'remove') { return replay; }

  const press: ProjectFilePress = {
    current,
    async checkpoint(ticket) {
      if (!current() || ticket.action !== action || expected !== card) { return undefined; }
      const { reason: _reason, ...initial } = card;
      expected = action === 'create'
        ? { ...initial, state: 'creating', creation: { ...card.creation, attempt: ticket.attempt } }
        : { ...initial, creation: { ...card.creation, attempt: ticket.attempt, removal: 'removing' } };
      context.record(expected, false);
      return await context.persist(expected) && current() ? ticket : undefined;
    }
  };
  let result: ProjectFilePublication | ProjectFileRemoval;
  try {
    result = action === 'remove' && receipt ? await service.remove(file, receipt, press) : await service.create(file, press);
  } catch {
    if (expected === card || !expected.creation.attempt) { return refused(card, 'creation-unavailable'); }
    result = { kind: 'unknown', attempt: expected.creation.attempt };
  }
  if (!held()) { return changed; }
  if (result.kind === 'refused' && (result.reason === 'checkpoint' || result.reason === 'busy')) {
    if (expected !== card) { context.record(card, true); }
    return refused(card, result.reason === 'checkpoint' ? 'checkpoint-failed' : 'creation-busy');
  }
  const final = settle(card, action, result);
  context.record(final, true);
  expected = final;
  const durable = await context.persist(final);
  if (!held()) { return changed; }
  if (!durable) { return { answer: 'settled', state: final.state, reason: 'creation-save-failed' }; }
  if (result.kind === 'created' && !result.proofUnavailable && current()) {
    const opened = await service.open(file, result.receipt, current);
    if (!held()) { return changed; }
    if (!opened) { return { answer: 'settled', state: 'created', reason: 'open-failed' }; }
  }
  return { answer: 'settled', state: final.state };
}

function settle(card: Card, action: 'create' | 'remove', result: ProjectFilePublication | ProjectFileRemoval): Card {
  const { reason: _reason, ...initial } = card;
  const creation = { ...card.creation, ...(result.privateCleanupFailed && { privateCleanupFailed: true as const }) };
  if (result.kind === 'created') {
    return {
      ...initial, state: 'created', creation: {
        ...creation, receipt: result.receipt,
        ...(result.receipt.retained && { retained: result.receipt.retained }), ...(result.proofUnavailable && { proofUnavailable: true })
      }
    };
  }
  if (result.retained) { creation.retained = result.retained; }
  if (result.kind === 'refused') {
    return { ...initial, state: action === 'remove' ? 'created' : 'refused', reason: result.reason, creation };
  }
  if (result.kind === 'exists') { return { ...initial, state: 'exists', creation }; }
  if (action === 'remove') {
    return { ...initial, creation: { ...creation, removal: result.kind, attempt: result.attempt } };
  }
  if (creation.missing.length) { creation.retained = 'unproved'; }
  return { ...initial, state: 'unknown', creation: { ...creation, attempt: result.attempt } };
}
