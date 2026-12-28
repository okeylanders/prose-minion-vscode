/** @jest-environment jsdom */

import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { AnalysisTab } from '@components/tabs/AnalysisTab';
import { useSavedReports } from '@hooks/domain/useSavedReports';
import { useAnalysis } from '@hooks/domain/useAnalysis';
import { useContext } from '@hooks/domain/useContext';
import { useModelsSettings } from '@hooks/domain/useModelsSettings';
import { useSelection } from '@hooks/domain/useSelection';
import { useSettings } from '@hooks/domain/useSettings';
import { useRecentWorkshopSessions, useUnsavedWorkshopSessions } from '@hooks/domain/useWorkshopSessions';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType } from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

const excerpt = { reportSourceRef: 'host-issuer', uri: 'file:///novel/tea.md', displayPath: 'tea.md', startLine: 1, endLine: 1 };
const source = { kind: 'source', sourceKey: 'file-1', displayPath: 'tea.md', total: 3, durability: 'project', savesAutomatically: true };
const row = { id: 'id-1', revision: 'old', toolId: 'fresh', origin: 'workshop', standing: 'current',
  createdAt: '2026-12-01T12:00:00.000Z', costUsd: 0, model: 'served' };
const page = { ...source, kind: 'list', all: false, page: 1, pages: 1, matching: 1,
  entries: [row], unreadable: 0, recoveryNeeded: 0 };
const host = { source: 'extension.analysis', timestamp: 1 } as const;

describe('Saved reports entry and browser', () => {
  let bridge: ReturnType<typeof createMockVSCode>;
  let reports: ReturnType<typeof useSavedReports>;
  let selection: ReturnType<typeof useSelection>;
  // eslint-disable-next-line @typescript-eslint/naming-convention -- React component
  function Assistant() {
    selection = useSelection();
    reports = useSavedReports(selection.excerptSource ? selection.reportSourceRef ?? null : undefined, selection.excerptSource?.uri);
    const settings = useSettings();
    return <AnalysisTab vscode={bridge} selection={selection} savedReports={reports} analysis={useAnalysis()} context={useContext()}
      modelsSettings={useModelsSettings()} settings={settings} recentSessions={useRecentWorkshopSessions()}
      unsavedSessions={useUnsavedWorkshopSessions()} onManageUnsavedSessions={settings.open} />;
  }
  const last = () => bridge.postMessage.mock.calls.map(([value]) => value)
    .filter(value => value.type === MessageType.SAVED_REPORTS_REQUEST).at(-1).payload;
  const reply = (data: any, requestId = last().requestId) => act(() => reports.handleReply({
    ...host, type: MessageType.SAVED_REPORTS_REPLY, payload: { requestId, ...data }
  }));
  const button = (name: RegExp | string) => screen.getByRole('button', { name });
  const start = () => {
    render(<Assistant />);
    reply(source);
    fireEvent.click(button('Saved reports (3)'));
    expect(last()).toMatchObject({ action: 'list', sourceKey: 'file-1', all: false, page: 1 });
    reply(page);
  };
  beforeEach(() => {
    bridge = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(bridge);
  });

  it.each<[string, RegExp]>([
    ['remote', /Remote workspaces/], ['volume', /safe storage on this drive/],
    ['linked', /path contains a link/], ['provider', /doesn’t support safe report storage/]
  ])('keeps the %s session explanation on list and distinguishes unsaved text', (sessionReason, message) => {
    render(<Assistant />);
    const mode = { durability: 'session', sessionReason };
    reply({ ...source, ...mode });
    fireEvent.click(button('Saved reports (3)'));
    reply({ ...page, ...mode, entries: [{ ...row, standing: 'unsaved' }] });
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByText('From unsaved text')).toBeTruthy();
  });

  it('refreshes a newly accepted count even when the save notification precedes the next render', () => {
    bridge.getState.mockReturnValue({ selectedText: 'Tea.', excerptSource: excerpt });
    render(<Assistant />);
    const first = last();
    act(() => {
      reply({ ...source, total: 0 });
      reply({ kind: 'refresh', reason: 'saved', sourceKey: source.sourceKey });
      reply({ kind: 'refresh', reason: 'saved', sourceKey: source.sourceKey });
    });
    expect(last().requestId).not.toBe(first.requestId);
    expect(last()).toMatchObject({ action: 'source', excerptRef: excerpt.reportSourceRef });
    const current = last();
    act(() => {
      reply({ ...source, sourceKey: 'next', total: 2 });
      reply({ kind: 'refresh', reason: 'saved', sourceKey: source.sourceKey });
    });
    expect(last()).toBe(current);
    expect(button('Saved reports (2)')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('refuses a previous launcher callback as soon as a source change arrives', () => {
    render(<Assistant />);
    reply(source);
    const previous = reports;
    act(() => {
      reply({ kind: 'refresh', reason: 'source-changed' });
      previous.show();
    });
    expect(last().action).toBe('source');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps guidance visible without a file, then exposes even an empty active file', () => {
    render(<Assistant />);
    reply({ kind: 'unavailable' });
    expect(screen.getByText(/No file is open/).textContent).toContain('Choose file');
    reply({ kind: 'refresh', reason: 'source-changed' });
    reply({ ...source, total: 0 });
    expect(screen.getByText(/Active file/).textContent).toContain('tea.md');
    fireEvent.click(button('Saved reports (0)'));
    reply({ ...page, entries: [], total: 0, matching: 0 });
    expect(screen.getByText(/No saved reports for this file yet/)).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByText('Group by')).toBeNull();
  });

  it('prefers a selected excerpt then rebinds to the editor after Clear, ignoring a late file reply', () => {
    bridge.getState.mockReturnValue({ selectedText: 'Tea.', excerptSource: excerpt });
    render(<Assistant />);
    expect(last()).toMatchObject({ action: 'source', excerptRef: excerpt.reportSourceRef });
    const stale = last().requestId;
    reply(source);
    expect(button('Saved reports (3)').closest('.assistant-excerpt-source')).toBeTruthy();
    fireEvent.click(button('Clear excerpt source'));
    expect(last().excerptRef).toBeUndefined();
    reply({ ...source, sourceKey: 'file-2', displayPath: 'pepper.md', total: 1 });
    reply(source, stale);
    expect(screen.getByText(/Active file/).textContent).toContain('pepper.md');
    expect(button('Saved reports (1)')).toBeTruthy();
  });

  it('sends the remembered file with its excerpt only, and keeps an unknown explicit source distinct from the active file', () => {
    bridge.getState.mockReturnValue({ selectedText: 'Tea.', excerptSource: { ...excerpt, reportSourceRef: undefined } });
    render(<Assistant />);
    expect(last()).toMatchObject({ excerptRef: null, excerptUri: excerpt.uri });
    reply({ kind: 'unavailable' });
    expect(screen.getByText(/File unavailable/).textContent).toContain('Choose file');
    act(() => selection.handleSelectionUpdated({ ...host, type: MessageType.SELECTION_UPDATED, payload: {
      sourceUri: excerpt.uri, relativePath: excerpt.displayPath, reportSourceRef: 'new-reference', text: 'Updated.'
    } }, jest.fn()));
    expect(last().excerptRef).toBe('new-reference');
    act(() => selection.setSelectedText('Editing a sentence.'));
    expect(selection.reportSourceRef).toBe('new-reference');
    expect(selection.excerptSource?.reportSourceRef).toBeUndefined();
    reply(source);
    fireEvent.click(button('Saved reports (3)'));
    expect(JSON.stringify(last())).not.toMatch(/file:|novel/);
    act(() => selection.clearExcerptSource());
    expect(last().action).toBe('source');
    expect(JSON.stringify(last())).not.toMatch(/file:|novel/);
  });

  it('says when automatic saving is off, offers its setting, and follows a change without losing the open browser', () => {
    render(<Assistant />);
    reply(source);
    expect(screen.queryByText(/Automatic saving is off/)).toBeNull();
    const before = last();
    reply({ kind: 'saving', savesAutomatically: false });
    expect(screen.getByText(/Automatic saving is off/)).toBeTruthy();
    expect(last()).toBe(before);
    fireEvent.click(button('Saved reports (3)'));
    const listing = last();
    fireEvent.click(button('Open setting'));
    expect(last().action).toBe('open-setting');
    // The list asked for before the press still lands.
    reply({ ...page, savesAutomatically: false }, listing.requestId);
    expect(within(screen.getByRole('dialog')).getByText(/Only reports from a Workshop batch/)).toBeTruthy();
    reply({ kind: 'saving', savesAutomatically: true });
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByText(/Automatic saving is off/)).toBeNull();
  });

  describe('the save-failed warning', () => {
    const warning = () => screen.queryByText(/Couldn’t save the latest report/);
    const refresh = (reason: string, sourceKey: string) => reply({ kind: 'refresh', reason, sourceKey });
    const openList = (sourceKey: string) => {
      fireEvent.click(button(/^Saved reports/));
      reply({ ...page, sourceKey });
    };

    it('outlives a delete made elsewhere, with the list open or closed, until a later save lands', () => {
      start();
      refresh('save-failed', 'file-1');
      expect(warning()).toBeTruthy();
      refresh('deleted', 'file-1');
      reply(page);
      expect(warning()).toBeTruthy();
      act(() => reports.close());
      refresh('deleted', 'file-1');
      expect(last().action).toBe('source');
      reply({ ...source, sourceKey: 'file-2', total: 2 });
      openList('file-2');
      expect(warning()).toBeTruthy();
      refresh('saved', 'file-2');
      expect(warning()).toBeNull();
    });

    it('leaves with its file, and hears of a save that landed during the lookup', () => {
      start();
      refresh('save-failed', 'file-1');
      act(() => reports.bind());
      reply({ ...source, sourceKey: 'file-2', lastSave: 'saved' });
      openList('file-2');
      expect(warning()).toBeNull();
      act(() => reports.bind());
      reply({ ...source, sourceKey: 'file-3', lastSave: 'save-failed' });
      openList('file-3');
      expect(warning()).toBeTruthy();
      act(() => reports.bind());
      reply({ ...source, sourceKey: 'other', displayPath: 'pepper.md' });
      openList('other');
      expect(warning()).toBeNull();
    });
  });

  it('offers Saved reports beside a whole file in its overlay', () => {
    render(<Assistant />);
    fireEvent.click(button('Choose file for the excerpt'));
    const picker = () => bridge.postMessage.mock.calls.map(([value]) => value)
      .filter(value => value.type === MessageType.ASSISTANT_EXCERPT_FILE_REQUEST).at(-1).payload;
    act(() => selection.filePicker.handleReply({ ...host, type: MessageType.ASSISTANT_EXCERPT_FILE_REPLY,
      payload: { requestId: picker().requestId, kind: 'catalog', entries: [
        { group: 'chapters', path: 'tea.md', fileKey: 'tea', label: 'tea.md', sizeBytes: 4 }
      ] } }));
    act(() => selection.filePicker.pick({ group: 'chapters', path: 'tea.md' }));
    act(() => selection.filePicker.handleReply({ ...host, type: MessageType.ASSISTANT_EXCERPT_FILE_REPLY,
      payload: { requestId: picker().requestId, kind: 'file', text: 'Tea.', source: { ...excerpt, wholeFile: true } } }));
    reply(source);
    expect(button('Saved reports (3)').closest('.assistant-excerpt-file-overlay')).toBeTruthy();
  });

  it('pages earlier versions, opens a report without its images and shows session and recovery states', () => {
    start();
    expect(screen.getByText('Current')).toBeTruthy();
    fireEvent.click(button('All versions'));
    expect(last()).toMatchObject({ action: 'list', all: true, page: 1 });
    reply({ ...page, all: true, matching: 3, pages: 2 });
    fireEvent.click(button('Next page'));
    expect(last().page).toBe(2);
    reply({ ...page, all: true, matching: 3, page: 2, pages: 2, durability: 'session', unreadable: 1, recoveryNeeded: 1,
      entries: [{ ...row, standing: 'earlier' }] });
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/Session only/)).toBeTruthy();
    expect(dialog.getByText(/unreadable/i)).toBeTruthy();
    expect(dialog.getByText(/recovery/i)).toBeTruthy();
    expect(dialog.getByText('From an earlier version')).toBeTruthy();
    fireEvent.click(button(/Open Fresh/));
    expect(last()).toMatchObject({ action: 'open', sourceKey: source.sourceKey, id: row.id, revision: row.revision });
    reply({ kind: 'open', sourceKey: source.sourceKey, entry: { ...row, standing: 'earlier' }, markdown: '# Tea\n\n<img src="spy"><script>spy()</script>' });
    expect(screen.getByRole('heading', { name: 'Tea' })).toBeTruthy();
    expect(document.querySelector('img[src=spy]')).toBeNull();
    expect(screen.getByRole('dialog').querySelector('script')).toBeNull();
  });

  describe('an opened report', () => {
    const markdown = '### Quick look\n\nThe **spare chair** waits.\n\n- Four spoons\n\n| Beat | Pull |\n| --- | --- |\n| Tea | High |';
    const openReport = (entry: object = row) => {
      start();
      fireEvent.click(button(/Open Fresh/));
      reply({ kind: 'open', sourceKey: source.sourceKey, entry, markdown });
    };
    const exports = () => bridge.postMessage.mock.calls.map(([value]) => value)
      .filter(value => value.type === MessageType.COPY_RESULT || value.type === MessageType.SAVE_RESULT);
    const note = () => within(screen.getByRole('dialog')).getByRole('status').textContent;
    const exported = (type: MessageType.COPY_RESULT_SUCCESS | MessageType.SAVE_RESULT_SUCCESS, filePath = '') => act(() =>
      reports.handleExported({ type, source: 'extension.file_ops', timestamp: 1, payload: { toolName: 'any', filePath } } as never));
    const failed = (from: string, details?: string) => act(() => reports.handleExportError(
      { type: MessageType.ERROR, source: 'extension.file_ops', timestamp: 1, payload: { source: from, message: 'Failed', details } } as never));

    it('renders the Markdown as the Assistant’s own result does', () => {
      openReport();
      const region = within(screen.getByRole('region', { name: 'Fresh report' }));
      expect(region.getByRole('heading', { name: 'Quick look' }).tagName).toBe('H3');
      expect(region.getByText('spare chair').tagName).toBe('STRONG');
      expect(region.getByRole('listitem').textContent).toBe('Four spoons');
      expect(region.getByRole('cell', { name: 'High' })).toBeTruthy();
      expect(screen.getByRole('dialog').textContent).not.toMatch(/###|\*\*|\| ---/);
    });

    it('copies the report’s own Markdown and says so, once the host has', () => {
      openReport();
      fireEvent.click(button('Copy report'));
      expect(exports()).toEqual([expect.objectContaining({
        type: MessageType.COPY_RESULT, payload: { toolName: 'writing_tools_fresh', content: markdown }
      })]);
      expect(note()).toBe('');
      exported(MessageType.SAVE_RESULT_SUCCESS, 'other.md');
      expect(note()).toBe('');
      exported(MessageType.COPY_RESULT_SUCCESS);
      expect(note()).toBe('Copied.');
    });

    it('saves a copy whose header says what was read, and names the file', () => {
      openReport({ ...row, selection: { startLine: 4, endLine: 9 } });
      fireEvent.click(button('Save a copy'));
      fireEvent.click(button('Save a copy'));
      expect(exports()).toHaveLength(1);
      expect(exports()[0]).toMatchObject({
        type: MessageType.SAVE_RESULT,
        payload: { toolName: 'writing_tools_fresh', content: markdown, metadata: { relativePath: 'tea.md' } }
      });
      expect(exports()[0].payload.metadata.excerpt).toMatch(/^Lines 4–9, as read on Dec 1, 2026.*doesn’t keep the text itself\.$/);
      expect(exports()[0].payload.metadata.context).toMatch(/doesn’t keep the context/);
      expect(JSON.stringify(exports()[0].payload.metadata)).not.toMatch(/file:/);
      exported(MessageType.SAVE_RESULT_SUCCESS, 'prose-minion/assistant/fresh-1.md');
      expect(note()).toBe('Saved a copy to prose-minion/assistant/fresh-1.md');
    });

    it('says why a copy could not be saved, where the dialog covers the sidebar’s own error', () => {
      openReport();
      fireEvent.click(button('Save a copy'));
      failed('file_ops.copy', 'not this one');
      expect(note()).toBe('');
      failed('file_ops.save', 'Open a workspace folder before saving results.');
      expect(note()).toBe('Couldn’t save a copy. Open a workspace folder before saving results.');
      fireEvent.click(button('Copy report'));
      expect(note()).toBe('');
      failed('file_ops.copy');
      expect(note()).toBe('Couldn’t copy this report.');
    });

    it('drops a late answer once the report is closed', () => {
      openReport();
      fireEvent.click(button('Copy report'));
      fireEvent.click(button('Back to list'));
      exported(MessageType.COPY_RESULT_SUCCESS);
      fireEvent.click(button(/Open Fresh/));
      reply({ kind: 'open', sourceKey: source.sourceKey, entry: row, markdown });
      exported(MessageType.COPY_RESULT_SUCCESS);
      expect(note()).toBe('');
    });

    it('keeps Tab inside the dialog, a link in the report included', () => {
      start();
      fireEvent.click(button(/Open Fresh/));
      reply({ kind: 'open', sourceKey: source.sourceKey, entry: row, markdown: 'See [the note](https://example.com/a).' });
      const stops = ['Back to saved reports', 'Copy report', 'Save a copy', 'Fresh report', 'the note', 'Back to list', 'Back to saved reports'];
      const seen = stops.map((_, index) => {
        if (index) { fireEvent.keyDown(document.activeElement!, { key: 'Tab' }); }
        return document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent;
      });
      expect(seen).toEqual(stops);
    });
  });

  it('requires confirmation, cancels with Escape, and refreshes just the bound file after Delete', () => {
    start();
    fireEvent.click(button(/Delete Fresh/));
    expect(last().action).toBe('list');
    fireEvent.keyDown(button('Cancel'), { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Delete report' })).toBeNull();
    fireEvent.click(button(/Delete Fresh/));
    fireEvent.click(button('Delete report'));
    expect(last()).toMatchObject({ action: 'delete', sourceKey: source.sourceKey, id: row.id, revision: row.revision });
    reply({ kind: 'deleted', sourceKey: source.sourceKey });
    expect(last()).toMatchObject({ action: 'list', sourceKey: source.sourceKey });
    reply({ ...page, total: 2, entries: [{ ...row, id: 'prior' }] });
    expect(button('Saved reports (2)')).toBeTruthy();
  });

  it('cancels a confirmation if a refresh replaces the observed version and refetches on failure', () => {
    start();
    fireEvent.click(button(/Delete Fresh/));
    expect(document.activeElement).toBe(button('Cancel'));
    reply({ kind: 'refresh', reason: 'saved', sourceKey: source.sourceKey });
    expect(last().action).toBe('list');
    reply({ ...page, entries: [{ ...row, revision: 'new' }] });
    expect(screen.queryByRole('button', { name: 'Delete report' })).toBeNull();
    fireEvent.click(button(/Delete Fresh/));
    fireEvent.click(button('Delete report'));
    expect(last().revision).toBe('new');
    reply({ kind: 'record-changed', sourceKey: source.sourceKey, action: 'delete' });
    expect(last().action).toBe('list');
    expect(screen.getByText(/Couldn’t delete/)).toBeTruthy();
    reply({ ...page, entries: [], total: 0 });
    expect(document.activeElement).toBe(button('Close saved reports'));
    expect(button('Saved reports (0)')).toBeTruthy();
  });

  it('keeps focus inside the active dialog, confirmation and current page through refresh', async () => {
    render(<Assistant />);
    reply(source);
    const opener = button('Saved reports (3)');
    opener.focus();
    fireEvent.click(opener);
    reply(page);
    const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey });
    expect(document.activeElement).toBe(button('Close saved reports'));
    tab(true);
    expect(document.activeElement).toBe(button(/Delete Fresh/));
    tab();
    expect(document.activeElement).toBe(button('Close saved reports'));
    const filter = button('All versions');
    filter.focus();
    fireEvent.click(filter);
    expect(document.activeElement).toBe(filter);
    const pending = last();
    fireEvent.click(button('Newest per tool'));
    expect(last()).toBe(pending);
    reply({ ...page, all: true, pages: 2 });
    expect(document.activeElement).toBe(filter);
    const next = button('Next page');
    next.focus();
    fireEvent.click(next);
    reply({ ...page, all: true, pages: 2, page: 2 });
    expect(document.activeElement).toBe(next);
    fireEvent.click(next);
    expect(last().page).toBe(2);
    fireEvent.click(button(/Delete Fresh/));
    tab(true);
    expect(document.activeElement).toBe(button('Delete report'));
    tab();
    expect(document.activeElement).toBe(button('Cancel'));
    fireEvent.click(button('Cancel'));
    expect(document.activeElement).toBe(button(/Delete Fresh/));
    fireEvent.click(button(/Open Fresh/));
    reply({ kind: 'open', sourceKey: source.sourceKey, entry: row, markdown: 'An observation' });
    tab(true);
    expect(document.activeElement).toBe(button('Back to list'));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(document.activeElement).toBe(button(/Open Fresh/));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await act(async () => { await Promise.resolve(); });
    expect(document.activeElement).toBe(opener);
  });

  it('closes a stale list when its file changes and refuses late snapshots', () => {
    start();
    fireEvent.click(button(/Open Fresh/));
    const stale = last().requestId;
    reply({ kind: 'refresh', reason: 'source-changed' });
    expect(screen.queryByRole('dialog')).toBeNull();
    reply({ ...source, sourceKey: 'file-2', displayPath: 'pepper.md', total: 0 });
    reply({ kind: 'open', sourceKey: source.sourceKey, entry: row, markdown: 'Old snapshot' }, stale);
    expect(screen.queryByText('Old snapshot')).toBeNull();
    expect(button('Saved reports (0)')).toBeTruthy();
  });
});
