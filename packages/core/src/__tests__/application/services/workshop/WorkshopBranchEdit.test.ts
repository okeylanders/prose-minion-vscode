import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { decodeWorkshopPersistedSessionCheckpoint, parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { withoutRollingProvenance } from '@/application/services/workshop/WorkshopRollingCheckpoint';
import { hasWorkshopRoomWork, workshopRoomHoldsWork } from '@/application/services/workshop/WorkshopUnsavedRoom';

const read = (suffix: string) => JSON.parse(readFileSync(path.join(__dirname,
  '../../../fixtures/workshop-session-v2-before-image-attachments' + suffix + '.json'), 'utf8'));

describe('an editable Branch in its own rolling slot', () => {
  it.each(['', '-rolling'])('still opens the released pre-field fixture %s', suffix => {
    const original = read(suffix);
    const { session } = decodeWorkshopPersistedSessionCheckpoint(original);
    expect(session.sessionId).toBe(original.sessionId);
    expect(session.branchEdit).toBeUndefined();
    expect(session.schemaVersion).toBe(2);
  });

  const original = withoutRollingProvenance(decodeWorkshopPersistedSessionCheckpoint(read('-rolling')).session);
  const branch = { ...original, savedAt: undefined };
  const identity = { sessionId: branch.sessionId, editId: '0de659f3-c14d-4bb8-b557-965993785ea7',
    roomId: '597e4307-438e-4304-bf58-6b01d35387ce' };
  const seed = { ...identity, kind: 'composer', text: 'Alice asks again.' };
  const receipt = { ...identity, kind: 'consumed' };

  it.each([seed, receipt])('keeps $kind in a defensive clone and removes it on copy', branchEdit => {
    const result = parseWorkshopPersistedSession({ ...branch, branchEdit });
    expect(result.branchEdit).toEqual(branchEdit);
    expect(result.branchEdit).not.toBe(branchEdit);
    expect(withoutRollingProvenance(result)).not.toHaveProperty('branchEdit');
    expect(decodeWorkshopPersistedSessionCheckpoint(result).session.branchEdit).toEqual(branchEdit);
  });

  it('keeps an edit on a cut before the first writer turn', () => {
    const empty = { branchEdit: seed } as unknown as typeof original;
    expect(hasWorkshopRoomWork(empty)).toBe(true);
    expect(workshopRoomHoldsWork(empty)).toBe(true);
  });

  it.each([null, {}, { ...seed, sessionId: 'other' }, { ...seed, roomId: 'legacy' },
    { ...seed, editId: 123 }, { ...seed, widgetConfigId: 'wc-1' }, { ...receipt, text: '' },
    { ...identity, kind: 'widget', widgetConfigId: 'wc-999999' }, { ...identity, kind: 'unknown' }
  ])('protects bad edit %#', branchEdit => {
    expect(() => decodeWorkshopPersistedSessionCheckpoint({ ...branch, branchEdit })).toThrow();
    expect(() => parseWorkshopPersistedSession({ ...branch, branchEdit })).toThrow();
  });

  it('cannot put a handoff inside a named save or clean mirror', () => {
    expect(() => parseWorkshopPersistedSession({ ...branch, savedAt: branch.updatedAt, branchEdit: seed })).toThrow();
    expect(() => parseWorkshopPersistedSession({ ...branch, rollingCleanHash: '0'.repeat(64), branchEdit: receipt })).toThrow();
  });
});
