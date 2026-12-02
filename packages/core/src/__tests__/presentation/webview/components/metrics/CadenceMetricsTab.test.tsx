/** @jest-environment jsdom */
import * as React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { MetricsTab } from '@components/tabs/MetricsTab';
import { useCadence } from '@hooks/domain/useCadence';
import { useModelsSettings } from '@hooks/domain/useModelsSettings';
import { useMetrics } from '@hooks/domain/useMetrics';
import { usePublishingSettings } from '@hooks/domain/usePublishingSettings';
import { useWordFrequencySettings } from '@hooks/domain/useWordFrequencySettings';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType } from '@messages';

jest.mock('@hooks/useVSCodeApi');

it('opens Cadence as the fourth Metrics tool and restores the previous tool’s scope', () => {
  const vscode = createMockVSCode();
  vscode.getState.mockReturnValue({
    metricsActiveTool: 'style_flags', metricsSourceMode: 'chapters', metricsPathText: 'draft/chapters/**'
  });
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  function Metrics() {
    const metrics = useMetrics();
    const modelsSettings = useModelsSettings();
    const cadence = useCadence(vscode);
    const publishingSettings = usePublishingSettings();
    const wordFrequencySettings = useWordFrequencySettings();
    return <MetricsTab {...{ vscode, metrics, cadence, modelsSettings, publishingSettings, wordFrequencySettings }} />;
  }
  render(<Metrics />);
  const tools = within(screen.getByRole('tablist', { name: 'Metrics tools' }));
  expect(tools.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    'Prose Statistics', 'Style Flags', 'Word Frequency', 'Cadence'
  ]);
  fireEvent.click(tools.getByRole('tab', { name: 'Cadence' }));
  expect(screen.getByRole('tablist', { name: 'What Cadence reads' })).toBeTruthy();
  expect(screen.queryByLabelText('Path / Pattern')).toBeNull();
  expect(vscode.postMessage.mock.calls.some(([message]) => message.type === MessageType.CADENCE_MEASURE)).toBe(false);
  fireEvent.click(tools.getByRole('tab', { name: 'Style Flags' }));
  expect((screen.getByLabelText('Path / Pattern') as HTMLInputElement).value).toBe('draft/chapters/**');
});
