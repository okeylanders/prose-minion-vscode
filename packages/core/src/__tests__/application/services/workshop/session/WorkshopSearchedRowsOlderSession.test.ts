/**
 * An older session lists its searches (ADR 2026-11-03 D11): the well reads
 * the ledger, with no new session field.
 *
 * `workshop-session-v2-before-searched-well.json` is authentic: it was written
 * on 2026-12-04 by the real route harness, session service and codec at
 * `release/v2.18.0` `d46757f`, before the well existed. Jill's Passage Search
 * ran and was delivered; she then searched saved sessions and ran a file
 * search. Made-up text: Alice.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  decodeWorkshopPersistedSessionCheckpoint,
  parseWorkshopPersistedSession
} from '@/application/services/workshop/WorkshopPersistedSession';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR } from '@messages/workshop/settings';

const FIXTURE = readFileSync(join(__dirname, '../../../../fixtures/workshop-session-v2-before-searched-well.json'), 'utf8');

describe('the Searched well over a session saved before it', () => {
  it('reads the file byte for byte, which holds no searched field', () => {
    expect(FIXTURE).not.toContain('"searched":{');
    expect(JSON.stringify(parseWorkshopPersistedSession(JSON.parse(FIXTURE)))).toBe(FIXTURE);
  });

  it('lists its Passage Search and session search, and not its file search', () => {
    const state = decodeWorkshopPersistedSessionCheckpoint(JSON.parse(FIXTURE)).session.workshop;
    const restored = new WorkshopSessionService(() => 10);
    restored.hydrateCommittedState(state, { host: 'host-reopened' }, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
    const snapshot = restored.getSnapshot();
    expect(snapshot.searched).toEqual({
      omitted: 0,
      rows: [
        {
          kind: 'passage-search', instances: 3, files: 1, turnId: 'turn-2-assistant-1764000004000',
          ask: 'Where does Alice cry in the hall?', at: 1764000009000, personaId: 'jill', byLabel: 'Jill', inWindow: true
        },
        {
          kind: 'session-search', scope: 'all', hits: 4, sessions: 2, turnId: 'turn-6-assistant-1764000012000',
          ask: '"pool of tears" in this conversation and saved sessions', at: 1764000013000, personaId: 'jill', byLabel: 'Jill', inWindow: true
        }
      ]
    });
    // Deriving the rows wrote nothing back.
    expect(JSON.stringify(restored.exportCommittedState())).not.toContain('"searched":{');
  });
});
