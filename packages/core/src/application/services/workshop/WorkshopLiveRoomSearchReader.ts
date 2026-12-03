import type { WorkshopTurn } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import type { WorkshopCapabilityPrincipal, WorkshopLiveSearchHit } from '@shared/types/workshopCapabilities';
import { findFoldedMatches, foldedTextIncludes, foldSearchQuery } from '@shared/utils/foldedTextSearch';
import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import { recallLabel } from './recall/WorkshopRecallText';
import { isWorkshopTurnVisibleToParticipant, workshopTurnAudience } from './WorkshopRoomAudience';
import { workshopFindTurnText } from './transcript/WorkshopFindInChat';
import type { WorkshopLiveRoomSearch } from './recall/WorkshopLiveRoomSearch';

interface RoomLedger {
  readRoomLedger(): WorkshopTurn[];
  readRoomRevision(): number;
}

/** A short piece of one visible text run. Never cross a hidden element or a reply-part boundary. */
function snippetAt(text: string, start: number, end: number): string {
  const limit = PROMPT_BUDGETS.workshopTranscriptRecall.snippetCharacters;
  let from = 0;
  let to = text.length;
  if (to > limit) {
    const size = limit - 2;
    from = Math.max(0, Math.min(start - Math.max(0, Math.floor((size - (end - start)) / 3)), text.length - size));
    to = from + size;
    if (from > 0 && /[\uDC00-\uDFFF]/u.test(text[from])) { from++; }
    if (to < text.length && /[\uDC00-\uDFFF]/u.test(text[to])) { to--; }
  }
  return (from > 0 ? '…' : '') + text.slice(from, to).replace(/\s+/gu, ' ').trim() + (to < text.length ? '…' : '');
}

/** Visibility is decided on the ledger turn before its authored text is ever projected. */
export class WorkshopLiveRoomSearchReader implements WorkshopLiveRoomSearch {
  constructor(private readonly room: RoomLedger, private readonly liveSessionId: () => string) {}

  identity() {
    return { liveSessionId: this.liveSessionId(), roomRevision: this.room.readRoomRevision() };
  }

  read(query: string, reader: WorkshopCapabilityPrincipal | undefined, page: number) {
    const { searchHits, queryCharacters } = PROMPT_BUDGETS.workshopTranscriptRecall;
    const folded = foldSearchQuery(query, queryCharacters);
    const hits: WorkshopLiveSearchHit[] = [];
    let total = 0;
    if (!folded) { return { total, hits }; }
    const offset = searchHits * (page - 1);
    const id = this.liveSessionId();
    for (const turn of this.room.readRoomLedger()) {
      if (!(reader ? isWorkshopTurnVisibleToParticipant(turn, reader) : workshopTurnAudience(turn).kind === 'room')) { continue; }
      const ref = `current@${id}/${turn.id}`;
      if (!parseWorkshopCurrentTurnRef(ref) || !Number.isFinite(new Date(turn.timestamp).getTime())) { continue; }
      const runs = workshopFindTurnText(turn);
      if (total < offset || hits.length === searchHits) {
        if (runs.some(text => foldedTextIncludes(text, folded))) { total++; }
        continue;
      }
      for (const text of runs) {
        const [range] = findFoldedMatches(text, folded, 1);
        if (!range) { continue; }
        const speaker = recallLabel(turn.personaLabel ?? '') || (turn.personaId ? workshopPersonaLabel(turn.personaId) : 'Persona');
        hits.push({
          ref, turnId: turn.id, timestamp: turn.timestamp, speaker: turn.participant === 'writer' ? 'Writer' : speaker,
          snippet: snippetAt(text, range.start, range.end)
        });
        total++;
        break;
      }
    }
    return { total, hits };
  }
}
