/** A paid request names the same files as problems.read. Each press must resolve the original file again. */
import { createHash } from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
import type { WorkshopExcerpt } from '@messages';
import type { WorkshopDraftEditCard, WorkshopDraftEditRequest } from '@shared/types/messages/workshop/draftEditRun';
import type { WorkshopDraftEditRunTrailerDropReason as Drop } from '@shared/types/workshopTrailerOutcomes';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { WORKSHOP_DRAFT_EDIT_RUN_TAG, type WorkshopReplyDraftEditRunControl } from '@/utils/workshopReplyDraftEditRun';
import type { WorkshopContextIntakeService } from '../WorkshopContextIntakeService';
import { resolveWorkshopHistoryFile, workshopHistoryExcerptFile, type WorkshopHistoryFileFault } from '../history/WorkshopHistoryFiles';
import { workshopIntakeCatalogScope } from '../WorkshopIntakeCatalogScope';
import { validPaidRunLabel } from '../session/WorkshopPaidRunRecords';

export interface WorkshopDraftEditFiles {
  readonly intake: Pick<WorkshopContextIntakeService, 'authorizeExcerptReread' | 'openCatalog' | 'configuredGroupFiles' | 'workspaceRoots' | 'toDisplayPath'>;
  getExcerpt(): WorkshopExcerpt | undefined;
}

/* eslint-disable @typescript-eslint/naming-convention -- names from the history file resolver */
const faults: Record<WorkshopHistoryFileFault, Drop> = {
  'no-excerpt': 'no-excerpt',
  'pasted-excerpt': 'pasted-excerpt',
  'excerpt-unreadable': 'excerpt-unreadable',
  'not-configured': 'unknown-file',
  'ambiguous-path': 'ambiguous-file',
  'file-list-unreadable': 'catalog-unreadable'
};

/* eslint-enable @typescript-eslint/naming-convention */

function fileKey(fsPath: string): string {
  return createHash('sha256').update(pathToFileURL(fsPath).href).digest('hex');
}

function excerptLines(excerpt: WorkshopExcerpt | undefined, key: string) {
  if (!excerpt || excerpt.truncation || !excerpt.text.trim() || excerpt.source.kind !== 'editor-selection') {
    return undefined;
  }
  const { startLine: start, endLine: end, sourceUri } = excerpt.source;
  if (!start || !end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start) {
    return undefined;
  }
  try {
    return fileKey(fileURLToPath(sourceUri)) === key ? { start, end } : undefined;
  } catch {
    return undefined;
  }
}

async function resolveFile(file: WorkshopDraftEditRequest['file'], files: WorkshopDraftEditFiles, excerpt?: WorkshopExcerpt) {
  const { intake } = files;
  try {
    // A scan failure can include a private glob and a host exception. Keep both catalog paths counts-only.
    const scope = workshopIntakeCatalogScope({
      openCatalog: () => intake.openCatalog('counts'), workspaceRoots: () => intake.workspaceRoots()
    });
    const source = workshopHistoryExcerptFile({ getExcerpt: () => excerpt }, {
      authorizeExcerptReread: locator => intake.authorizeExcerptReread(locator, scope)
    });
    const target = await resolveWorkshopHistoryFile(file, source, async () => (await scope.catalog()).entries(), intake.configuredGroupFiles);
    if (target.kind === 'fault') {
      return faults[target.fault];
    }
    const label = file.kind === 'excerpt' ? intake.toDisplayPath(target.fsPath) : target.label;
    if (label !== target.label || !validPaidRunLabel(label)) {
      return file.kind === 'excerpt' ? 'excerpt-unreadable' as const : 'unknown-file' as const;
    }
    return { key: fileKey(target.fsPath), uri: pathToFileURL(target.fsPath).href, label };
  } catch {
    return 'catalog-unreadable' as const;
  }
}

export interface WorkshopReplyDraftEditContext {
  readonly reply: string;
  readonly card?: WorkshopDraftEditCard;
  readonly reason?: Drop;
}

export async function resolveWorkshopReplyDraftEdit(
  reply: string, files: WorkshopDraftEditFiles, signal: AbortSignal
): Promise<WorkshopReplyDraftEditContext | undefined> {
  if (signal.aborted || !reply.toLowerCase().includes(WORKSHOP_DRAFT_EDIT_RUN_TAG)) {
    return undefined;
  }
  const request = extractWorkshopReplyControls(reply, { memoryOpen: false }).draftEditRun?.request;
  if (!request) {
    return undefined;
  }
  const excerpt = files.getExcerpt();
  const resolved = await resolveFile(request.file, files, excerpt);
  if (signal.aborted) {
    return undefined;
  }
  if (typeof resolved === 'string') {
    return { reply, reason: resolved };
  }
  const lines = excerptLines(excerpt, resolved.key);
  const file = request.file.kind === 'excerpt' ? request.file : { ...request.file, path: resolved.label };
  return { reply, card: {
    ...request, file, label: resolved.label, fileKey: resolved.key,
    ...(lines ? { lines } : {}),
    ...(excerpt && (file.kind === 'excerpt' || lines) ? { excerptVersion: excerpt.version } : {})
  } };
}

export function settleWorkshopReplyDraftEdit(
  control: WorkshopReplyDraftEditRunControl | undefined, context: WorkshopReplyDraftEditContext | undefined,
  allowed: boolean, excerptVersion: number | undefined
) {
  if (!allowed) {
    const count = (control?.rejections.length ?? 0) + (control?.request ? 1 : 0);
    return { card: undefined, drops: Array<Drop>(count).fill('wrong-run') };
  }
  const drops = [...control?.rejections ?? []];
  let card = control?.request && context?.card;
  if (control?.request && !card) {
    drops.push(context?.reason ?? 'catalog-unreadable');
  }
  if (card?.excerptVersion !== undefined && card.excerptVersion !== excerptVersion) {
    if (card.file.kind === 'excerpt') {
      drops.push('excerpt-unreadable');
      card = undefined;
    } else {
      const { lines: _lines, excerptVersion: _version, ...configured } = card;
      card = configured;
    }
  }
  return { card, drops };
}

/** Recheck the exact catalog key or pinned source. Never widen a selection when the excerpt has changed. */
export async function authorizeDraftEditPress(card: WorkshopDraftEditCard, scope: 'selection' | 'document', files: WorkshopDraftEditFiles) {
  const excerpt = files.getExcerpt();
  const bound = card.file.kind === 'excerpt' || scope === 'selection';
  const authorized = () => !bound || (card.excerptVersion !== undefined && files.getExcerpt()?.version === card.excerptVersion);
  if (!authorized()) {
    return undefined;
  }
  const target = await resolveFile(card.file, files, excerpt);
  if (typeof target === 'string' || !authorized() || target.key !== card.fileKey || target.label !== card.label) {
    return undefined;
  }
  if (scope === 'document') {
    return { uri: target.uri, authorized };
  }
  const lines = excerptLines(excerpt, target.key);
  return excerpt && lines && lines.start === card.lines?.start && lines.end === card.lines.end
    ? { uri: target.uri, authorized, selection: { startLine: lines.start, endLine: lines.end, text: excerpt.text } }
    : undefined;
}
