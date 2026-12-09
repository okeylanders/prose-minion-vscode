/**
 * A participant's context by part (ADR 2026-11-18 D1–D3, D7, D8): the host's
 * projection from the measured system prompt, each turn's tally and the
 * read-in rows. Pieces sum to their part; memory reads roll up into Project
 * memory; provider-measured rows keep their number; an untallied history is
 * "not measured", never zero; and no text but the host's names gets out.
 */

import { buildWorkshopContextBreakdown } from '@/application/services/workshop/WorkshopContextBreakdown';
import { projectWorkshopContextBudget } from '@/application/services/workshop/WorkshopContextBudgetView';
import { WorkshopContextTallyRecorder } from '@services/analysis/WorkshopContextTally';
import type { WorkshopConversationMeasure } from '@services/analysis/WorkshopSystemPromptMeasures';
import { WorkshopSystemPromptMeasures } from '@services/analysis/WorkshopSystemPromptMeasures';
import { ConversationManager } from '@orchestration/ConversationManager';
import { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { estimateTextTokens } from '@orchestration/RequestContextPreflight';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import * as modelRunCapabilities from '@providers/ModelRunCapabilities';
import { decodeWorkshopPersistedSessionCheckpoint, parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { CONTEXT_BREAKDOWN_PARTS, ContextSourceEntry } from '@shared/types';

const row = (overrides: Partial<ContextSourceEntry>): ContextSourceEntry => ({
  kind: 'resource', origin: 'host', label: 'chapters/alice-01.md', sizeChars: 4_000, isEstimate: false, deliveredAt: 1, ...overrides
});

const measure = (overrides: Partial<WorkshopConversationMeasure> = {}): WorkshopConversationMeasure => ({
  systemTokens: 3_000,
  sections: [
    { part: 'persona', name: 'Persona: Jill', tokens: 1_200 },
    { part: 'persona', name: 'Interaction mode: Balanced', tokens: 900 },
    { part: 'tool-use', name: 'Analysis capability', tokens: 600 },
    { part: 'tool-use', name: 'Help capability', tokens: 300 }
  ],
  messageCount: 6,
  tally: [
    { messageIndex: 0, pieces: { 'tool-use.contract': 800, 'memory.start': 2_000, 'context.excerpt': 5_000, 'room.time': 20 } },
    { messageIndex: 2, pieces: { 'tool-use.reminder': 100, 'memory.update': 150, 'todos.snapshot': 70, 'room.catch-up': 400 } },
    { messageIndex: 4, pieces: { 'tool-use.reminder': 100, 'room.trailer-outcomes': 30, 'a.future-piece': 999 } }
  ],
  ...overrides
});

const part = (breakdown: ReturnType<typeof buildWorkshopContextBreakdown>, id: string) =>
  breakdown.parts.find((candidate) => candidate.part === id)!;

describe('buildWorkshopContextBreakdown (ADR 2026-11-18)', () => {
  it('builds one part per measured part, in order, each the sum of its pieces', () => {
    const breakdown = buildWorkshopContextBreakdown(measure(), [
      row({ promptTokensDelta: 1_500 }),
      row({ kind: 'transcript', label: 'Tea party', sizeChars: 8_000 }),
      row({ kind: 'memory', label: 'A note', promptTokensDelta: 90 })
    ]);
    expect(breakdown.parts.map((candidate) => candidate.part)).toEqual([...CONTEXT_BREAKDOWN_PARTS]);
    expect(breakdown.untalliedMessages).toBe(false);
    for (const candidate of breakdown.parts) {
      expect(candidate.tokens).toBe(candidate.pieces.reduce((sum, piece) => sum + (piece.tokens ?? 0), 0));
    }
    expect(part(breakdown, 'persona').tokens).toBe(2_100);
    // Sections, the frozen contract and the reminders (D1, D4).
    expect(part(breakdown, 'tool-use').tokens).toBe(600 + 300 + 800 + 200);
    expect(part(breakdown, 'tool-use').pieces).toContainEqual({ name: 'Turn reminders', tokens: 200, count: 2 });
    // The start block, an update note, and a note read: reads roll up here, by their row (D3).
    expect(part(breakdown, 'memory')).toMatchObject({ tokens: 2_000 + 150 + 90, measure: 'mixed' });
    expect(part(breakdown, 'todos')).toMatchObject({ tokens: 70, measure: 'estimate' });
    expect(part(breakdown, 'room-notes').tokens).toBe(20 + 400 + 30);
    expect(part(breakdown, 'excerpt-context').tokens).toBe(5_000);
    // A provider-measured row keeps its number; one without is its size estimated (D3).
    expect(part(breakdown, 'requested')).toMatchObject({ tokens: 1_500 + 2_000, measure: 'mixed' });
    expect(part(breakdown, 'requested').pieces.map((piece) => piece.name)).toEqual(['Files (1)', 'Past sessions (1)']);
    // An id this build does not know adds nothing.
    expect(JSON.stringify(breakdown)).not.toContain('999');
  });

  it('counts measurement frames once in Requested content alongside independently attributed file reads', () => {
    const tallied = measure({ tally: [
      { messageIndex: 0, pieces: { 'requested.measure': 45 } },
      { messageIndex: 2, pieces: { 'requested.measure': 70 } }
    ] });
    const breakdown = buildWorkshopContextBreakdown(tallied, [row({ promptTokensDelta: 200 })]);
    expect(part(breakdown, 'requested')).toEqual({
      part: 'requested', measure: 'mixed', tokens: 315,
      pieces: [{ name: 'Measurement results', tokens: 115, count: 2 }, { name: 'Files (1)', tokens: 200 }]
    });
  });

  it('an apportioned delta keeps its number but is an estimate, alone or beside an exact row (PR #285 F-03)', () => {
    const apportioned = (kind: ContextSourceEntry['kind'], label: string) =>
      row({ kind, label, promptTokensDelta: 49, isEstimate: true });
    const only = buildWorkshopContextBreakdown(measure(), [apportioned('resource', 'a.md'), apportioned('resource', 'b.md')]);
    expect(part(only, 'requested')).toMatchObject({ tokens: 98, measure: 'estimate' });

    const beside = buildWorkshopContextBreakdown(measure(), [
      apportioned('resource', 'a.md'),
      row({ label: 'c.md', promptTokensDelta: 300, isEstimate: false })
    ]);
    expect(part(beside, 'requested')).toMatchObject({ tokens: 349, measure: 'mixed' });

    // One read's split can fall across two parts: a note read (memory) and a file (requested).
    const split = buildWorkshopContextBreakdown(measure(), [apportioned('memory', 'A note'), apportioned('resource', 'a.md')]);
    expect(part(split, 'memory').measure).toBe('estimate');
    expect(part(split, 'requested')).toMatchObject({ tokens: 49, measure: 'estimate' });
  });

  it('shows a held prompt it could not split as one persona piece', () => {
    const breakdown = buildWorkshopContextBreakdown(measure({ sections: undefined }), []);
    expect(part(breakdown, 'persona').pieces).toEqual([{ name: 'System prompt, not split by section', tokens: 3_000 }]);
    expect(part(breakdown, 'tool-use').tokens).toBe(800 + 200);
  });

  it('a history from before the tally: the tallied parts are not measured, never zero (D7)', () => {
    const breakdown = buildWorkshopContextBreakdown(measure({ tally: [{ messageIndex: 4, pieces: { 'memory.update': 40 } }] }), []);
    expect(breakdown.untalliedMessages).toBe(true);
    for (const id of ['memory', 'todos', 'room-notes', 'excerpt-context']) {
      expect(part(breakdown, id).tokens).toBeUndefined();
    }
    expect(part(breakdown, 'persona').tokens).toBe(2_100);
    expect(part(breakdown, 'tool-use').pieces).toContainEqual({ name: 'Contract in the first message' });
  });

  it('a fresh conversation with nothing committed is fully measured', () => {
    expect(buildWorkshopContextBreakdown(measure({ messageCount: 0, tally: [] }), []).untalliedMessages).toBe(false);
  });
});

describe('the recorder measures what it is given (D3, D6)', () => {
  it('estimates each text with the engine\'s estimator, and always has an entry', () => {
    const tally = new WorkshopContextTallyRecorder();
    expect(tally.snapshot()).toEqual({});
    tally.add('room.time', '<workshop-time>Alice</workshop-time>', undefined, '');
    tally.add('room.time', 'tea');
    expect(tally.snapshot()).toEqual({ 'room.time': estimateTextTokens('<workshop-time>Alice</workshop-time>') + estimateTextTokens('tea') });
  });
});

describe('an authentic session from before the tally (D7)', () => {
  const text = JSON.stringify(require('../../../fixtures/workshop-session-v2-before-context-tally.json'));

  it('reads and saves byte for byte, with nothing to normalize and no contextTally key', () => {
    expect(text).not.toContain('contextTally');
    expect(JSON.stringify(parseWorkshopPersistedSession(JSON.parse(text)))).toBe(text);
    const reopened = decodeWorkshopPersistedSessionCheckpoint(JSON.parse(text));
    expect(JSON.stringify(reopened.session)).toBe(text);
    expect(reopened.normalizations).toEqual([]);
    expect(reopened.session.schemaVersion).toBe(2);
  });

  it('imports, and shows the parts it can with the rest not measured', () => {
    const session = decodeWorkshopPersistedSessionCheckpoint(JSON.parse(text)).session;
    const manager = new ConversationManager();
    const host = session.conversations.find((entry) => entry.key === 'host')!;
    const [outcome] = manager.importConversations([{ entry: host, systemMessage: 'Rebuilt host prompt' }]);
    const id = (outcome as { conversationId: string }).conversationId;
    const held = new WorkshopSystemPromptMeasures().measure(manager.getContextAccount(id))!;
    expect(held.tally).toEqual([]);
    const breakdown = buildWorkshopContextBreakdown(held, manager.getContextSources(id));
    expect(breakdown.untalliedMessages).toBe(true);
    expect(part(breakdown, 'memory').tokens).toBeUndefined();
    expect(part(breakdown, 'persona').tokens).toBe(estimateTextTokens('Rebuilt host prompt'));
    // Its exported archive writes as it was: still no tally key.
    expect('contextTally' in manager.exportConversations([{ key: 'host', conversationId: id }])[0]).toBe(false);
  });
});

describe('the panel projection is display-safe (D8, D9)', () => {
  const SECRET = 'SYSTEM-PROMPT-TEXT-ALICE';
  const session = (kind: 'host' | 'tool') => ({
    getChatTarget: () => (kind === 'host' ? { kind: 'host' } : { kind: 'tool', toolId: 'prose' }),
    getToolSidecarConversationId: () => 'conversation-tool',
    getPersonaGuestConversationId: () => undefined,
    getSelectedPersonaId: () => 'jill',
    getHostConversationId: () => 'conversation-host-secret-id',
    collectWriterSources: () => []
  }) as never;
  // A real conversation whose held system prompt and messages carry the secret.
  const manager = new ConversationManager();
  const held = manager.startConversation('workshop_persona_jill', `${SECRET} system prompt`);
  manager.addMessages(held, [{ role: 'user', content: `${SECRET} message` }, { role: 'assistant', content: `${SECRET} reply` }]);
  manager.appendContextTally(held, { messageIndex: 0, pieces: { 'memory.start': 10 } });
  const assistant = {
    getConversationCacheEstimate: jest.fn(),
    getConversationContextBudget: () => ({ contextTokens: 20_000 }) as never,
    getConversationContextSources: () => [row({ label: 'chapters/alice-01.md', sourceFingerprint: 'f'.repeat(64) } as never)],
    measureWorkshopConversation: jest.fn(() => new WorkshopSystemPromptMeasures().measure(manager.getContextAccount(held)))
  };

  it('carries part ids, host names and numbers, and never prompt text, a fingerprint or a conversation id', () => {
    const projected = projectWorkshopContextBudget(session('host'), assistant as never);
    expect(projected.breakdown?.parts).toHaveLength(CONTEXT_BREAKDOWN_PARTS.length);
    const json = JSON.stringify(projected);
    expect(json).not.toContain(SECRET);
    expect(json).not.toContain('conversation-host-secret-id');
    expect(json).not.toContain('sourceFingerprint');
    for (const breakdownPart of projected.breakdown!.parts) {
      expect(Object.keys(breakdownPart).sort()).toEqual(expect.arrayContaining(['measure', 'part', 'pieces']));
      for (const piece of breakdownPart.pieces) {
        expect(Object.keys(piece).every((key) => ['name', 'tokens', 'count'].includes(key))).toBe(true);
      }
    }
  });

  it('a reopened room shows its known parts before any reply: no total, but a breakdown (PR #285 F-01)', () => {
    const text = JSON.stringify(require('../../../fixtures/workshop-session-v2-before-context-tally.json'));
    const host = decodeWorkshopPersistedSessionCheckpoint(JSON.parse(text)).session.conversations.find((entry) => entry.key === 'host')!;
    const reopened = new ConversationManager();
    const [outcome] = reopened.importConversations([{ entry: host, systemMessage: 'Rebuilt host prompt' }]);
    const id = (outcome as { conversationId: string }).conversationId;
    const facade = {
      getConversationCacheEstimate: (conversationId: string | undefined) => reopened.getConversationCacheEstimate(conversationId),
      getConversationContextBudget: (conversationId: string | undefined) => reopened.getContextBudget(conversationId),
      getConversationContextSources: (conversationId: string | undefined) => reopened.getContextSources(conversationId),
      measureWorkshopConversation: (conversationId: string | undefined) =>
        new WorkshopSystemPromptMeasures().measure(reopened.getContextAccount(conversationId))
    };
    const reopenedSession = { ...(session('host') as object), getHostConversationId: () => id } as never;
    const projected = projectWorkshopContextBudget(reopenedSession, facade as never);
    expect(projected.snapshot).toBeUndefined();
    expect(projected.breakdown?.untalliedMessages).toBe(true);
    expect(part(projected.breakdown!, 'persona').tokens).toBe(estimateTextTokens('Rebuilt host prompt'));
  });

  it('projects only the restored cache clock for the targeted participant, without a token reading', () => {
    const clock = { estimatedCacheExpiresAt: Date.now() + 60_000, cacheRequestModelId: 'anthropic/claude-sonnet-4.5' };
    const getConversationCacheEstimate = jest.fn(() => ({ ...clock, routingKey: SECRET }));
    const view = projectWorkshopContextBudget(session('host'), {
      ...assistant,
      getConversationContextBudget: () => undefined,
      getConversationCacheEstimate
    } as never);
    expect(getConversationCacheEstimate).toHaveBeenCalledWith('conversation-host-secret-id', undefined, undefined);
    expect(view.snapshot).toBeUndefined();
    expect(view.cacheEstimate).toEqual(clock);
    expect(JSON.stringify(view)).not.toContain(SECRET);
  });

  it('prices one read of the retained context from live input pricing alone', async () => {
    const clock = { estimatedCacheExpiresAt: 1, cacheRequestModelId: 'google/gemini-4-neon' };
    OpenRouterModels.clearCache();
    const fetchModels = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [
        { id: clock.cacheRequestModelId, name: 'Gemini 4 Neon', pricing: { prompt: '0.000003' } },
        { id: 'test/empty-price', name: 'Empty price', pricing: { prompt: '' } },
        { id: 'test/free', name: 'Free model', pricing: { prompt: '0' } }
      ] })
    } as Response);
    const estimateConversationInputTokens = jest.fn();
    try {
      await OpenRouterModels.fetchModels();
      const view = projectWorkshopContextBudget(session('host'), {
        ...assistant,
        getConversationCacheEstimate: jest.fn(() => clock),
        getConversationContextBudget: () => ({ contextTokens: 150_000, callsThisTurn: 3 }),
        estimateConversationInputTokens
      } as never, clock.cacheRequestModelId);
      expect(view.cacheEstimate?.coldRead).toEqual({
        contextTokens: 150_000,
        usd: expect.closeTo(0.45),
        modelLabel: 'Gemini 4 Neon',
        serviceTier: 'standard'
      });
      expect(estimateConversationInputTokens).not.toHaveBeenCalled();
      expect(OpenRouterModels.getCachedInputPrice('test/empty-price')).toBeUndefined();
      expect(OpenRouterModels.getCachedInputPrice('test/free')).toBe(0);
    } finally {
      fetchModels.mockRestore();
      OpenRouterModels.clearCache();
    }
  });

  it('prices only the observed common input rate for the chosen route and retains an unpriced clock on disagreement', async () => {
    const modelId = 'reader/workshop';
    const alias = modelId + ':nitro';
    const clock = { estimatedCacheExpiresAt: 1, cacheRequestModelId: alias, cacheRequestServiceTier: 'standard' as const };
    const facade = {
      ...assistant,
      getConversationCacheEstimate: jest.fn(() => clock),
      getConversationContextBudget: jest.fn(() => ({ contextTokens: 150_000 }))
    };
    const catalog = [{ id: modelId, name: 'Reader', pricing: { prompt: '0.000003', completion: '0.00001' } }];
    const endpoint = (service_tier: string, prompt: string) => ({ service_tier, pricing: { prompt } });
    const endpoints = { endpoints: [
      endpoint('default', '0.000003'), endpoint('default', '0.000002'), endpoint('flex', '0.0000015')
    ] };
    const source = jest.spyOn(globalThis, 'fetch').mockImplementation(async url => ({
      ok: true, json: async () => ({ data: String(url).endsWith('/endpoints') ? endpoints : catalog })
    }) as Response);
    OpenRouterModels.clearCache();
    try {
      await OpenRouterModels.fetchModels();
      expect(projectWorkshopContextBudget(session('host'), facade as never, alias, 'standard').cacheEstimate).toEqual(clock);
      await modelRunCapabilities.ensureModelRunCapabilities(modelId);
      for (const requested of [modelId, alias]) {
        const captured = { ...clock, cacheRequestModelId: requested };
        facade.getConversationCacheEstimate.mockReturnValue(captured);
        expect(projectWorkshopContextBudget(session('host'), facade as never, requested, 'standard').cacheEstimate).toEqual(captured);
      }
      const economy = { ...facade, getConversationCacheEstimate: () => ({ ...clock, cacheRequestServiceTier: 'economy' }) };
      expect(projectWorkshopContextBudget(session('host'), economy as never, alias, 'economy').cacheEstimate?.coldRead)
        .toMatchObject({ usd: expect.closeTo(0.225), serviceTier: 'economy' });
      expect(facade.getConversationContextBudget).toHaveBeenLastCalledWith('conversation-host-secret-id', alias, 'economy');
    } finally {
      source.mockRestore();
      OpenRouterModels.clearCache();
    }
  });

  it.each(['nitro', 'floor'])('retains the expired clock without borrowing the base tariff for :%s', async route => {
    const base = 'google/gemini-4-neon';
    const clock = { estimatedCacheExpiresAt: 1, cacheRequestModelId: `${base}:${route}` };
    OpenRouterModels.clearCache();
    const fetchModels = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [{ id: base, name: 'Gemini 4 Neon', pricing: { prompt: '0.000003' } }] })
    } as Response);
    try {
      await OpenRouterModels.fetchModels();
      const view = projectWorkshopContextBudget(session('host'), {
        ...assistant,
        getConversationCacheEstimate: () => clock
      } as never, clock.cacheRequestModelId);
      expect(view.cacheEstimate).toEqual(clock);
    } finally {
      fetchModels.mockRestore();
      OpenRouterModels.clearCache();
    }
  });

  it('uses the held messages to estimate a restored read and omits cost when live pricing is unknown', () => {
    const clock = { estimatedCacheExpiresAt: 1, cacheRequestModelId: 'google/gemini-4-neon' };
    const readInputPrice = jest.spyOn(OpenRouterModels, 'getCachedInputPrice').mockReturnValue(0.000003);
    const engine = new AgentRunEngine(undefined, manager);
    try {
      const facade = {
        ...assistant,
        getConversationCacheEstimate: () => clock,
        getConversationContextBudget: () => undefined,
        estimateConversationInputTokens: jest.fn(() => engine.estimateConversationInputTokens(held))
      };
      const view = projectWorkshopContextBudget(session('host'), facade as never, clock.cacheRequestModelId);
      expect(facade.estimateConversationInputTokens).toHaveBeenCalledWith('conversation-host-secret-id');
      expect(view.cacheEstimate?.coldRead?.contextTokens).toBeGreaterThan(estimateTextTokens(`${SECRET} system prompt`));
      expect(JSON.stringify(view)).not.toContain(SECRET);
      readInputPrice.mockReturnValue(undefined);
      facade.estimateConversationInputTokens.mockClear();
      const unpriced = projectWorkshopContextBudget(session('host'), facade as never, clock.cacheRequestModelId);
      expect(unpriced.cacheEstimate).toEqual(clock);
      expect(facade.estimateConversationInputTokens).not.toHaveBeenCalled();
    } finally {
      engine.dispose();
      readInputPrice.mockRestore();
    }
  });

  it('shows no breakdown for a tool sidecar', () => {
    assistant.measureWorkshopConversation.mockClear();
    expect(projectWorkshopContextBudget(session('tool'), assistant as never).breakdown).toBeUndefined();
    expect(assistant.measureWorkshopConversation).not.toHaveBeenCalled();
  });
});
