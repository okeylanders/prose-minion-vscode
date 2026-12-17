/** Immutable file-report format, ADR 2026-12-15 D2. Session entries never enter this codec. */
import { createHash } from 'node:crypto';
import type { InferenceCharges, WorkshopToolId } from '@messages';
import { inferenceChargesFault } from '@shared/utils/inferenceCharges';
import { isWorkshopToolId } from '@shared/constants/workshopTools';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';

export interface SavedReportSelection {
  startLine: number;
  endLine: number;
  startCharacter: number;
  length: number;
}

interface ReportUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedTokens?: number;
  cacheWriteTokens?: number;
  requestCount?: number;
}

export interface SavedReport {
  id: string;
  toolId: WorkshopToolId;
  origin: 'assistant' | 'workshop' | 'batch';
  createdAt: string;
  model: { requestedModelId: string; servedModelIds: string[] };
  sha256: string;
  selection?: SavedReportSelection;
  unsaved?: true;
  usage?: ReportUsage;
  costUsd?: number;
  /** What the report's calls cost and who billed them (ADR 2026-11-29 addendum D6e): optional, exact, forward-only. */
  charges?: InferenceCharges;
  markdown: string;
}

type DiskRecord = SavedReport & { formatVersion: 1; relativePath: string };
export type SavedReportDraft = Omit<SavedReport, 'id'>;

export const MAX_REPORT_BYTES = 16 * 1024 * 1024;
export const isReportId = (value: unknown): value is string => typeof value === 'string'
  && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
export const reportDigest = (value: string | Uint8Array): string => createHash('sha256').update(value).digest('hex');
const nonblank = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const integer = (value: unknown, minimum = 0): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;

function exact(value: unknown, required: string[], optional: string[] = []): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && required.every(key => Object.prototype.hasOwnProperty.call(value, key))
    && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}

function validSpan(value: unknown): value is SavedReportSelection {
  return exact(value, ['startLine', 'endLine', 'startCharacter', 'length'])
    && integer(value.startLine, 1) && integer(value.endLine, value.startLine)
    && integer(value.startCharacter) && integer(value.length, 1)
    && value.endLine - value.startLine < value.length;
}

function validUsage(value: unknown): value is ReportUsage {
  return exact(value, ['promptTokens', 'completionTokens', 'totalTokens'], ['cachedTokens', 'cacheWriteTokens', 'requestCount'])
    && Object.entries(value).every(([key, count]) => integer(count, key === 'requestCount' ? 1 : 0));
}

export function isSavedReport(value: unknown): value is SavedReport {
  return exact(value, ['id', 'toolId', 'origin', 'createdAt', 'model', 'sha256', 'markdown'], ['selection', 'usage', 'costUsd', 'charges', 'unsaved'])
    && (!('unsaved' in value) || value.unsaved === true)
    && isReportId(value.id) && isWorkshopToolId(value.toolId)
    && (value.origin === 'assistant' || value.origin === 'workshop' || value.origin === 'batch')
    && nonblank(value.createdAt) && Number.isFinite(Date.parse(value.createdAt)) && new Date(value.createdAt).toISOString() === value.createdAt
    && exact(value.model, ['requestedModelId', 'servedModelIds']) && nonblank(value.model.requestedModelId)
    && Array.isArray(value.model.servedModelIds) && value.model.servedModelIds.every(nonblank)
    && nonblank(value.sha256) && /^[a-f0-9]{64}$/.test(value.sha256) && nonblank(value.markdown)
    && (!('selection' in value) || validSpan(value.selection))
    && (!('usage' in value) || validUsage(value.usage))
    && (!('costUsd' in value) || (typeof value.costUsd === 'number' && Number.isFinite(value.costUsd) && value.costUsd >= 0))
    && (!('charges' in value) || inferenceChargesFault(value.charges) === undefined);
}

/** JSON.parse silently collapses repeated keys. Walk the validated syntax once, including escaped key spellings. */
function uniqueKeys(text: string): boolean {
  const objects: Set<string>[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') { objects.push(new Set()); }
    if (text[i] === '}') { objects.pop(); }
    if (text[i] !== '"') { continue; }
    const start = i;
    while (text[++i] !== '"') {
      if (text[i] === '\\') { i++; }
    }
    let after = i + 1;
    while (/\s/.test(text[after])) { after++; }
    if (text[after] !== ':') { continue; }
    const key = JSON.parse(text.slice(start, i + 1)) as string;
    const seen = objects[objects.length - 1];
    if (seen.has(key)) { return false; }
    seen.add(key);
  }
  return true;
}

export function decodeSavedReport(bytes: Uint8Array, relativePath: string, id: string): SavedReport | undefined {
  if (bytes.byteLength > MAX_REPORT_BYTES || !isSafeConfiguredResourcePath(relativePath)) { return undefined; }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { return undefined; }
    const { formatVersion, relativePath: recordedPath, ...report } = parsed as DiskRecord;
    return formatVersion === 1 && recordedPath === relativePath && report.id === id && isSavedReport(report) && uniqueKeys(text)
      ? report : undefined;
  } catch {
    return undefined;
  }
}

export function encodeSavedReport(report: SavedReport, relativePath: string): Uint8Array | undefined {
  if (!isSavedReport(report)) { return undefined; }
  const record: DiskRecord = { formatVersion: 1, relativePath, ...report };
  const bytes = new TextEncoder().encode(JSON.stringify(record) + '\n');
  return decodeSavedReport(bytes, relativePath, report.id) ? bytes : undefined;
}
