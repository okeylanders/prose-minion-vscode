/** @jest-environment jsdom */

/**
 * The shared saved-item browser's loading opt-ins (2.19 design patches,
 * item 4): `loading` puts the shared loading state in place of every
 * section; `sectionLoading` puts it in place of an empty section's text.
 * Without them the markup is as it was.
 */

import * as React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SavedItemBrowserModal, type SavedItemBrowserModalProps } from '@components/fulltab/SavedItemBrowserModal';
import { SavedItemRow } from '@components/fulltab/SavedItemRow';
import { groupSavedItems } from '@utils/savedItemGroups';
import { __resetOverlayFocusStateForTests } from '@hooks/useOverlayDismiss';

interface Item {
  id: string;
  title: string;
}

const LISTED: Item[] = [{ id: 'a', title: 'Alice in the hall' }];
const AFTER: Item[] = [{ id: 'b', title: 'Alice at the door' }, { id: 'c', title: 'Alice in the pool' }];

function renderBrowser(overrides: Partial<SavedItemBrowserModalProps<Item>> = {}) {
  const props: SavedItemBrowserModalProps<Item> = {
    open: true,
    titleId: 'after-title',
    closeLabel: 'Close the browser',
    className: 'test-browser',
    eyebrow: 'Test',
    title: 'Items',
    description: 'Items.',
    search: { label: 'Search items', placeholder: 'Search…', query: '', disabled: false, onChange: jest.fn() },
    groupLabel: 'Group items',
    groupings: [{ key: 'all', label: 'All', group: (items) => groupSavedItems(items, () => ({ key: 'all', label: 'Every item', order: 0 })) }],
    status: null,
    section: { id: 'listed-heading', title: 'Listed', note: 'grouped' },
    afterSection: { id: 'after-heading', title: 'Put away', note: 'never grouped', items: AFTER },
    emptyText: 'Nothing here.',
    items: LISTED,
    itemKey: (item) => item.id,
    itemTitle: (item) => item.title,
    renderRow: (item, controls) => (
      <SavedItemRow
        title={item.title}
        disabled={false}
        glyph={<span />}
        meta={<span>meta</span>}
        metaTitle="meta"
        renameLabel="Rename item"
        primary={<button type="button">Open</button>}
        controls={controls}
      />
    ),
    footer: null,
    onRename: jest.fn(),
    onDelete: jest.fn(),
    onClose: jest.fn(),
    returnFocus: true,
    ...overrides
  };
  const view = render(<SavedItemBrowserModal<Item> {...props} />);
  act(() => {
    jest.runOnlyPendingTimers();
  });
  return { props, rerender: (next: Partial<SavedItemBrowserModalProps<Item>>) => view.rerender(<SavedItemBrowserModal<Item> {...props} {...next} />) };
}

beforeEach(() => {
  __resetOverlayFocusStateForTests();
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('SavedItemBrowserModal loading', () => {
  it('without the opt-ins draws no loading state', () => {
    renderBrowser({ items: [] });
    expect(document.querySelector('.pm-loading-state')).toBeNull();
    expect(screen.getByText('Nothing here.')).toBeTruthy();
  });

  it('loading replaces the sections and the empty text with one centered status', () => {
    renderBrowser({ items: [], loading: 'Reading the items…' });
    const status = screen.getByRole('status');
    expect(status.className).toContain('pm-loading-state');
    expect(status.textContent).toBe('Reading the items…');
    expect(status.querySelector('.pm-loading-spinner')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByText('Nothing here.')).toBeNull();
    expect(document.getElementById('listed-heading')).toBeNull();
    expect(document.getElementById('after-heading')).toBeNull();
  });

  it('sectionLoading stands in only for an empty section\'s text', () => {
    const { rerender } = renderBrowser({ items: [], sectionLoading: 'Reading saved sessions…' });
    expect(screen.getByRole('status').textContent).toBe('Reading saved sessions…');
    expect(screen.queryByText('Nothing here.')).toBeNull();
    expect(document.getElementById('listed-heading')).not.toBeNull();
    expect(document.getElementById('after-heading')).not.toBeNull();
    rerender({ items: LISTED, sectionLoading: 'Reading saved sessions…' });
    expect(document.querySelector('.pm-loading-state')).toBeNull();
    expect(screen.getByText('Alice in the hall')).toBeTruthy();
  });
});
