import { readWorkshopResultSections } from '@shared/constants/workshopResultSections';
import { readContextGroupMatch } from '@/application/services/ContextGroupNarrowing';
import type { WorkshopCapabilityRejectionReason } from '../WorkshopCapabilityXmlCodec';
import type { WorkshopCapabilityXmlCall, WorkshopCapabilityXmlField, WorkshopCapabilityXmlFieldPolicy } from '../WorkshopCapabilityXmlDocument';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { isContextPathGroup } from '@shared/types/context';
import { WORKSHOP_MEASURE_OPERATIONS, workshopCadenceSentenceSelectionFault, type WorkshopCadenceView,
  type WorkshopMeasureOperation, type WorkshopMeasureScope, type WorkshopMeasureRequest } from '@shared/types/workshopCapabilities';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';

const limits = PROMPT_BUDGETS.workshopMeasure;
const measureOperations: ReadonlySet<string | undefined> = new Set(WORKSHOP_MEASURE_OPERATIONS);

export const WORKSHOP_MEASURE_FIELD_POLICY: WorkshopCapabilityXmlFieldPolicy = {
  repeatable: (operation, field) => (measureOperations.has(operation) && (field === 'group' || field === 'path'))
    || (operation === 'measure.search' && (field === 'target' || field === 'section'))
    || (operation === 'measure.cadence' && field === 'sentence'),
  attributes: (operation, field) => {
    if (!measureOperations.has(operation)) { return []; }
    if (field === 'group') { return ['match']; }
    return field === 'path' ? ['group'] : [];
  }
};

/** A cursor identifies a held snapshot and one of its rows. Ownership is checked on the turn. */
const CURSOR = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.([1-9]\d{0,15})$/;

type Invalid = { kind: 'invalid'; operation: WorkshopMeasureOperation; reason: WorkshopCapabilityRejectionReason; field?: string };
type Inspection = Invalid | { kind: 'request'; request: WorkshopMeasureRequest };

export function inspectWorkshopMeasureCall(operation: WorkshopMeasureOperation,
  call: Pick<WorkshopCapabilityXmlCall, 'fields' | 'elements'>): Inspection {
  const reject = (reason: WorkshopCapabilityRejectionReason, field?: string): Invalid =>
    ({ kind: 'invalid', operation, reason, ...(field ? { field } : {}) });
  const cursor = call.fields.get('cursor');
  if (cursor !== undefined) {
    const row = CURSOR.exec(cursor)?.[1];
    if (call.elements.length !== 1 || !row || !Number.isSafeInteger(Number(row))) {
      return reject('invalid-cursor', 'cursor');
    }
    return { kind: 'request', request: { capability: operation, cursor } };
  }
  const scopes: WorkshopMeasureScope[] = [];
  const targets: string[] = [];
  const selections: string[] = [];
  const sentences: string[] = [];
  let cadenceView: WorkshopCadenceView | undefined;
  let view: 'summary' | 'sentences' | undefined;
  for (const element of call.elements) {
    const { name, value } = element;
    if (name === 'target' && operation === 'measure.search') {
      if (!value) { return reject('empty-field', name); }
      if (targets.length >= limits.targets || value.length > limits.targetCharacters) { return reject('oversized-input', name); }
      targets.push(value);
    } else if (name === 'section' && operation === 'measure.search') {
      selections.push(value);
    } else if (name === 'sentence' && operation === 'measure.cadence') {
      if (sentences.length >= limits.cadenceSentences) { return reject('oversized-input', name); }
      sentences.push(value);
    } else if (name === 'view' && operation === 'measure.cadence') {
      if (value !== 'summary' && value !== 'sentences' && value !== 'words') { return reject('invalid-detail', name); }
      cadenceView = value;
    } else if (name === 'view' && operation === 'measure.stats') {
      if (value !== 'summary' && value !== 'sentences') { return reject('invalid-detail', name); }
      view = value;
    } else {
      const scope = readScope(element);
      if (typeof scope === 'string') { return reject(scope, name); }
      if (scopes.length >= limits.scopes) { return reject('oversized-input', name); }
      scopes.push(scope);
    }
  }
  if (!scopes.length) { return reject('missing-field', 'scope'); }
  if (operation === 'measure.cadence') {
    const selection = sentences.length ? sentences : undefined;
    const fault = workshopCadenceSentenceSelectionFault(cadenceView, selection);
    if (fault) { return reject(fault, 'sentence'); }
    return { kind: 'request', request: {
      capability: operation, scopes, ...(cadenceView ? { view: cadenceView } : {}), ...(selection ? { sentences: selection } : {})
    } };
  }
  if (operation === 'measure.search') {
    if (!targets.length) { return reject('missing-field', 'target'); }
    const sections = readWorkshopResultSections(selections);
    if (selections.length && !sections) { return reject('invalid-section', 'section'); }
    return { kind: 'request', request: { capability: operation, scopes, targets, ...(sections && { sections }) } };
  }
  if (operation === 'measure.stats') {
    return { kind: 'request', request: { capability: operation, scopes, ...(view ? { view } : {}) } };
  }
  return { kind: 'request', request: { capability: operation, scopes } };
}

function readScope({ name, attributes, value }: WorkshopCapabilityXmlField): WorkshopMeasureScope | WorkshopCapabilityRejectionReason {
  switch (name) {
    case 'excerpt':
    case 'selectedText':
      return value ? 'invalid-scope' : { kind: name };
    case 'group': {
      if (!isContextPathGroup(value)) { return 'unknown-resource-group'; }
      if (attributes.match === undefined) { return { kind: 'group', group: value }; }
      const narrowed = readContextGroupMatch([attributes.match]);
      if (narrowed.kind === 'refused') { return 'unsafe-match'; }
      return { kind: 'group', group: value, match: [...narrowed.patterns] };
    }
    case 'path': {
      const group = attributes.group;
      if (!group || !isContextPathGroup(group)) { return 'unknown-resource-group'; }
      if (value.length > PROMPT_BUDGETS.workshopResource.pathCharacters) { return 'oversized-input'; }
      if (!isSafeConfiguredResourcePath(value)) { return 'invalid-resource-path'; }
      return { kind: 'file', file: { group, path: value } };
    }
    default:
      return 'unexpected-field';
  }
}
