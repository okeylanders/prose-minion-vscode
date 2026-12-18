/** File Edits D19. Persist exact evidence, never authority. The service verifies ownership separately. */
import { createHash } from 'crypto';
import {
  WORKSHOP_CREATION_STATES, WORKSHOP_CREATION_FAULTS, WORKSHOP_FILE_EDIT_RECORD_LIMITS,
  type WorkshopCreateFileProposal, type WorkshopFileEditRequestedTarget
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { projectFileFault } from '@/application/services/fileCreation/projectFileRequest';
import { boundedArrayAt, enumAt, exactObject, shapeError } from '../persistedValidation';
import { oneLineAt } from './WorkshopMemoryProposalRecords';

const id = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const identity = /^\d{1,20}:[1-9]\d{0,19}:[1-9]\d{0,19}$/u;
function chain(value: unknown, at: string, count: number): asserts value is string[] {
  boundedArrayAt(value, at, count, count, 'directory identities');
  if (!value.every(item => typeof item === 'string' && identity.test(item))) { shapeError(at, 'directory identities'); }
}

export function assertWorkshopCreation(value: unknown, at: string, target: WorkshopFileEditRequestedTarget): void {
  const card = exactObject(value, at, ['requested', 'operations', 'why', 'state', 'creation'], ['reason']);
  if (target.kind !== 'resource') { shapeError(at, 'a configured resource'); }
  oneLineAt(card.why, at + '.why', PROMPT_BUDGETS.workshopFileEdits.whyCharacters);
  enumAt(card.state, at + '.state', WORKSHOP_CREATION_STATES);
  boundedArrayAt(card.operations, at + '.operations', 1, 1, 'create operation');
  const operation = exactObject(card.operations[0], at + '.operations[0]', ['op', 'text']);
  const text = operation.text;
  if (operation.op !== 'create' || typeof text !== 'string' || projectFileFault({ ...target, text })) {
    shapeError(at, 'a valid new file');
  }
  const record = exactObject(card.creation, at + '.creation', ['root', 'parents', 'missing'],
    ['receipt', 'removal', 'attempt', 'retained', 'privateCleanupFailed', 'proofUnavailable']);
  oneLineAt(record.root, at + '.creation.root', WORKSHOP_FILE_EDIT_RECORD_LIMITS.documentUriCharacters);
  const parts = target.path.split('/');
  boundedArrayAt(record.missing, at + '.creation.missing', 0, parts.length - 1, 'new folders');
  const original = parts.length - record.missing.length;
  if (!record.missing.every((dir, i) => dir === parts.slice(0, original + i).join('/'))) {
    shapeError(at, 'the missing parent suffix in project order');
  }
  const parents = record.parents;
  chain(parents, at + '.creation.parents', original);
  if (card.reason !== undefined) {
    enumAt(card.reason, at + '.reason', WORKSHOP_CREATION_FAULTS);
    if (card.state !== 'refused' && (card.state !== 'created' || record.removal !== undefined)) { shapeError(at, 'a refusal reason only'); }
  } else if (card.state === 'refused') { shapeError(at, 'a refusal reason'); }
  const created = card.state === 'created';
  if (record.removal !== undefined) {
    enumAt(record.removal, at + '.creation.removal', ['removing', 'removed', 'unknown']);
    if (!created || record.proofUnavailable) { shapeError(at, 'removal only for confirmed creations'); }
  }
  const attempted = card.state === 'creating' || card.state === 'unknown' || record.removal !== undefined;
  if (attempted ? typeof record.attempt !== 'string' || !id.test(record.attempt) : record.attempt !== undefined) {
    shapeError(at, 'one attempt for an in-flight action or recovery');
  }
  const settled = created || card.state === 'exists' || card.state === 'refused' || card.state === 'unknown';
  if ((record.retained !== undefined && (!settled || record.retained !== 'unproved' || !record.missing.length)) ||
    (record.privateCleanupFailed !== undefined && (!settled || record.privateCleanupFailed !== true)) ||
    (record.proofUnavailable !== undefined && (!created || record.proofUnavailable !== true))) {
    shapeError(at, 'closed settlement flags');
  }
  if (!created) {
    if (record.receipt !== undefined) { shapeError(at, 'no receipt before creation'); }
    return;
  }
  const receipt = exactObject(record.receipt, at + '.creation.receipt', ['id', 'identity', 'parents', 'digest', 'byteLength'], ['retained']);
  const confirmed = receipt.parents;
  chain(confirmed, at + '.creation.receipt.parents', parts.length);
  if (typeof receipt.id !== 'string' || !id.test(receipt.id) || receipt.id === record.attempt ||
    typeof receipt.identity !== 'string' || !identity.test(receipt.identity) ||
    !parents.every((parent, i) => confirmed[i] === parent) ||
    receipt.retained !== record.retained || receipt.byteLength !== Buffer.byteLength(text) ||
    receipt.digest !== createHash('sha256').update(text).digest('hex')) {
    shapeError(at, 'a matching creation receipt');
  }
}

export function reopenWorkshopCreation(card: WorkshopCreateFileProposal): WorkshopCreateFileProposal {
  const creation = card.creation;
  if (card.state === 'creating') {
    return { ...card, state: 'unknown', creation: { ...creation, ...(creation.missing.length && { retained: 'unproved' as const }) } };
  }
  return creation.removal === 'removing' ? { ...card, creation: { ...creation, removal: 'unknown' } } : card;
}
