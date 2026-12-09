/**
 * @jest-environment jsdom
 */

/** Conversation settings → Advanced → Drawings in replies (ADR 2026-12-09 D4): saves at once. */

import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { WorkshopAdvancedSettingsPanel } from '@components/workshop/settings/WorkshopAdvancedSettingsPanel';

const base = { draft: { enabled: false }, disabled: false, onDraftChange: jest.fn() };

describe('the Drawings in replies row', () => {
  it('shows the host value and asks to save the other on a press', () => {
    const onSelectDrawings = jest.fn();
    render(<WorkshopAdvancedSettingsPanel {...base} drawings onSelectDrawings={onSelectDrawings} />);
    const row = screen.getByRole('switch', { name: 'Drawings in replies' });
    expect(row.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(row);
    expect(onSelectDrawings).toHaveBeenCalledWith(false);
    expect(base.onDraftChange).not.toHaveBeenCalled();
    expect(screen.getByText(/Saved as soon as you change it/)).toBeTruthy();
  });

  it('is disabled while the room is locked', () => {
    render(<WorkshopAdvancedSettingsPanel {...base} drawings={false} drawingsDisabled onSelectDrawings={jest.fn()} />);
    expect((screen.getByRole('switch', { name: 'Drawings in replies' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('is not drawn without its handler', () => {
    render(<WorkshopAdvancedSettingsPanel {...base} />);
    expect(screen.queryByRole('switch', { name: 'Drawings in replies' })).toBeNull();
    expect(screen.getByRole('switch', { name: 'Allow live web research' })).toBeTruthy();
  });
});
