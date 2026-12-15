/**
 * @jest-environment jsdom
 */

/**
 * ContextPanel — Sprint 12 attachment list. Behavior under test:
 * - two-button empty state (no textarea, no Save brief),
 * - inline add-text flow posts the note and resets,
 * - pills render label/size, wizard origin gets the wand treatment, remove
 *   posts the id,
 * - the aggregate meter reflects usage and tone thresholds.
 */

import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ContextPanel } from '@components/workshop/ContextPanel';
import { WorkshopContextAttachmentSnapshot } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const attachment = (
  overrides: Partial<WorkshopContextAttachmentSnapshot> = {}
): WorkshopContextAttachmentSnapshot => ({
  id: 'ctx-1',
  kind: 'file',
  origin: 'writer',
  label: 'character-sheet-raven.md',
  words: 1_240,
  relativePath: 'Characters/Raven/character-sheet-raven.md',
  addedAt: 1,
  ...overrides
});

const renderPanel = (overrides: Partial<React.ComponentProps<typeof ContextPanel>> = {}) => {
  const props: React.ComponentProps<typeof ContextPanel> = {
    attachments: [],
    pendingDelivery: false,
    isRunning: false,
    onAddText: jest.fn(),
    onAddFile: jest.fn(),
    onRefreshFiles: jest.fn(),
    onOpenAttachment: jest.fn(),
    onRemove: jest.fn(),
    wizardRunning: false,
    onRunWizard: jest.fn(),
    onCancelWizard: jest.fn(),
    ...overrides
  };
  return { ...render(<ContextPanel {...props} />), props };
};

describe('ContextPanel', () => {
  it('opens with two intent buttons and an honest zero meter', () => {
    renderPanel();

    expect(screen.getByRole('button', { name: /add text/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /add from project/i })).toBeTruthy();
    expect(screen.queryByLabelText('Context text')).toBeNull();
    expect(screen.getByText('0')).toBeTruthy();
  });

  // Sprint 13A §6: "Add text" opens the shared Edit/Preview sheet rather than
  // an inline rail textarea, so a note is composed and previewed in one place.
  it('routes Add text to the shared text sheet instead of an inline draft', () => {
    const { props } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /add text/i }));

    expect(props.onAddText).toHaveBeenCalled();
    expect(screen.queryByLabelText('Context text')).toBeNull();
  });

  it('routes the file button to the host', () => {
    const { props } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /add from project/i }));
    expect(props.onAddFile).toHaveBeenCalled();
  });

  it('offers one header refresh action when file context is attached', () => {
    const { container, props } = renderPanel({ attachments: [attachment()] });

    const titleRow = container.querySelector('.pm-ws-ctx-title-row');
    const refresh = screen.getByRole('button', { name: /refresh changed files/i });
    expect(titleRow?.querySelector('.pm-ws-eyebrow')?.textContent).toContain('Context');
    expect(titleRow?.querySelector('.pm-ws-ctx-count')?.textContent).toContain('1 attachment');
    expect(titleRow?.contains(refresh)).toBe(false);

    fireEvent.click(refresh);
    expect(props.onRefreshFiles).toHaveBeenCalledTimes(1);
  });

  it('renders pills with label and size, and remove posts the id', () => {
    const { props } = renderPanel({
      attachments: [
        attachment(),
        attachment({ id: 'ctx-2', kind: 'text', origin: 'wizard', label: 'Timeline notes…', words: 412 })
      ]
    });

    expect(screen.getByText('2 attachments')).toBeTruthy();
    expect(screen.getByText('character-sheet-raven.md')).toBeTruthy();
    expect(screen.getByText('412 words')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove character-sheet-raven.md' }));
    expect(props.onRemove).toHaveBeenCalledWith('ctx-1');
  });

  describe('focus after removing context', () => {
    const alice = attachment({ id: 'a', label: 'Alice.md' });
    const watch = attachment({ id: 'b', label: 'Watch.md', origin: 'wizard' });
    const hatter = attachment({ id: 'c', label: 'Hatter.md' });
    const remove = (file: WorkshopContextAttachmentSnapshot) =>
      screen.getByRole('button', { name: `Remove ${file.label}` });
    const activate = (button: HTMLElement) => {
      button.focus();
      fireEvent.click(button);
    };

    it('waits for the removal, then follows the next ×, the previous × and finally Add from project', () => {
      const { props, rerender } = renderPanel({ attachments: [alice, watch, hatter] });
      activate(remove(watch));
      expect(props.onRemove).toHaveBeenCalledWith(watch.id);
      rerender(<ContextPanel {...props} pendingDelivery />);
      expect(document.activeElement).toBe(remove(watch));
      rerender(<ContextPanel {...props} attachments={[alice, hatter]} />);
      expect(document.activeElement).toBe(remove(hatter));
      fireEvent.click(remove(hatter));
      rerender(<ContextPanel {...props} attachments={[alice]} />);
      expect(document.activeElement).toBe(remove(alice));
      fireEvent.click(remove(alice));
      rerender(<ContextPanel {...props} attachments={[]} />);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Add from project/ }));
      expect(props.onCancelWizard).not.toHaveBeenCalled();
    });

    it.each([true, false])('keeps the next neighbor when two removals overlap (batched: %s)', (batched) => {
      const tea = attachment({ id: 'd', label: 'Tea.md' });
      const key = attachment({ id: 'e', label: 'Key.md' });
      const { props, rerender } = renderPanel({ attachments: [alice, watch, hatter, tea, key] });
      activate(remove(alice));
      activate(remove(hatter));
      if (!batched) {
        rerender(<ContextPanel {...props} attachments={[watch, hatter, tea, key]} />);
        expect(document.activeElement).toBe(remove(hatter));
      }
      rerender(<ContextPanel {...props} attachments={[watch, tea, key]} />);
      expect(document.activeElement).toBe(remove(tea));
    });

    it('does not reclaim focus if the writer moved before the host answered', () => {
      const { props, rerender } = renderPanel({ attachments: [alice, watch] });
      activate(remove(alice));
      const other = screen.getByRole('button', { name: 'Add text' });
      other.focus();
      rerender(<ContextPanel {...props} attachments={[watch]} />);
      expect(document.activeElement).toBe(other);
    });

    it('does not advance to Remove when the wizard finishes on its own', () => {
      const { props, rerender } = renderPanel({ attachments: [alice], wizardRunning: true, isRunning: true });
      screen.getByRole('button', { name: 'Cancel the Context wizard' }).focus();
      rerender(<ContextPanel {...props} attachments={[alice, watch]} wizardRunning={false} isRunning={false} />);
      expect(document.activeElement).toBe(document.body);
    });

    it('returns from an explicit wizard cancellation to the last file or Add from project', () => {
      const { props, rerender } = renderPanel({ attachments: [alice, watch], wizardRunning: true, isRunning: true });
      const cancel = () => activate(screen.getByRole('button', { name: 'Cancel the Context wizard' }));
      cancel();
      rerender(<ContextPanel {...props} wizardRunning={false} isRunning={false} />);
      expect(document.activeElement).toBe(remove(watch));
      rerender(<ContextPanel {...props} attachments={[]} />);
      cancel();
      rerender(<ContextPanel {...props} attachments={[]} wizardRunning={false} isRunning={false} />);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Add from project/ }));
      expect(props.onRemove).not.toHaveBeenCalled();
    });
  });

  it('sums the meter across attachments and warns near the cap', () => {
    const nearCap = Math.ceil(PROMPT_BUDGETS.contextAttachments.words * 0.8);
    const { container } = renderPanel({
      attachments: [
        attachment({ words: nearCap - 2_000 }),
        attachment({ id: 'ctx-2', words: 2_000 })
      ]
    });

    expect(screen.getByText(nearCap.toLocaleString())).toBeTruthy();
    expect(container.querySelector('.pm-ws-meter-warn')).toBeTruthy();
    expect(screen.getByText(/getting close to the cap/)).toBeTruthy();
  });

  // Sprint 13A §7: EVERY pill opens, not just the ones whose body happened to
  // ride the snapshot — the caller decides which sheet mode each one gets.
  it('opens any pill in the shared sheet, files included', () => {
    const wizardNote = attachment({
      id: 'ctx-2',
      kind: 'text',
      origin: 'wizard',
      label: 'Wizard brief…',
      words: 320,
      relativePath: undefined,
      content: 'Genre: YA supernatural. Nate is learning to read the marks.'
    });
    const { props } = renderPanel({ attachments: [attachment(), wizardNote] });

    fireEvent.click(screen.getByRole('button', { name: 'Wizard brief…' }));
    expect(props.onOpenAttachment).toHaveBeenCalledWith(wizardNote);

    fireEvent.click(screen.getByRole('button', { name: 'character-sheet-raven.md' }));
    expect(props.onOpenAttachment).toHaveBeenCalledTimes(2);
  });

  it('says what clicking a pill will do before the click', () => {
    renderPanel({ attachments: [attachment()] });

    expect(
      screen.getByRole('button', { name: 'character-sheet-raven.md' }).getAttribute('title')
    ).toContain('opens in an editor tab');
  });

  it('offers the Context wizard and swaps it for a cancellable status row while running', () => {
    const { props, rerender } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /context wizard/i }));
    expect(props.onRunWizard).toHaveBeenCalled();

    rerender(<ContextPanel {...props} wizardRunning />);
    expect(screen.getByRole('status').textContent).toContain('Wizard');
    fireEvent.click(screen.getByRole('button', { name: /cancel the context wizard/i }));
    expect(props.onCancelWizard).toHaveBeenCalled();
  });

  it('notes pending delivery to the next host message', () => {
    renderPanel({ attachments: [attachment()], pendingDelivery: true });
    expect(screen.getByText('Shared with your next host message.')).toBeTruthy();
  });
});
