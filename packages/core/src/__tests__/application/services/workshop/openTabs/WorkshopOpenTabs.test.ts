/**
 * A persona reads the other Workshop tabs open in its window (ADR
 * 2026-10-05, amendment 2026-12-29): real rooms on one workspace, asked
 * through recall's per-turn capability.
 */

import { WORKSHOP_OPEN_TAB_RECALL_FRAMING } from '@/application/services/workshop/recall/WorkshopRecallCopy';
import { workshopTurnAudience } from '@/application/services/workshop/WorkshopRoomAudience';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopTranscriptRecallRequest } from '@shared/types/workshopCapabilities';
import { openTabsWindow, type OpenTabHarness } from './openTabsFixtures';

const list = (tab: OpenTabHarness) => tab.capability().fulfill({ capability: 'transcript.tabs' });
const read = (tab: OpenTabHarness, sessionId: string, more: Partial<Extract<WorkshopTranscriptRecallRequest, { capability: 'transcript.read' }>> = {}) =>
  tab.capability().fulfill({ capability: 'transcript.read', sessions: [{ sessionId }], ...more });

/** The main tab, saved, and a side quest nobody saved; the persona asks from the side quest. */
async function mainAndSideQuest() {
  const view = openTabsWindow();
  const main = await view.addTab('Workshop · Tea party');
  main.session.setSessionScope('open');
  main.say('Who pours first?', 'The Hatter pours for everyone but Alice.');
  main.say('And the Dormouse?', 'The Dormouse sleeps through the pouring.');
  const quest = await view.addTab('Workshop · Tea party — branch, unsaved');
  quest.session.setSessionScope('open');
  quest.say('Try it at midnight.', 'At midnight the cups are already full.');
  return { view, main, quest };
}

describe('transcript.tabs', () => {
  it('lists every tab by the name it shows, marks this one, and says which are unsaved', async () => {
    const { main, quest } = await mainAndSideQuest();
    await main.coordinator.saveNamed('Tea party');

    const { content, status, metadata } = await list(quest);

    expect(status).toBe('success');
    expect(content!.split('\n')[0]).toBe(WORKSHOP_OPEN_TAB_RECALL_FRAMING);
    expect(content).toContain('1 other Workshop tab open in this window.');
    expect(content).toContain('1. “Workshop · Tea party — branch, unsaved” · this tab, the conversation you are in\n   Unsaved · last message ');
    expect(content).toContain(`2. “Workshop · Tea party” · id ${main.tabId()}\n   Saved session · last message `);
    // This tab's own id is never offered.
    expect(content).not.toContain(quest.tabId());
    expect(metadata).toMatchObject({ outcome: 'tabs', tabCount: 2, otherTabs: 1, notLoaded: 0, truncated: false });
  });

  it('tells two tabs of one name apart by excerpt, host and last message, newest first', async () => {
    const { view, main, quest } = await mainAndSideQuest();
    const twin = await view.addTab('Workshop · Tea party');
    twin.session.selectPersona('cliff');
    twin.session.setExcerpt({ text: 'Down, down.', source: { kind: 'editor-selection', sourceUri: 'file:///novel/rabbit-hole.md', relativePath: 'drafts/rabbit-hole.md' } });

    const before = (await list(quest)).content!;
    expect(before.indexOf(main.tabId())).toBeLessThan(before.indexOf(twin.tabId()));
    expect(before).toContain('Host Cliff');
    expect(before).toContain('excerpt rabbit-hole.md · last turn');
    expect(before).toContain('Unsaved · no messages yet');

    twin.session.setSessionScope('excerpt');
    twin.say('How far down?', 'Miles.');
    const after = (await list(quest)).content!;
    expect(after.indexOf(twin.tabId())).toBeLessThan(after.indexOf(main.tabId()));
  });

  it('says what it cannot list: a tab still opening, and restored tabs VS Code has not loaded', async () => {
    const { view, quest } = await mainAndSideQuest();
    await view.addTab('Workshop · Croquet', { initialize: false });
    view.setNotLoaded('Workshop · Chapter 5.7', 'Workshop');

    const { content } = await list(quest);

    expect(content).toContain('3. “Workshop · Croquet” · still opening, so it has no id yet');
    expect(content).toContain('2 more Workshop tabs are in this window but not loaded yet: “Workshop · Chapter 5.7”, “Workshop”. ');
    expect(content).toContain('ask the writer to click it once, then ask you again. If its conversation was saved, you can read the saved session now');
  });

  it('counts tabs past its bound, and rows the window has no room for', async () => {
    const { quest } = await mainAndSideQuest();
    jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...PROMPT_BUDGETS.workshopTranscriptRecall, openTabs: 1 });
    try {
      expect((await list(quest)).content).toContain('1 more open tab not shown.');
    } finally {
      jest.restoreAllMocks();
    }
    const tight = await quest.capability().fulfill({ capability: 'transcript.tabs' },
      { contextLength: 1000, requestTokens: 900, outputTokens: 10, headroomTokens: 10, freeInputTokens: 20 });
    expect(tight).toMatchObject({ status: 'rejected', metadata: { rejectionReason: 'recall-context-window' } });
  });
});

describe('transcript.read of an open tab', () => {
  it('reads a saved tab and an unsaved one, each way, by the id the list gave', async () => {
    const { main, quest } = await mainAndSideQuest();
    await main.coordinator.saveNamed('Tea party');

    const fromQuest = await read(quest, main.tabId(), { last: 2 });
    expect(fromQuest.content).toContain('Open tab “Workshop · Tea party”');
    expect(fromQuest.content).toContain('The Dormouse sleeps through the pouring.');
    expect(fromQuest.content).not.toContain('The Hatter pours');
    expect(fromQuest.content).toContain('Requested: the last 2 messages, turns ');
    expect(fromQuest.requestSummary).toBe('“Workshop · Tea party” · last 2 messages');

    const fromMain = await read(main, quest.tabId());
    expect(fromMain.content).toContain('Unsaved · last message ');
    expect(fromMain.content).toContain('At midnight the cups are already full.');
  });

  it('reads a turn that is not on disk yet', async () => {
    const { view, main, quest } = await mainAndSideQuest();
    await main.coordinator.saveNamed('Tea party');
    await main.coordinator.flush();
    main.say('What does Alice do?', 'Alice takes the last clean cup.');
    expect([...view.fileSystem.files.values()].some((bytes) => new TextDecoder().decode(bytes).includes('last clean cup'))).toBe(false);

    expect((await read(quest, main.tabId(), { last: 1 })).content).toContain('Alice takes the last clean cup.');
  });

  it('reads what is finished while a reply is being written, and says so', async () => {
    const { main, quest } = await mainAndSideQuest();
    main.session.beginPersonaMessage('live', 'And the March Hare?');

    const { content } = await read(quest, main.tabId(), { last: 1 });
    expect(content).toContain('A reply is still being written in this tab.');
    expect(content).toContain('And the March Hare?');
    expect((await list(quest)).content).toContain('A reply is still being written in this tab.');
  });

  it('counts messages, not the one-line events among them', async () => {
    const { main, quest } = await mainAndSideQuest();
    main.session.setExcerpt({ text: 'The table was laid.', source: { kind: 'manual' } });
    main.session.beginToolRun('cliche', 'tool-run');
    main.session.completeToolReport('tool-run', 'No stock phrase stands out.', 'conversation-tool');

    const { content } = await read(quest, main.tabId(), { last: 2 });
    expect(content).toContain('The Dormouse sleeps through the pouring.');
    expect(content).toContain('No stock phrase stands out.');
    expect(content).toMatch(/· event\]/);
  });

  it('reads the last messages of a saved session the same way, and says when there are fewer', async () => {
    const { main, quest } = await mainAndSideQuest();
    const { sessionId } = await main.coordinator.saveNamed('Tea party');

    const { content } = await read(quest, sessionId, { last: 9 });
    expect(content).toContain('Requested: the last 9 messages (there are 4), turns ');
    expect(content).toContain('Session “Tea party”');
    expect(content).toContain('The Hatter pours');
  });

  it('keeps an id through a Save, and ends it with New', async () => {
    const { main, quest } = await mainAndSideQuest();
    await list(quest);
    const given = main.tabId();
    await main.coordinator.saveNamed('Tea party');
    expect(main.tabId()).not.toBe(given);
    expect((await read(quest, given)).content).toContain('The Dormouse sleeps');

    await main.coordinator.resetSession({ start: 'empty' });
    main.session.setSessionScope('open');
    main.say('Something else entirely.', 'A different conversation.');
    const refused = await read(quest, given);
    expect(refused.status).toBe('failed');
    expect(refused.content).toContain(`No open Workshop tab has id ${given}. The tab was closed, or another conversation was opened in it.`);
    expect(refused.content).not.toContain('A different conversation.');
  });

  it('never reads the conversation just opened in a tab under the id of the one it replaced', async () => {
    const { main, quest } = await mainAndSideQuest();
    const teaParty = (await main.coordinator.saveNamed('Tea party')).sessionId;
    await main.coordinator.resetSession({ start: 'empty' });
    main.session.setSessionScope('open');
    main.say('How big is the hole?', 'Deep enough for a long think.');
    await main.coordinator.saveNamed('Rabbit hole');
    await list(quest);
    const replaced = main.tabId();

    // Asked in the first moment anyone can: right after the swap, before the open goes on.
    const during: ReturnType<typeof read>[] = [];
    const seen: unknown[] = [];
    main.coordinator.onRoomReplaced(() => {
      seen.push(main.coordinator.openRoomIdentity());
      queueMicrotask(() => { during.push(read(quest, replaced)); });
    });
    await main.coordinator.openNamed(teaParty);

    expect(during).toHaveLength(1);
    for (const refused of [await during[0], await read(quest, replaced)]) {
      expect(refused.status).toBe('failed');
      expect(refused.content).toContain('The tab was closed, or another conversation was opened in it.');
      expect(refused.content).not.toContain('The Dormouse sleeps');
    }
    expect(seen).toEqual([{ sessionId: teaParty, title: 'Tea party', namedSessionId: teaParty }]);
    expect((await read(quest, `tab@${teaParty}`)).content).toContain('The Dormouse sleeps');
  });

  it('refuses a closed tab in plain words, and never reads another in its place', async () => {
    const { view, main, quest } = await mainAndSideQuest();
    await list(quest);
    const id = main.tabId();
    view.close(main.tab);

    const refused = await read(quest, id);
    expect(refused).toMatchObject({ status: 'failed', error: 'None of the named sessions could be read.' });
    expect(refused.content).toContain('The tab was closed');
    expect((await list(quest)).content).toContain('No other Workshop tab is open in this window.');
  });

  it('refuses this tab’s own id, and an id two tabs answer to', async () => {
    const { view, main, quest } = await mainAndSideQuest();
    expect((await read(quest, quest.tabId())).content).toContain('is the tab you are in');
    view.tabs.push({ ...main.tab, roomId: 'another-slot' });
    expect((await read(quest, main.tabId())).content).toContain('No open Workshop tab has id');
  });

  it('changes nothing in the other tab: its room, its files or what it still has to save', async () => {
    const { view, main, quest } = await mainAndSideQuest();
    await main.coordinator.saveNamed('Tea party');
    main.say('Unsaved words.', 'Still only in the room.');
    const files = () => [...view.fileSystem.files].map(([name, bytes]) => [name, new TextDecoder().decode(bytes)]);
    const room = () => JSON.stringify([main.session.exportCommittedState(), main.session.readRoomRevision(), main.coordinator.openRoomIdentity()]);
    const before = { files: files(), room: room() };

    await list(quest);
    await read(quest, main.tabId());

    expect({ files: files(), room: room() }).toEqual(before);
  });

  it('works with no workspace folder, where nothing can be saved', async () => {
    const view = openTabsWindow('none');
    const main = await view.addTab('Workshop');
    main.session.setSessionScope('open');
    main.say('Is anyone there?', 'Only the Cat.');
    const quest = await view.addTab('Workshop · Room 2');

    expect((await list(quest)).content).toContain(main.tabId());
    expect((await read(quest, main.tabId())).content).toContain('Only the Cat.');
    // A saved session named beside it can't be read here, and takes nothing from the tab.
    const mixed = await quest.capability().fulfill({ capability: 'transcript.read', sessions: [{ sessionId: main.tabId() }, { sessionId: 'saved-1' }] });
    expect(mixed.status).toBe('partial');
    expect(mixed.content).toContain('Only the Cat.');
    expect(mixed.content).toContain('The saved session saved-1 was not read. Session recall needs an open workspace folder.');
  });

  it('keeps a tab of the former project from the new one: not listed, read, linked or shown, and nothing asked from it', async () => {
    const { main, quest } = await mainAndSideQuest();
    const id = main.tabId();
    const { sessionId } = main.coordinator.openRoomIdentity();
    const turnId = main.session.readRoomLedger().at(-1)!.id;
    // Known here by its id before the folder changed, so only the workspace rule stands in the way.
    expect((await list(quest)).content).toContain(id);
    expect(quest.recall.openTabLink({ sessionId, turnId })).toEqual({ kind: 'open' });

    jest.spyOn(main.workspace, 'workspaceFolders').mockReturnValue([{ name: 'croquet', path: '/workspace/croquet' }]);
    expect(main.coordinator.recallScope()).toEqual({ available: false, reason: 'workspace-changed' });

    const listed = await list(quest);
    expect(listed.status).toBe('success');
    expect(listed.content).toContain('No other Workshop tab is open in this window.');
    expect(listed.content).not.toContain(id);
    const refused = await read(quest, id);
    expect(refused.status).toBe('failed');
    expect(refused.content).not.toMatch(/Hatter|Dormouse/);
    expect(quest.recall.openTabLink({ sessionId, turnId })).toEqual({ kind: 'dropped', reason: 'tab-not-open' });
    expect(quest.recall.openTabDestination(sessionId)).toBeUndefined();

    for (const asked of [await list(main), await read(main, quest.tabId())]) {
      expect(asked).toMatchObject({ status: 'failed', metadata: { unavailableReason: 'workspace-changed' } });
      expect(asked.content ?? '').not.toMatch(/midnight/i);
    }
  });

  it('reads tabs and saved sessions in one call, each with its own place', async () => {
    const { main, quest } = await mainAndSideQuest();
    const { sessionId } = await main.coordinator.saveNamed('Tea party');
    await main.coordinator.resetSession({ start: 'empty' });

    const result = await main.capability().fulfill({
      capability: 'transcript.read', sessions: [{ sessionId: quest.tabId() }, { sessionId }], last: 2
    });
    expect(result.status).toBe('success');
    expect(result.content).toContain('Read of 2 conversations');
    expect(result.content).toContain('Open tab 1 of 2 · ');
    expect(result.content).toContain('Session 2 of 2 · ');
    expect(result.requestSummary).toContain('2 conversations · last 2 messages: ');
  });

  it('logs ids and counts, never a tab’s name or its text', async () => {
    const { main, quest } = await mainAndSideQuest();
    await list(quest);
    await read(quest, main.tabId());
    const lines = (quest.log.appendLine as jest.Mock).mock.calls.join('\n');
    expect(lines).toContain('tabs listed=2 notLoaded=0');
    expect(lines).not.toMatch(/Tea party|Hatter|Dormouse|midnight/);
  });
});

describe('a link to a message in an open tab', () => {
  it('prints each message’s ref on a tab’s read alone, and counts it delivered to whoever read it', async () => {
    const { main, quest } = await mainAndSideQuest();
    const { sessionId } = await main.coordinator.saveNamed('Tea party');
    const capability = quest.capability();
    const tab = await capability.fulfill({ capability: 'transcript.read', sessions: [{ sessionId: main.tabId() }], last: 1 });

    const reply = main.session.readRoomLedger().at(-1)!;
    const ref = `${main.tabId()}/${reply.id}`;
    expect(tab.content).toContain(` · message ${ref}]`);
    expect(tab.metadata!.sessions).toEqual([expect.objectContaining({ sessionId: main.tabId(), messages: [reply.id] })]);
    expect(capability.wasSavedRefDelivered(ref)).toBe(true);
    expect(capability.wasSavedRefDelivered(main.tabId())).toBe(true);
    expect(capability.wasSavedRefDelivered(`${main.tabId()}/turn-1-user-1`)).toBe(false);
    expect(quest.capability().wasSavedRefDelivered(ref)).toBe(false);
    expect((await read(quest, sessionId, { last: 1 })).content).not.toContain(' · message ');
    // The list names tabs, so a link may name one alone.
    const listing = quest.capability();
    await listing.fulfill({ capability: 'transcript.tabs' });
    expect([listing.wasSavedRefDelivered(main.tabId()), listing.wasSavedRefDelivered(ref)]).toEqual([true, false]);
  });

  it('keeps answering after a Save when only the link was ever asked about, as after a reload', async () => {
    const { main, quest } = await mainAndSideQuest();
    const { sessionId } = main.coordinator.openRoomIdentity();
    expect(quest.recall.openTabDestination(sessionId)).toBeDefined();
    await main.coordinator.saveNamed('Tea party');
    expect(quest.recall.openTabDestination(sessionId)).toEqual({ roomId: main.roomId, thisTab: false });
  });

  it('comes to the tab, its saved session, or one reason, as the tab stands when asked', async () => {
    const { view, main, quest } = await mainAndSideQuest();
    const { sessionId } = main.coordinator.openRoomIdentity();
    const turnId = main.session.readRoomLedger().at(-1)!.id;
    await list(quest);

    expect(quest.recall.openTabLink({ sessionId, turnId })).toEqual({ kind: 'open' });
    expect(quest.recall.openTabLink({ sessionId, turnId: 'turn-404' })).toEqual({ kind: 'dropped', reason: 'turn-not-found' });
    expect(quest.recall.openTabDestination(sessionId)).toEqual({ roomId: main.roomId, thisTab: false });
    expect(main.recall.openTabDestination(sessionId)).toEqual({ roomId: main.roomId, thisTab: true });

    const saved = await main.coordinator.saveNamed('Tea party');
    expect(quest.recall.openTabLink({ sessionId, turnId })).toEqual({ kind: 'open', savedSessionId: saved.sessionId });

    view.close(main.tab);
    expect(quest.recall.openTabLink({ sessionId, turnId })).toEqual({ kind: 'dropped', reason: 'tab-not-open' });
    expect(quest.recall.openTabDestination(sessionId)).toBeUndefined();
  });
});

describe('what the room hears', () => {
  it('keeps the list private and shares a read, as the catalog and a saved read are', () => {
    const card = (operation: 'transcript.tabs' | 'transcript.read') => workshopTurnAudience({
      capability: { operation, status: 'success', requestSummary: '', requestedByPersonaId: 'jill', invokedBy: { kind: 'host' }, publishedWithTurnId: 'turn-9' }
    } as never).kind;
    expect(card('transcript.tabs')).toBe('private');
    expect(card('transcript.read')).toBe('room');
  });
});
