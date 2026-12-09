/** @jest-environment jsdom */

import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { ModelSelector } from '@components/shared/ModelSelector';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType, type ModelRunPreferencesPayload, type ModelScope } from '@messages';

jest.mock('@hooks/useVSCodeApi');

const A = 'model/a';
const B = 'model/b';
const caps: NonNullable<ModelRunPreferencesPayload['capabilities']> = {
  tiers: ['economy', 'standard', 'fast'],
  percentChange: { economy: -50, fast: 80 },
  reasoningEfforts: ['low', 'medium', 'high', 'xhigh'],
  mandatoryReasoning: true,
  supportsReasoning: true,
  reducedPrecisionEconomy: false
};

describe('the selected model options in the shared browser', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const message = (type: MessageType) => vscode.postMessage.mock.calls
    .map(([sent]) => sent).filter(sent => sent.type === type).at(-1)?.payload;
  const read = () => message(MessageType.REQUEST_MODEL_RUN_PREFERENCES);
  const write = () => message(MessageType.SET_MODEL_RUN_PREFERENCES);
  const answer = (request: ReturnType<typeof read>, overrides: Partial<ModelRunPreferencesPayload> = {}) => act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: {
      type: MessageType.MODEL_RUN_PREFERENCES,
      payload: {
        scope: request.scope, modelId: request.modelId, requestId: request.requestId,
        status: 'ready', preferences: {}, effective: { serviceTier: 'standard', reasoningEffort: 'low' },
        capabilities: caps, ...overrides
      }
    } }));
  });
  const options = (name: string) => screen.getByRole('group', { name: `Options for ${name}` });
  const open = (scope: ModelScope = 'assistant') => {
    const onChange = jest.fn();
    render(<ModelSelector scope={scope} value={A} label="Assistant Model" options={[
      { id: A, label: 'Model A' }, { id: B, label: 'Model B' }
    ]} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Browse assistant model options/ }));
    return onChange;
  };

  beforeEach(() => {
    vscode = createMockVSCode();
    jest.mocked(useVSCodeApi).mockReturnValue(vscode);
  });

  it('checks only the selected card, ignores stale replies, retries failures and stays open until Done', () => {
    const onChange = open('proofread');
    const first = read();
    expect(first).toMatchObject({ modelId: A, scope: 'proofread' });
    expect(options('Model A').getAttribute('aria-busy')).toBe('true');
    expect(within(options('Model A')).getByRole('heading', { name: 'Settings for Model A' })).toBeTruthy();

    const browser = within(screen.getByRole('dialog'));
    fireEvent.click(browser.getByRole('button', { name: /^Model B/ }));
    expect(onChange).toHaveBeenCalledWith('proofread', B);
    expect(browser.getByRole('button', { name: /^Model B/ }).getAttribute('aria-pressed')).toBe('true');
    expect(read()).toMatchObject({ modelId: B, scope: 'proofread' });
    answer(first);
    expect(options('Model B').getAttribute('aria-busy')).toBe('true');
    answer(read(), { status: 'unavailable' });
    expect(browser.getByText(/Couldn't check what this model offers/)).toBeTruthy();
    const failed = read();
    fireEvent.click(browser.getByRole('button', { name: 'Try again' }));
    expect(read().requestId).not.toBe(failed.requestId);
    answer(read());
    const panel = within(options('Model B'));
    expect(panel.getByRole('heading', { name: 'Settings for Model B' })).toBeTruthy();
    expect(panel.getByText('For Proofread')).toBeTruthy();
    expect(panel.getByRole('radiogroup', { name: 'Speed and price' })).toBeTruthy();
    fireEvent.click(browser.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('selects native radio options with wrapped arrows, Home and End, skipping a visibly unoffered tier', () => {
    open();
    answer(read(), {
      capabilities: { ...caps, tiers: ['standard', 'fast'], reducedPrecisionEconomy: true },
      preferences: { serviceTier: 'economy' }
    });
    const speed = within(screen.getByRole('radiogroup', { name: 'Speed and price' }));
    const standard = speed.getByRole<HTMLInputElement>('radio', { name: 'Standard' });
    const fast = speed.getByRole<HTMLInputElement>('radio', { name: 'Fast, 80% more' });
    const economy = speed.getByRole<HTMLInputElement>('radio', { name: 'Economy, not offered for this model' });
    expect(standard.checked).toBe(true);
    expect(economy.disabled).toBe(true);
    expect(screen.getByText(/Economy is no longer offered/)).toBeTruthy();
    expect(screen.getByText(/reduced-precision builds/)).toBeTruthy();
    standard.focus();
    fireEvent.keyDown(standard, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(fast);
    expect(fast.checked).toBe(true);
    expect(write()).toMatchObject({ modelId: A, scope: 'assistant', preferences: { serviceTier: 'fast' } });
    fireEvent.keyDown(fast, { key: 'Home' });
    expect(document.activeElement).toBe(standard);
    fireEvent.keyDown(standard, { key: 'End' });
    expect(document.activeElement).toBe(fast);
    expect(within(screen.getByRole('radiogroup', { name: 'Reasoning' })).queryByRole('radio', { name: 'Off' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Extra high' })).toBeTruthy();
  });

  it('announces confirmed preference edits and shows the cache note only after a tier change in a room', () => {
    open();
    answer(read(), { hasWorkshopConversation: true });
    expect(screen.queryByText(/A new speed starts a new cache/)).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Medium' }));
    expect(write().preferences).toEqual({ reasoningEffort: 'medium' });
    answer(write(), { hasWorkshopConversation: true, effective: { serviceTier: 'standard', reasoningEffort: 'medium' } });
    expect(screen.getByRole('status').textContent).toBe('Reasoning: Medium, for the Workshop.');
    expect(screen.queryByText(/A new speed starts a new cache/)).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Economy, 50% less' }));
    expect(screen.queryByText(/A new speed starts a new cache/)).toBeNull();
    answer(write(), { hasWorkshopConversation: true, effective: { serviceTier: 'economy', reasoningEffort: 'medium' } });
    expect(screen.getByRole('status').textContent).toBe('Speed and price: Economy, for the Workshop.');
    expect(screen.getByText(/A new speed starts a new cache/)).toBeTruthy();
  });

  it.each(['proofread', 'craft', 'helper'] as const)('keeps %s reasoning owned by the pass while offering speed', scope => {
    open(scope);
    answer(read());
    expect(screen.getByText('This tool manages reasoning for each pass or task.')).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'Reasoning' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Fast, 80% more' }));
    expect(write()).toMatchObject({ scope, preferences: { serviceTier: 'fast' } });
  });

  it('displays Automatic without selecting Standard when the scope leaves tier unset', () => {
    open('category');
    answer(read(), { effective: {} });
    expect(screen.getByText('Automatic routing is active until you choose a speed.')).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Standard' }).checked).toBe(false);
  });

  it('distinguishes no selectable levels from a model that cannot reason', () => {
    open('lightbox');
    answer(read(), { capabilities: { ...caps, reasoningEfforts: [], supportsReasoning: false } });
    expect(screen.getByText("This model doesn't reason.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Model B/ }));
    answer(read(), { capabilities: { ...caps, reasoningEfforts: [] } });
    expect(screen.getByText('Uses the model’s default reasoning.')).toBeTruthy();
  });
});
