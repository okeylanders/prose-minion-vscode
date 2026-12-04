/**
 * A session's description (ADR 2026-12-04 D1, D2): the envelope's optional,
 * exact, forward-only key, read against authentic sessions from before it,
 * and the two rules that decide what a write leaves.
 */

import {
  decodeWorkshopPersistedSessionCheckpoint,
  parseWorkshopPersistedSession
} from '@/application/services/workshop/WorkshopPersistedSession';
import {
  workshopDescriptionAfterMachineDraft,
  workshopDescriptionAfterWriterText
} from '@/application/services/workshop/session/WorkshopSessionDescription';
import type { WorkshopSessionDescription } from '@messages';

// Named and rolling v2 files captured in the native Workshop on release/v2.18.0, before this field existed.
const prior = (suffix = '') => JSON.parse(JSON.stringify(require('../../../../fixtures/workshop-session-v2-before-description' + suffix + '.json')));

const topics = (by: 'writer' | 'helper' | 'compaction', text = 'Whether the White Rabbit’s watch runs backward, and how much Alice notices.') =>
  ({ topics: { text, by, turnCount: 7, writtenAt: '2026-11-05T08:10:00.000Z' } }) satisfies WorkshopSessionDescription;

describe('the session description in the file (D1)', () => {
  it.each(['', '-rolling'])('reads and reserializes the earlier %s fixture with no description', (suffix) => {
    const old = prior(suffix);
    expect(JSON.stringify(old)).not.toContain('description');
    expect(parseWorkshopPersistedSession(old)).toEqual(old);
    expect(decodeWorkshopPersistedSessionCheckpoint(old).session).not.toHaveProperty('description');
  });

  it.each(['writer', 'helper', 'compaction'] as const)('round-trips topics written by the %s', (by) => {
    const saved = { ...prior(), description: topics(by) };
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    expect(decodeWorkshopPersistedSessionCheckpoint(saved).session.description).toEqual(topics(by));
  });

  it('holds the topics to 600 characters, trimmed and not empty', () => {
    const at = (text: string) => ({ ...prior(), description: topics('writer', text) });
    expect(() => parseWorkshopPersistedSession(at('a'.repeat(600)))).not.toThrow();
    expect(() => parseWorkshopPersistedSession(at('a'.repeat(601)))).toThrow();
    expect(() => parseWorkshopPersistedSession(at(''))).toThrow();
    expect(() => parseWorkshopPersistedSession(at(' Alice '))).toThrow();
  });

  it('refuses any other shape, author or key: exact, so nothing the writer wrote is silently dropped', () => {
    const base = prior();
    for (const description of [
      {},
      { topics: { ...topics('writer').topics, by: 'persona' } },
      { topics: { ...topics('writer').topics, turnCount: -1 } },
      { topics: { ...topics('writer').topics, writtenAt: 'yesterday' } },
      { topics: { ...topics('writer').topics, extra: true } },
      { ...topics('writer'), changes: [] },
      'Alice'
    ]) {
      expect(() => parseWorkshopPersistedSession({ ...base, description })).toThrow();
    }
  });
});

describe('what a write leaves (D2)', () => {
  const context = { turnCount: 12, now: '2026-11-06T09:00:00.000Z' };

  it('keeps what is held, provenance and all, when its text comes back unchanged', () => {
    const held = topics('helper');
    expect(workshopDescriptionAfterWriterText(held, `  ${held.topics.text} `, context)).toBe(held);
  });

  it('makes any other text the writer’s, at this turn count', () => {
    expect(workshopDescriptionAfterWriterText(topics('helper'), 'The tea party’s ending.', context))
      .toEqual({ topics: { text: 'The tea party’s ending.', by: 'writer', turnCount: 12, writtenAt: context.now } });
  });

  it('clears on empty text', () => {
    expect(workshopDescriptionAfterWriterText(topics('writer'), '   ', context)).toBeUndefined();
  });

  it('a machine never writes over the writer: the helper and compaction alike', () => {
    const writer = topics('writer');
    for (const by of ['helper', 'compaction'] as const) {
      const draft = { text: 'A machine’s summary.', by, turnCount: 20, writtenAt: context.now };
      expect(workshopDescriptionAfterMachineDraft(writer, draft)).toBe(writer);
    }
  });

  it('a machine fills an empty field, and replaces a machine’s own', () => {
    const draft = { text: ' The croquet game. ', by: 'helper' as const, turnCount: 20, writtenAt: context.now };
    expect(workshopDescriptionAfterMachineDraft(undefined, draft)).toEqual({ topics: { ...draft, text: 'The croquet game.' } });
    expect(workshopDescriptionAfterMachineDraft(topics('compaction'), draft)?.topics.by).toBe('helper');
    expect(workshopDescriptionAfterMachineDraft(topics('helper'), { ...draft, text: '' })).toEqual(topics('helper'));
  });
});
