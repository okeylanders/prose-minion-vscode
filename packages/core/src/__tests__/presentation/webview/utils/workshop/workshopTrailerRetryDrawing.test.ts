/**
 * How a Try again draws (ADR 2026-12-04 D6; #71's design, frames 3 to 6):
 * a trailer-only answer merges into the bubble it retried and the ask
 * doesn't draw; an answer with prose draws a request line and its own
 * bubble; a chain folds to its root; a running retry draws nothing until
 * prose streams. The root's usage counts the merged answers (Q2).
 */

import type { WorkshopTurn } from '@messages';
import { workshopTrailerRetryDisplayTurn, workshopTrailerRetryDrawing } from '@utils/workshop/workshopTrailerRetryDrawing';

const reply = (id: string, extra: Partial<WorkshopTurn> = {}): WorkshopTurn => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaLabel: 'Jill',
  excerptVersion: 1, content: 'Replied without a message.', timestamp: 1, ...extra
});
const ask = (id: string, sourceTurnId: string): WorkshopTurn => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', excerptVersion: 1,
  content: 'Asked Jill to send the passage search again.', timestamp: 2, trailerRetryRequest: { sourceTurnId }
});
const answer = (id: string, sourceTurnId: string, trailersOnly: boolean, extra: Partial<WorkshopTurn> = {}) =>
  reply(id, { trailerRetryAnswer: { sourceTurnId, trailersOnly }, ...extra });
const WARNING = { rows: [{ kind: 'passage-search' as const, kept: 0, reasons: [{ reason: 'unknown-group' as const, count: 1 }] }], retry: 'offered' as const };

describe('the drawing (D6)', () => {
  it('draws nothing new for a room without a Try again', () => {
    const drawing = workshopTrailerRetryDrawing([reply('t-1')], { streamingProse: false });
    expect(drawing.hidden.size).toBe(0);
    expect(drawing.merged.size).toBe(0);
  });

  it('merges a trailer-only answer into the reply it retried, and hides the ask and the answer', () => {
    const drawing = workshopTrailerRetryDrawing([reply('t-1'), ask('t-2', 't-1'), answer('t-3', 't-1', true)], { streamingProse: false });
    expect([...drawing.hidden]).toEqual(['t-2', 't-3']);
    expect(drawing.merged.get('t-1')?.map((turn) => turn.id)).toEqual(['t-3']);
  });

  it('draws an answer with prose as a request line and its own bubble', () => {
    const drawing = workshopTrailerRetryDrawing([reply('t-1'), ask('t-2', 't-1'), answer('t-3', 't-1', false)], { streamingProse: false });
    expect(drawing.hidden.size).toBe(0);
    expect(drawing.merged.size).toBe(0);
  });

  it('folds a retry of a retry into the root bubble', () => {
    const drawing = workshopTrailerRetryDrawing([
      reply('t-1'), ask('t-2', 't-1'), answer('t-3', 't-1', true), ask('t-4', 't-3'), answer('t-5', 't-3', true)
    ], { streamingProse: false });
    expect(drawing.merged.get('t-1')?.map((turn) => turn.id)).toEqual(['t-3', 't-5']);
    expect([...drawing.hidden].sort()).toEqual(['t-2', 't-3', 't-4', 't-5']);
  });

  it('draws a running retry\'s ask only once prose streams', () => {
    const turns = [reply('t-1'), ask('t-2', 't-1')];
    expect(workshopTrailerRetryDrawing(turns, { streamingProse: false }).hidden.has('t-2')).toBe(true);
    expect(workshopTrailerRetryDrawing(turns, { streamingProse: true }).hidden.has('t-2')).toBe(false);
  });
});

describe('the root bubble as drawn', () => {
  const usage = (total: number) => ({ promptTokens: total - 1, completionTokens: 1, totalTokens: total, costUsd: total / 1000 });

  it('counts the merged answers\' usage in its usage line (design Q2)', () => {
    const shown = workshopTrailerRetryDisplayTurn(reply('t-1', { usage: usage(6204) }), [answer('t-3', 't-1', true, { usage: usage(3666) })]);
    expect(shown.usage).toEqual({ promptTokens: 9868, completionTokens: 2, totalTokens: 9870, costUsd: 9.87 });
  });

  it('takes the latest answer\'s warning, as a second try, and drops its own', () => {
    const shown = workshopTrailerRetryDisplayTurn(reply('t-1', { trailerWarning: WARNING }), [answer('t-3', 't-1', true, { trailerWarning: WARNING })]);
    expect(shown.trailerWarning).toEqual({ ...WARNING, again: true });
    const landed = workshopTrailerRetryDisplayTurn(reply('t-1', { trailerWarning: WARNING }), [answer('t-3', 't-1', true)]);
    expect(landed.trailerWarning).toBeUndefined();
  });

  it('totals every merged call’s cost and keeps each call’s own words in row order (#88)', () => {
    const call = (upstreamCostUsd: number) => ({ purpose: 'reply' as const, billedCostUsd: 0, byok: true, upstreamCostUsd, servedProvider: 'Anthropic' });
    const view = (text: string) => ({ text, figure: text, payer: 'your Anthropic key', complete: true, approximate: false, byok: true, parts: [], estimatedCalls: 0, unavailableCalls: 0 });
    const shown = workshopTrailerRetryDisplayTurn(
      reply('t-1', { inferenceCalls: [call(0.004)], costView: { total: view('root only'), calls: [view('first')] } }),
      [answer('t-3', 't-1', true, { inferenceCalls: [call(0.002)], costView: { total: view('answer only'), calls: [view('second')] } })]);
    expect(shown.costView?.total.text).toBe('$0.006, billed to your Anthropic key');
    expect(shown.costView?.calls.map(call => call.text)).toEqual(['first', 'second']);
  });

  it('is the reply itself when nothing merged', () => {
    const root = reply('t-1', { trailerWarning: WARNING });
    expect(workshopTrailerRetryDisplayTurn(root, undefined)).toBe(root);
  });
});

describe('a merged answer\'s link (ADR 2026-12-04 D13)', () => {
  const SAVED = { sessionId: '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10', turnId: 'turn-7' };

  it('gives the root bubble a trailer-only answer\'s saved-session link when the root has none', () => {
    const shown = workshopTrailerRetryDisplayTurn(reply('t-1'), [answer('t-3', 't-1', true, { goToSavedSession: SAVED })]);
    expect(shown.goToSavedSession).toEqual(SAVED);
    expect(shown.goToTurn).toBeUndefined();
  });

  it('takes the latest answer\'s link in a chain', () => {
    const shown = workshopTrailerRetryDisplayTurn(reply('t-1'), [
      answer('t-3', 't-1', true, { goToTurn: { ref: 'current@room-id/turn-2' } }),
      answer('t-5', 't-3', true, { goToSavedSession: { sessionId: SAVED.sessionId } })
    ]);
    expect(shown.goToSavedSession).toEqual({ sessionId: SAVED.sessionId });
    expect(shown.goToTurn).toBeUndefined();
  });

  it('keeps the root\'s own link, either kind, over an answer\'s', () => {
    const own = workshopTrailerRetryDisplayTurn(reply('t-1', { goToSavedSession: { sessionId: SAVED.sessionId } }),
      [answer('t-3', 't-1', true, { goToSavedSession: SAVED })]);
    expect(own.goToSavedSession).toEqual({ sessionId: SAVED.sessionId });
    const live = workshopTrailerRetryDisplayTurn(reply('t-1', { goToTurn: { ref: 'current@room-id/turn-2' } }),
      [answer('t-3', 't-1', true, { goToSavedSession: SAVED })]);
    expect(live.goToTurn).toEqual({ ref: 'current@room-id/turn-2' });
    expect(live.goToSavedSession).toBeUndefined();
  });
});
