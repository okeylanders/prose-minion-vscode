/**
 * Recall reads a session's summary (ADR 2026-12-04 D6): the catalog shows
 * its topics whole, `<match>` and search read them beside the title, and a
 * summary hit shows the words around the match. It is a finding aid: only
 * the text, never who wrote it.
 */

import { buildWorkshopRecallDocument } from '@/application/services/workshop/recall/WorkshopRecallDocument';
import { catalogSession, matchedSessions } from '@/application/services/workshop/recall/WorkshopRecallCorpusSelection';
import { renderWorkshopRecallCatalog } from '@/application/services/workshop/recall/WorkshopTranscriptRecallRenderer';
import {
  parseWorkshopRecallQuery,
  searchWorkshopRecallDocuments
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallSearch';
import type { WorkshopRecallSessionSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { writerTurn } from '@/__tests__/application/services/workshop/transcript/workshopTranscriptFixtures';
import { recallSession } from '@/__tests__/application/services/workshop/recall/workshopRecallFixtures';

const topics = 'Whether the White Rabbit’s watch runs backward from the start of the chapter or only after the fall. Decided the ending: Alice walks out of the tea party before the treacle-well story finishes.';
const description = { topics: { text: topics, by: 'helper' as const, turnCount: 23, writtenAt: '2026-11-05T08:00:00.000Z' } };

const summary = (sessionId: string, title: string, withTopics = true): WorkshopRecallSessionSummary => ({
  sessionId, title, updatedAt: '2026-11-05T08:00:00.000Z', timezone: 'UTC', hostPersonaId: 'jill',
  participantPersonaIds: ['jill'], turnCount: 23, scope: 'excerpt', excerptLabel: 'alice-ch7.md',
  ...(withTopics ? { description } : {})
});

describe('the catalog shows the summary', () => {
  it('adds the topics whole on their own line, and nothing for a session without them', () => {
    const content = renderWorkshopRecallCatalog({
      available: true, outcome: 'catalog', listingTruncated: false, matchingSessions: 2,
      walk: { start: 0, from: 1, remaining: 2, savedSince: 0, openRoom: 0, keys: [{ time: 0, id: 'tea' }, { time: 0, id: 'croquet' }] },
      sessions: [catalogSession(summary('tea', 'Tea party')), catalogSession(summary('croquet', 'Croquet', false))]
    }, { now: Date.parse('2026-11-06T08:00:00.000Z') });
    const lines = content.split('\n');
    expect(lines).toContain(`   Summary: “${topics}”`);
    expect(lines.filter((line) => line.startsWith('   Summary:'))).toHaveLength(1);
    expect(content).not.toContain('helper');
  });

  it('`<match>` reads the topics beside the title and excerpt label', () => {
    const matched = matchedSessions([summary('tea', 'Tea party'), summary('croquet', 'Croquet', false)], 'treacle');
    expect(matched.sessions.map((session) => session.sessionId)).toEqual(['tea']);
  });
});

describe('search reads the summary', () => {
  it('a match in the topics is a session-label hit with the words around it', () => {
    const document = buildWorkshopRecallDocument({
      ...recallSession({ sessionId: 'tea', title: 'Tea party', turns: [writerTurn('t1', { content: 'Nothing here.' })] }),
      description
    });
    const outcome = searchWorkshopRecallDocuments([document], parseWorkshopRecallQuery('treacle'), { hits: 20, hitsPerSession: 5, snippetCharacters: 280 });
    expect(outcome.sessions[0].hits).toEqual([expect.objectContaining({ kind: 'session', contextLabels: [], summary: expect.stringContaining('treacle-well') })]);
    expect(outcome.sessions[0].hits[0]).not.toHaveProperty('title');
  });

  it('a session without topics is found by its title as before, with no summary', () => {
    const document = buildWorkshopRecallDocument(recallSession({ sessionId: 'tea', title: 'Treacle well', turns: [writerTurn('t1', { content: 'Nothing here.' })] }));
    const [hit] = searchWorkshopRecallDocuments([document], parseWorkshopRecallQuery('treacle'), { hits: 20, hitsPerSession: 5, snippetCharacters: 280 }).sessions[0].hits;
    expect(hit).toMatchObject({ kind: 'session', title: 'Treacle well' });
    expect(hit).not.toHaveProperty('summary');
  });
});
