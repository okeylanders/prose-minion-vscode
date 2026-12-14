/**
 * The engine's content seam (ADR 2026-12-09 D7): a run's resolver goes to
 * the client with the round's other completion options, and what its parts
 * cost beyond their text counts in the preflight and every estimate. The
 * retained conversation keeps strings.
 */
import { AgentRunEngine } from '@orchestration/AgentRunEngine';
import type { AgentUserContentResolver } from '@orchestration/AgentRunContracts';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { ConversationManager } from '@orchestration/ConversationManager';
import { OpenRouterModels } from '@providers/OpenRouterModels';

describe('AgentRunEngine user content (ADR 2026-12-09 D7)', () => {
  let client: { createChatCompletion: jest.Mock; createStreamingChatCompletion: jest.Mock; setModel: jest.Mock };
  let conversations: ConversationManager;
  let engine: AgentRunEngine;
  const resolver: AgentUserContentResolver = {
    parts: jest.fn(async () => undefined),
    extraTokens: jest.fn((content: string) => content.includes('[picture]') ? 30_000 : 0)
  };

  beforeEach(() => {
    client = { createChatCompletion: jest.fn().mockResolvedValue({ content: 'A reply.' }), createStreamingChatCompletion: jest.fn(), setModel: jest.fn() };
    conversations = new ConversationManager();
    engine = new AgentRunEngine(client as never, conversations, jest.fn());
  });
  afterEach(() => { engine.dispose(); jest.restoreAllMocks(); });

  const run = (userMessage: string) => engine.runInitial({
    toolName: 'host', systemMessage: 'System', userMessage, policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
    options: { maxTokens: 1_000, userContent: resolver }
  });

  it('hands the resolver to the client with the round\'s options, and retains the message as its text', async () => {
    const result = await run('Look at this [picture].');
    expect(client.createChatCompletion).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ userContent: resolver }));
    if (result.conversationId) {
      expect(conversations.getMessages(result.conversationId).find((message) => message.role === 'user')?.content).toContain('[picture]');
    }
  });

  it('refuses before provider I/O when the parts\' cost takes the request past the window', async () => {
    jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(32_000);
    await expect(run('Look at this [picture].')).rejects.toMatchObject({ name: 'AgentRunUnavailableError', reason: 'context-window-exceeded' });
    expect(client.createChatCompletion).not.toHaveBeenCalled();
    // The same message without its parts' cost fits.
    await expect(run('Look at this.')).resolves.toMatchObject({ content: 'A reply.' });
  });

  it('counts the parts in a held conversation\'s estimate and its next window', async () => {
    const result = await run('Look at this [picture].');
    const id = result.conversationId!;
    const plain = engine.estimateConversationInputTokens(id)!;
    expect(engine.estimateConversationInputTokens(id, resolver)).toBe(plain + 30_000);
    jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(200_000);
    const without = engine.measureConversationWindow(id, 'Next.')!;
    const withParts = engine.measureConversationWindow(id, 'Next.', { userContent: resolver })!;
    expect(withParts.requestTokens).toBe(without.requestTokens + 30_000);
  });
});
