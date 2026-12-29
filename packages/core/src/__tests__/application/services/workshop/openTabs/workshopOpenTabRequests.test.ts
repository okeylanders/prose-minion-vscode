/** `transcript.tabs`, a tab's id, and `<last>`, through the real codec (ADR 2026-10-05, amendment 2026-12-29). */

import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { plannedReads } from '@/application/services/workshop/recall/WorkshopRecallCorpusSelection';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { formatWorkshopOpenTabRef, isWorkshopOpenTabId, parseWorkshopOpenTabRef } from '@shared/utils/workshopOpenTabRef';
import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import { parseWorkshopSavedTurnRef } from '@shared/utils/workshopSavedTurnRef';

const codec = new WorkshopCapabilityXmlCodec();
const ID = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';
const read = (body: string) => codec.inspect(`<prose-minion-tool-call name="transcript.read">${body}</prose-minion-tool-call>`);
const refused = (reason: string, field: string) => ({ kind: 'invalid', reason, field, operation: 'transcript.read' });

describe('an open tab’s id', () => {
  it('never reads as a saved session’s or this room’s, nor they as it', () => {
    const tab = formatWorkshopOpenTabRef({ sessionId: ID, turnId: 'turn-7' });
    expect(tab).toBe(`tab@${ID}/turn-7`);
    expect(parseWorkshopOpenTabRef(tab)).toEqual({ sessionId: ID, turnId: 'turn-7' });
    expect(parseWorkshopSavedTurnRef(tab)).toBeUndefined();
    expect(parseWorkshopCurrentTurnRef(tab)).toBeUndefined();
    for (const other of [ID, `${ID}/turn-7`, `current@${ID}/turn-7`, 'tab@', 'tab@../x', `tab@tab@${ID}`]) {
      expect(parseWorkshopOpenTabRef(other)).toBeUndefined();
    }
    expect([isWorkshopOpenTabId(`tab@${ID}`), isWorkshopOpenTabId(tab), isWorkshopOpenTabId(ID)]).toEqual([true, false, false]);
  });

  it('is read whole in <session>, with turns, and refused with a message on it or over the id bound', () => {
    expect(read(`<session turns="1-3">tab@${ID}</session>`)).toEqual({
      kind: 'request', request: { capability: 'transcript.read', sessions: [{ sessionId: `tab@${ID}`, turns: [{ from: 1, to: 3 }] }] }
    });
    expect(read(`<session>tab@${ID}/turn-7</session>`)).toEqual(refused('invalid-session-id', 'session'));
    expect(read(`<session>tab@${'a'.repeat(PROMPT_BUDGETS.workshopTranscriptRecall.sessionIdCharacters + 1)}</session>`).kind).toBe('invalid');
    // A tab and the saved session of the same id are two sources.
    expect(read(`<session>tab@${ID}</session><session>${ID}</session>`).kind).toBe('request');
    expect(read(`<session>tab@${ID}</session><session>tab@${ID}</session>`)).toEqual(refused('duplicate-session', 'session'));
  });
});

describe('<last>', () => {
  it.each(['0', '-1', '2.5', 'six', String(PROMPT_BUDGETS.workshopTranscriptRecall.lastMessages + 1)])('refuses %s', (value) => {
    expect(read(`<session>${ID}</session><last>${value}</last>`)).toEqual(refused('invalid-last', 'last'));
  });

  it('takes its largest value, and applies to every session named', () => {
    const { lastMessages } = PROMPT_BUDGETS.workshopTranscriptRecall;
    expect(read(`<session>${ID}</session><session>tab@${ID}</session><last>${lastMessages}</last>`)).toEqual({
      kind: 'request', request: { capability: 'transcript.read', sessions: [{ sessionId: ID }, { sessionId: `tab@${ID}` }], last: lastMessages }
    });
  });

  it('goes beside no turn selection', () => {
    expect(read(`<session>${ID}</session><turns>1-3</turns><last>6</last>`)).toEqual(refused('conflicting-turn-selection', 'last'));
    expect(read(`<session turns="1">${ID}</session><last>6</last>`)).toEqual(refused('conflicting-turn-selection', 'last'));
    expect(() => plannedReads({ sessions: [{ sessionId: ID, turns: [{ from: 1, to: 1 }] }], last: 6 }, 10)).toThrow();
  });
});

it('transcript.tabs takes no field', () => {
  expect(codec.inspect('<prose-minion-tool-call name="transcript.tabs"></prose-minion-tool-call>'))
    .toEqual({ kind: 'request', request: { capability: 'transcript.tabs' } });
  expect(codec.inspect('<prose-minion-tool-call name="transcript.tabs"><match>tea</match></prose-minion-tool-call>'))
    .toEqual({ kind: 'invalid', reason: 'unexpected-field', field: 'match', operation: 'transcript.tabs' });
});
