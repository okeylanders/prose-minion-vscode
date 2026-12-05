/**
 * A tab's landing for a persona's saved-session link (ADR 2026-12-04 D13):
 * posted at once to a webview that listens, held for one still booting
 * until it announces itself, the newest only, and dropped on close.
 */

// eslint-disable-next-line @typescript-eslint/naming-convention -- the mock exposes the same name as the core barrel.
jest.mock('@prose-minion/core', () => ({ MessageType: jest.requireActual('@messages').MessageType }));

import { MessageType } from '@prose-minion/core';
import { WorkshopTurnLandingHold } from '@app/application/providers/WorkshopTurnLandingHold';

const SESSION = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';
const atTurn = (turnId: string) => ({ sessionId: SESSION, landing: { kind: 'turn' as const, turnId } });

describe('WorkshopTurnLandingHold', () => {
  it('posts at once to a webview that listens, as WORKSHOP_LAND_ON_TURN from the extension', () => {
    const post = jest.fn();
    new WorkshopTurnLandingHold(post).land(atTurn('turn-7'), true);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0]).toEqual({
      type: MessageType.WORKSHOP_LAND_ON_TURN,
      source: 'extension.workshop',
      payload: atTurn('turn-7'),
      timestamp: expect.any(Number)
    });
  });

  it('holds a landing until the webview listens, then sends it once', () => {
    const post = jest.fn();
    const hold = new WorkshopTurnLandingHold(post);
    hold.land(atTurn('turn-7'), false);
    expect(post).not.toHaveBeenCalled();
    hold.listening();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0].payload).toEqual(atTurn('turn-7'));
    hold.listening();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('keeps only the newest held landing', () => {
    const post = jest.fn();
    const hold = new WorkshopTurnLandingHold(post);
    hold.land(atTurn('turn-3'), false);
    hold.land({ sessionId: SESSION, landing: { kind: 'turn-gone' } }, false);
    hold.listening();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0].payload).toEqual({ sessionId: SESSION, landing: { kind: 'turn-gone' } });
  });

  it('drops a held landing on clear, and a landing sent at once leaves nothing held', () => {
    const post = jest.fn();
    const hold = new WorkshopTurnLandingHold(post);
    hold.land(atTurn('turn-3'), false);
    hold.clear();
    hold.listening();
    expect(post).not.toHaveBeenCalled();
    hold.land(atTurn('turn-4'), false);
    hold.land(atTurn('turn-5'), true);
    hold.listening();
    expect(post.mock.calls.map(([message]) => message.payload.landing.turnId)).toEqual(['turn-5']);
  });
});
