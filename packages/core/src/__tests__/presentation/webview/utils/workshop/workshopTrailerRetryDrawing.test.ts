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

  it('is the reply itself when nothing merged', () => {
    const root = reply('t-1', { trailerWarning: WARNING });
    expect(workshopTrailerRetryDisplayTurn(root, undefined)).toBe(root);
  });
});
