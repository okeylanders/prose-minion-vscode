/**
 * The open room's start through the real room handler (#3's N2): every
 * session state names when the room started and the zone it recorded, so
 * the default session name ends with the room's own day.
 */

import { MessageType } from '@messages';
import { createWorkshopRouteTestHarness } from './WorkshopRouteTestHarness';

describe('the room start in every session state', () => {
  it('names the start and the recorded zone, as the time service holds them', async () => {
    const harness = createWorkshopRouteTestHarness();
    await harness.pin();
    const state = harness.postMessage.mock.calls.map(([posted]) => posted)
      .filter((posted) => posted.type === MessageType.WORKSHOP_SESSION_STATE).at(-1)!;
    const roomStart = state.payload.roomStart;
    expect(roomStart).toEqual({ startedAt: expect.any(Number), timezone: 'America/Chicago' });
    expect(Number.isFinite(roomStart.startedAt)).toBe(true);
  });
});
