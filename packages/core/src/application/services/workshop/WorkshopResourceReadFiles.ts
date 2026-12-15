/**
 * The files one `resource.read` names, resolved (ADR 2026-11-14 D6): each is
 * either ready to read, with its lines and the window the request selects,
 * or carries its own outcome, in the words a one-path read has always used.
 * One bad path never fails the others.
 *
 * **One file, read once** (ADR 2026-11-20 S53). Two pairs can name one file
 * (one file in two groups). A later pair resolving to a file an earlier one
 * already named is its own outcome, `same-file`, before anything of it is
 * loaded: no text, no manifest row, no line range, no fingerprint and no
 * share of the read, so no continuation can name it.
 */

import type {
  ContextResourceProvider,
  ContextResourceSummary
} from '@/domain/models/ContextGeneration';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ContextPathGroup } from '@shared/types';
import { hostFileIdentity } from '@/infrastructure/context/ContextGroupFiles';
import type { WorkshopResourceReadFile } from '@shared/types/workshopCapabilities';
import {
  configuredGroupFilesOnce,
  resolveConfiguredResource,
  type ConfiguredResourceGroupFiles
} from '@/application/services/ConfiguredResourceLookup';
import { configuredResourceFingerprint } from './WorkshopConfiguredResourceLookup';

/** Why a named file was not read at all. `line-too-long` is the packing's, not this module's. */
export type WorkshopResourceFileFault =
  | 'missing'
  | 'ambiguous'
  /** The group's file list could not be read, so the pair named no confirmed file (S50). */
  | 'unverified'
  | 'too-large'
  | 'unreadable'
  | 'start-past-end'
  /** The pair names a file an earlier pair of the same read named (S53). */
  | 'same-file';

export interface WorkshopResourceReadyFile {
  readonly kind: 'ready';
  readonly group: ContextPathGroup;
  /** The canonical configured path. */
  readonly path: string;
  readonly label: string;
  readonly workspaceFolder?: string;
  /** Every line of the file, split at LF or CRLF. */
  readonly lines: readonly string[];
  readonly totalLines: number;
  /** The whole file's UTF-8 bytes, its lines joined by LF. */
  readonly totalBytes: number;
  /** The selected window, 1-based and inclusive. */
  readonly startLine: number;
  readonly selectedEndLine: number;
  /** Each selected line's UTF-8 bytes, from `startLine`. */
  readonly lineBytes: readonly number[];
  readonly lineNumbers?: true;
  /** The selected window's UTF-8 bytes including LF separators and any numbering. */
  readonly windowBytes: number;
  /** SHA-256 of the whole file as loaded. Host-private. */
  readonly fingerprint: string;
}

export interface WorkshopResourceFaultedFile {
  readonly kind: 'fault';
  readonly group: ContextPathGroup;
  /** The canonical configured path when the lookup found one; else the path as named. */
  readonly path: string;
  readonly fault: WorkshopResourceFileFault;
  /** Why, in the read's own words. */
  readonly error: string;
  /** What a one-path read reports beside the error. */
  readonly metadata: Readonly<Record<string, unknown>>;
}

export type WorkshopResourcePreparedFile = WorkshopResourceReadyFile | WorkshopResourceFaultedFile;

export interface WorkshopResourceFileSource {
  provider(): Promise<ContextResourceProvider>;
  /** The authoritative listing a pair's file is named from (ADR 2026-11-20 S50). */
  readonly groupFiles: ConfiguredResourceGroupFiles;
  throwIfAborted(): void;
}

interface ReadWindow {
  readonly startLine?: number;
  readonly endLine?: number;
  readonly lineNumbers?: true;
}

/** Decimal digits, padding and the tab each occupy one UTF-8 byte. */
export function resourcePrefixBytes(startLine: number, endLine: number): number {
  return (endLine - startLine + 1) * (String(endLine).length + 1);
}

/** Resolve each named file against one fresh provider for this read. */
export async function prepareWorkshopResourceFiles(
  source: WorkshopResourceFileSource,
  files: readonly WorkshopResourceReadFile[],
  lines: ReadWindow
): Promise<WorkshopResourcePreparedFile[]> {
  const provider = await source.provider();
  source.throwIfAborted();
  const resources = provider.listResources();
  // One authoritative listing per group for this read.
  const groupFiles = configuredGroupFilesOnce(source.groupFiles);
  // Host identities of the files already named in this read.
  const named = new Set<string>();
  const prepared: WorkshopResourcePreparedFile[] = [];
  for (const file of files) {
    prepared.push(await prepareFile(source, provider, resources, groupFiles, named, file, lines));
    source.throwIfAborted();
  }
  return prepared;
}

async function prepareFile(
  source: WorkshopResourceFileSource,
  provider: ContextResourceProvider,
  resources: readonly ContextResourceSummary[],
  groupFiles: ConfiguredResourceGroupFiles,
  named: Set<string>,
  file: WorkshopResourceReadFile,
  lines: ReadWindow
): Promise<WorkshopResourcePreparedFile> {
  const budgets = PROMPT_BUDGETS.workshopResource;
  const lookup = await resolveConfiguredResource(resources, file.group, file.path, groupFiles);
  source.throwIfAborted();
  if (lookup.kind === 'ambiguous') {
    return fault(file, 'ambiguous',
      'The requested path matches more than one configured resource when letter case is ignored.', {});
  }
  if (lookup.kind === 'missing') {
    return fault(file, 'missing',
      'The requested path is not one of the configured project resources in that group.', {});
  }
  if (lookup.kind === 'unverified') {
    return fault(file, 'unverified',
      "The project's file list could not be read, so this file could not be confirmed. Try again.", {});
  }
  const resource = lookup.resource;
  const identity = hostFileIdentity(resource.absolutePath);
  if (named.has(identity)) {
    return fault(file, 'same-file',
      'The requested path names the same file as an earlier path in this read, so it is read once, there.', {});
  }
  named.add(identity);
  if (resource.sizeBytes > budgets.readSourceBytes) {
    return fault(resource, 'too-large',
      `The configured project resource exceeds the ${budgets.readSourceBytes}-byte source-read ceiling.`,
      { sourceBytes: resource.sizeBytes, sourceByteCeiling: budgets.readSourceBytes });
  }

  const loaded = (await provider.loadResources([resource.path])).find(item =>
    item.group === resource.group && item.path.toLowerCase() === resource.path.toLowerCase()
  );
  source.throwIfAborted();
  if (!loaded) {
    return fault(resource, 'unreadable', 'The configured project resource could not be read.', {});
  }
  const loadedBytes = Buffer.byteLength(loaded.content, 'utf8');
  if (loadedBytes > budgets.readSourceBytes) {
    return fault(loaded, 'too-large',
      `The configured project resource changed beyond the ${budgets.readSourceBytes}-byte source-read ceiling.`,
      { workspaceFolder: loaded.workspaceFolder, sourceBytes: loadedBytes, sourceByteCeiling: budgets.readSourceBytes });
  }

  const allLines = loaded.content.split(/\r?\n/);
  const totalLines = allLines.length;
  const startLine = lines.startLine ?? 1;
  if (startLine > totalLines) {
    return fault(loaded, 'start-past-end',
      `The requested start line ${startLine} is beyond the file's ${totalLines} lines.`,
      { workspaceFolder: loaded.workspaceFolder, startLine, totalLines });
  }
  const selectedEndLine = Math.min(lines.endLine ?? startLine + budgets.readDefaultLines - 1, totalLines);
  const lineBytes = allLines.slice(startLine - 1, selectedEndLine).map(line => Buffer.byteLength(line, 'utf8'));
  return {
    kind: 'ready',
    group: loaded.group,
    path: loaded.path,
    label: loaded.label,
    workspaceFolder: loaded.workspaceFolder,
    lines: allLines,
    totalLines,
    totalBytes: Buffer.byteLength(allLines.join('\n'), 'utf8'),
    startLine,
    selectedEndLine,
    lineBytes,
    ...(lines.lineNumbers && { lineNumbers: true }),
    windowBytes: joinedBytes(lineBytes) + (lines.lineNumbers ? resourcePrefixBytes(startLine, selectedEndLine) : 0),
    fingerprint: configuredResourceFingerprint(loaded.content)
  };
}

/** The bytes of lines joined by LF. */
export function joinedBytes(lineBytes: readonly number[]): number {
  return lineBytes.reduce((total, bytes) => total + bytes, 0) + Math.max(0, lineBytes.length - 1);
}

function fault(
  file: { readonly group: ContextPathGroup; readonly path: string },
  kind: WorkshopResourceFileFault,
  error: string,
  metadata: Readonly<Record<string, unknown>>
): WorkshopResourceFaultedFile {
  return { kind: 'fault', group: file.group, path: file.path, fault: kind, error, metadata: { group: file.group, path: file.path, ...metadata } };
}
