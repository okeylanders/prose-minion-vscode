/** @jest-environment jsdom */
import { act, renderHook, waitFor } from '@testing-library/react';
import { Marked } from 'marked';
import { MessageType } from '@messages';
import { useAnalysis } from '@hooks/domain/useAnalysis';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { usePersistedState } from '@hooks/usePersistence';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { assistantRequest, assistantRoutes, scansionFixture } from '@/__tests__/infrastructure/api/services/analysis/scansion/scansionOriginFixture';

jest.mock('@hooks/useVSCodeApi');
jest.mock('@hooks/usePersistence');

describe('stopping a report in the Assistant', () => {
  beforeEach(() => {
    (useVSCodeApi as jest.Mock).mockReturnValue(createMockVSCode());
    (usePersistedState as jest.Mock).mockReturnValue({});
  });

  it.each(['keep report', 'new submission', 'new stream', 'clear report', 'different tool'] as const)(
    'preserves the writer’s latest action after Stop: %s', async action => {
      const { service, runInitial } = scansionFixture();
      const partial = '### Quick Diagnostic\n\nThe tea cooled.\n\n```markdown\nAlice leaned';
      let finish!: () => void;
      const stopped = new Promise<void>(resolve => { finish = resolve; });
      runInitial.mockImplementationOnce(async request => {
        request.options?.onToken?.(partial);
        await stopped;
        expect(request.options?.signal?.aborted).toBe(true);
        return { content: partial, cancelled: true, finishReason: 'stop', usedGuides: [], requestedResources: [], artifacts: [] } as never;
      });
      const { result } = renderHook(useAnalysis);
      const { router, messages, handler } = assistantRoutes(service, undefined, message => {
        switch (message.type) {
          case MessageType.STREAM_STARTED: act(() => result.current.handleStreamStarted(message)); break;
          case MessageType.STREAM_CHUNK: act(() => result.current.handleStreamChunk(message)); break;
          case MessageType.STREAM_COMPLETE: act(() => result.current.handleStreamComplete(message)); break;
          case MessageType.ANALYSIS_RESULT: act(() => result.current.handleAnalysisResult(message)); break;
        }
      });
      const request = assistantRequest();
      if (action === 'different tool') {request.payload.focus = 'fresh';}
      const running = router.route(request);
      try {
        await waitFor(() => expect(result.current.streamingChunkCount).toBe(1));
        const requestId = result.current.currentRequestId!;
        await router.route({ type: MessageType.CANCEL_ANALYSIS_REQUEST, source: 'webview.analysis', timestamp: 2,
          payload: { domain: 'analysis', requestId } });
        act(() => result.current.cancelStreaming());
        expect(result.current.persistedState.analysisResult).toBe(partial);

        if (action === 'new submission') {act(() => result.current.setLoading(true));}
        if (action === 'new stream') {act(() => result.current.startStreaming('newer-run'));}
        if (action === 'clear report') {act(() => result.current.clearResult());}
        finish();
        await running;
        const complete = messages.find(message => message.type === MessageType.STREAM_COMPLETE);
        expect(complete?.payload.cancelled).toBe(true);
        expect(messages.some(message => message.type === MessageType.ANALYSIS_RESULT)).toBe(false);
        if (action === 'keep report') {
          const report = result.current.persistedState.analysisResult;
          expect(complete?.payload.content).toBe(report);
          expect(result.current.persistedState.analysisToolName).toBe('writing_tools_scansion');
          expect(report.startsWith(partial)).toBe(true);
          const html = await new Marked().parse(report);
          const body = new DOMParser().parseFromString(html, 'text/html').body;
          expect(body.querySelector('pre')?.textContent?.trim()).toBe('Alice leaned');
          expect(body.querySelector('h2')?.textContent).toBe('📏 Measured');
          expect(body.querySelectorAll('table tbody tr')).toHaveLength(3);
        } else if (action === 'different tool') {
          expect(complete?.payload.finalizedScansion).toBeUndefined();
          expect(result.current.persistedState.analysisResult).toBe(partial);
        } else {
          expect(result.current.persistedState.analysisResult).toBe('');
          if (action !== 'clear report') {expect(result.current.loading).toBe(true);}
          if (action === 'new stream') {expect(result.current.currentRequestId).toBe('newer-run');}
        }
      } finally {
        finish();
        await running;
        handler.dispose();
      }
    });
});
