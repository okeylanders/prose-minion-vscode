import { readFileSync } from 'fs';
import { join } from 'path';
import type { InferenceCallEvidence, WorkshopTurn } from '@messages';
import { workshopTurnCostView } from '@/application/services/workshop/cost/WorkshopTurnCostView';
import { workshopTurnForWebview } from '@/application/services/workshop/fileEdits/WorkshopFileEditWebviewView';
import { parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';

const HAIKU = { prompt: 1e-6, completion: 5e-6, cacheRead: 1e-7, cacheWrite: 1.25e-6, cacheWrite1h: 2e-6 };
const ratesOf = (modelId: string) => (modelId === 'anthropic/claude-haiku-4.5' ? HAIKU : undefined);
const byokUnreported: InferenceCallEvidence = {
  purpose: 'reply', requestedModelId: 'anthropic/claude-haiku-4.5', billedCostUsd: 0, promptTokens: 4414, cachedPromptTokens: 4401,
  cacheWriteTokens: 0, outputTokens: 4, byok: true, servedProvider: 'Anthropic', reportedServiceTier: 'standard'
};

describe('a reply’s cost view (#88; never stored)', () => {
  it('describes the whole reply and each call through the one helper', () => {
    const view = workshopTurnCostView([byokUnreported, { ...byokUnreported, upstreamCostUsd: 0.0004731 }], ratesOf)!;
    expect(view.total.text).toBe('≈ $0.0009, estimated, billed to your Anthropic key');
    expect(view.calls.map(call => call.text)).toEqual([
      '≈ $0.0005, estimated, billed to your Anthropic key', '$0.0005, billed to your Anthropic key'
    ]);
    expect(workshopTurnCostView(undefined, ratesOf)).toBeUndefined();
  });

  it('is added when a turn is sent to the webview, and only then', () => {
    const turn = { id: 't-2', role: 'assistant', content: 'Seven cups.', timestamp: 1, inferenceCalls: [byokUnreported] } as WorkshopTurn;
    const sent = workshopTurnForWebview(turn, {
      fileEditsOpen: false, runActive: false, ledger: () => [turn], authorPresent: () => true, ratesOf
    });
    expect(sent.costView?.total.text).toBe('≈ $0.0005, estimated, billed to your Anthropic key');
    expect(turn).not.toHaveProperty('costView');
  });

  it('can never be saved: the session codec refuses a turn that carries it', () => {
    const raw = JSON.parse(readFileSync(join(__dirname, '../../../../fixtures/workshop-session-v2-before-byok-cost.json')).toString());
    const reply = raw.workshop.turns.find((turn: WorkshopTurn) => turn.inferenceCalls);
    reply.costView = workshopTurnCostView(reply.inferenceCalls, ratesOf);
    expect(() => parseWorkshopPersistedSession(raw)).toThrow();
  });
});
