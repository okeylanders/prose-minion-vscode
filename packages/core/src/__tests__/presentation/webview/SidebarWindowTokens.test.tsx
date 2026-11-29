/** @jest-environment jsdom */

import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '@/presentation/webview/App';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType } from '@messages';

jest.mock('@hooks/useVSCodeApi');

it('shows the latest window total and follows the sidebar token widget setting', () => {
  const vscode = createMockVSCode();
  jest.mocked(useVSCodeApi).mockReturnValue(vscode);
  render(<App />);

  const post = (type: MessageType, payload: unknown) =>
    fireEvent(window, new MessageEvent('message', { data: { type, payload } }));

  expect(vscode.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.REQUEST_TOKEN_USAGE }));
  const counter = () => screen.getByText('Tokens Processed').parentElement;
  expect(counter()?.querySelector('strong')?.textContent).toBe('0');

  post(MessageType.TOKEN_USAGE_UPDATE, {
    totals: { promptTokens: 1_200, completionTokens: 345, totalTokens: 1_545 },
    lastRequestCostUsd: 0.0123
  });
  expect(counter()?.querySelector('strong')?.textContent).toBe('1,545');
  expect(counter()?.getAttribute('title')).toContain('Prompt 1,200 · completion 345.');
  expect(screen.getByText('Last request in this window')).toBeTruthy();

  const visibilitySetting = 'ui.showTokenWidget';
  post(MessageType.SETTINGS_DATA, { settings: { [visibilitySetting]: false } });
  expect(screen.queryByText('Tokens Processed')).toBeNull();
  expect(screen.getByText('Last request in this window')).toBeTruthy();

  post(MessageType.SETTINGS_DATA, { settings: { [visibilitySetting]: true } });
  expect(counter()?.querySelector('strong')?.textContent).toBe('1,545');
});
