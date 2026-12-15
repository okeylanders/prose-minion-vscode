import { WorkshopPaidRunSlot } from '@handlers/domain/workshop/WorkshopPaidRunSlot';
import { WorkshopPassageSearchRunSlot } from '@handlers/domain/workshop/WorkshopPassageSearchRunSlot';

describe('one paid Run per room (D30)', () => {
  const room = { readRoomRevision: () => 2, openRoomInstance: () => 7 };

  it.each(['passage-search', 'category-search'] as const)('shares admission with %s and isolates Stop by operation', kind => {
    const paid = new WorkshopPaidRunSlot(room);
    const searches = new WorkshopPassageSearchRunSlot(room, paid);
    const search = searches.take('turn', 'request', kind)!;
    expect(search.kind).toBe(kind);
    expect(paid.take('draft-edit', 'turn', 'request', jest.fn())).toBeUndefined();
    expect(paid.take('saved-reports', 'turn', 'request', jest.fn())).toBeUndefined();
    searches.replaced();
    expect(search.controller.signal.aborted).toBe(true);
    const run = paid.take('draft-edit', 'turn', 'request', jest.fn())!;
    expect(searches.take('turn', 'request')).toBeUndefined();
    expect(searches.live()).toBeUndefined();
    searches.release(search);
    expect(paid.stop(search)).toBe(false);
    expect(run.controller.signal.aborted).toBe(false);
    expect(paid.owns(run)).toBe(true);
    expect(paid.stop(run)).toBe(true);
    expect(run.controller.signal.aborted).toBe(true);
  });

  it('detaches by identity even if an open-room instance changes with no notification', () => {
    let instance = 1;
    const paid = new WorkshopPaidRunSlot({ ...room, openRoomInstance: () => instance });
    const detach = jest.fn();
    const previous = paid.take('draft-edit', 'turn', 'request', detach)!;
    instance++;
    const current = paid.take('saved-reports', 'turn', 'request', detach)!;
    expect(detach).toHaveBeenCalledWith(previous);
    expect(previous.controller.signal.aborted).toBe(false);
    paid.release(previous);
    expect(paid.owns(current)).toBe(true);
    paid.close();
    expect(detach).toHaveBeenLastCalledWith(current);
    expect(paid.take('draft-edit', 'turn', 'request', detach)).toBeUndefined();
  });
});
