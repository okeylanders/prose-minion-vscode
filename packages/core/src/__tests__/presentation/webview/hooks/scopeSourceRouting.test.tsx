/**
 * @jest-environment jsdom
 */

/**
 * Scope fills reach the scope box that asked, and no other (PR #323 P2).
 *
 * The real Passage Search hook, the real request ledger and the app's real
 * routes, with the Metrics hook's handlers as spies: the three overlaps the
 * review named. Requests are noted as `ScopeBox` notes them; the host's
 * answers arrive in the order the requests were posted.
 *
 * The last block renders the real scope boxes, a shared one and Passage
 * Search's, and presses their tabs: the request is noted by the production
 * call site, never by the test (PR #323 re-review).
 */

import * as React from 'react';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { ScopeBox } from '@components/shared';
import type { TextSourceMode } from '@shared/types';
import { MessageType } from '@messages';
import { buildAppMessageRoutes } from '@hooks/useAppMessageRouter';
import { usePassageSearch } from '@hooks/domain/usePassageSearch';
import { noteScopeSourceRequest, resetScopeSourceRequests, type ScopeSourceKind } from '@utils/scopeSourceRequests';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');
jest.mock('@hooks/usePersistence');

import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { usePersistedState } from '@hooks/usePersistence';

/** Every other hook the routes name: members are spies made on first use. */
const spies = (): Record<string, any> => new Proxy({} as Record<string, any>, {
  get: (target, key: string) => (target[key] ??= key === 'loadingRef' ? { current: false } : key === 'readAloud' || key === 'voices' ? spies() : jest.fn())
});

describe('scope fills, routed to the scope box that asked', () => {
  const metrics = { handleActiveFile: jest.fn(), handleManuscriptGlobs: jest.fn(), handleChapterGlobs: jest.fn(), setLoadingForTool: jest.fn() };

  const mounted = () => {
    const hook = renderHook(() => usePassageSearch());
    const deps = new Proxy({ metrics } as Record<string, any>, {
      get: (target, key: string) => (key === 'passageSearch' ? hook.result.current : (target[key] ??= key === 'setError' || key === 'setActiveTab' ? jest.fn() : spies()))
    });
    const deliver = (type: MessageType, payload: unknown) => act(() => {
      buildAppMessageRoutes(deps as never)[type]!({ type, source: 'extension.sources', payload, timestamp: 1 } as never);
    });
    /** Passage Search's scope box: the mode, then its noted request's ticket. */
    const passageChooses = (mode: ScopeSourceKind | 'selection') => act(() => {
      hook.result.current.setScopeMode(mode);
      if (mode !== 'selection') {
        hook.result.current.expectScopeSource(noteScopeSourceRequest(mode, 'webview.search.passage'));
      }
    });
    return { hook, deliver, passageChooses };
  };
  /** A shared-field scope box (Word Search, Category Search, Metrics) posts a request. */
  const sharedAsks = (kind: ScopeSourceKind, owner: 'webview.metrics.tab' | 'webview.search.category' = 'webview.metrics.tab') => {
    noteScopeSourceRequest(kind, owner);
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (useVSCodeApi as jest.Mock).mockReturnValue(createMockVSCode());
    (usePersistedState as jest.Mock).mockReturnValue(undefined);
    resetScopeSourceRequests();
  });

  it('a fill that lands after Passage Search left its scope changes neither tab', () => {
    const { hook, deliver, passageChooses } = mounted();
    passageChooses('manuscript');
    passageChooses('selection');
    deliver(MessageType.MANUSCRIPT_GLOBS, { globs: 'manuscript/**/*.md' });

    expect(metrics.handleManuscriptGlobs).not.toHaveBeenCalled();
    expect(hook.result.current.scope).toEqual({ mode: 'selection', pathText: '[selected text]', typed: false });
  });

  it('a fill for a scope chosen, left and chosen again fills once, with the newer answer', () => {
    const { hook, deliver, passageChooses } = mounted();
    passageChooses('chapters');
    passageChooses('activeFile');
    passageChooses('chapters');
    deliver(MessageType.CHAPTER_GLOBS, { globs: 'drafts/old/*.md' });
    expect(hook.result.current.scope.pathText).toBe('');
    deliver(MessageType.ACTIVE_FILE, { relativePath: 'chapters/pool-of-tears.md' });
    expect(hook.result.current.scope.pathText).toBe('');
    deliver(MessageType.CHAPTER_GLOBS, { globs: 'drafts/**/*.md' });
    expect(hook.result.current.scope).toEqual({ mode: 'chapters', pathText: 'drafts/**/*.md', typed: false });
    expect(metrics.handleChapterGlobs).not.toHaveBeenCalled();
    expect(metrics.handleActiveFile).not.toHaveBeenCalled();
  });

  it.each([
    ['the shared field asked first', true],
    ['Passage Search asked first', false]
  ])('two scope boxes ask for the same kind (%s): each gets its own answer', (_name, sharedFirst) => {
    const { hook, deliver, passageChooses } = mounted();
    if (sharedFirst) {
      sharedAsks('activeFile', 'webview.search.category');
      passageChooses('activeFile');
    } else {
      passageChooses('activeFile');
      sharedAsks('activeFile', 'webview.search.category');
    }
    deliver(MessageType.ACTIVE_FILE, { relativePath: 'chapters/first.md' });
    deliver(MessageType.ACTIVE_FILE, { relativePath: 'chapters/second.md' });

    expect(metrics.handleActiveFile).toHaveBeenCalledTimes(1);
    expect(metrics.handleActiveFile.mock.calls[0][0].payload.relativePath).toBe(sharedFirst ? 'chapters/first.md' : 'chapters/second.md');
    expect(hook.result.current.scope.pathText).toBe(sharedFirst ? 'chapters/second.md' : 'chapters/first.md');
  });

  it('an unrelated failure leaves a fill still pending to land', () => {
    const { hook, deliver, passageChooses } = mounted();
    // Another kind's failure, and the same kind's failure for the shared field's earlier request.
    sharedAsks('manuscript');
    sharedAsks('activeFile');
    passageChooses('activeFile');
    deliver(MessageType.ERROR, { source: 'sources.manuscript_globs', message: 'Failed to get manuscript globs' });
    deliver(MessageType.ERROR, { source: 'sources.active_file', message: 'Failed to get active file' });
    deliver(MessageType.ACTIVE_FILE, { relativePath: 'chapters/pool-of-tears.md' });

    expect(hook.result.current.scope.pathText).toBe('chapters/pool-of-tears.md');
    expect(metrics.handleActiveFile).not.toHaveBeenCalled();
  });

  it('Passage Search\'s own failed fill ends its wait, and the shared field\'s next answer is the shared field\'s', () => {
    const { hook, deliver, passageChooses } = mounted();
    passageChooses('activeFile');
    sharedAsks('activeFile');
    deliver(MessageType.ERROR, { source: 'sources.active_file', message: 'Failed to get active file' });
    deliver(MessageType.ACTIVE_FILE, { relativePath: 'chapters/pool-of-tears.md' });

    expect(metrics.handleActiveFile).toHaveBeenCalledTimes(1);
    expect(hook.result.current.scope.pathText).toBe('');
  });

  it('a fill no scope box noted goes to the shared field, as before', () => {
    const { hook, deliver } = mounted();
    deliver(MessageType.CHAPTER_GLOBS, { globs: 'drafts/**/*.md' });
    expect(metrics.handleChapterGlobs).toHaveBeenCalledTimes(1);
    expect(hook.result.current.scope.pathText).toBe('');
  });

  describe('real scope boxes, pressed', () => {
    const posted: Array<{ type: MessageType; source: string }> = [];
    let passage: ReturnType<typeof usePassageSearch>;
    let sharedPath = '';

    // eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
    function Boxes() {
      passage = usePassageSearch();
      const [sharedMode, setSharedMode] = React.useState<TextSourceMode>('selection');
      const vscode = React.useMemo(() => ({
        postMessage: (message: { type: MessageType; source: string }) => { posted.push(message); },
        getState: () => undefined,
        setState: () => undefined
      }), []);
      return (
        <>
          {/* The shared field's scope box, as Category Search mounts it: no ticket callback. */}
          <ScopeBox
            mode={sharedMode}
            pathText={sharedPath}
            onModeChange={setSharedMode}
            onPathTextChange={() => undefined}
            vscode={vscode as never}
            source="webview.search.category"
            pathInputId="shared-path"
            scopeAriaLabel="Category search scope"
          />
          <ScopeBox
            mode={passage.scope.mode}
            pathText={passage.scope.pathText}
            onModeChange={passage.setScopeMode}
            onPathTextChange={passage.setScopePathText}
            vscode={vscode as never}
            source="webview.search.passage"
            onSourceRequested={passage.expectScopeSource}
            pathInputId="passage-path"
            scopeAriaLabel="Passage search scope"
          />
        </>
      );
    }

    const pressed = () => {
      posted.length = 0;
      sharedPath = '';
      render(<Boxes />);
      const deps = new Proxy({ metrics } as Record<string, any>, {
        get: (target, key: string) => (key === 'passageSearch' ? passage : (target[key] ??= key === 'setError' || key === 'setActiveTab' ? jest.fn() : spies()))
      });
      const deliver = (type: MessageType, payload: unknown) => act(() => {
        buildAppMessageRoutes(deps as never)[type]!({ type, source: 'extension.sources', payload, timestamp: 1 } as never);
      });
      const press = (box: 'Category search scope' | 'Passage search scope', tab: string) =>
        fireEvent.click(within(screen.getByRole('tablist', { name: box })).getByRole('tab', { name: tab }));
      return { deliver, press };
    };

    it.each([
      ['the shared scope box first', true],
      ['Passage Search\'s scope box first', false]
    ])('both ask for the active file (%s): each answer fills its own field', (_name, sharedFirst) => {
      const { deliver, press } = pressed();
      const order: Array<'Category search scope' | 'Passage search scope'> = sharedFirst
        ? ['Category search scope', 'Passage search scope']
        : ['Passage search scope', 'Category search scope'];
      order.forEach((box) => press(box, 'Search active file'));
      expect(posted.map((message) => [message.type, message.source])).toEqual(
        order.map((box) => [MessageType.REQUEST_ACTIVE_FILE, box === 'Category search scope' ? 'webview.search.category' : 'webview.search.passage'])
      );

      deliver(MessageType.ACTIVE_FILE, { relativePath: 'chapters/first.md' });
      deliver(MessageType.ACTIVE_FILE, { relativePath: 'chapters/second.md' });

      expect(metrics.handleActiveFile).toHaveBeenCalledTimes(1);
      expect(metrics.handleActiveFile.mock.calls[0][0].payload.relativePath).toBe(sharedFirst ? 'chapters/first.md' : 'chapters/second.md');
      expect((screen.getAllByLabelText('Path / Pattern')[1] as HTMLInputElement).value).toBe(sharedFirst ? 'chapters/second.md' : 'chapters/first.md');
    });

    it('the shared scope box\'s failed fill settles its own request, and Passage Search\'s answer still lands', () => {
      const { deliver, press } = pressed();
      press('Category search scope', 'Search manuscripts');
      press('Passage search scope', 'Search manuscripts');
      deliver(MessageType.ERROR, { source: 'sources.manuscript_globs', message: 'Failed to get manuscript globs' });
      deliver(MessageType.MANUSCRIPT_GLOBS, { globs: 'manuscript/**/*.md' });

      expect(metrics.handleManuscriptGlobs).not.toHaveBeenCalled();
      expect((screen.getAllByLabelText('Path / Pattern')[1] as HTMLInputElement).value).toBe('manuscript/**/*.md');
    });

    it('a shared scope box\'s lone request is noted, so its answer is the shared field\'s even after Passage Search asks', () => {
      const { deliver, press } = pressed();
      press('Category search scope', 'Search chapters');
      deliver(MessageType.CHAPTER_GLOBS, { globs: 'drafts/**/*.md' });
      press('Passage search scope', 'Search chapters');
      deliver(MessageType.CHAPTER_GLOBS, { globs: 'drafts/part-2/*.md' });

      expect(metrics.handleChapterGlobs).toHaveBeenCalledTimes(1);
      expect((screen.getAllByLabelText('Path / Pattern')[1] as HTMLInputElement).value).toBe('drafts/part-2/*.md');
    });
  });
});
