import { documentUriOf, fsPathOf, samePath } from '@/application/services/fileEdits/fileEditIdentity';
import { resolveWorkshopReadInResource } from '../WorkshopReadInResource';
import { workshopHighlightFrameReason } from '../trailerOutcomes/WorkshopTrailerDropReasons';
import type { WorkshopSessionService } from '../WorkshopSessionService';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import type { WorkshopExcerpt, WorkshopHighlightPrompt, WorkshopTurn } from '@messages';
import type { WorkshopContextIntakeService } from '../WorkshopContextIntakeService';
import type { WorkshopHighlightEditor } from './WorkshopHighlightEditor';
import { WORKSHOP_HIGHLIGHTS_TAG, type WorkshopHighlightFile, type WorkshopHighlightsDraft, type WorkshopReplyHighlightsControl } from '@/utils/workshopReplyHighlights';
import {
  WORKSHOP_HIGHLIGHT_FRAME_REASONS,
  WORKSHOP_HIGHLIGHT_PLACE_REASONS,
  type WorkshopHighlightFrameReason,
  type WorkshopHighlightTrailerOutcomes
} from '@shared/types/workshopTrailerOutcomes';

/** Every choice belongs to one provider reply and room. Only an excerpt target tracks its version. */
interface WorkshopHighlightRun {
  readonly requestId: string;
  readonly reply: string;
  readonly roomRevision: number;
  readonly excerptVersion: number;
  readonly targetKind: 'excerpt' | 'configured' | 'none';
}

export interface WorkshopHighlightTarget extends WorkshopHighlightRun {
  readonly kind: 'approved';
  readonly source: NonNullable<WorkshopTurn['highlights']>['source'];
  readonly fsPath: string;
  readonly editor: WorkshopHighlightEditor;
}

type TargetRefusal = 'file-not-found' | 'file-ambiguous' | 'file-unverified' | 'no-target';
export type WorkshopHighlightChoice = WorkshopHighlightTarget
  | (WorkshopHighlightRun & { readonly kind: 'skipped' })
  | (WorkshopHighlightRun & { readonly kind: 'refused'; readonly reason: TargetRefusal });

export type WorkshopHighlightProposalDetails = Omit<Extract<WorkshopHighlightPrompt, { kind: 'proposal' }>, 'kind' | 'promptId'>;

interface WorkshopHighlightRequest {
  readonly reply: string;
  readonly requestId: string;
  readonly roomRevision: number;
  readonly excerpt?: WorkshopExcerpt;
  readonly persona: string;
  readonly signal: AbortSignal;
  readonly session: Pick<WorkshopSessionService, 'readRoomRevision' | 'getExcerptVersion' | 'personaReplyReactionTarget'>;
  readonly intake: Pick<WorkshopContextIntakeService, 'authorizeExcerptReread' | 'toDisplayPath'>;
  readonly editor?: WorkshopHighlightEditor;
  readonly ask: (details: WorkshopHighlightProposalDetails, signal: AbortSignal) => Promise<boolean>;
}

type ConfiguredIntake = Pick<WorkshopContextIntakeService, 'configuredGroupFiles' | 'openCatalog' | 'toDisplayPath'>;
interface SettlingRequest extends WorkshopHighlightRequest {
  readonly intake: WorkshopHighlightRequest['intake'] & ConfiguredIntake;
  readonly refuseApply: (message: string) => void;
}
type FileTarget = Pick<WorkshopHighlightTarget, 'source' | 'fsPath'>;
type FileResolution = { file: FileTarget } | { reason: TargetRefusal };

function highlightRun(request: WorkshopHighlightRequest, targetKind: WorkshopHighlightRun['targetKind']): WorkshopHighlightRun {
  const { requestId, reply, roomRevision } = request;
  return { requestId, reply, roomRevision, targetKind, excerptVersion: request.excerpt?.version ?? request.session.getExcerptVersion() };
}

function currentRun(request: WorkshopHighlightRequest, run: WorkshopHighlightRun): boolean {
  return !request.signal.aborted && request.session.readRoomRevision() === run.roomRevision
    && (run.targetKind !== 'excerpt' || request.session.getExcerptVersion() === run.excerptVersion)
    && request.session.personaReplyReactionTarget(run.requestId) !== undefined;
}

async function confirmTarget(
  request: WorkshopHighlightRequest, run: WorkshopHighlightRun, set: WorkshopHighlightsDraft,
  file: FileTarget, displayPath: string, verify: () => Promise<FileResolution | undefined>,
  refuseApply?: (message: string) => void
): Promise<WorkshopHighlightChoice | undefined> {
  if (!request.editor || !currentRun(request, run)) { return undefined; }
  const keep = await request.ask({ persona: request.persona, roomRevision: run.roomRevision,
    title: set.title.replace(/\s+/g, ' ').trim(), count: set.places.length, displayPath }, request.signal);
  if (!currentRun(request, run)) { return undefined; }
  if (!keep) { return { ...run, kind: 'skipped' }; }
  const checked = await verify();
  if (!currentRun(request, run)) { return undefined; }
  if (!checked || 'reason' in checked || !samePath(checked.file.fsPath, file.fsPath)) {
    if (!refuseApply) { return undefined; }
    refuseApply('The highlight target changed or could not be verified. No highlights were applied.');
    const reason = checked && 'reason' in checked ? checked.reason : 'file-unverified';
    return { ...run, kind: 'refused', reason };
  }
  return { ...run, kind: 'approved', editor: request.editor, ...checked.file };
}

/** Recheck the excerpt through its original authority, including recovery of moved workspace files. */
export async function authorizeWorkshopReplyHighlights(
  request: WorkshopHighlightRequest,
  set = extractWorkshopReplyControls(request.reply, { memoryOpen: false }).highlights?.set
): Promise<WorkshopHighlightChoice | undefined> {
  const { excerpt, intake } = request;
  const run = highlightRun(request, 'excerpt');
  if (!set || !request.editor || !excerpt || excerpt.source.kind === 'manual' || !currentRun(request, run)) {
    return undefined;
  }
  const { sourceUri, relativePath } = excerpt.source;
  try {
    const auth = await intake.authorizeExcerptReread({ kind: 'file', sourceUri, relativePath });
    if (auth.kind !== 'authorized') { return undefined; }
    return await confirmTarget(request, run, set, auth, auth.source.configuredResource?.path ?? intake.toDisplayPath(auth.fsPath), async () => {
      const checked = await intake.authorizeExcerptReread(auth.source);
      if (checked.kind !== 'authorized') { return undefined; }
      return { file: { fsPath: checked.fsPath, source: { sourceUri: checked.source.sourceUri, relativePath: checked.source.relativePath } } };
    });
  } catch {
    return undefined;
  }
}

/** Each lookup uses the current group listing and browse inventory without loading manuscript text. */
async function configuredTarget(intake: ConfiguredIntake, file: WorkshopHighlightFile): Promise<
  { file: FileTarget; displayPath: string } | { reason: TargetRefusal }
> {
  try {
    const catalog = await intake.openCatalog();
    const found = await resolveWorkshopReadInResource(catalog.entries(), intake.configuredGroupFiles, file.group, file.path);
    if (found.kind === 'resolved') {
      const { absolutePath, path } = found.resource;
      return {
        displayPath: path,
        file: { fsPath: absolutePath, source: { sourceUri: documentUriOf(absolutePath), relativePath: intake.toDisplayPath(absolutePath) } }
      };
    }
    if (found.reason === 'ambiguous') { return { reason: 'file-ambiguous' }; }
    return { reason: found.reason === 'unverified' ? 'file-unverified' : 'file-not-found' };
  } catch {
    return { reason: 'file-unverified' };
  }
}

/** Select a target for one settled reply before asking the writer to adopt it. */
export async function settleWorkshopReplyHighlights(request: SettlingRequest): Promise<WorkshopHighlightChoice | undefined> {
  const { reply, intake, excerpt } = request;
  if (!request.editor || request.signal.aborted || !reply.toLowerCase().includes(WORKSHOP_HIGHLIGHTS_TAG)) { return undefined; }
  const control = extractWorkshopReplyControls(reply, { memoryOpen: false }).highlights;
  if (!control?.set) { return undefined; }
  const named = control.file;
  const source = excerpt?.source;
  if (!named) {
    if (source && source.kind !== 'manual') { return authorizeWorkshopReplyHighlights(request, control.set); }
    const run = highlightRun(request, 'none');
    return currentRun(request, run) ? { ...run, kind: 'refused', reason: 'no-target' } : undefined;
  }
  let run = highlightRun(request, 'configured');
  if (!currentRun(request, run)) { return undefined; }
  const resolve = () => configuredTarget(intake, named);
  const found = await resolve();
  if (!currentRun(request, run)) { return undefined; }
  if ('reason' in found) { return { ...run, kind: 'refused', reason: found.reason }; }

  // A configured pair can name the pinned excerpt, including an excerpt recovered on this host.
  // An unrelated or unreadable excerpt does not prevent marking another configured file.
  const excerptRef = source && source.kind !== 'manual' ? { kind: 'file' as const, sourceUri: source.sourceUri, relativePath: source.relativePath } : undefined;
  const authorized = excerptRef ? await intake.authorizeExcerptReread(excerptRef).catch(() => undefined) : undefined;
  const originalPath = excerptRef && fsPathOf(excerptRef.sourceUri);
  if ((originalPath && samePath(originalPath, found.file.fsPath)) ||
      (authorized?.kind === 'authorized' && samePath(authorized.fsPath, found.file.fsPath))) {
    run = highlightRun(request, 'excerpt');
    if (authorized?.kind !== 'authorized' || !samePath(authorized.fsPath, found.file.fsPath)) { return undefined; }
  }
  try {
    return await confirmTarget(request, run, control.set, found.file, found.displayPath, async () => {
      const checked = await resolve();
      if ('reason' in checked || run.targetKind !== 'excerpt' || authorized?.kind !== 'authorized') { return checked; }
      const fresh = await intake.authorizeExcerptReread(authorized.source).catch(() => undefined);
      return fresh?.kind === 'authorized' && samePath(fresh.fsPath, checked.file.fsPath) ? checked : { reason: 'file-unverified' };
    }, request.refuseApply);
  } catch {
    // Errors from the editor, catalog or proposal can contain private data.
    return undefined;
  }
}

/** Called only after the ledger adopted this reply. An editor failure cannot undo an adopted turn. */
export function displayCommittedWorkshopHighlights(
  turn: WorkshopTurn,
  control: WorkshopReplyHighlightsControl,
  choice: WorkshopHighlightChoice | undefined
): WorkshopHighlightTrailerOutcomes {
  const rejected: WorkshopHighlightFrameReason[] = control.rejections.map(workshopHighlightFrameReason);
  let placed = 0;
  let closed = 0;
  const dropped: WorkshopHighlightTrailerOutcomes['dropped'] = [];
  if (turn.highlights && turn.personaLabel && choice?.kind === 'approved') {
    try {
      const counts = choice.editor.showOpen(turn.id, choice.fsPath, turn.personaLabel, turn.highlights.set);
      if (counts) {
        placed = counts.placed;
        for (const reason of WORKSHOP_HIGHLIGHT_PLACE_REASONS) {
          if (reason !== 'display-failed' && counts.dropped[reason]) {
            dropped.push({ reason, count: counts.dropped[reason] });
          }
        }
      } else {
        closed = turn.highlights.set.places.length;
      }
    } catch {
      dropped.push({ reason: 'display-failed', count: turn.highlights.set.places.length });
    }
  } else if (control.set) {
    const reason = choice?.kind === 'refused' ? choice.reason : choice?.kind === 'skipped' ? 'skipped' : 'unavailable';
    rejected.push(workshopHighlightFrameReason(reason));
  }
  return {
    placed, closed, dropped,
    rejected: WORKSHOP_HIGHLIGHT_FRAME_REASONS.flatMap((reason) => {
      const count = rejected.filter((entry) => entry === reason).length;
      return count ? [{ reason, count }] : [];
    })
  };
}
