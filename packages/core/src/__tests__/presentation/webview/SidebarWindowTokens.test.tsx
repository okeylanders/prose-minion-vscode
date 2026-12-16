/** @jest-environment jsdom */

import * as React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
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
  const counter = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Tokens Processed:/ });
  expect(counter()?.querySelector('strong')?.textContent).toBe('0');

  post(MessageType.TOKEN_USAGE_UPDATE, {
    totals: { promptTokens: 1_200, completionTokens: 345, totalTokens: 1_545 },
    lastRequestCost: { text: '$0.0123', figure: '$0.0123', payer: 'OpenRouter', totalUsd: 0.0123, approximate: false, complete: true, byok: false, parts: [], estimatedCalls: 0, unavailableCalls: 0 }
  });
  expect(counter()?.querySelector('strong')?.textContent).toBe('1,545');
  expect(counter().getAttribute('aria-label')).toBe('Tokens Processed: 1,545');
  const description = document.getElementById(counter().getAttribute('aria-describedby')!);
  expect(description?.textContent).toContain('Prompt 1,200 · completion 345.');
  expect(screen.getByText('Last request in this window')).toBeTruthy();

  const visibilitySetting = 'ui.showTokenWidget';
  post(MessageType.SETTINGS_DATA, { settings: { [visibilitySetting]: false } });
  expect(screen.queryByText('Tokens Processed')).toBeNull();
  expect(screen.getByText('Last request in this window')).toBeTruthy();

  post(MessageType.SETTINGS_DATA, { settings: { [visibilitySetting]: true } });
  expect(counter()?.querySelector('strong')?.textContent).toBe('1,545');
});

it('reveals the complete window scope and count breakdown on keyboard focus and keeps focus on Escape', () => {
  jest.mocked(useVSCodeApi).mockReturnValue(createMockVSCode());
  render(<App />);

  const counter = screen.getByRole<HTMLButtonElement>('button', { name: 'Tokens Processed: 0' });
  expect(counter.tabIndex).toBe(0);
  expect(counter.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('tooltip')).toBeNull();
  act(() => counter.focus());
  expect(counter.getAttribute('aria-expanded')).toBe('true');
  const tip = screen.getByRole('tooltip');
  expect(tip.id).toBe(counter.getAttribute('aria-describedby'));
  expect(tip.textContent).toContain('every Prose Minion request in this VS Code window, across all turns, tabs and tools');
  expect(tip.textContent).toContain('Prompt 0 · completion 0. Retained history is counted again each time it is sent.');

  fireEvent.keyDown(counter, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(document.activeElement).toBe(counter);
  expect(counter.getAttribute('aria-expanded')).toBe('false');
});

it('supports hover and press-to-hold without posting a message', () => {
  const vscode = createMockVSCode();
  jest.mocked(useVSCodeApi).mockReturnValue(vscode);
  render(<App />);

  const counter = screen.getByRole('button', { name: 'Tokens Processed: 0' });
  const wrap = counter.parentElement!;
  const posted = vscode.postMessage.mock.calls.length;
  fireEvent.mouseEnter(wrap);
  const tooltip = screen.getByRole('tooltip');
  fireEvent.mouseLeave(counter, { relatedTarget: tooltip });
  expect(screen.getByRole('tooltip')).toBe(tooltip);
  fireEvent.mouseLeave(wrap);
  expect(screen.queryByRole('tooltip')).toBeNull();

  fireEvent.click(counter);
  fireEvent.mouseLeave(wrap);
  expect(screen.getByRole('tooltip')).toBe(tooltip);
  fireEvent.click(counter);
  expect(screen.queryByRole('tooltip')).toBeNull();

  act(() => counter.focus());
  fireEvent.click(counter);
  act(() => counter.blur());
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(vscode.postMessage).toHaveBeenCalledTimes(posted);
});
