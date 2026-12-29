/** @jest-environment jsdom */

/**
 * useWorkshopReportBrowser (ADR 2026-12-15 addendum R2–R7): opening starts a
 * walk; only pending answers are taken; a later page merges a partial file by
 * key; a workspace push reads from the start and the others offer Refresh;
 * an expired answer reads from the start; Delete drops the row; closing
 * drops late answers; Show and Version persist, unknown values fall back.
 */

import { act, renderHook } from '@testing-library/react';
import { MessageType, type WorkshopReportBrowserReply, type WorkshopReportFile, type WorkshopReportRow } from '@messages';
import { WORKSHOP_REPORT_RESTART_FAILED, WORKSHOP_REPORT_SEARCH_DELAY_MS, useWorkshopReportBrowser } from '@hooks/domain/workshop/useWorkshopReportBrowser';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const WALK = '11111111-1111-4111-8111-111111111111';
const FILE = '22222222-2222-4222-8222-222222222222';

const row = (id: string, createdAt = '2026-12-15T10:00:00.000Z'): WorkshopReportRow => ({
  id, revision: 'a'.repeat(64), fileKey: FILE, toolId: 'fresh', origin: 'assistant', createdAt, model: 'reader', standing: 'current'
});
const file = (rows: WorkshopReportRow[], partial = false): WorkshopReportFile => ({
  fileKey: FILE, displayPath: 'chapters/alice.md', rows, ...(partial && { partial: true as const })
});
const reply = (payload: WorkshopReportBrowserReply) =>
  ({ type: MessageType.WORKSHOP_REPORT_BROWSER_REPLY, source: 'extension.workshop', payload, timestamp: 1 } as const);
const page = (requestId: string, files: WorkshopReportFile[], done: boolean) => reply({
  kind: 'page', requestId, walkKey: WALK, files, durability: 'project',
  coverage: { filesRead: done ? 1 : 0, filesListed: 1, listingCut: false, unreadable: 0, recoveryNeeded: 0, notListed: 0, foldersUnreadable: 0, done }
});

function setup(persisted?: unknown) {
  const vscode = createMockVSCode();
  if (persisted !== undefined) {
    vscode.getState.mockReturnValue(persisted);
  }
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  const hook = renderHook(() => useWorkshopReportBrowser());
  const requests = () => vscode.postMessage.mock.calls.map(([entry]) => entry)
    .filter((entry) => entry.type === MessageType.WORKSHOP_REPORT_BROWSER_REQUEST).map((entry) => entry.payload);
  const last = () => requests()[requests().length - 1];
  return { hook, vscode, requests, last };
}

describe('useWorkshopReportBrowser', () => {
  it('starts a walk on open, merges a partial file across pages, and takes only the pending page', () => {
    const { hook, last, requests } = setup();
    act(() => hook.result.current.openBrowser());
    expect(last()).toMatchObject({ action: 'page', walkKey: null });
    const first = last().requestId;
    act(() => hook.result.current.handleReply(page('someone-else', [file([row('x')])], true)));
    expect(hook.result.current.files).toEqual([]);
    act(() => hook.result.current.handleReply(page(first, [file([row('a', '2026-12-15T12:00:00.000Z')], true)], false)));
    expect(hook.result.current.files[0].partial).toBe(true);
    act(() => hook.result.current.loadMore());
    expect(last()).toMatchObject({ action: 'page', walkKey: WALK });
    act(() => hook.result.current.handleReply(page(last().requestId, [file([row('b')])], true)));
    expect(hook.result.current.files).toHaveLength(1);
    expect(hook.result.current.files[0].rows.map((entry) => entry.id)).toEqual(['a', 'b']);
    expect(hook.result.current.files[0].partial).toBeUndefined();
    const count = requests().length;
    act(() => hook.result.current.loadMore());
    expect(requests()).toHaveLength(count);
  });

  it('follows the automatic-saving setting from a page and a push, leaving the list as read', () => {
    const { hook, last } = setup();
    act(() => hook.result.current.openBrowser());
    const first = page(last().requestId, [file([row('a')])], true);
    act(() => hook.result.current.handleReply({ ...first, payload: { ...first.payload, savingOff: true } as WorkshopReportBrowserReply }));
    expect(hook.result.current.savingOff).toBe(true);
    act(() => hook.result.current.openSavingSetting());
    expect(last()).toMatchObject({ action: 'open-setting' });
    act(() => hook.result.current.handleReply(reply({ kind: 'saving', off: false })));
    expect(hook.result.current.savingOff).toBe(false);
    expect(hook.result.current.files).toHaveLength(1);
  });

  it('reads from the start on a workspace push or an expired answer, and offers Refresh for the others', () => {
    const { hook, last } = setup();
    act(() => hook.result.current.openBrowser());
    act(() => hook.result.current.handleReply(page(last().requestId, [file([row('a')])], true)));
    act(() => hook.result.current.handleReply(reply({ kind: 'refresh', reason: 'saved' })));
    expect(hook.result.current.refreshOffered).toBe(true);
    expect(hook.result.current.files).toHaveLength(1);
    act(() => hook.result.current.handleReply(reply({ kind: 'refresh', reason: 'workspace' })));
    expect(hook.result.current.files).toEqual([]);
    expect(hook.result.current.refreshOffered).toBe(false);
    expect(last()).toMatchObject({ action: 'page', walkKey: null });
    act(() => hook.result.current.handleReply(page(last().requestId, [file([row('a')])], true)));
    act(() => hook.result.current.openReport('a'));
    act(() => hook.result.current.handleReply(reply({ kind: 'expired', requestId: last().requestId })));
    expect(last()).toMatchObject({ action: 'page', walkKey: null });
    expect(hook.result.current.sheet).toBeNull();
  });

  it('opens a report by id and revision, drops a deleted row, and notes a refused delete on its row', () => {
    const { hook, last } = setup();
    act(() => hook.result.current.openBrowser());
    act(() => hook.result.current.handleReply(page(last().requestId, [file([row('a'), row('b', '2026-12-14T10:00:00.000Z')])], true)));
    act(() => hook.result.current.openReport('a'));
    expect(last()).toMatchObject({ action: 'open', walkKey: WALK, id: 'a', revision: 'a'.repeat(64) });
    act(() => hook.result.current.handleReply(reply({ kind: 'open', requestId: last().requestId, walkKey: WALK, row: row('a'), markdown: 'Alice.' })));
    expect(hook.result.current.sheet).toMatchObject({ markdown: 'Alice.', loading: false });
    act(() => hook.result.current.deleteReport('a'));
    act(() => hook.result.current.handleReply(reply({ kind: 'deleted', requestId: last().requestId, walkKey: WALK, id: 'a' })));
    expect(hook.result.current.files[0].rows.map((entry) => entry.id)).toEqual(['b']);
    expect(hook.result.current.sheet).toBeNull();
    act(() => hook.result.current.deleteReport('b'));
    act(() => hook.result.current.handleReply(reply({ kind: 'record-changed', requestId: last().requestId, walkKey: WALK, id: 'b', action: 'delete' })));
    expect(hook.result.current.rowNotes.b).toMatch(/changed or was deleted elsewhere/);
    expect(hook.result.current.refreshOffered).toBe(true);
  });

  it('restarts once on an expired answer and then stops, never looping on its own (PR #503 P2-1)', () => {
    const { hook, last, requests } = setup();
    act(() => hook.result.current.openBrowser());
    act(() => hook.result.current.handleReply(reply({ kind: 'expired', requestId: last().requestId })));
    expect(last()).toMatchObject({ action: 'page', walkKey: null });
    const count = requests().length;
    act(() => hook.result.current.handleReply(reply({ kind: 'expired', requestId: last().requestId })));
    expect(requests()).toHaveLength(count);
    expect(hook.result.current.error).toBe(WORKSHOP_REPORT_RESTART_FAILED);
    act(() => hook.result.current.refresh());
    expect(last()).toMatchObject({ action: 'page', walkKey: null });
    act(() => hook.result.current.handleReply(page(last().requestId, [file([row('a')])], true)));
    expect(hook.result.current.error).toBeUndefined();
  });

  it('marks a file unavailable when Open file finds nothing there', () => {
    const { hook, last } = setup();
    act(() => hook.result.current.openBrowser());
    act(() => hook.result.current.handleReply(page(last().requestId, [file([row('a')])], true)));
    act(() => hook.result.current.openFile(FILE));
    act(() => hook.result.current.handleReply(reply({ kind: 'file-unavailable', requestId: last().requestId, walkKey: WALK, fileKey: FILE, reason: 'missing' })));
    expect(hook.result.current.files[0].unavailable).toBe('missing');
  });

  it('cancels the page in flight on close and takes no late answer', () => {
    const { hook, last } = setup();
    act(() => hook.result.current.openBrowser());
    const pending = last().requestId;
    act(() => hook.result.current.closeBrowser());
    expect(last()).toMatchObject({ action: 'cancel' });
    act(() => hook.result.current.handleReply(page(pending, [file([row('a')])], true)));
    expect(hook.result.current.files).toEqual([]);
  });

  it('persists Show and Version, and falls back from unknown values', () => {
    expect(setup({ reportBrowserShow: 'all', reportBrowserVersion: 'earlier' }).hook.result.current).toMatchObject({ show: 'all', version: 'earlier' });
    const fallback = setup({ reportBrowserShow: 'everything', reportBrowserVersion: 'later' }).hook.result.current;
    expect(fallback).toMatchObject({ show: 'newest', version: 'any' });
    expect(fallback.persistedState).toEqual({ reportBrowserShow: 'newest', reportBrowserVersion: 'any' });
  });

  describe('report text on the host (addendum R8)', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const searchReply = (requestId: string, ids: string[], continueFrom?: string, files: WorkshopReportFile[] = []) => reply({
      kind: 'search', requestId, walkKey: WALK, files,
      matches: ids.map((id) => ({ id, snippets: [{ before: '…the ', hit: 'pepper', after: ' scene…' }] })),
      coverage: { filesSearched: continueFrom ? 1 : 2, filesListed: 2, reportsSearched: ids.length, changed: 0 },
      ...(continueFrom && { continueFrom })
    });

    it('searches after a pause, takes only the newest answer, and continues with Search further', () => {
      const { hook, last, requests } = setup();
      act(() => hook.result.current.openBrowser());
      act(() => hook.result.current.handleReply(page(last().requestId, [file([row('a')])], true)));
      act(() => hook.result.current.setQuery('pep'));
      act(() => hook.result.current.setQuery('pepper'));
      const before = requests().length;
      act(() => { jest.advanceTimersByTime(WORKSHOP_REPORT_SEARCH_DELAY_MS); });
      expect(requests().slice(before)).toEqual([expect.objectContaining({ action: 'search', walkKey: WALK, query: 'pepper' })]);
      const first = last().requestId;
      act(() => hook.result.current.handleReply(searchReply('stale', ['a'])));
      expect(hook.result.current.textSearch?.loading).toBe(true);
      const elsewhere = file([row('z')]);
      act(() => hook.result.current.handleReply(searchReply(first, ['a'], 'token-1', [{ ...elsewhere, fileKey: 'other', displayPath: 'b.md' }])));
      expect([...hook.result.current.textSearch!.matches.keys()]).toEqual(['a']);
      expect(hook.result.current.files.map((entry) => entry.displayPath)).toEqual(['chapters/alice.md', 'b.md']);
      act(() => hook.result.current.searchFurther());
      expect(last()).toMatchObject({ action: 'search', query: 'pepper', continueFrom: 'token-1' });
      act(() => hook.result.current.handleReply(searchReply(last().requestId, ['z'])));
      expect([...hook.result.current.textSearch!.matches.keys()]).toEqual(['a', 'z']);
      expect(hook.result.current.textSearch!.continueFrom).toBeUndefined();
    });

    it('drops the search when the box is cleared, and never persists it', () => {
      const { hook, last } = setup();
      act(() => hook.result.current.openBrowser());
      act(() => hook.result.current.handleReply(page(last().requestId, [file([row('a')])], true)));
      act(() => hook.result.current.setQuery('pepper'));
      act(() => { jest.advanceTimersByTime(WORKSHOP_REPORT_SEARCH_DELAY_MS); });
      const pending = last().requestId;
      act(() => hook.result.current.setQuery(''));
      // The host's scan stops too, so no page waits behind it (PR #504 review).
      expect(last()).toEqual(expect.objectContaining({ action: 'cancel', only: 'search' }));
      act(() => hook.result.current.handleReply(searchReply(pending, ['a'])));
      expect(hook.result.current.textSearch).toBeUndefined();
      expect(JSON.stringify(hook.result.current.persistedState)).not.toContain('pepper');
    });

    it('keeps a running search when Load more asks for a page, and takes both answers (PR #504 review)', () => {
      const { hook, last, requests } = setup();
      act(() => hook.result.current.openBrowser());
      act(() => hook.result.current.handleReply(page(last().requestId, [file([row('a')], true)], false)));
      act(() => hook.result.current.setQuery('pepper'));
      act(() => { jest.advanceTimersByTime(WORKSHOP_REPORT_SEARCH_DELAY_MS); });
      const searching = last().requestId;
      const before = requests().length;
      act(() => hook.result.current.loadMore());
      expect(requests().slice(before)).toEqual([expect.objectContaining({ action: 'page', walkKey: WALK })]);
      const paging = last().requestId;
      act(() => hook.result.current.handleReply(searchReply(searching, ['a'])));
      expect(hook.result.current.textSearch).toMatchObject({ loading: false });
      expect([...hook.result.current.textSearch!.matches.keys()]).toEqual(['a']);
      act(() => hook.result.current.handleReply(page(paging, [file([row('b')])], true)));
      expect(hook.result.current.files[0].rows.map((entry) => entry.id).sort()).toEqual(['a', 'b']);
    });
  });
});
