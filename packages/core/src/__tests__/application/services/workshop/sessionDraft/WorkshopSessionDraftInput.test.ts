/**
 * What the session-draft helper is sent (ADR 2026-11-05 amendment D7.2;
 * design Q12): the first two writer messages and the first reply, the latest
 * exchange, and on a longer room the latest three writer messages cut short;
 * through the transcript projection, so no excerpt text, context body,
 * attachment text or tool report is ever sent. Alice fixtures.
 */

import type { WorkshopTurn } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { buildSessionDraftInput } from '@services/helper/tasks/SessionDraftTask';
import { workshopSessionDraftStatus } from '@shared/utils/workshopSessionDraft';
import { workshopSessionDraftInput } from '@/application/services/workshop/sessionDraft/WorkshopSessionDraftInput';

let next = 0;
const base = (extra: Partial<WorkshopTurn>): WorkshopTurn => ({
  id: `turn-${++next}`, timestamp: next, excerptVersion: 1, kind: 'message', artifact: 'persona_message', content: '', ...extra
}) as WorkshopTurn;
const writer = (content: string, extra: Partial<WorkshopTurn> = {}) => base({ role: 'user', participant: 'writer', content, ...extra });
const jill = (content: string) => base({ role: 'assistant', participant: 'host', personaId: 'jill', personaLabel: 'Jill', content });
const margot = (content: string) => base({ role: 'assistant', participant: 'guest', personaId: 'margot', personaLabel: 'Margot', content });

describe('the session draft’s sample (Q12)', () => {
  it('needs a writer message and a reply to draft at all', () => {
    expect(workshopSessionDraftStatus([])).toBe('empty');
    expect(workshopSessionDraftStatus([writer('Does the fall land?')])).toBe('needs-reply');
    expect(workshopSessionDraftStatus([writer('Does the fall land?'), jill('It does.')])).toBe('ready');
  });

  it('sends the first two writer messages, the first reply and the latest exchange, in order; a guest’s reply counts', () => {
    const turns = [
      writer('W1: Should the watch run backward?'), jill('R1: Only after the fall.'),
      writer('W2: How much does Alice notice?'), jill('R2: Less than the reader.'),
      writer('W3: Trim the door paragraph.'), margot('R3: The door ends on the watch.')
    ];
    expect(workshopSessionDraftInput(turns, []).messages.map((message) => message.text.slice(0, 2))).toEqual(['W1', 'R1', 'W2', 'W3', 'R3']);
    expect(workshopSessionDraftInput(turns, []).messages.at(-1)).toEqual({ from: 'persona', persona: 'Margot', text: 'R3: The door ends on the watch.' });
  });

  it('adds the latest three writer messages on a longer room, cut shorter', () => {
    const long = 'x'.repeat(PROMPT_BUDGETS.helper['session-draft'].recentWriterCharacters + 40);
    const turns = [
      writer('W1'), jill('R1'), writer('W2'), jill('R2'),
      writer(`W3 ${long}`), jill('R3'), writer(`W4 ${long}`), jill('R4'), writer('W5'), jill('R5')
    ];
    const texts = workshopSessionDraftInput(turns, []).messages.map((message) => message.text);
    expect(texts.map((text) => text.split(' ')[0])).toEqual(['W1', 'R1', 'W2', 'W3', 'W4', 'W5', 'R5']);
    expect(texts[3].length).toBe(PROMPT_BUDGETS.helper['session-draft'].recentWriterCharacters);
    expect(texts[3].endsWith('…')).toBe(true);
  });

  it('never sends attachment text, tool reports, capability evidence, events or private asides', () => {
    const turns = [
      base({ role: 'system', participant: 'session', kind: 'divider', artifact: 'session_start', content: 'Session started.' }),
      writer('Read my notes.', { messageAttachments: [{ label: 'alice-notes.md', text: 'SECRET NOTES BODY' }] as never }),
      base({ role: 'assistant', participant: 'tool', toolId: 'prose', toolLabel: 'Prose', artifact: 'tool_report', content: 'TOOL REPORT BODY' } as never),
      base({ role: 'assistant', participant: 'host', personaLabel: 'Jill', content: 'CAPABILITY EVIDENCE', capability: { operation: 'resource.read', status: 'success' } } as never),
      writer('Private to the prose tool.', { artifact: 'direct_tool_message', toolLabel: 'Prose' } as never),
      jill('The notes say the watch runs backward.')
    ];
    const sent = JSON.stringify(buildSessionDraftInput(workshopSessionDraftInput(turns, ['1 file edit applied to alice-ch3.md'])));
    expect(sent).toContain('Read my notes.');
    expect(sent).toContain('The notes say the watch runs backward.');
    for (const hidden of ['SECRET NOTES BODY', 'TOOL REPORT BODY', 'CAPABILITY EVIDENCE', 'Session started.', 'Private to the prose tool.']) {
      expect(sent).not.toContain(hidden);
    }
    expect(sent).toContain('1 file edit applied to alice-ch3.md');
  });

  it('holds the whole request within its bound by sending fewer messages, keeping the latest exchange', () => {
    const big = (label: string) => `${label} ${'y'.repeat(1_500)}`;
    const turns = Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? writer(big(`W${i}`)) : jill(big(`R${i}`))));
    const input = workshopSessionDraftInput(turns, []);
    expect(JSON.stringify(buildSessionDraftInput(input)).length).toBeLessThanOrEqual(PROMPT_BUDGETS.helper['session-draft'].inputCharacters);
    expect(input.messages.slice(-2).map((message) => message.text.split(' ')[0])).toEqual(['W10', 'R11']);
  });
});
