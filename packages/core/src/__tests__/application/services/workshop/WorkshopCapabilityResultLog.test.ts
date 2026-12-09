import { workshopCapabilityResultLogSummary } from '@/application/services/workshop/WorkshopCapabilityResultLog';
import type { WorkshopCapabilityResult } from '@shared/types/workshopCapabilities';

const result = (overrides: Partial<WorkshopCapabilityResult>): WorkshopCapabilityResult => ({
  capability: 'dictionary.lookup',
  status: 'success',
  requestSummary: 'liminal',
  ...overrides
});

describe('a persona capability’s completion log metrics, by family', () => {
  it('keeps the dictionary’s line as it was', () => {
    expect(workshopCapabilityResultLogSummary(result({ metadata: { truncated: false } })))
      .toBe('resourceMetrics=none');
  });

  it('admits only numeric measurement counters, including on partial results', () => {
    expect(workshopCapabilityResultLogSummary(result({
      capability: 'measure.search', status: 'partial', requestSummary: 'needle', content: 'private prose',
      metadata: { sources: 2, omitted: 1, rows: 7, shown: 'private path', target: 'needle', extra: 'private text' }
    }))).toBe('measureMetrics=sources=2;omitted=1;rows=7;shown=n/a');
  });

  it('names a resource result’s bounds, and none without metadata', () => {
    expect(workshopCapabilityResultLogSummary(result({
      capability: 'resource.search',
      metadata: { group: 'characters', path: 'private-draft.md', searchMode: 'catalog', filesScanned: 3, matchCount: 2, bytesScanned: 900 }
    }))).toBe(
      'resourceMetrics=group=characters;lines=n/a-n/a;searchMode=catalog;catalogEntries=n/a;' +
        'files=3;matches=2;bytes=900;truncated=false'
    );
    expect(workshopCapabilityResultLogSummary(result({ capability: 'resource.catalog' }))).toBe('resourceMetrics=none');
  });

  it('names an analysis run’s inputs and any rejection', () => {
    expect(workshopCapabilityResultLogSummary(result({
      capability: 'analysis.run',
      status: 'rejected',
      metadata: { rejectionReason: 'analysis-run-limit' }
    }))).toBe(
      'analysisMetrics=excerptMode=n/a;excerptWords=n/a;contextMode=n/a;contextWords=n/a;' +
        'truncated=false;rejection=analysis-run-limit:n/a'
    );
  });

  it('counts a session-recall result, and never its titles or text', () => {
    expect(workshopCapabilityResultLogSummary(result({
      capability: 'transcript.read',
      metadata: {
        outcome: 'read', sessionCount: 3, parsedBytes: 4_096, cacheHits: 1, unreadableSessions: 0,
        characters: 52_000, truncated: true, limitedBy: 'context-window',
        sessions: [{ title: 'Chapter 6.7 stock pass' }]
      }
    }))).toBe(
      'recallMetrics=outcome=read;sessions=3;parsedBytes=4096;cacheHits=1;unreadable=0;' +
        'characters=52000;truncated=true;limitedBy=context-window;rejection=none'
    );
    expect(workshopCapabilityResultLogSummary(result({
      capability: 'transcript.todos',
      status: 'rejected',
      metadata: { rejectionReason: 'conflicting-session-selection' }
    }))).toBe(
      'recallMetrics=outcome=n/a;sessions=n/a;parsedBytes=n/a;cacheHits=n/a;unreadable=n/a;' +
        'characters=n/a;truncated=false;limitedBy=n/a;rejection=conflicting-session-selection'
    );
    // A bookmark list withheld from the room names why, by id, and never a label (ADR 2026-11-05 D7).
    expect(workshopCapabilityResultLogSummary(result({
      capability: 'transcript.bookmarks',
      metadata: {
        outcome: 'bookmarks', sessionCount: 0, characters: 900, truncated: false,
        publicationWithheld: 'open-room-private-turn', withheldBookmarks: ['bookmark-2-5']
      }
    }))).toBe(
      'recallMetrics=outcome=bookmarks;sessions=0;parsedBytes=n/a;cacheHits=n/a;unreadable=n/a;' +
        'characters=900;truncated=false;limitedBy=n/a;rejection=none;withheld=open-room-private-turn'
    );
  });
});
