/** @jest-environment jsdom */
/**
 * useMetrics Contract Tests
 *
 * Validates Tripartite Interface pattern for metrics operations.
 */

import { act, renderHook } from '@testing-library/react';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { useMetrics, MetricsState, MetricsActions, MetricsPersistence } from '@/presentation/webview/hooks/domain/useMetrics';

jest.mock('@hooks/useVSCodeApi');

it('keeps saved tool results and the shared scope when Cadence is selected', () => {
  const vscode = createMockVSCode();
  const saved = {
    metricsResultsByTool: { word_frequency: { totalWords: 74 } },
    metricsActiveTool: 'word_frequency', metricsSourceMode: 'chapters', metricsPathText: 'draft/**'
  };
  vscode.getState.mockReturnValue(saved);
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  const { result } = renderHook(useMetrics);
  act(() => result.current.setActiveTool('cadence'));
  expect(result.current.persistedState).toEqual({ ...saved, metricsActiveTool: 'cadence' });
});

describe('useMetrics - Type Contracts', () => {
  describe('Tripartite Interface Pattern', () => {
    it('should define State interface', () => {
      const state: MetricsState = {
        metricsByTool: {},
        activeTool: 'prose_stats',
        loading: false,
        loadingByTool: {},
        sourceMode: 'selection',
        pathText: ''
      };

      expect(state).toHaveProperty('metricsByTool');
      expect(state).toHaveProperty('activeTool');
      expect(state).toHaveProperty('loading');
      expect(state).toHaveProperty('sourceMode');
      expect(state).toHaveProperty('pathText');
    });

    it('should define Actions interface', () => {
      const actions: MetricsActions = {
        handleMetricsResult: jest.fn(),
        handleActiveFile: jest.fn(),
        handleManuscriptGlobs: jest.fn(),
        handleChapterGlobs: jest.fn(),
        setActiveTool: jest.fn(),
        setLoadingForTool: jest.fn(),
        isLoading: jest.fn().mockReturnValue(false),
        setSourceMode: jest.fn(),
        setPathText: jest.fn(),
        clearSubtoolResult: jest.fn(),
        clearResults: jest.fn()
      };

      expect(typeof actions.handleMetricsResult).toBe('function');
      expect(typeof actions.setActiveTool).toBe('function');
      expect(typeof actions.clearResults).toBe('function');
    });

    it('should define Persistence interface', () => {
      const persistence: MetricsPersistence = {
        metricsResultsByTool: {},
        metricsActiveTool: 'prose_stats',
        metricsSourceMode: 'selection',
        metricsPathText: ''
      };

      expect(persistence).toHaveProperty('metricsResultsByTool');
      expect(persistence).toHaveProperty('metricsActiveTool');
      expect(persistence).toHaveProperty('metricsSourceMode');
      expect(persistence).toHaveProperty('metricsPathText');
    });
  });
});
