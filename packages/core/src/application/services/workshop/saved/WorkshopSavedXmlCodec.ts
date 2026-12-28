/** Saved reports and dictionary reads have no paid options. Every operation has a closed grammar. */
import { isContextPathGroup } from '@shared/types/context';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { DICTIONARY_HISTORY_SEARCH_QUERY_CHARS } from '@shared/constants/dictionaryHistory';
import type { WorkshopSavedRequest } from '@shared/types/workshopCapabilities';
import type { WorkshopCapabilityInspection, WorkshopCapabilityRejectionReason } from '../WorkshopCapabilityXmlCodec';
import type { WorkshopCapabilityXmlCall } from '../WorkshopCapabilityXmlDocument';
import { workshopCapabilityPage } from '../WorkshopCapabilityPaging';
import { isSafeConfiguredResourcePath } from '../WorkshopConfiguredResourceLookup';
import { isReportId, reportDigest } from '@/infrastructure/storage/SavedReportCodec';

type Operation = WorkshopSavedRequest['capability'];

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the closed operation names. */
/** Every field each operation has. */
const FIELDS: Readonly<Record<Operation, readonly string[]>> = {
  'reports.catalog': ['group', 'path', 'page', 'versions'],
  'reports.read': ['id'],
  'dictionary.history': ['query', 'file', 'page'],
  'dictionary.entry': ['id']
};
/* eslint-enable @typescript-eslint/naming-convention */

/** Where a file listing's group goes: a group beside a path is refused, so the field's name alone would mislead. */
export const WORKSHOP_REPORTS_GROUP_REQUIRED =
  'Name the group once: <group>chapters</group> for a whole group, or as the attribute of one file, ' +
  '<path group="chapters">…</path>. Never send both.';

/** A field a rejection may name: one the grammar has. Any other name is the caller's own text. */
export function isWorkshopSavedField(operation: string, field: string): boolean {
  return Object.prototype.hasOwnProperty.call(FIELDS, operation) && FIELDS[operation as Operation].includes(field);
}

export function savedReportReference(group: string, path: string, id: string): string {
  return ['report', group, reportDigest(group + '\0' + path), id].join('.');
}

export function parseSavedReportReference(value: string) {
  const [prefix, group, digest, id, ...rest] = value.split('.');
  return prefix === 'report' && isContextPathGroup(group) && /^[a-f0-9]{64}$/.test(digest)
    && isReportId(id) && !rest.length ? { group, digest, id } : undefined;
}

export function isDictionaryReference(value: string): boolean {
  return /^dict-hist-\d{1,16}-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
}

/** Trimming a saved label could select a different file. */
export function isSavedFileFilter(value: string): boolean {
  return value.trim() === value && isSafeConfiguredResourcePath(value);
}

export function inspectWorkshopSavedCall(operation: Operation, call: WorkshopCapabilityXmlCall): WorkshopCapabilityInspection {
  const { fields, elements } = call;
  const reject = (reason: WorkshopCapabilityRejectionReason, field: string): WorkshopCapabilityInspection =>
    ({ kind: 'invalid', reason, field, operation });
  const names = FIELDS[operation];
  for (const element of elements) {
    if (!names.includes(element.name)) { return reject('unexpected-field', element.name); }
    if (!element.value.trim()) { return reject(element.name === 'page' ? 'invalid-page' : 'empty-field', element.name); }
  }
  const rawPage = fields.get('page');
  const parsed = rawPage === undefined ? undefined : workshopCapabilityPage(rawPage);
  if (parsed?.kind === 'invalid') { return reject('invalid-page', 'page'); }
  const page = parsed ? { page: parsed.page } : {};
  if (operation === 'reports.catalog') {
    const path = elements.find(element => element.name === 'path');
    if (path && fields.has('group')) { return reject('conflicting-scope', 'group'); }
    const group = path ? path.attributes.group : fields.get('group');
    if (!group) { return reject('missing-field', 'group'); }
    if (!isContextPathGroup(group)) { return reject('unknown-resource-group', 'group'); }
    if (path && path.value.length > PROMPT_BUDGETS.workshopResource.pathCharacters) { return reject('oversized-input', 'path'); }
    if (path && !isSavedFileFilter(path.value)) { return reject('invalid-resource-path', 'path'); }
    const versions = fields.get('versions');
    if (versions && (!path || versions !== 'all')) { return reject('unexpected-field', 'versions'); }
    return { kind: 'request', request: {
      capability: operation, group, ...(path && { path: path.value }), ...(versions && { versions: 'all' as const }), ...page
    } };
  }
  if (operation === 'dictionary.history') {
    const query = fields.get('query');
    const file = fields.get('file');
    if (query && query.length > DICTIONARY_HISTORY_SEARCH_QUERY_CHARS) { return reject('oversized-input', 'query'); }
    if (file && file.length > PROMPT_BUDGETS.workshopResource.pathCharacters) { return reject('oversized-input', 'file'); }
    if (file && !isSavedFileFilter(file)) { return reject('invalid-resource-path', 'file'); }
    return { kind: 'request', request: { capability: operation, ...(query && { query }), ...(file && { file }), ...page } };
  }
  if (!elements.length) { return reject('missing-field', 'id'); }
  if (elements.length > PROMPT_BUDGETS.workshopSaved.readItems) { return reject('too-many-saved-items', 'id'); }
  const ids = elements.map(element => element.value);
  if (new Set(ids).size !== ids.length) { return reject('duplicate-saved-id', 'id'); }
  if (ids.some(id => operation === 'reports.read' ? !parseSavedReportReference(id) : !isDictionaryReference(id))) {
    return reject('invalid-saved-id', 'id');
  }
  return { kind: 'request', request: { capability: operation, ids } };
}
