import * as React from 'react';
import type { WorkshopTurn } from '@messages';
import { isWorkshopLiveSearchHit } from '@shared/types/workshopCapabilities';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { MarkdownRenderer } from '@components/shared/MarkdownRenderer';
import { Icon } from '@components/shared/Icon';
import { WorkshopTurnTime } from './WorkshopTurnTime';

export interface WorkshopRoomSearchNavigation {
  canJump: (ref: string) => boolean;
  jump: (ref: string) => void;
}

export const STALE_ROOM_SEARCH_MESSAGE = 'This message belongs to another room.';

/** Replace only the host-identified live rows. Saved hits, coverage and hints retain their original rendering. */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
export function WorkshopRoomSearchResults({ turn, navigation }: {
  turn: WorkshopTurn;
  navigation?: WorkshopRoomSearchNavigation;
}) {
  const metadata = turn.capability?.metadata;
  const rows = metadata?.liveSearchHits;
  const start = metadata?.liveSearchRowsStart;
  const end = metadata?.liveSearchRowsEnd;
  if ((metadata?.scope !== 'current' && metadata?.scope !== 'all') ||
    !Array.isArray(rows) || rows.length === 0 || rows.length > PROMPT_BUDGETS.workshopTranscriptRecall.searchHits ||
    !rows.every(isWorkshopLiveSearchHit) ||
    typeof start !== 'number' || !Number.isSafeInteger(start) || start < 0 ||
    typeof end !== 'number' || !Number.isSafeInteger(end) || end <= start || end > turn.content.length) {
    return <MarkdownRenderer content={turn.content} className="pm-ws-turn-body" />;
  }

  const prefix = turn.content.slice(0, start);
  const suffix = turn.content.slice(end);
  return (
    <div className="pm-ws-turn-body pm-ws-room-search">
      {prefix.trim() && <MarkdownRenderer content={prefix} />}
      <ul className="pm-ws-room-search-rows" aria-label="Open room search results">
        {rows.map(hit => {
          const available = !!navigation?.canJump(hit.ref);
          return (
            <li key={hit.ref}>
              <button type="button" disabled={!available}
                title={available ? 'Go to message' : STALE_ROOM_SEARCH_MESSAGE}
                onClick={() => navigation?.jump(hit.ref)}>
                <span className="pm-ws-room-search-byline">
                  <bdi>{hit.speaker}</bdi>
                  <WorkshopTurnTime timestamp={hit.timestamp} />
                </span>
                <span className="pm-ws-room-search-snippet">{hit.snippet}</span>
                <Icon name="chevRight" size={14} />
              </button>
            </li>
          );
        })}
      </ul>
      {suffix.trim() && <MarkdownRenderer content={suffix} />}
    </div>
  );
}
