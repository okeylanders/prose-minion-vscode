/**
 * @jest-environment jsdom
 */

/** Conversation settings → Advanced: one row per optional instruction set (ADR 2026-12-09 D8), saved at once. */

import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { WorkshopAdvancedSettingsPanel } from '@components/workshop/settings/WorkshopAdvancedSettingsPanel';
import { WORKSHOP_OPTIONAL_INSTRUCTIONS } from '@shared/constants/workshopOptionalInstructions';

const base = { draft: { enabled: false }, disabled: false, onDraftChange: jest.fn() };

describe('the optional instruction rows', () => {
  it('draws one row per table entry, with the one component', () => {
    const { container } = render(
      <WorkshopAdvancedSettingsPanel {...base} optionalInstructions={{ drawings: true, nextPrompt: true }} onSelectOptionalInstruction={jest.fn()} />
    );
    expect([...container.querySelectorAll('[data-pm-optional-instruction]')].map((row) => row.getAttribute('data-pm-optional-instruction')))
      .toEqual(WORKSHOP_OPTIONAL_INSTRUCTIONS.map((entry) => entry.id));
  });

  it('shows the host value for Drawings in replies and asks to save the other on a press', () => {
    const onSelect = jest.fn();
    render(<WorkshopAdvancedSettingsPanel {...base} optionalInstructions={{ drawings: true, nextPrompt: true }} onSelectOptionalInstruction={onSelect} />);
    const row = screen.getByRole('switch', { name: 'Drawings in replies' });
    expect(row.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(row);
    expect(onSelect).toHaveBeenCalledWith('drawings', false);
    expect(base.onDraftChange).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Saved as soon as you change it/)).toHaveLength(WORKSHOP_OPTIONAL_INSTRUCTIONS.length);
  });

  it('shows Next prompt suggestions beside Drawings, on by default, and asks to save off (ADR 2026-12-09 D9)', () => {
    const onSelect = jest.fn();
    render(<WorkshopAdvancedSettingsPanel {...base} optionalInstructions={{ drawings: false, nextPrompt: true }} onSelectOptionalInstruction={onSelect} />);
    const row = screen.getByRole('switch', { name: 'Next prompt suggestions' });
    expect(row.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(row);
    expect(onSelect).toHaveBeenCalledWith('nextPrompt', false);
  });

  it('is disabled while the room is locked', () => {
    render(<WorkshopAdvancedSettingsPanel {...base} optionalInstructions={{ drawings: false, nextPrompt: true }} optionalInstructionsDisabled
      onSelectOptionalInstruction={jest.fn()} />);
    expect((screen.getByRole('switch', { name: 'Drawings in replies' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('draws no rows without the host states', () => {
    render(<WorkshopAdvancedSettingsPanel {...base} />);
    expect(screen.queryByRole('switch', { name: 'Drawings in replies' })).toBeNull();
    expect(screen.getByRole('switch', { name: 'Allow live web research' })).toBeTruthy();
  });
});
