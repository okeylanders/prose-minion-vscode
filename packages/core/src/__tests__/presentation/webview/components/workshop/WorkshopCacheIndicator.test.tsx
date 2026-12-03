/** @jest-environment jsdom */
import * as React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { WorkshopComposerFooter } from '@components/workshop/WorkshopComposerFooter';
import type { WorkshopColdReadEstimate } from '@messages';

const Footer = ({ recipientLabel, cacheRequestModelId = 'openai/gpt-5.6', estimatedExpiresAt, coldRead }: {
  recipientLabel: string;
  cacheRequestModelId?: string;
  estimatedExpiresAt?: number;
  coldRead?: WorkshopColdReadEstimate;
}) => (
  <WorkshopComposerFooter recipientLabel={recipientLabel} openrouter={null}
    usage={{ promptTokens: 0, completionTokens: 0, totalTokens: 0 }}
    hintId="hint" coldDescriptionId="cold-description"
    cacheEstimate={estimatedExpiresAt === undefined ? undefined : {
      cacheRequestModelId, estimatedCacheExpiresAt: estimatedExpiresAt, coldRead
    }}
  />
);

const descriptionOf = (node: HTMLElement): string =>
  document.getElementById(node.getAttribute('aria-describedby')!)?.textContent ?? '';

describe('Workshop cache estimate', () => {
  beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(0); });
  afterEach(() => { cleanup(); jest.useRealTimers(); });

  it('counts down by wall-clock time and marks the estimated window elapsed', () => {
    render(<Footer recipientLabel="Jill" estimatedExpiresAt={300_000} />);
    expect(screen.getByText('Est. Cache Time Remaining: 5 min')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(240_000); });
    expect(screen.getByText('Est. Cache Time Remaining: 1 min')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(1000); });
    expect(screen.getByText('Est. Cache Time Remaining: <1 min')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(59_000); });
    const elapsed = screen.getByRole('button', { name: 'The cache has likely expired; this turn reads the room at full price.' });
    expect(descriptionOf(elapsed)).toContain('OpenRouter does not report an expiry');
    expect(descriptionOf(elapsed)).toContain('more than one call');
    expect(document.getElementById('cold-description')?.textContent).toBe(elapsed.getAttribute('aria-label'));
    expect(document.querySelector('.pm-ws-composer-foot')?.classList.contains('has-cold-line')).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('uses the newly selected participant window and removes unknown estimates', () => {
    const { rerender } = render(<Footer recipientLabel="Jill" estimatedExpiresAt={300_000} />);
    rerender(<Footer recipientLabel="Marcus" estimatedExpiresAt={3_600_000} />);
    expect(descriptionOf(screen.getByText('Est. Cache Time Remaining: 60 min'))).toContain('Marcus');
    rerender(<Footer recipientLabel="Muse" />);
    expect(screen.queryByText(/Est. Cache Time Remaining/)).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it.each([
    'meta/muse-spark-1.1', 'meta/muse-spark-1.2', 'meta/muse-spark-1.3',
    'meta/muse-wonder', '~meta/muse-wonder:nitro'
  ])('shows the Meta disclaimer below the estimated countdown for %s', cacheRequestModelId => {
    render(<Footer recipientLabel="Jill" cacheRequestModelId={cacheRequestModelId}
      estimatedExpiresAt={300_000} />);
    const countdown = screen.getByText('Est. Cache Time Remaining: 5 min');
    const disclaimer = screen.getByText('Meta does not guarantee the cache window.');
    expect(countdown.parentElement?.nextElementSibling).toBe(disclaimer);
    expect(descriptionOf(countdown)).toContain('Meta may evict cached content earlier');
    expect(descriptionOf(countdown)).toContain('assumes the prompt was cached');
    expect(descriptionOf(countdown)).not.toContain('confirmed cache activity');
    act(() => { jest.advanceTimersByTime(300_000); });
    expect(screen.getByRole('button', { name: 'The cache has likely expired; this turn reads the room at full price.' })).toBeTruthy();
    expect(disclaimer.textContent).toBe('Meta does not guarantee the cache window.');
  });

  it('explains the GLM 5.4 estimate and announces when the estimate elapses', () => {
    render(<Footer recipientLabel="Jill" cacheRequestModelId="~z-ai/glm-5.4:nitro" estimatedExpiresAt={300_000} />);
    const clock = screen.getByRole('button', { name: 'Est. Cache Time Remaining: 5 min' });
    expect(screen.getByText('GLM 5.4 cache retention is unpublished.')).toBeTruthy();
    expect(descriptionOf(clock)).toContain('first observed cache read');
    expect(descriptionOf(clock)).toContain('Later reads do not extend it');
    act(() => { jest.advanceTimersByTime(300_000); });
    expect(screen.getByRole('button', { name: 'Cache estimate elapsed. The next turn may read the room at full price.' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('The cache estimate has elapsed.');
  });

  it('describes the first-read Google clock and announces expiry once while prices refresh', () => {
    const model = 'google/gemini-4-neon';
    const coldRead: WorkshopColdReadEstimate = { usd: 0.45, contextTokens: 150_000, modelLabel: 'Gemini 4 Neon', serviceTier: 'economy' };
    const { rerender } = render(<Footer recipientLabel="Jill" cacheRequestModelId={model}
      estimatedExpiresAt={180_000} coldRead={coldRead} />);
    const status = screen.getByRole('status');
    const clock = screen.getByRole('button', { name: 'Est. Cache Time Remaining: 3 min' });
    expect(descriptionOf(clock)).toContain('estimated 180-second Google cache window');
    expect(descriptionOf(clock)).toContain('Later reads do not extend it');
    expect(status.textContent).toBe('');
    act(() => { clock.focus(); });
    act(() => { jest.advanceTimersByTime(180_000); });
    const line = screen.getByRole('button', { name: /full price, ≈ \$0\.45/ });
    expect(document.activeElement).toBe(line);
    expect(descriptionOf(line)).toContain("about 150K tokens, at Gemini 4 Neon's Economy input price");
    expect(status.textContent).toBe('The cache has likely expired.');
    const announcement = status.firstChild;
    rerender(<Footer recipientLabel="Jill" cacheRequestModelId={model}
      estimatedExpiresAt={180_000} coldRead={{ ...coldRead, usd: 0.46 }} />);
    expect(screen.getByRole('button', { name: /full price, ≈ \$0\.46/ })).toBeTruthy();
    expect(status.firstChild).toBe(announcement);
    rerender(<Footer recipientLabel="Jill" />);
    expect(screen.queryByRole('button', { name: /cache has likely expired/ })).toBeNull();
    expect(document.getElementById('cold-description')?.textContent).toBe('');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('removes the Meta note when estimates disappear or the model changes', () => {
    const { rerender } = render(<Footer recipientLabel="Jill"
      cacheRequestModelId="meta/muse-wonder" estimatedExpiresAt={300_000} />);
    rerender(<Footer recipientLabel="Jill" cacheRequestModelId="meta/muse-wonder" />);
    expect(screen.queryByText(/Meta does not guarantee/)).toBeNull();
    expect(screen.queryByText(/Est. Cache Time Remaining/)).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
    rerender(<Footer recipientLabel="Jill" cacheRequestModelId="anthropic/claude-sonnet-5"
      estimatedExpiresAt={300_000} />);
    expect(screen.getByText('Est. Cache Time Remaining: 5 min')).toBeTruthy();
    expect(screen.queryByText(/Meta does not guarantee/)).toBeNull();
  });
});
