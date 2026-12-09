import {
  workshopSessionDate,
  workshopSessionExcerptName,
  workshopSessionName
} from '@shared/utils/workshopSessionName';

describe('workshopSessionName (#3, N1 and N2)', () => {
  const nov4Noon = Date.parse('2026-11-04T12:00:00Z');

  it('joins the excerpt name, the middle and the start date with spaced hyphens', () => {
    expect(workshopSessionName({
      excerptName: 'alice-ch3.md',
      middle: 'Jill',
      startedAt: nov4Noon,
      timeZone: 'UTC'
    })).toBe('alice-ch3.md - Jill - Nov 4, 2026');
  });

  it('drops the first part when the room has no named excerpt, with no placeholder', () => {
    expect(workshopSessionName({ middle: 'Jill', startedAt: nov4Noon, timeZone: 'UTC' }))
      .toBe('Jill - Nov 4, 2026');
    expect(workshopSessionName({ excerptName: '  ', middle: 'Jill', startedAt: nov4Noon, timeZone: 'UTC' }))
      .toBe('Jill - Nov 4, 2026');
  });

  it('keeps the day of a room started just before midnight in its own zone', () => {
    // 23:50 on Nov 4 in Los Angeles is already 07:50 on Nov 5 in UTC.
    const lateNight = Date.parse('2026-11-05T07:50:00Z');
    expect(workshopSessionDate(lateNight, 'America/Los_Angeles')).toBe('Nov 4, 2026');
    expect(workshopSessionDate(lateNight, 'UTC')).toBe('Nov 5, 2026');
    expect(workshopSessionName({
      excerptName: 'alice-ch3.md',
      middle: 'The Rabbit’s watch runs backward',
      startedAt: lateNight,
      timeZone: 'America/Los_Angeles'
    })).toBe('alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026');
  });

  it('writes the fixed form at the year’s edges, never the system locale', () => {
    expect(workshopSessionDate(Date.parse('2026-12-31T23:59:00Z'), 'UTC')).toBe('Dec 31, 2026');
    expect(workshopSessionDate(Date.parse('2027-01-01T00:00:00Z'), 'UTC')).toBe('Jan 1, 2027');
  });

  it('reads an unknown zone as UTC rather than the reader’s own', () => {
    expect(workshopSessionDate(Date.parse('2026-11-05T07:50:00Z'), 'Wonderland/Rabbit_Hole')).toBe('Nov 5, 2026');
  });
});

describe('workshopSessionExcerptName (design Q9)', () => {
  const file = { kind: 'file' as const, relativePath: 'chapters/alice-ch3.md' };

  it('names the excerpt’s file while the room works on its excerpt', () => {
    expect(workshopSessionExcerptName('excerpt', file)).toBe('alice-ch3.md');
    expect(workshopSessionExcerptName(null, { kind: 'file', relativePath: 'chapters\\alice-ch3.md' })).toBe('alice-ch3.md');
  });

  it('names nothing for an open conversation, a pasted excerpt or no excerpt', () => {
    expect(workshopSessionExcerptName('open', file)).toBeUndefined();
    expect(workshopSessionExcerptName('excerpt', { kind: 'manual' })).toBeUndefined();
    expect(workshopSessionExcerptName('excerpt', undefined)).toBeUndefined();
  });
});
