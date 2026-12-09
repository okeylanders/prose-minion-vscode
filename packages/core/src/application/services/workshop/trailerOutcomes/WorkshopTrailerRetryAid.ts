/**
 * What the host finds for a Try again (ADR 2026-12-04 D7, D8): for each of
 * the reply's kept frames (D4), the nearest configured names and the
 * helper's correction, once the production code accepts it.
 *
 * - **Never throws.** A frame it cannot help with goes into the retry as it
 *   was kept: the persona still gets its own words and the reason.
 * - **Names are host code's** (D7, `WorkshopTrailerNearNames`), never a
 *   model's.
 * - **A correction needs the helper on** (`proseMinion.workshop.toolCallRepair`
 *   is `auto`), a frame that parses into a skeleton, and the production
 *   code's acceptance after the host refills the values (H2). The helper is
 *   given the skeleton only: never a value, a file, the conversation or the
 *   writer's text.
 * - **Logs** carry the kind and closed outcomes only.
 */

import type { WorkshopTurn } from '@messages';
import type { WorkshopTrailerDropReason } from '@shared/types/workshopTrailerOutcomes';
import type { WorkshopTrailerRetryFramePart } from '@/utils/workshopTrailerRetryFrame';
import { workshopTrailerWarningView } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView';

/** One kept frame's help: names and a checked correction, each optional. */
export interface WorkshopTrailerFrameHelp {
  readonly names?: readonly string[];
  readonly correction?: { readonly corrected: string; readonly whatChanged: string };
}

/** The host's help for one frame, given the reasons its kind was dropped for; a kind it can't help with answers nothing. */
export interface WorkshopTrailerFrameHelper {
  help(part: WorkshopTrailerRetryFramePart, reasons: readonly WorkshopTrailerDropReason[], signal: AbortSignal): Promise<WorkshopTrailerFrameHelp>;
}

export class WorkshopTrailerRetryAidService {
  constructor(
    private readonly helper: WorkshopTrailerFrameHelper | undefined,
    private readonly log: (line: string) => void
  ) {}

  async prepare(turn: WorkshopTurn, signal: AbortSignal): Promise<readonly WorkshopTrailerRetryFramePart[]> {
    const parts: WorkshopTrailerRetryFramePart[] = (turn.droppedTrailerFrames ?? []).map((frame) => ({ ...frame }));
    if (!this.helper) {
      return parts;
    }
    const rows = workshopTrailerWarningView(turn)?.rows ?? [];
    const helped: WorkshopTrailerRetryFramePart[] = [];
    for (const part of parts) {
      const row = rows.find((candidate) => candidate.kind === part.kind);
      const reasons = row && row.kind !== 'highlights' ? row.reasons.map(({ reason }) => reason) : [];
      try {
        const help = signal.aborted ? {} : await this.helper.help(part, reasons, signal);
        helped.push({
          ...part,
          ...(help.names && help.names.length > 0 ? { names: help.names } : {}),
          ...(help.correction ? { correction: help.correction } : {})
        });
      } catch {
        this.log(`[WorkshopTrailerRetryAid] help failed (kind=${part.kind})`);
        helped.push(part);
      }
    }
    return helped;
  }
}
