/**
 * Rewind and a Try again (ADR 2026-12-04 D5, D6; PR #417 review P3-2):
 * `rewindWorkshopSession`, the one transform that cuts a room, cuts a
 * retried reply's ask and answer away, and the warning the reply held comes
 * back offering Try again. Rewind on the bubble a trailer-only answer drew
 * into cuts after that answer, so the bubble keeps what it showed.
 *
 * A scripted room, so the reply's outcomes and kept frames come from real
 * completion; the ask and the answer are stamped as the room handler stamps
 * them. Made-up text: Alice.
 */

import type { WorkshopTurn } from '@messages';
import { rewindWorkshopSession } from '@/application/services/workshop/session/WorkshopSessionRewind';
import { workshopTrailerWarningView } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView';
import { ScriptedWorkshopRoom } from '../session/ScriptedWorkshopRoom';

const DROPPED = 'On it.\n\n<prose-minion-passage-search>\n<question>Where does the White Rabbit check his watch?</question>\n'
  + '<group>chaptrs</group>\n</prose-minion-passage-search>';

/** The room's view of a turn, as the host posts it: its full ledger, the host present. */
const retryOf = (turn: WorkshopTurn, ledger: readonly WorkshopTurn[]) =>
  workshopTrailerWarningView(turn, { ledger: () => ledger, authorPresent: () => true })?.retry;

function retriedRoom() {
  const room = new ScriptedWorkshopRoom().start();
  const source = room.hostMessage('Find every place the Rabbit checks his watch.', { reply: DROPPED });
  expect(source.trailerOutcomes?.passageSearch?.dropped.length).toBe(1);
  expect(retryOf(source, room.session.readRoomLedger())).toBe('offered');
  // Try again, answered with the request again: the ask and the answer, stamped as the room handler stamps them.
  const answer = room.hostMessage('Asked Jill to send the passage search again.', { reply: DROPPED });
  const ledger = room.session.readRoomLedger();
  const ask = ledger[ledger.findIndex((turn) => turn.id === answer.id) - 1];
  room.session.markTrailerRetryRequestTurn(ask.id, source.id);
  room.session.recordTrailerRetryAnswer(answer.id, { sourceTurnId: source.id, trailersOnly: true });
  return { room, source: room.session.readRoomLedger().find((turn) => turn.id === source.id)!, answer };
}

describe('Rewind and Try again (ADR 2026-12-04 D5, D6)', () => {
  it('Rewind to the retried reply cuts its ask and answer, and the warning offers Try again again', () => {
    const { room, source, answer } = retriedRoom();
    expect(retryOf(source, room.session.readRoomLedger())).toBe('not-latest');

    const cut = room.session.rewindCutForBubble(source.id)!;
    expect(cut).toEqual({ kind: 'afterTurn', turnId: source.id });
    const rewound = rewindWorkshopSession({ workshop: room.session.exportCommittedState(), conversations: room.archive(), cut });

    const turns = rewound.workshop.turns;
    expect(turns.at(-1)?.id).toBe(source.id);
    expect(turns.some((turn) => turn.trailerRetryRequest || turn.id === answer.id)).toBe(false);
    const kept = turns.find((turn) => turn.id === source.id)!;
    expect(kept.droppedTrailerFrames).toEqual(source.droppedTrailerFrames);
    expect(retryOf(kept, turns)).toBe('offered');
  });

  it('Rewind on the bubble a trailer-only answer drew into cuts after the answer, which still offers Try again', () => {
    const { room, source, answer } = retriedRoom();

    const cut = room.session.rewindCutForBubble(answer.id)!;
    const rewound = rewindWorkshopSession({ workshop: room.session.exportCommittedState(), conversations: room.archive(), cut });

    const turns = rewound.workshop.turns;
    expect(turns.at(-1)?.id).toBe(answer.id);
    // The bubble shows the answer's warning (the drawing's merge), and it still offers Try again; the source's is replaced.
    expect(retryOf(turns.find((turn) => turn.id === answer.id)!, turns)).toBe('offered');
    expect(retryOf(turns.find((turn) => turn.id === source.id)!, turns)).toBe('not-latest');
  });
});
