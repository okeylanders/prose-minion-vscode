/** @jest-environment jsdom */

/**
 * A pending passage-search card across a room change, mounted as the app
 * mounts it: the production card under the production controls and hook,
 * answers arriving as window messages (PR #296 F1).
 *
 * A card asks its price in its own effect, and a child's effects run before
 * its parent's. So the room a request names must be the one the render
 * drew, never one an effect has yet to learn:
 * - a card drawn when the first snapshot lands (loading → restored) asks
 *   once, under that room, and shows its price and Run;
 * - Open from room 5 to room 6, the card's turn id unchanged, asks again
 *   under room 6, takes room 6's answer, and ignores room 5's late one;
 * - a price refused because the host had already moved on is asked again,
 *   once, when the new room's snapshot lands.
 * Made-up text: Alice.
 */

import * as React from 'react';
import { resolveWorkshopReplyCategorySearch } from '@/application/services/workshop/categorySearch/WorkshopReplyCategorySearch';
import { stampWorkshopCategorySearchOnReply } from '@/application/services/workshop/categorySearch/WorkshopCategorySearchRecords';
import { workshopTurnForWebview } from '@/application/services/workshop/fileEdits/WorkshopFileEditWebviewView';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MessageType, type WorkshopCategorySearchCardView, type WorkshopCategorySearchCounts, type WorkshopPassageSearchCardView, type WorkshopTurn } from '@messages';
import { WorkshopTurnBubble } from '@components/workshop/WorkshopTurnBubble';
import { WorkshopPassageSearchCard } from '@components/workshop/passageSearch/WorkshopPassageSearchCard';
import { useWorkshopPassageSearchControls } from '@components/workshop/passageSearch/useWorkshopPassageSearchControls';
import { WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS } from '@shared/constants/workshopPassageSearchWords';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const TURN = 'turn-4-assistant-1008';
const estimate = (planKey: string, usd: number) => ({ planKey, calls: 23, files: 6, model: 'model/search', usd, organizes: false });

const card = (view: WorkshopPassageSearchCardView = { status: 'pending' }): WorkshopTurn => ({
  id: TURN, role: 'assistant', participant: 'host', personaLabel: 'Jill', content: 'Asking.',
  passageSearchRequest: { question: 'Find every time the Rabbit checks his watch.', scopes: [{ kind: 'group', group: 'chapters' }], view }
}) as WorkshopTurn;

interface RoomProps {
  readonly ready: boolean;
  readonly revision: number;
  readonly turns: readonly WorkshopTurn[];
}

/** What `WorkshopApp` does for these cards: one controls hook for the room, a card per turn. */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
function Room({ ready, revision, turns }: RoomProps): React.ReactElement {
  const controls = useWorkshopPassageSearchControls({
    roomKey: ready ? `room:${revision}` : 'pending',
    ...(ready ? { roomRevision: revision } : {}),
    locked: false
  });
  return <>{turns.map((turn) => <WorkshopPassageSearchCard key={turn.id} turn={turn} controls={controls} />)}</>;
}

describe('a pending passage-search card across a room change', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const estimates = () => vscode.postMessage.mock.calls
    .map(([message]: [{ type: MessageType; payload: { requestId: string; roomRevision: number; turnId: string } }]) => message)
    .filter((message) => message.type === MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE)
    .map((message) => message.payload);
  const answer = (payload: Record<string, unknown>) => act(() => {
    window.dispatchEvent(new MessageEvent('message', {
      data: { type: MessageType.WORKSHOP_PASSAGE_SEARCH_RESULT, source: 'extension.workshop.passageSearch', timestamp: 2, payload: { turnId: TURN, action: 'estimate', ...payload } }
    }));
  });
  const buttons = () => screen.queryAllByRole('button').map((button) => button.textContent);

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  });

  afterEach(() => jest.clearAllMocks());

  it('loading → restored: the card asks once, under the restored room, and shows its price and Run', () => {
    const { rerender } = render(<Room ready={false} revision={0} turns={[]} />);
    expect(vscode.postMessage).not.toHaveBeenCalled();

    rerender(<Room ready revision={5} turns={[card()]} />);
    expect(estimates()).toEqual([{ requestId: expect.any(String), roomRevision: 5, turnId: TURN }]);
    expect(screen.getByText('Working out the price…')).toBeTruthy();

    answer({ requestId: estimates()[0].requestId, outcome: 'done', estimate: estimate('key-5', 0.42) });
    expect(screen.getByText('23 calls · ≈ $0.42 · model/search')).toBeTruthy();
    expect(screen.getByText('Thinking can cost more than shown.')).toBeTruthy();
    expect(buttons()).toEqual(['Run', 'Cancel']);
    // Asked once in this room: drawing the card again asks nothing more.
    rerender(<Room ready revision={5} turns={[card()]} />);
    expect(estimates()).toHaveLength(1);
  });

  it('Open from room 5 to room 6 asks again under room 6, takes its answer, and ignores room 5\'s late one', () => {
    const { rerender } = render(<Room ready revision={5} turns={[card()]} />);
    const [inFive] = estimates();
    expect(inFive.roomRevision).toBe(5);

    // The new room's card has the same turn id, so it is the same component: only the room moved.
    rerender(<Room ready revision={6} turns={[card()]} />);
    expect(estimates().map((payload) => payload.roomRevision)).toEqual([5, 6]);
    const inSix = estimates()[1];
    expect(screen.getByText('Working out the price…')).toBeTruthy();

    // Room 5's answer is late, and names a room no longer on screen: it changes nothing.
    answer({ requestId: inFive.requestId, outcome: 'done', estimate: estimate('key-5', 0.42) });
    expect(screen.queryByText('23 calls · ≈ $0.42 · model/search')).toBeNull();
    expect(screen.getByText('Working out the price…')).toBeTruthy();

    answer({ requestId: inSix.requestId, outcome: 'done', estimate: estimate('key-6', 0.61) });
    expect(screen.getByText('23 calls · ≈ $0.61 · model/search')).toBeTruthy();
    expect(buttons()).toEqual(['Run', 'Cancel']);

    act(() => screen.getByText('Run').click());
    const run = vscode.postMessage.mock.calls.map(([message]) => message).find((message) => message.type === MessageType.WORKSHOP_PASSAGE_SEARCH_RUN);
    expect(run.payload).toEqual({ requestId: expect.any(String), roomRevision: 6, turnId: TURN, planKey: 'key-6' });
  });

  it('a price refused because the host had moved on is asked again, once, when the new room lands', () => {
    const { rerender } = render(<Room ready revision={5} turns={[card()]} />);
    answer({ requestId: estimates()[0].requestId, outcome: 'refused', reason: 'room-changed', message: WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS['room-changed'] });
    expect(screen.getByText(WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS['room-changed'])).toBeTruthy();
    expect(buttons()).toEqual(['Check the price again', 'Cancel']);

    rerender(<Room ready revision={6} turns={[card()]} />);
    expect(estimates().map((payload) => payload.roomRevision)).toEqual([5, 6]);
    expect(screen.queryByText(WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS['room-changed'])).toBeNull();
    rerender(<Room ready revision={6} turns={[card()]} />);
    expect(estimates()).toHaveLength(2);
  });

  it('prices missing reads from a ready card and asks for fresh consent when their price changes', () => {
    const counts = { instances: 1, files: 1, labels: 1, dropped: 0, calls: {
      planned: 4, answered: 2, failed: 2, cut: 0, unsent: 0
    }, ended: 'complete' as const, organized: true };
    const { rerender } = render(<Room ready revision={5} turns={[card()]} />);
    answer({ requestId: estimates()[0].requestId, outcome: 'done', estimate: estimate('original', 0.42) });
    rerender(<Room ready revision={5} turns={[card({ status: 'ready', counts, partial: true, unsearched: [
      { label: 'chapter.md', searched: 'partial', chunks: { planned: 4, answered: 2 }, reasons: { stopped: 2 } }
    ] })]} />);
    expect(screen.getByText(/Searched in part: chapter.md/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Retry failed reads.*price for 2 missing reads/ }));
    expect(estimates()[1]).toMatchObject({ turnId: TURN, retryFailed: true });
    const runs = () => vscode.postMessage.mock.calls.map(([message]) => message)
      .filter(message => message.type === MessageType.WORKSHOP_PASSAGE_SEARCH_RUN);
    expect(runs()).toHaveLength(0);
    const price = { ...estimate('retry-1', 0.11), calls: 1, changedFiles: ['changed.md'] };
    answer({ requestId: estimates()[1].requestId, outcome: 'done', estimate: price });
    expect(screen.getByText(/Changed since the search.*changed.md/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Retry failed reads.*1 read.*0.11/ }));
    expect(runs()[0].payload).toMatchObject({ planKey: 'retry-1', retryFailed: true });
    answer({ requestId: runs()[0].payload.requestId, action: 'run', outcome: 'price-changed',
      estimate: { ...price, planKey: 'retry-2', usd: 0.13 } });
    expect(runs()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Retry failed reads.*1 read.*0.13/ }));
    expect(runs()[1].payload).toMatchObject({ planKey: 'retry-2', retryFailed: true });
  });

  it('a new room drops the last room\'s waits, so its card is never stuck on a press it made there', () => {
    const { rerender } = render(<Room ready revision={5} turns={[card({ status: 'ready', counts: {
      instances: 2, files: 1, labels: 1, dropped: 0, calls: { planned: 4, answered: 2, failed: 0, cut: 0, unsent: 1, cancelled: 1 }, ended: 'stopped', organized: false
    }, partial: true })]} />);
    act(() => screen.getByText('Send partial results to Jill').click());
    // Waiting on the Send: every press of the card is held.
    expect((screen.getByText('Discard') as HTMLButtonElement).disabled).toBe(true);

    rerender(<Room ready revision={6} turns={[card()]} />);
    expect(buttons()).toEqual(['Cancel']);
    expect((screen.getByText('Cancel') as HTMLButtonElement).disabled).toBe(false);
    expect(estimates().map((payload) => payload.roomRevision)).toEqual([6]);
  });
});

const CATEGORY_TURN = 'turn-category';
const categoryCard = (view: WorkshopCategorySearchCardView = { status: 'pending' }): WorkshopTurn => ({
  ...card(),
  id: CATEGORY_TURN,
  passageSearchRequest: undefined,
  categorySearchRequest: { category: 'emotion verbs', scopes: [{ kind: 'group', group: 'chapters' }],
    relevance: 'focused', ngramMode: 'bigrams', wordLimit: 100, view }
});
const partialCounts: WorkshopCategorySearchCounts = {
  words: 3, occurrences: 12, files: 2, filesPlanned: 3, filesLeftOut: 1,
  calls: { planned: 4, answered: 1, failed: 0, cancelled: 1, unsent: 1, cut: 1 }, ended: 'stopped'
};

describe('the category request uses the same paid-search card and routes', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const posts = (type: MessageType) => vscode.postMessage.mock.calls
    .map(([message]) => message).filter((message) => message.type === type).map((message) => message.payload);
  const result = (payload: Record<string, unknown>) => act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: {
      type: MessageType.WORKSHOP_PASSAGE_SEARCH_RESULT, source: 'extension.workshop.passageSearch',
      payload: { turnId: CATEGORY_TURN, ...payload }
    } }));
  });
  const category = () => within(screen.getByRole('region', { name: 'Category search Jill asked for' }));

  beforeEach(() => {
    vscode = createMockVSCode();
    jest.mocked(useVSCodeApi).mockReturnValue(vscode);
  });

  it.each(['files', 'summary', 'context', ''])('renders the host-projected Category selection "%s"', async section => {
    const choice = section ? `<section>${section}</section>` : '';
    const reply = 'I can check.\n<prose-minion-category-search><category>Tea things</category><excerpt/>' +
      choice + '</prose-minion-category-search>';
    const resolved = await resolveWorkshopReplyCategorySearch(reply, { hasExcerpt: true, signal: new AbortController().signal });
    expect(resolved?.card).toBeDefined();
    const turn: WorkshopTurn = { ...categoryCard(), categorySearchRequest: undefined, kind: 'message', artifact: 'persona_message' };
    stampWorkshopCategorySearchOnReply(turn, true, { request: resolved?.card });
    const projected = workshopTurnForWebview(turn, {
      fileEditsOpen: false, runActive: false, ledger: () => [turn], authorPresent: () => true
    });
    render(<Room ready revision={5} turns={[projected]} />);
    expect(category().getByText('Sections for Jill · ' + (section || 'summary, context'))).toBeTruthy();
    expect(projected.categorySearchRequest?.sections).toEqual(section ? [section] : undefined);
    if (section) {
      expect(projected.categorySearchRequest?.sections).not.toBe(turn.categorySearchRequest?.sections);
    }
  });

  it('draws the Category request under the persona reply and the delivery as a room line', () => {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
    const Bubble = ({ turn }: { turn: WorkshopTurn }) => {
      const controls = useWorkshopPassageSearchControls({ roomKey: 'room:8', roomRevision: 8, locked: false });
      return <WorkshopTurnBubble turn={turn} quickActionToolId={null} onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()} onCopy={jest.fn()} onSave={jest.fn()} passageSearch={controls} />;
    };
    const requested = { ...categoryCard(), kind: 'message', artifact: 'persona_message', timestamp: 10, excerptVersion: 0 } as const;
    const { rerender } = render(<Bubble turn={requested} />);
    expect(category().getByText('Category search: emotion verbs')).toBeTruthy();
    expect(category().getByText('Sections for Jill · summary, context')).toBeTruthy();
    rerender(<Bubble turn={{ ...requested, categorySearchRequest: { ...requested.categorySearchRequest!, sections: ['files'] } }} />);
    expect(category().getByText('Sections for Jill · files')).toBeTruthy();
    expect(posts(MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE)).toHaveLength(1);

    rerender(<Bubble turn={{ ...requested, id: 'delivery-1', role: 'user', participant: 'writer', categorySearchRequest: undefined,
      categorySearchResults: { cardTurnId: CATEGORY_TURN }, content: 'Category search finished.' }} />);
    expect(screen.getByText('Category search finished.').closest('.pm-ws-revision-divider')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Category search Jill asked for' })).toBeNull();
  });

  it('checks and rechecks the price and requires a fresh Run after a price change', () => {
    render(<Room ready revision={5} turns={[categoryCard()]} />);
    expect(category().getByText('Category search: emotion verbs')).toBeTruthy();
    expect(category().getByText('Where: Draft Chapters & Outlines')).toBeTruthy();
    expect(category().getByText('Options: focused · bigrams · 100 terms at most')).toBeTruthy();
    expect(category().queryByRole('button', { name: 'Run' })).toBeNull();
    const [request] = posts(MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE);
    expect(request).toEqual({ requestId: expect.any(String), roomRevision: 5, turnId: CATEGORY_TURN });
    result({ requestId: request.requestId, action: 'estimate', outcome: 'refused', message: 'Could not price this search.' });
    fireEvent.click(category().getByRole('button', { name: 'Check the price again' }));
    const retry = posts(MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE).at(-1);
    expect(retry.requestId).not.toBe(request.requestId);
    result({ requestId: retry.requestId, action: 'estimate', outcome: 'done', estimate: estimate('before-price', 0.42) });
    expect(category().getByText('23 calls · ≈ $0.42 · model/search')).toBeTruthy();

    fireEvent.click(category().getByRole('button', { name: 'Run' }));
    const [run] = posts(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN);
    expect(run).toEqual({ requestId: expect.any(String), roomRevision: 5, turnId: CATEGORY_TURN, planKey: 'before-price' });
    result({ requestId: run.requestId, action: 'run', outcome: 'price-changed', estimate: estimate('after-price', 0.61) });
    expect(category().getByRole('status').textContent).toContain('The price changed');
    expect(category().getByText('23 calls · ≈ $0.61 · model/search')).toBeTruthy();
    expect(posts(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN)).toHaveLength(1);
    fireEvent.click(category().getByRole('button', { name: 'Run' }));
    expect(posts(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN).at(-1).planKey).toBe('after-price');
  });

  it('shows a restored run, offers Stop, and uses explicit partial Send and room-bound reports', () => {
    const { rerender } = render(<Room ready revision={8} turns={[categoryCard({ status: 'running',
      progress: { done: 1, planned: 4, found: 2 }
    })]} />);
    expect(category().getByText('Checking 1 of 4 · 2 found')).toBeTruthy();
    fireEvent.click(category().getByRole('button', { name: 'Stop' }));
    expect(posts(MessageType.WORKSHOP_PASSAGE_SEARCH_STOP)).toEqual([
      { requestId: expect.any(String), roomRevision: 8, turnId: CATEGORY_TURN }
    ]);

    rerender(<Room ready revision={8} turns={[categoryCard({ status: 'ready', counts: partialCounts, partial: true })]} />);
    expect(category().getByText(/3 matching terms and 12 occurrences in 2 files/).textContent).toContain('1 of 3 planned files could not be read.');
    const coverage = category().getByText(/1 of 4 calls answered in full/).textContent;
    expect(coverage).toContain('1 reply was cut off, so matches past the cut are missing.');
    expect(coverage).toContain('1 call was stopped in flight and may still have been charged.');
    expect(category().queryByRole('button', { name: 'Send to Jill' })).toBeNull();
    expect(category().getAllByRole('button').map(button => button.textContent))
      .toEqual(['Send partial results to Jill', 'Open report', 'Discard']);
    fireEvent.click(category().getByRole('button', { name: 'Send partial results to Jill' }));
    const [send] = posts(MessageType.WORKSHOP_PASSAGE_SEARCH_SEND);
    expect(send).toEqual({ requestId: expect.any(String), roomRevision: 8, turnId: CATEGORY_TURN });
    result({ requestId: send.requestId, action: 'send', outcome: 'done' });

    rerender(<Room ready revision={8} turns={[categoryCard({ status: 'delivered', counts: partialCounts, shown: 2, reportHeld: true })]} />);
    expect(category().getByText(/Jill was sent 2 of 3 matching terms/)).toBeTruthy();
    fireEvent.click(category().getByRole('button', { name: 'Open report' }));
    expect(posts(MessageType.WORKSHOP_PASSAGE_SEARCH_OPEN_REPORT)).toEqual([
      { requestId: expect.any(String), roomRevision: 8, turnId: CATEGORY_TURN }
    ]);

    rerender(<Room ready revision={9} turns={[categoryCard({ status: 'delivered', counts: partialCounts, shown: 2, reportHeld: false })]} />);
    expect(category().queryByRole('button', { name: 'Open report' })).toBeNull();
    expect(category().getByText(WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS['not-held'])).toBeTruthy();
    expect(posts(MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE)).toHaveLength(0);
  });
});
