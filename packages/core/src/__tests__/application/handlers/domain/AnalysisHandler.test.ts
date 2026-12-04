/**
 * AnalysisHandler Tests
 *
 * Validates route registration, message processing, and error handling
 * for dialogue and prose analysis operations.
 */

import { AnalysisHandler } from '@/application/handlers/domain/AnalysisHandler';
import { MessageRouter } from '@/application/handlers/MessageRouter';
import { MessageType, WebviewToExtensionMessage } from '@/shared/types/messages';
import { AssistantToolService } from '@/infrastructure/api/services/analysis/AssistantToolService';
import { createFakeSettings } from '../../../mocks/platform';
import { AgentRunUnavailableError } from '@orchestration/AgentRunEngine';

// Test helper: Create test message
function createTestMessage(type: MessageType, payload: any = {}): WebviewToExtensionMessage {
  return {
    type,
    source: 'webview.test',
    payload,
    timestamp: Date.now()
  } as WebviewToExtensionMessage;
}

describe('AnalysisHandler', () => {
  let handler: AnalysisHandler;
  let mockService: jest.Mocked<AssistantToolService>;
  let mockPostMessage: jest.Mock;
  let router: MessageRouter;

  beforeEach(() => {
    // Mock service
    mockService = {
      analyzeDialogue: jest.fn().mockResolvedValue({
        result: 'Test analysis result',
        tokenUsage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 }
      }),
      analyzeProse: jest.fn().mockResolvedValue({
        result: 'Test prose result',
        tokenUsage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 }
      }),
      addStatusListener: jest.fn(() => jest.fn())
    } as any;

    mockPostMessage = jest.fn().mockResolvedValue(undefined);

    handler = new AnalysisHandler(mockService, mockPostMessage, createFakeSettings());
    router = new MessageRouter();
  });

  describe('Route Registration', () => {
    it('should register ANALYZE_DIALOGUE route', () => {
      handler.registerRoutes(router);

      expect(router.hasHandler(MessageType.ANALYZE_DIALOGUE)).toBe(true);
    });

    it('should register ANALYZE_PROSE route', () => {
      handler.registerRoutes(router);

      expect(router.hasHandler(MessageType.ANALYZE_PROSE)).toBe(true);
    });

    it('should register ANALYZE_WRITING_TOOLS route', () => {
      handler.registerRoutes(router);

      expect(router.hasHandler(MessageType.ANALYZE_WRITING_TOOLS)).toBe(true);
    });

    it('should register CANCEL_ANALYSIS_REQUEST route', () => {
      handler.registerRoutes(router);

      expect(router.hasHandler(MessageType.CANCEL_ANALYSIS_REQUEST)).toBe(true);
    });

    it('should register exactly 5 routes', () => {
      handler.registerRoutes(router);

      expect(router.handlerCount).toBe(5);
    });
  });

  describe('Message Processing', () => {
    const excerptSource = { uri: 'file:///fiction/chapters/one.md', displayPath: 'chapters/one.md', startLine: 7, endLine: 9 };

    it('should handle ANALYZE_DIALOGUE message', async () => {
      const message = createTestMessage(MessageType.ANALYZE_DIALOGUE, {
        text: 'Test dialogue',
        contextText: undefined,
        excerptSource,
        focus: 'both'
      });

      handler.registerRoutes(router);
      await router.route(message);

      expect(mockService.analyzeDialogue).toHaveBeenCalledWith('Test dialogue', undefined, excerptSource, 'both', expect.anything());
    });

    it('should handle ANALYZE_PROSE message', async () => {
      const message = createTestMessage(MessageType.ANALYZE_PROSE, {
        text: 'Test prose',
        contextText: undefined,
        excerptSource
      });

      handler.registerRoutes(router);
      await router.route(message);

      expect(mockService.analyzeProse).toHaveBeenCalledWith('Test prose', undefined, excerptSource, expect.anything());
    });

    it('should handle ANALYZE_WRITING_TOOLS message', async () => {
      // Add mock for analyzeWritingTools
      mockService.analyzeWritingTools = jest.fn().mockResolvedValue({
        result: 'Test writing tools result',
        tokenUsage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 }
      });

      const message = createTestMessage(MessageType.ANALYZE_WRITING_TOOLS, {
        text: 'Test text for writing tools analysis',
        contextText: undefined,
        excerptSource,
        focus: 'cliche'
      });

      handler.registerRoutes(router);
      await router.route(message);

      expect(mockService.analyzeWritingTools).toHaveBeenCalledWith(
        'Test text for writing tools analysis', undefined, excerptSource, 'cliche', expect.anything()
      );
    });
  });

  describe('Shared-service status gating (PR #67 review)', () => {
    it('forwards guide-loading status only while a request is in flight', async () => {
      // Capture the listener registered on the SHARED AssistantToolService —
      // with two webviews live, un-gated forwarding would strand the other
      // surface's "Loading craft guides…" here with nothing to clear it.
      let captured: ((m: string, p?: { current: number; total: number }, t?: string) => void) | undefined;
      (mockService.addStatusListener as jest.Mock).mockImplementation((listener) => {
        captured = listener;
        return jest.fn();
      });
      const gatedHandler = new AnalysisHandler(mockService, mockPostMessage, createFakeSettings());
      expect(captured).toBeDefined();

      // Idle: another surface's run is loading guides — stay silent.
      captured!('Loading requested craft guides...', undefined, 'guide.md');
      expect(mockPostMessage).not.toHaveBeenCalled();

      // In flight: activeRequests is populated synchronously at run start,
      // before the handler's internal awaits — fire the shared-service event
      // in that window, then let the run settle.
      const runPromise = gatedHandler.handleAnalyzeProse(
        createTestMessage(MessageType.ANALYZE_PROSE, { text: 'Some prose' }) as never
      );

      captured!('Loading requested craft guides...', undefined, 'guide.md');
      const guideStatuses = mockPostMessage.mock.calls
        .map((call) => call[0])
        .filter(
          (m) => m?.type === MessageType.STATUS && m.payload.message === 'Loading requested craft guides...'
        );
      expect(guideStatuses).toHaveLength(1);

      await runPromise;
    });

    it('dispose releases the status subscription', () => {
      const disposeListener = jest.fn();
      (mockService.addStatusListener as jest.Mock).mockReturnValue(disposeListener);
      const localHandler = new AnalysisHandler(mockService, mockPostMessage, createFakeSettings());

      localHandler.dispose();

      expect(disposeListener).toHaveBeenCalledTimes(1);
    });
  });

  describe('Error Handling', () => {
    it('ends the stream without publishing a result for a transient provider failure', async () => {
      mockService.analyzeDialogue.mockRejectedValueOnce(
        new AgentRunUnavailableError(
          'rate-limited',
          'OpenRouter API error 429: Rate limit exceeded',
          15
        )
      );
      handler.registerRoutes(router);

      await router.route(createTestMessage(MessageType.ANALYZE_DIALOGUE, {
        text: 'Some dialogue',
        focus: 'both'
      }));

      const sent = mockPostMessage.mock.calls.map(([entry]) => entry);
      expect(sent).toContainEqual(expect.objectContaining({
        type: MessageType.STREAM_COMPLETE,
        payload: expect.objectContaining({ cancelled: true, content: '' })
      }));
      expect(sent).toContainEqual(expect.objectContaining({
        type: MessageType.ERROR,
        payload: expect.objectContaining({
          message: expect.stringContaining('rate limiting'),
          details: expect.stringContaining('429')
        })
      }));
      expect(sent.some((entry) => entry.type === MessageType.ANALYSIS_RESULT)).toBe(false);
    });

    it('should handle service errors gracefully', async () => {
      mockService.analyzeDialogue.mockRejectedValue(new Error('Service failure'));

      const message = createTestMessage(MessageType.ANALYZE_DIALOGUE, {
        text: 'Test dialogue',
        contextText: undefined,
        excerptSource: undefined,
        focus: 'both'
      });

      handler.registerRoutes(router);

      // Should not throw - errors should be sent via postMessage
      await expect(router.route(message)).resolves.not.toThrow();
    });

    it('should send error message when service fails', async () => {
      mockService.analyzeDialogue.mockRejectedValue(new Error('Service failure'));

      const message = createTestMessage(MessageType.ANALYZE_DIALOGUE, {
        text: 'Test dialogue',
        contextText: undefined,
        excerptSource: undefined,
        focus: 'both'
      });

      handler.registerRoutes(router);
      await router.route(message);

      // Verify error message was sent
      const errorCalls = mockPostMessage.mock.calls.filter(
        call => call[0]?.type === MessageType.ERROR
      );
      expect(errorCalls.length).toBeGreaterThan(0);
    });
  });

  describe('the Cadence tab\'s Scansion Report', () => {
    const report = (payload: unknown) => createTestMessage(MessageType.CADENCE_SCANSION_REPORT, payload);
    const posted = (type: MessageType) => mockPostMessage.mock.calls.map(([message]) => message).filter(message => message.type === type);

    it('reads the measured passage host-side by id and runs the scansion tool with the context', async () => {
      const lookup = jest.fn().mockReturnValue({ text: 'The Hatter poured the tea.\n\nAlice nodded.', source: { fileName: 'tea-party.md', label: 'tea-party.md · lines 2–4', startLine: 2 } });
      mockService.analyzeWritingTools = jest.fn().mockResolvedValue({ content: 'REPORT', toolName: 'writing_tools_scansion' }) as never;
      handler = new AnalysisHandler(mockService, mockPostMessage, createFakeSettings(), { lookup });
      handler.registerRoutes(router);
      expect(router.hasHandler(MessageType.CADENCE_SCANSION_REPORT)).toBe(true);

      await router.route(report({ snapshotId: 'snapshot-1', contextText: 'The seal is broken.' }));

      expect(lookup).toHaveBeenCalledWith('snapshot-1');
      expect(mockService.analyzeWritingTools).toHaveBeenCalledWith(
        'The Hatter poured the tea.\n\nAlice nodded.', 'The seal is broken.', { displayPath: 'tea-party.md', startLine: 2 }, 'scansion', expect.objectContaining({ onToken: expect.any(Function) })
      );
      expect(posted(MessageType.ANALYSIS_RESULT)[0].payload).toMatchObject({ result: 'REPORT', toolName: 'writing_tools_scansion' });
      // The webview is told what was read: the frozen passage with its breaks, and its own source.
      expect(posted(MessageType.CADENCE_SCANSION_STARTED)[0].payload).toEqual({
        snapshotId: 'snapshot-1', excerpt: 'The Hatter poured the tea.\n\nAlice nodded.', sourceLabel: 'tea-party.md · lines 2–4'
      });
    });

    it.each([
      ['a document with no file', 'Untitled', 'Untitled · line 1', undefined],
      ['a file whose name only starts with Untitled', 'Untitled-notes.md', 'Untitled-notes.md · line 1', 'Untitled-notes.md · line 1']
    ])('names the source of %s correctly', async (_, fileName, label, expected) => {
      mockService.analyzeWritingTools = jest.fn().mockResolvedValue({ content: 'REPORT', toolName: 'writing_tools_scansion' }) as never;
      handler = new AnalysisHandler(mockService, mockPostMessage, createFakeSettings(), {
        lookup: jest.fn().mockReturnValue({ text: 'Alice nodded.', source: { fileName, label } })
      });
      handler.registerRoutes(router);
      await router.route(report({ snapshotId: 'snapshot-1' }));
      expect(posted(MessageType.CADENCE_SCANSION_STARTED)[0].payload.sourceLabel).toBe(expected);
    });

    it.each([
      ['an unknown measurement', { snapshotId: 'gone' }],
      ['a malformed id', { snapshotId: 7 }],
      ['no payload', undefined]
    ])('refuses %s in host words and sends nothing', async (_, payload) => {
      mockService.analyzeWritingTools = jest.fn() as never;
      handler = new AnalysisHandler(mockService, mockPostMessage, createFakeSettings(), { lookup: jest.fn().mockReturnValue(undefined) });
      handler.registerRoutes(router);
      await router.route(report(payload));
      expect(mockService.analyzeWritingTools).not.toHaveBeenCalled();
      expect(posted(MessageType.CADENCE_SCANSION_STARTED)).toHaveLength(0);
      expect(posted(MessageType.ERROR)[0].payload.message).toBe('This measurement is unavailable. Measure again, then run the Scansion Report.');
    });
  });
});
