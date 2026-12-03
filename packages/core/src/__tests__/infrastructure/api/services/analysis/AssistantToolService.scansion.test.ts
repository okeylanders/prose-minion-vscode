import { AssistantToolService } from '@services/analysis/AssistantToolService';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import type { AgentRunEngine } from '@orchestration/AgentRunEngine';
import type { ResourceLoaderService } from '@orchestration/ResourceLoaderService';
import type { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import type { ScansionReports } from '@services/analysis/scansion/ScansionReports';
import { WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION } from '@/application/services/workshop/widgets/WorkshopWidgetRecommendationOperations';

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

function harness(reply = '### 1. Quick Diagnostic\n\nS2 leans on S1.') {
  const engine = {
    runInitial: jest.fn().mockResolvedValue({
      content: reply, usedGuides: [], requestedResources: [], artifacts: [], finishReason: 'stop', conversationId: 'tool-conv',
      usage: { promptTokens: 5, completionTokens: 3, totalTokens: 8 }
    })
  } as unknown as jest.Mocked<AgentRunEngine>;
  const manager = {
    ensureInitialized: jest.fn().mockResolvedValue(undefined),
    getEngine: jest.fn(() => engine),
    createGuideCapability: jest.fn().mockReturnValue({ catalog: 'guides' }),
    createWorkshopToolContextCapability: jest.fn().mockReturnValue({ catalog: 'workshopToolContext' }),
    setStatusCallback: jest.fn()
  };
  const service = new AssistantToolService(
    manager as unknown as AIResourceManager,
    { getPromptLoader: () => ({ loadSharedPrompts: jest.fn().mockResolvedValue('shared'), loadPrompts: jest.fn().mockResolvedValue('prompt') }) } as unknown as ResourceLoaderService,
    { getOptions: jest.fn().mockReturnValue({ includeCraftGuides: true, temperature: 0.7, maxTokens: 1000 }) } as unknown as ToolOptionsProvider,
    WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION,
    { appendLine: jest.fn() } as never
  );
  return { engine, service };
}

const reports = (over: Partial<ScansionReports> = {}) => ({
  prepare: jest.fn().mockResolvedValue({ status: 'measured', section: '## 📏 Measured\n\nTABLE', supplement: 'ROWS' }),
  finish: jest.fn(async (_reply: string, section: string) => section),
  ...over
}) as unknown as jest.Mocked<ScansionReports>;

describe('AssistantToolService — Scansion measures before it sends', () => {
  it('measures before the call, streams the model first and stores exactly the streamed report, including its host tail', async () => {
    const { engine, service } = harness();
    const original = '## 📏 Measured\n\nTABLE';
    const provenance = '### Context delivered to this run\n- Craft guides: dialogue';
    const host = reports({ finish: jest.fn(async (_reply, section, _signal, delivered) =>
      [delivered, '## 📏 Measured revisions\n\nAFTER', section].filter(Boolean).join('\n\n')) });
    service.setScansionReports(host);
    await flush();
    const signal = new AbortController().signal;
    const tokens: string[] = [];
    const reply = '### 1. Quick Diagnostic\n\nS1 (line 42) opens slowly.';
    const delivered = jest.fn(() => provenance);
    engine.runInitial.mockImplementationOnce(async request => {
      expect(host.prepare).toHaveBeenCalledWith('Alice nodded.', signal, 42);
      expect(tokens).toEqual([]);
      request.options?.onToken?.(reply);
      return { content: reply, usedGuides: ['dialogue'], requestedResources: [], artifacts: [], finishReason: 'stop' } as never;
    });
    const result = await service.analyzeWritingTools('Alice nodded.', 'Tea party.', { displayPath: 'a.md', startLine: 42 },
      'scansion', { signal, onToken: token => tokens.push(token), scansionDeliveredContext: delivered });
    const message = engine.runInitial.mock.calls[0][0].userMessage;
    expect(message.indexOf('Alice nodded.')).toBeLessThan(message.indexOf('### Host Measurements\nROWS'));
    expect(message.indexOf('### Host Measurements')).toBeLessThan(message.indexOf('Tea party.'));
    expect(delivered).toHaveBeenCalledWith(expect.objectContaining({ usedGuides: ['dialogue'] }));
    expect(host.finish).toHaveBeenCalledWith(reply, original, signal, provenance);
    expect(result.toolName).toBe('writing_tools_scansion');
    expect(result.content).toBe([reply, provenance, '## 📏 Measured revisions\n\nAFTER', original].join('\n\n'));
    expect(tokens.join('')).toBe(result.content);
  });

  it.each(['', '### Quick Diagnostic\n\nAn unfinished thought'])('keeps the original measured section when a model run stops', async partial => {
    const { engine, service } = harness();
    const controller = new AbortController();
    const tokens: string[] = [];
    const host = reports();
    service.setScansionReports(host);
    await flush();
    engine.runInitial.mockImplementationOnce(async request => {
      if (partial) { request.options?.onToken?.(partial); }
      controller.abort();
      return { content: partial, cancelled: true, finishReason: 'length', usedGuides: [], requestedResources: [] } as never;
    });
    const result = await service.analyzeWritingTools('A nod.', undefined, undefined, 'scansion',
      { signal: controller.signal, onToken: token => tokens.push(token) });
    expect(result.content).toBe([partial, '## 📏 Measured\n\nTABLE'].filter(Boolean).join('\n\n'));
    expect(tokens.join('')).toBe(result.content);
  });

  it('sends nothing when the measure refuses, and says why in the host\'s words', async () => {
    const { engine, service } = harness();
    service.setScansionReports(reports({
      prepare: jest.fn().mockResolvedValue({ status: 'refused', reason: 'tooLong', message: 'TOO LONG' }) as never
    }));
    await flush();
    const onToken = jest.fn();
    const result = await service.analyzeWritingTools('Alice nodded.', undefined, undefined, 'scansion', { onToken });
    expect(result).toMatchObject({ toolName: 'writing_tools_scansion', content: 'TOO LONG', hostRefusal: true });
    expect(result.usage).toBeUndefined();
    expect(engine.runInitial).not.toHaveBeenCalled();
    expect(onToken).not.toHaveBeenCalled();
  });

  it('never runs unmeasured, even when no host side was bound', async () => {
    const { engine, service } = harness();
    await flush();
    const result = await service.analyzeWritingTools('Alice nodded.', undefined, undefined, 'scansion');
    expect(result.content).toContain('Scansion is unavailable');
    expect(result.hostRefusal).toBe(true);
    expect(engine.runInitial).not.toHaveBeenCalled();
  });

  it('gives a Workshop room\'s facade the same host side', async () => {
    const { engine, service } = harness();
    const host = reports();
    service.setScansionReports(host);
    const room = service.forWorkshopRoom();
    await flush();
    await room.analyzeWritingTools('Alice nodded.', undefined, undefined, 'scansion', { retainConversation: true });
    expect(host.prepare).toHaveBeenCalledTimes(1);
    expect(engine.runInitial.mock.calls[0][0].userMessage).toContain('### Host Measurements');
  });

  it('leaves every other writing tool exactly as it was', async () => {
    const { engine, service } = harness('REPLY');
    const host = reports();
    service.setScansionReports(host);
    await flush();
    const result = await service.analyzeWritingTools('Alice nodded.', undefined, undefined, 'fresh');
    expect(host.prepare).not.toHaveBeenCalled();
    expect(host.finish).not.toHaveBeenCalled();
    expect(engine.runInitial.mock.calls[0][0].userMessage).not.toContain('Host Measurements');
    expect(result.content).toBe('REPLY');
  });
});
