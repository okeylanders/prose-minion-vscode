/**
 * @jest-environment jsdom
 */

import * as fs from 'fs';
import * as path from 'path';
import * as React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { WorkshopNoticeModal } from '@components/workshop/WorkshopNoticeModal';
import { WORKSHOP_NOTICE_SHOTS } from '@shared/constants/workshopNotices';
import { __resetOverlayFocusStateForTests } from '@hooks/useOverlayDismiss';

describe('WorkshopNoticeModal', () => {
  afterEach(() => {
    cleanup();
    delete window.proseMinionAssets;
    __resetOverlayFocusStateForTests();
  });

  const renderModal = () => {
    const props = { open: true, onClose: jest.fn(), onDismiss: jest.fn() };
    render(<WorkshopNoticeModal {...props} />);
    return props;
  };

  /** The copy column — where the page prose lives, as opposed to the legend. */
  const copy = () => document.querySelector('.pm-ws-notice-page') as HTMLElement;
  /** The media well's legend, which repeats the control names as call-outs. */
  const legend = () => document.querySelector('.pm-ws-notice-legend') as HTMLElement;

  it('opens on the newest notice, page one of sixty-two, with prev disabled', () => {
    renderModal();
    expect(screen.getByText(/^1 \/ 62/)).toBeTruthy();
    expect(screen.getByText('New: Every saved report in one place')).toBeTruthy();
    const prev = screen.getByRole('button', { name: 'Previous notice' }) as HTMLButtonElement;
    expect(prev.disabled).toBe(true);
  });

  it('warns about 2.20 compatibility and the whole-folder backup before the first Next', () => {
    renderModal();
    const warning = screen.getByText(/Update every computer that shares this project/).parentElement;
    expect(warning?.textContent).toContain('prose-minion/sessions/');
    expect(warning?.textContent).toContain('assets/');
    expect(warning?.textContent).toContain('2.20 can’t open it');
    fireEvent.click(screen.getByRole('button', { name: 'Next notice' }));
    expect(screen.queryByText(/Update every computer that shares this project/)).toBeNull();
  });

  /* ADR 2026-09-30, Sprint 03 kickoff decision 5: the release's new pages lead. */

  /* 2.21.0's pages lead, each with its call-outs labelled by its legend. */
  it.each([
    ['Notice 1', ['Sessions → Saved reports…', 'File', 'Date', 'Tool', 'without running the tool again', 'words inside the reports', 'all versions']],
    ['Notice 2', ['Craft & Voice', 'Restraint & Resonance', 'Verbs & Vitality', 'only cuts', 'what to keep']],
    ['Notice 3', ['Max Tokens', 'length of the reply', 'Reasoning', 'billed on top', 'which settings']],
    ['Notice 4', ['your own OpenAI or Anthropic key', 'billed to your OpenAI key', '≈', 'Lightbox boards']],
    ['Notice 5', ['Unsaved Sessions', 'pinned context', 'press New', 'said', 'nine more models']]
  ])('explains the 2.21 change on %s as new and labels its call-outs', (dot, terms) => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: dot }));
    const prose = copy().textContent?.replace(/\s+/g, ' ');
    for (const term of terms) {
      expect(prose).toContain(term);
    }
    expect(screen.getByText(new RegExp(`^${dot.replace('Notice ', '')} / 62`)).parentElement?.textContent).toMatch(/· new$/);

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.length).toBeGreaterThan(0);
    const rows = within(legend()).getAllByRole('listitem');
    expect(rows.map((row) => row.firstChild?.textContent)).toEqual(callouts.map((box) => box.textContent));
  });

  /* 2.20.0's pages stay on as primers, each with its call-outs labelled by its legend. */
  it.each([
    ['Notice 6', ['Saved reports', 'Open', 'without running the tool again', 'dictionary entry', 'Fresh on each chapter', 'estimated price', 'Run', 'Stop', 'Reports: Save Automatically']],
    ['Notice 7', ['character note', 'Create', 'Decline', 'never replaced', 'Remove', 'Trash', 'macOS or Linux', 'Windows it is unavailable', 'Suggested file edits']],
    ['Notice 8', ['Proofread the file behind this excerpt', 'estimated price', 'Run', 'Problems', 'Stop', 'Cancel', 'progress notification', 'counts']],
    ['Notice 9', ['20 at a time', 'how many files matched', 'real line numbers', 'sections a persona asks for', 'Category Search card']],
    ['Notice 10', ['Material → Context', 'own row', 'next ×', 'Save session', 'Tools run', 'Copy replacement']]
  ])('keeps the 2.20 change on %s as a primer and labels its call-outs', (dot, terms) => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: dot }));
    const prose = copy().textContent?.replace(/\s+/g, ' ');
    for (const term of terms) {
      expect(prose).toContain(term);
    }
    expect(screen.getByText(new RegExp(`^${dot.replace('Notice ', '')} / 62`)).parentElement?.textContent).toMatch(/· primer$/);

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.length).toBeGreaterThan(0);
    const rows = within(legend()).getAllByRole('listitem');
    expect(rows.map((row) => row.firstChild?.textContent)).toEqual(callouts.map((box) => box.textContent));
  });

  /* 2.19.0's and 2.18.0's pages stay on as primers, with their call-outs intact. */
  it.each([
    ['Notice 11', ['Attach image…', 'paste an image', 'drop image', 'Up to four', 'sees images', 'nothing is sent', 'Open in editor tab', 'prose-minion/sessions/assets/']],
    ['Notice 12', ['Workshop and Lightbox tabs', 'light, dark, or high contrast', 'Theme', 'The setting was renamed', 'pin it again']],
    ['Notice 13', ['faint text', 'Tab', 'Esc', 'never sent unless you send it', 'Conversation settings → Advanced → Next prompt suggestions']],
    ['Notice 14', ['Drawings in replies', 'off by default', 'What’s new?', 'release notes']],
    ['Notice 15', ['git pull', 'reloads in place', '(local recovery)', 'Reload', 'Save mine as a copy', 'never interrupted', 'Save again', 'Close']]
  ])('keeps the 2.19 change on %s as a primer and labels its call-outs', (dot, terms) => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: dot }));
    const prose = copy().textContent?.replace(/\s+/g, ' ');
    for (const term of terms) {
      expect(prose).toContain(term);
    }
    expect(screen.getByText(new RegExp(`^${dot.replace('Notice ', '')} / 62`)).parentElement?.textContent).toMatch(/· primer$/);

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.length).toBeGreaterThan(0);
    const rows = within(legend()).getAllByRole('listitem');
    expect(rows.map((row) => row.firstChild?.textContent)).toEqual(callouts.map((box) => box.textContent));
  });

  it.each([
    ['Notice 16', ['Metrics → Cadence', 'Selection', 'Active File', 'Measure', 'on your machine, for free', 'sags, consonant pileups, breaths, and twin sentences', 'for the whole project']],
    ['Notice 17', ['Listen', 'an estimated price', 'checks every claim against the measured sentences', 'Cadence model (Listen)', 'Scansion Report', 'Quick Diagnostic', 'each make one model call']],
    ['Notice 18', ['how often you use a word', 'prose statistics, style flags, word frequency, word search, and cadence', 'Selected Text', 'no separate model call']],
    ['Notice 19', ['Save session', 'alice-ch3.md - Jill - Nov 4, 2026', 'Topics discussed', 'It never replaces what you typed', 'Changes performed', 'Workshop › Helper Drafts']],
    ['Notice 20', ['Sessions → To-dos…', 'Complete', 'Dismiss', 'Reopen', 'Undo', 'Sessions → Reactions…', 'a tab for each', 'Open at message', 'the room you are in stays put']],
    ['Notice 21', ['a warning under the reply', 'Dismiss', 'Try again', 'on the latest reply', 'only the request’s shape', 'Workshop › Tool Call Repair', 'brings forward the tab that already has it']],
    ['Notice 22', ['Ctrl+F', '⌘F', 'earlier turns included', 'this conversation and your saved sessions', 'Material', 'Searched', 'Read in', 'Press a row to go to its card']],
    ['Notice 23', ['never loses an unsaved room', 'only when there is nothing to lose', 'Branch from here', 'Branch in new tab instead', 'Choose file', 'Paste', 'Choose…', 'runs on your machine']]
  ])('explains the writer’s choices on %s and labels its call-outs', (dot, terms) => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: dot }));
    const prose = copy().textContent?.replace(/\s+/g, ' ');
    for (const term of terms) {
      expect(prose).toContain(term);
    }

    expect(screen.getByText(new RegExp(`^${dot.replace('Notice ', '')} / 62`)).parentElement?.textContent).toMatch(/· primer$/);

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.length).toBeGreaterThan(0);
    const rows = within(legend()).getAllByRole('listitem');
    expect(rows.map((row) => row.firstChild?.textContent)).toEqual(callouts.map((box) => box.textContent));
  });

  /* The v2.17.0 pages stay on as primers, with their choices and call-outs intact. */
  it.each([
    ['Notice 24', ['Workshop', 'opens another room', 'New Workshop Tab', 'Recent Saved Sessions', 'Unsaved Sessions', 'Branch from here', 'focus the tab that should receive it']],
    ['Notice 25', ['Speed & price', 'Economy', 'Standard', 'Fast', 'Reasoning', 'Pin', 'Pinned', 'A new speed starts a new cache']],
    ['Notice 26', ['fresh', 'cached', 'breakdown by call', 'a cost for every call', 'about three minutes', 'Tokens Processed', 'retry at Standard']],
    ['Notice 27', ['Workshop asks before anything is drawn', 'Apply highlights', 'Skip', 'Problems', 'Show', 'Clear', 'Highlights never change your text', 'Proofread and Craft Flags marks']],
    ['Notice 28', ['Category Search', 'Nothing runs until you choose Run', 'counts them in your text', 'Send partial results', 'Open report', 'Discard', 'one paid search at a time']],
    ['Notice 29', ['500 characters or more', 'Pasted text', 'clipboard button', 'send the pill on its own', 'separate bubbles', 'which part you meant', 'the whole reply', 'preferred name']]
  ])('keeps %s as a v2.17.0 primer with its choices and call-outs', (dot, terms) => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: dot }));
    const prose = copy().textContent?.replace(/\s+/g, ' ');
    for (const term of terms) {
      expect(prose).toContain(term);
    }

    expect(screen.getByText(new RegExp(`^${dot.replace('Notice ', '')} / 62`)).parentElement?.textContent).toMatch(/· primer$/);

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.length).toBeGreaterThan(0);
    const rows = within(legend()).getAllByRole('listitem');
    expect(rows.map((row) => row.firstChild?.textContent)).toEqual(callouts.map((box) => box.textContent));
  });

  /* The v2.16.0 pages stay on as primers, with their choices and call-outs intact. */
  it.each([
    ['Notice 30', ['Estimate', 'Run', 'Organize the results', 'numbered citations jump to the passages']],
    ['Notice 31', ['If the plan changes', 'every planned read finishes and the room is free', 'send partial results', 'Open report']],
    ['Notice 32', ['Done', 'Dismissed', 'Undo', 'while the change still applies', 'Recover…', 'separate local recovery session']],
    ['Notice 33', ['trusted Git workspace', 'two commits', 'draft saved on disk', 'Material → Read in']],
    ['Notice 34', ['Suggest from my folders', 'folder and file names', 'match counts and example files', 'Apply', 'user settings']]
  ])('keeps %s as a primer with its choices and call-outs', (dot, terms) => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: dot }));
    const prose = copy().textContent?.replace(/\s+/g, ' ');
    for (const term of terms) {
      expect(prose).toContain(term);
    }

    expect(screen.getByText(new RegExp(`^${dot.replace('Notice ', '')} / 62`)).parentElement?.textContent).toMatch(/· primer$/);

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.length).toBeGreaterThan(0);
    const rows = within(legend()).getAllByRole('listitem');
    expect(rows.map((row) => row.firstChild?.textContent)).toEqual(callouts.map((box) => box.textContent));
  });

  it('keeps the context breakdown as a primer: parts, estimates, and Conversation as the rest', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 35' }));

    expect(screen.getByText(/35 \/ 62/).parentElement?.textContent).toBe('35 / 62 · primer');
    expect(within(copy()).getByText('By part')).toBeTruthy();
    expect(within(copy()).getByText(/opens to its pieces/)).toBeTruthy();
    const note = document.querySelector('.pm-ws-notice-note')?.textContent ?? '';
    /* Estimates are labeled, and a history with no measured total shows no shares. */
    expect(note).toContain('Most parts are estimates, and the table says which.');
    expect(note).toContain('Conversation is the rest of the total the provider measured.');
    expect(note).toContain('the panel shows the parts it knows and leaves the shares out');
    expect(note).toContain('Nothing here changes what is sent.');
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1The bar — one segment per part, sized by its share.',
      '2A part, opened — press an underlined name to see its pieces.',
      '3Conversation — the rest of the measured total.'
    ]);
  });

  it('keeps earlier turns as a primer: pages in place, and bookmarks that jump within the limit', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 36' }));

    expect(screen.getByText(/36 \/ 62/).parentElement?.textContent).toBe('36 / 62 · primer');
    expect(within(copy()).getByText('Show earlier turns')).toBeTruthy();
    expect(within(copy()).getByText('Earlier in thread')).toBeTruthy();
    const note = document.querySelector('.pm-ws-notice-note')?.textContent ?? '';
    /* Past the jump limit a bookmark still opens, in the reader. */
    expect(note).toContain('A bookmark more than about 300 turns back opens in the read-only reader instead.');
    expect(note).toContain('Press Escape to stop a jump; pages already loaded stay.');
    expect(note).toContain('Earlier turns are not kept when the window reloads or the conversation is replaced');
    expect(within(legend()).getAllByRole('listitem')).toHaveLength(2);
  });

  it('keeps @ mentions as a primer: the pill is what gets sent', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 37' }));

    expect(screen.getByText(/37 \/ 62/).parentElement?.textContent).toBe('37 / 62 · primer');
    expect(within(copy()).getByText('Browse project…')).toBeTruthy();
    expect(within(copy()).getByText(/goes with your next\s+message only/)).toBeTruthy();
    const note = document.querySelector('.pm-ws-notice-note')?.textContent ?? '';
    /* Decision A1: nothing reads a token back out of the draft. */
    expect(note).toContain('The pill is what gets sent.');
    expect(note).toContain('deleting it keeps the pill, and removing the pill keeps the text');
    expect(note).toContain('Escape closes the list and keeps what you typed.');
    expect(within(legend()).getAllByRole('listitem')).toHaveLength(3);
  });

  it('keeps the memory controls and help answers as a primer', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 38' }));

    expect(screen.getByText(/38 \/ 62/).parentElement?.textContent).toBe('38 / 62 · primer');
    for (const name of ['Suggest notes', 'Sparingly', 'Readily', 'Aggressively', 'List at the start of each conversation', 'Standard', 'Larger', 'Largest']) {
      expect(within(copy()).getByText(name)).toBeTruthy();
    }
    expect(within(copy()).getByText(/list and read your Lexical Gravity lenses/)).toBeTruthy();
    const note = document.querySelector('.pm-ws-notice-note')?.textContent ?? '';
    expect(note).toContain('Both memory choices are saved as soon as you make them.');
    expect(note).toContain('The list size applies from the next conversation.');
    expect(note).toContain('come from the reference bundled with this version');
    expect(within(legend()).getAllByRole('listitem')).toHaveLength(2);
  });

  it('keeps Selected Text as a primer: one message, the excerpt untouched, the old command renamed', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 39' }));
    expect(screen.getByText('Selected Text on a message')).toBeTruthy();

    expect(screen.getByText(/39 \/ 62/).parentElement?.textContent).toBe('39 / 62 · primer');
    expect(within(copy()).getByText('Include selected text')).toBeTruthy();
    expect(within(copy()).getByText('Add Selection to Workshop Message')).toBeTruthy();
    expect(within(copy()).getByText(/goes with that one message/)).toBeTruthy();
    const note = document.querySelector('.pm-ws-notice-note')?.textContent ?? '';
    expect(note).toContain('The toggle starts off and is remembered.');
    expect(note).toContain('The message carries the selection shown on the pill.');
    expect(note).toContain('If that selection is no longer available or the room has changed, the message is held back and your draft returned.');
    expect(note).toContain('Send Selection to Workshop is now named Send to New Workshop Excerpt.');
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Selected Text — the editor’s selection, attached to your next message.',
      '2Include selected text — on: the pill follows what you select. Off: the current selection is not attached automatically.',
      '3On the sent message — the pill stays with the message it went with.'
    ]);
  });

  it('keeps bigger reads, the folding rail, and Re-read from file as a primer', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 40' }));

    expect(screen.getByText(/40 \/ 62/).parentElement?.textContent).toBe('40 / 62 · primer');
    expect(within(copy()).getByText(/read up to ten files in one go/)).toBeTruthy();
    expect(within(copy()).getByText('Side pane')).toBeTruthy();
    expect(within(copy()).getByText('Re-read from file')).toBeTruthy();
    /* An older conversation's read instruction is frozen at one path a call. */
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toContain(
      'A conversation begun before this version keeps reading one file a call.'
    );
    expect(within(legend()).getAllByRole('listitem')).toHaveLength(2);
  });

  it('keeps Dictionary history search as a primer: it asks no model', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 41' }));

    expect(screen.getByText(/41 \/ 62/).parentElement?.textContent).toBe('41 / 62 · primer');
    expect(within(copy()).getByText('Lookup history')).toBeTruthy();
    expect(within(copy()).getByText('Also search definitions')).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'Search reads your saved history only and asks no model. The arrows beside the Dictionary ' +
      'heading still step through the whole history, not just the matches.'
    );
    expect(within(legend()).getAllByRole('listitem')).toHaveLength(3);
  });

  it('keeps suggested edits as a primer: cards the writer applies, chips that ask for them', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 42' }));
    expect(screen.getByText('Suggested edits you apply')).toBeTruthy();

    expect(screen.getByText(/42 \/ 62/).parentElement?.textContent).toBe('42 / 62 · primer');
    expect(within(copy()).getByText('Apply')).toBeTruthy();
    expect(within(copy()).getByText('Review in editor…')).toBeTruthy();
    expect(within(copy()).getByText('Decline')).toBeTruthy();
    /* Apply never saves; the copy must say so. */
    expect(within(copy()).getByText(/The file is never saved for you/)).toBeTruthy();
    expect(within(copy()).getByText(/one for the fixes, and one for each version of a rewrite/)).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'Unasked, a persona keeps its edits to your chapters small; a larger rewrite comes only ' +
      'from a chip you pressed. Turn suggestions off under Suggested file edits on the ' +
      'Behavior tab of conversation settings.'
    );

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2', '3', '4']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '13 fixes — asks the reply’s author for the small fixes it named, as a card.',
      '2One chip per version — asks for that written-out rewrite as an edit.',
      '3Replace — each change, shown against your text.',
      '4Apply · Review in editor… · Decline — nothing changes in the file until you choose.'
    ]);
  });

  it('keeps Project Memory as a primer: off until turned on, saved by the writer, held when personal', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 43' }));

    expect(screen.getByText(/43 \/ 62/).parentElement?.textContent).toBe('43 / 62 · primer');
    expect(within(copy()).getByText('Ask first')).toBeTruthy();
    expect(within(copy()).getByText('Save and tell me')).toBeTruthy();
    expect(within(copy()).getByText('Save to memory…')).toBeTruthy();
    expect(within(copy()).getByText(/it is saved only when you choose/)).toBeTruthy();
    const note = document.querySelector('.pm-ws-notice-note')?.textContent ?? '';
    expect(note).toContain('prose-minion/memory/');
    /* The memory fence: a personal note is a card to decide on, never dropped and never auto-saved. */
    expect(note).toContain('is held as a card for you to decide, and is never saved on its own');
    expect(note).toContain('Project Memory is off until you turn it on.');
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Save · Edit… · Dismiss — a suggested memory waits until you decide.',
      '2Title, kind, and summary — drafted for you; anything you type first is kept, and the note is never changed.'
    ]);
  });

  it('keeps Pinned context as a primer: a starting template, with the three session starts', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 44' }));

    expect(screen.getByText(/44 \/ 62/).parentElement?.textContent).toBe('44 / 62 · primer');
    /* The title, now without "New:", and the tab's name in the copy. */
    expect(within(copy()).getAllByText('Pinned context')).toHaveLength(2);
    expect(within(copy()).getByText(/removing a\s+file there doesn’t unpin it/)).toBeTruthy();
    const note = document.querySelector('.pm-ws-notice-note')?.textContent ?? '';
    expect(note).toContain('full reset, empty context starts with none');
    expect(note).toContain('prose-minion/pinned-context.json, of up to 50 files.');
    expect(within(legend()).getAllByRole('listitem')).toHaveLength(3);
  });

  it('keeps bookmarks, reactions, and the rail tabs as a primer', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 45' }));

    expect(screen.getByText(/45 \/ 62/).parentElement?.textContent).toBe('45 / 62 · primer');
    expect(within(copy()).getByText('Material')).toBeTruthy();
    expect(within(copy()).getByText('Notes')).toBeTruthy();
    expect(within(copy()).getByText('Bookmarks…')).toBeTruthy();
    expect(within(copy()).getByText('Remember this')).toBeTruthy();
    expect(within(copy()).getByText(/its author hears of it with\s+your next message/)).toBeTruthy();
    /* A reaction is never a prompt of its own. */
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toContain(
      'A reaction never starts a model call on its own.'
    );
    expect(within(legend()).getAllByRole('listitem')).toHaveLength(4);
  });

  it('keeps the Lightbox as a primer: measured free, readings priced first, quotes checked', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 46' }));

    expect(screen.getByText('Lightbox')).toBeTruthy();
    expect(screen.getByText(/46 \/ 62/).parentElement?.textContent).toBe('46 / 62 · primer');
    expect(within(copy()).getByText('Open File in Lightbox')).toBeTruthy();
    expect(within(copy()).getByText('Open Selection in Lightbox')).toBeTruthy();
    expect(within(copy()).getByText('Prose Minion')).toBeTruthy();
    expect(within(copy()).getByText(/measured by code with no model and no cost/)).toBeTruthy();
    expect(within(copy()).getByText('Run AI analyses')).toBeTruthy();
    expect(within(copy()).getByText(/its estimated price shows first/)).toBeTruthy();
    /* A reading's quotes are checked by code; the copy must not promise more. */
    expect(within(copy()).getByText(/a claim whose quote isn’t found is\s+withheld/)).toBeTruthy();
    /* Bring stages; it never sends on the writer's behalf. */
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'Pin a reading and choose Bring to Workshop to stage its claim and checked quotes ' +
      'above this composer. Nothing is sent until you send it.'
    );

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2', '3']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Measured · Read — solid tiles are counted by code; dashed tiles are a model’s reading.',
      '2Run AI analyses — reads the chapter with the lenses you turned on; its price shows first.',
      '3Evidence — each quote is checked against your chapter; one not found is withheld.'
    ]);
  });

  it('keeps Draft Edit as a primer: Proofread flags and fixes you tick, Craft Flags priced first', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 47' }));

    expect(screen.getByText(/47 \/ 62/).parentElement?.textContent).toBe('47 / 62 · primer');
    expect(screen.getByText('Proofread and Craft Flags')).toBeTruthy();
    expect(within(copy()).getByText('Prose Minion')).toBeTruthy();
    expect(within(copy()).getByText('Proofread and Flag')).toBeTruthy();
    expect(within(copy()).getByText('Proofread and Fix')).toBeTruthy();
    expect(within(copy()).getByText(/with a quick fix where one is safe/)).toBeTruthy();
    /* Fixes are chosen by the writer and never saved for them. */
    expect(within(copy()).getByText(/tick the ones to keep, then/)).toBeTruthy();
    expect(within(copy()).getByText(/one change you can undo, and the\s+file is never saved for you/)).toBeTruthy();
    expect(within(copy()).getByText(/shows its estimated cost before it sends anything/)).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'Tense, agreement, and other judgment calls are only ever flagged, and Craft Flags never ' +
      'edits your text. Proofread has its own model; Craft Flags follows the Workshop’s until ' +
      'you choose one.'
    );

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2', '3', '4']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Proofread and Flag · Fix — the whole file, or your selection.',
      '2Craft Flags — line notes, priced before anything is sent.',
      '3Tick — the fixes to keep.',
      '4Apply — one change you can undo; the file is not saved.'
    ]);
  });

  it('keeps Show vs. Tell as a primer: a five-position continuum, four groups, and the writer commits', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 48' }));

    expect(screen.getByText(/48 \/ 62/).parentElement?.textContent).toBe('48 / 62 · primer');
    expect(screen.getByText('Show vs. Tell Playground')).toBeTruthy();
    expect(within(copy()).getByText('Widgets')).toBeTruthy();
    expect(within(copy()).getByText('State it')).toBeTruthy();
    expect(within(copy()).getByText('Inhabit')).toBeTruthy();
    expect(within(copy()).getByText(/no bar is a score/)).toBeTruthy();
    expect(within(copy()).getByText(/told cleanly, shown as evidence, shown from inside, and mixed/)).toBeTruthy();
    /* The widget never writes the manuscript; the copy must say so. */
    expect(within(copy()).getByText(/Nothing is\s+inserted into your manuscript/)).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'Your host or a guest can suggest a beat to try and prefill the sheet, but only you ' +
      'generate, keep, and commit.'
    );

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2', '3', '4']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Continuum — five named positions, State it to Inhabit; Hinge is the default.',
      '2Tradeoff readout — what a position gains and costs; no model call, and no bar is a score.',
      '3Keep — the variants worth carrying into the room.',
      '4Commit as — the variant itself as prose, or only its direction.'
    ]);
  });

  it('keeps Chromatic Palettes as a primer: the switch, literal and evocative, personas leave it out', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 49' }));

    expect(screen.getByText(/49 \/ 62/).parentElement?.textContent).toBe('49 / 62 · primer');
    expect(screen.getByRole('heading', { name: 'Chromatic Palettes' })).toBeTruthy();
    expect(within(copy()).getByText(/a name, a short definition, and its hex value/)).toBeTruthy();
    expect(within(copy()).getByText('literal')).toBeTruthy();
    expect(within(copy()).getByText('evocative')).toBeTruthy();
    /* The switch's name, in the body; the page title says it too now the page is a primer. */
    expect(within(copy()).getAllByText('Chromatic Palettes').map((node) => node.tagName)).toEqual(['H2', 'B']);
    expect(within(copy()).getByText(/It starts on and remembers your choice for both\s+standard and Fast lookups/)).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'When a host or guest looks up a word for you in the Workshop, palettes are left out. Hex ' +
      'values are approximations, not paint or Pantone matches.'
    );

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2', '3']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Chromatic Palettes — the switch beside Topic & Related Lexicon; on by default.',
      '2Palette — a title, literal or evocative, and a strip of its colors.',
      '3Swatch — a named color with a short definition and its hex value.'
    ]);
  });

  it('keeps transcript export as a primer: three formats, saved under prose-minion/exports', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 50' }));

    expect(screen.getByText(/50 \/ 62/).parentElement?.textContent).toBe('50 / 62 · primer');
    expect(screen.getByText('Export a conversation')).toBeTruthy();
    expect(within(copy()).getByText('Sessions → Export…')).toBeTruthy();
    expect(within(copy()).getByText('Markdown')).toBeTruthy();
    expect(within(copy()).getByText('JSON')).toBeTruthy();
    expect(within(copy()).getByText('styled HTML')).toBeTruthy();
    expect(within(copy()).getByText(/older turns the thread no longer shows/)).toBeTruthy();
    expect(within(copy()).getByText('prose-minion/exports/')).toBeTruthy();
    expect(within(copy()).getByText(/an earlier export is never replaced/)).toBeTruthy();
    /* What an export omits mirrors the dialog's own disclosure. */
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'Exports leave out the excerpt text, context and attachment contents, widget payloads, ' +
      'tool evidence, and token usage. Attachments and widgets appear by name only.'
    );

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2', '3', '4']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Sessions menu — opens from the session name in the header.',
      '2Export… — saves this conversation as a file.',
      '3Format — Markdown, JSON, or styled HTML.',
      '4prose-minion/exports/ — where the file lands; an earlier export is never replaced.'
    ]);
  });

  it('keeps session recall as a primer, reading saved records, without the v2.9.0 note', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 51' }));

    expect(screen.getByText(/51 \/ 62/).parentElement?.textContent).toBe('51 / 62 · primer');
    expect(screen.getByText('Personas can read your saved sessions')).toBeTruthy();
    expect(within(copy()).getByText(/other sessions you’ve saved by\s+name in this project/)).toBeTruthy();
    expect(within(copy()).getByText(/list and search those sessions, read the turns that matter/)).toBeTruthy();
    expect(within(copy()).getByText('Session Recall')).toBeTruthy();
    /* Recall reads saved records; the copy must not promise memory. */
    expect(within(copy()).getByText(/reading saved records, not\s+remembering/)).toBeTruthy();
    expect(within(copy()).getByText(/check the cited turns/)).toBeTruthy();
    expect(within(copy()).queryByText(/remembers/)).toBeNull();
    expect(document.querySelector('.pm-ws-notice-note')).toBeNull();

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Session Recall — what a persona looked up, and in which saved session.',
      '2Citation — the reply names the session and turns, so you can check them.'
    ]);
  });

  /* The tour is the writer's full guide: earlier releases' pages stay on as primers. */
  it('keeps Craft Steering as a primer, pointing at Tools and its Craft & Voice card', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 55' }));

    expect(screen.getByText(/55 \/ 62/).parentElement?.textContent).toBe('55 / 62 · primer');
    expect(screen.getByText('Craft Steering', { selector: 'h2' })).toBeTruthy();
    expect(within(copy()).getByText('Steering the Craft')).toBeTruthy();
    expect(within(copy()).getByText(/judged by their effect, not smoothed away/)).toBeTruthy();
    /* Persona-run analysis is part of the feature, not just the picker. */
    expect(within(copy()).getByText(/ask your host or a guest to run it/)).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'Craft Steering is in the sidebar’s Writing Tools too, under Craft & Voice.'
    );

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Tools — runs a tool directly on the pinned excerpt.',
      '2Craft Steering — under Craft & Voice; one run, and the report lands in the thread.'
    ]);
  });

  it('keeps Topic & Related Lexicon as a primer, and says personas leave it out', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 56' }));

    expect(screen.getByText(/56 \/ 62/).parentElement?.textContent).toBe('56 / 62 · primer');
    expect(screen.getByText('Topic & Related Lexicon', { selector: 'h2' })).toBeTruthy();
    expect(within(copy()).getByText(/Dictionary entries can end with an encyclopedia entry/)).toBeTruthy();
    expect(within(copy()).getByText(/possible reference books for each\s+topic/)).toBeTruthy();
    expect(within(copy()).getByText(/It starts on and remembers\s+your choice for both standard and Fast lookups/)).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'When a host or guest looks up a word for you in the Workshop, the encyclopedia entry is left out.'
    );

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Topic & Related Lexicon — the switch above the lookup buttons; on by default.',
      '2Encyclopedia entry — added at the end: topics, related vocabulary, examples, and possible reference books.'
    ]);
  });

  it('keeps the larger context budgets as a primer, without the v2.8.0 upgrade note', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 53' }));

    expect(screen.getByText(/53 \/ 62/).parentElement?.textContent).toBe('53 / 62 · primer');
    expect(screen.getByText('Room for more context')).toBeTruthy();
    expect(within(copy()).getByText('100,000 words')).toBeTruthy();
    expect(within(copy()).getByText('seven attachments')).toBeTruthy();
    expect(within(copy()).getByText(/sends only what you added, changed, or removed/)).toBeTruthy();
    expect(within(copy()).getByText(/stops before sending and gives\s+you your draft back/)).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')).toBeNull();

    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Attach to this message — files ride one message, then become history.',
      '2Add to standing context — stays with every message for the whole session.',
      '3Remaining slots — up to seven attachments per message, 10,000 words each.',
      '4Attachment intake limit — 100,000 words of standing context.'
    ]);
  });

  it('keeps prompt caching as a primer: the clock is an estimate, the cached count is evidence', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 52' }));

    expect(screen.getByText(/52 \/ 62/).parentElement?.textContent).toBe('52 / 62 · primer');
    expect(screen.getByText('Prompt caching, with a cache clock')).toBeTruthy();
    expect(within(copy()).getByText(/supported Alibaba\/Qwen routes/)).toBeTruthy();
    expect(within(copy()).getByText(/Other providers\s+keep their own caching/)).toBeTruthy();
    expect(within(copy()).getByText(/It is an estimate, not a\s+promise/)).toBeTruthy();
    expect(within(copy()).getByText(/five-minute \(default\) or one-hour cache/)).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')?.textContent).toBe(
      'Cache writes cost more than ordinary input, and one-hour writes cost more than five-minute ' +
      'writes. Pick the window that fits how long you pause between messages.'
    );

    const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
    expect(callouts.map((node) => node.textContent)).toEqual(['1', '2', '3']);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Est. Cache Time Remaining — time left in the estimated cache window; not a guaranteed hit.',
      '2cached — prompt tokens the provider reported reading from cache.',
      '3Claude Cache Duration — five minutes (default) or one hour, in General settings.'
    ]);
  });

  /* Newest release first; earlier releases' pages follow it, newest release
     first and in their original order, ahead of the standing tour. */
  it('orders the tour newest first, then earlier releases, then the standing tour', () => {
    renderModal();
    const titles = Array.from({ length: 62 }, (_, index) => {
      fireEvent.click(screen.getByRole('button', { name: `Notice ${index + 1}` }));
      return copy().querySelector('h2')?.textContent;
    });
    expect(titles).toEqual([
      'New: Every saved report in one place',
      'New: Restraint & Resonance, and Verbs & Vitality',
      'New: Reports that finish',
      'New: Costs that say who billed you',
      'New: Untouched tabs, and smaller touches',
      'Saved reports, and a batch of them',
      'A persona proposes a new file',
      'A persona asks for Proofread or Craft Flags',
      'Searches that page, and reads with line numbers',
      'Tidier context rows, and smaller touches',
      'Show a persona a picture',
      'The tabs follow your VS Code theme',
      'A suggested next message',
      'Drawings in replies, and “What’s new?”',
      'A tab that keeps up with git pull',
      'Hear how a passage moves with Cadence',
      'Listen, and a Scansion Report',
      'Personas measure your prose',
      'Session names and summaries',
      'To-dos, Reactions, and Bookmarks on one screen',
      'See a request that didn’t go through',
      'Find in chat, and a Searched list',
      'Rooms keep your work, and the Assistant takes a file',
      'Work in several Workshop tabs',
      'Pin a model to a session',
      'See what a reply used and cost',
      'Highlight passages from the Workshop',
      'Ask a persona for a Category Search',
      'Pasted text, and replies in parts',
      'Find a recurring moment with Passage Search',
      'Run a Passage Search from the Workshop',
      'Close to-dos across Workshop sessions',
      'Ask what changed in a draft',
      'Set up context paths from your folders',
      'See what fills a persona’s context',
      'Earlier turns, and bookmarks that jump to them',
      'Type @ to attach a project file',
      'Memory controls, and answers about Prose Minion',
      'Selected Text on a message',
      'Bigger reads, a folding rail, and Re-read from file',
      'Search your Dictionary history',
      'Suggested edits you apply',
      'Project Memory',
      'Pinned context',
      'Bookmarks, reactions, and a two-tab rail',
      'Lightbox',
      'Proofread and Craft Flags',
      'Show vs. Tell Playground',
      'Chromatic Palettes',
      'Export a conversation',
      'Personas can read your saved sessions',
      'Prompt caching, with a cache clock',
      'Room for more context',
      'Rewind, edit, and branch',
      'Craft Steering',
      'Topic & Related Lexicon',
      'Welcome to the Workshop beta',
      'Start with an open project folder',
      'Choose a host, then invite guests',
      "Set the room's conversation style",
      'Tools — run them directly, or ask a persona',
      'Agents can work with your project'
    ]);
  });

  /* Every page title after 2.21's five lead pages drops "New:". */
  it('marks only the five lead pages as new', () => {
    renderModal();
    const tags = Array.from({ length: 62 }, (_, index) => {
      fireEvent.click(screen.getByRole('button', { name: `Notice ${index + 1}` }));
      return screen.getByText(new RegExp(`^${index + 1} / 62`)).parentElement?.textContent;
    });
    expect(tags.filter((tag) => tag?.endsWith('· new'))).toEqual(['1 / 62 · new', '2 / 62 · new', '3 / 62 · new', '4 / 62 · new', '5 / 62 · new']);
  });

  it('keeps rewind, edit, and branch as a primer, without the old release note', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 54' }));

    expect(screen.getByText(/54 \/ 62/).parentElement?.textContent).toBe('54 / 62 · primer');
    expect(screen.getByText('Rewind, edit, and branch')).toBeTruthy();
    expect(within(copy()).getByText('Rewind to here')).toBeTruthy();
    expect(within(copy()).getByText('Edit from here')).toBeTruthy();
    expect(within(copy()).getByText('Branch from here')).toBeTruthy();
    expect(within(copy()).getByText('Branch in new tab instead')).toBeTruthy();
    expect(within(copy()).getByText(/excerpt and context\s+always stay as they are now/)).toBeTruthy();
    expect(document.querySelector('.pm-ws-notice-note')).toBeNull();
  });

  it('draws the thread\'s own actions, called out to match the legend', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Notice 54' }));

    const rows = Array.from(document.querySelectorAll('.pm-ws-notice-actions'));
    expect(rows.map((row) => row.querySelector('.pm-ws-notice-actions-caption')?.textContent))
      .toEqual(['Under a reply', 'Under a message you sent']);
    /* Decorative, like a figure's call-outs: the legend carries the meaning. */
    rows.forEach((row) => expect(row.getAttribute('aria-hidden')).toBe('true'));
    const called = Array.from(document.querySelectorAll('.pm-ws-notice-action-called'));
    expect(called.map((node) => node.textContent)).toEqual([
      '1 Rewind to here',
      '3 Branch from here',
      '2 Edit from here'
    ]);
    expect(within(legend()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '1Rewind to here — keep this reply; remove everything after it.',
      '2Edit from here — your message comes back to edit and send again.',
      '3Branch from here — open an unsaved copy in a new Workshop tab.'
    ]);
  });

  it('pages with arrows and dots, disabling next on the last page', () => {
    renderModal();
    const next = screen.getByRole('button', { name: 'Next notice' }) as HTMLButtonElement;
    fireEvent.click(next);
    expect(screen.getByText(/^2 \/ 62/)).toBeTruthy();
    expect(screen.getByText('New: Restraint & Resonance, and Verbs & Vitality')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Notice 57' }));
    expect(screen.getByText(/57 \/ 62/)).toBeTruthy();
    expect(screen.getByText('Welcome to the Workshop beta')).toBeTruthy();
    expect(screen.getByText(/never changes project files on its own/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Notice 58' }));
    expect(screen.getByText(/58 \/ 62/)).toBeTruthy();
    expect(screen.getByText('Start with an open project folder')).toBeTruthy();
    expect(within(copy()).getByText(/Prose Minion Settings/)).toBeTruthy();
    expect(within(copy()).getByText(/individual chapter files/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Notice 62' }));
    expect(screen.getByText('Agents can work with your project')).toBeTruthy();
    expect(screen.getByText(/do not need to attach every file by hand/)).toBeTruthy();
    /* Widgets ship; the browser no longer claims nothing launches. */
    expect(within(copy()).getByText(/opens the widgets that\s+are ready now/)).toBeTruthy();
    expect(within(legend()).getByText(/ready-now widgets open here/)).toBeTruthy();
    expect(next.disabled).toBe(true);
  });

  it('explains host choice, model guidance, conversation settings, and persona-run tools', () => {
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Notice 59' }));
    expect(screen.getByText('Choose a host, then invite guests')).toBeTruthy();
    expect(within(copy()).getByText('Gemini 3.6 Flash')).toBeTruthy();
    expect(within(copy()).getByText('GPT-5.6 Terra')).toBeTruthy();
    expect(within(copy()).getByText('GPT-5.6 Sol')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Notice 60' }));
    expect(within(copy()).getByText(/Conversation Controller/)).toBeTruthy();
    expect(within(copy()).getByText(/About you/)).toBeTruthy();
    expect(within(copy()).getByText(/clickable citation pill/)).toBeTruthy();
    expect(within(copy()).getByText(/do not apply to direct instrument threads/)).toBeTruthy();
    /* The web-research privacy disclosure is shipped copy the comp omits; it
       must survive a design re-pull. */
    expect(within(copy()).getByText(/comfortable sharing/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Notice 61' }));
    expect(screen.getByText('Tools — run them directly, or ask a persona')).toBeTruthy();
    expect(within(copy()).getByText(/specific line, variation, or question/)).toBeTruthy();
  });

  describe('annotated screenshots', () => {
    it('renders the host-resolved screenshot URIs with alt text', () => {
      window.proseMinionAssets = {
        noticeShots: Object.fromEntries(
          WORKSHOP_NOTICE_SHOTS.map((name) => [name, `https://webview.test/${name}.png`])
        )
      };
      renderModal();
      fireEvent.click(screen.getByRole('button', { name: 'Notice 57' }));

      const shots = screen.getAllByRole('img') as HTMLImageElement[];
      expect(shots.length).toBeGreaterThan(0);
      expect(shots.map((img) => img.getAttribute('src'))).toContain(
        'https://webview.test/header-cluster.png'
      );
      /* Every screenshot describes itself — the call-out boxes are decorative. */
      shots.forEach((img) => expect(img.getAttribute('alt')).toBeTruthy());
    });

    it.each([
      ['Notice 1', ['reports-tab-search', 'reports-tab-text-hit']],
      ['Notice 2', ['tools-restraint-verbs', 'restraint-volume-ladder', 'verbs-parked-energy']],
      ['Notice 3', ['settings-max-tokens', 'no-reply-at-limit']],
      ['Notice 4', ['reply-cost-own-key', 'reply-cost-call-table']],
      ['Notice 5', ['launcher-unsaved-sessions', 'tools-technical-descriptions']],
      ['Notice 6', ['saved-reports-list', 'report-batch-card']],
      ['Notice 7', ['create-file-card', 'create-file-created']],
      ['Notice 8', ['draft-edit-card', 'draft-edit-result']],
      ['Notice 9', ['numbered-read-card', 'category-search-sections']],
      ['Notice 10', ['context-rows', 'assistant-whole-file-excerpt']],
      ['Notice 11', ['image-pills-staged', 'image-sent-thumbnails']],
      ['Notice 12', ['theme-toggle-light', 'theme-toggle-high-contrast']],
      ['Notice 13', ['next-prompt-ghost', 'advanced-drawings-next-prompt']],
      ['Notice 14', ['advanced-drawings-next-prompt', 'drawing-in-reply']],
      ['Notice 15', ['session-file-changed']],
      ['Notice 30', ['passage-search-scope', 'passage-search-estimate']],
      ['Notice 31', ['workshop-passage-search-proposal', 'workshop-passage-search-partial']],
      ['Notice 32', ['todo-status-receipt']],
      ['Notice 33', ['history-compare']],
      ['Notice 34', ['context-paths-review']],
      ['Notice 35', ['context-by-part']],
      ['Notice 36', ['earlier-turns-control', 'bookmarks-earlier-in-thread']],
      ['Notice 37', ['composer-at-mention', 'composer-at-mention-pill']],
      ['Notice 38', ['memory-suggest-notes', 'help-read-card']],
      ['Notice 39', ['selected-text-composer', 'selected-text-sent']],
      ['Notice 40', ['multi-file-read-card', 'rail-collapsed']],
      ['Notice 41', ['dictionary-history-search']],
      ['Notice 42', ['reply-edit-offers', 'file-edit-card']],
      ['Notice 43', ['memory-suggested-card', 'memory-sheet-draft']],
      ['Notice 44', ['pinned-context-tab', 'context-pinned-pills']],
      ['Notice 45', ['bookmarks-screen', 'reaction-palette']],
      ['Notice 46', ['lightbox-run-line', 'lightbox-checked-evidence']],
      ['Notice 47', ['draft-edit-menu', 'proofread-refactor-preview']],
      ['Notice 48', ['show-vs-tell-continuum', 'show-vs-tell-kept-variant']],
      ['Notice 49', ['dictionary-palette-switch', 'dictionary-palette-entry']],
      ['Notice 50', ['sessions-menu-export', 'export-transcript-formats']],
      ['Notice 51', ['recall-card-and-reply']],
      ['Notice 52', ['composer-cache-clock', 'reply-cached-badge', 'settings-cache-duration']],
      ['Notice 53', ['attach-menu', 'message-attachment-slots', 'context-intake-meter']],
      ['Notice 55', ['composer-controls', 'tools-craft-steering']],
      ['Notice 56', ['dictionary-topic-switch', 'dictionary-topic-entry']]
    ])('shows the feature screenshots on %s', (dot, names) => {
      window.proseMinionAssets = {
        noticeShots: Object.fromEntries(
          WORKSHOP_NOTICE_SHOTS.map((name) => [name, `https://webview.test/${name}.png`])
        )
      };
      renderModal();
      fireEvent.click(screen.getByRole('button', { name: dot }));

      const shots = screen.getAllByRole('img') as HTMLImageElement[];
      expect(shots.map((img) => img.getAttribute('src'))).toEqual(
        names.map((name) => `https://webview.test/${name}.png`)
      );
      shots.forEach((img) => expect(img.getAttribute('alt')).toBeTruthy());
    });

    it('renders one call-out per legend row, positioned in percentages', () => {
      renderModal();
      fireEvent.click(screen.getByRole('button', { name: 'Notice 59' }));

      const callouts = Array.from(document.querySelectorAll('.pm-ws-notice-callout'));
      expect(callouts).toHaveLength(4);
      expect(callouts.map((node) => node.textContent)).toEqual(['1', '2', '3', '4']);
      expect((callouts[0] as HTMLElement).style.left).toBe('6.4%');
      expect((callouts[0] as HTMLElement).style.width).toBe('18.9%');
      /* Decorative: the legend below the well carries the meaning. */
      callouts.forEach((node) => expect(node.getAttribute('aria-hidden')).toBe('true'));

      const rows = within(legend()).getAllByRole('listitem');
      expect(rows).toHaveLength(4);
      expect(rows[3].textContent).toContain('Invite guest');
    });

    it('survives a host that never stamped the screenshots', () => {
      renderModal();
      fireEvent.click(screen.getByRole('button', { name: 'Notice 57' }));
      const shots = screen.getAllByRole('img') as HTMLImageElement[];
      expect(shots.length).toBeGreaterThan(0);
      shots.forEach((img) => expect(img.getAttribute('src')).toBe(''));
      /* The tour still pages — a missing asset costs a picture, not the box. */
      fireEvent.click(screen.getByRole('button', { name: 'Notice 60' }));
      expect(screen.getByText("Set the room's conversation style")).toBeTruthy();
    });

    /**
     * Deliberate deviation from the comp, fenced so a design re-pull cannot
     * "correct" it back (PR #94 review, Bria). The comp sizes these two shots
     * 216/400px, at which they do not both fit the media well — and this page
     * points at two SEPARATE places, so pushing the second below a scroll is
     * the one outcome the pictures exist to prevent.
     */
    it('keeps the setup page narrow enough that both shots fit without scrolling', () => {
      renderModal();
      fireEvent.click(screen.getByRole('button', { name: 'Notice 58' }));

      const figures = Array.from(
        document.querySelectorAll('.pm-ws-notice-figure')
      ) as HTMLElement[];
      expect(figures.map((figure) => figure.style.maxWidth)).toEqual(['180px', '340px']);

      /* The declared ratios are what turn those widths into heights — the
         cropped shot has an absolutely-positioned image and would otherwise
         collapse to nothing. 180×(1217/797) + 340×(446/882) ≈ 447px, inside the
         well's room in the fixed-height box (2.19 design patches, item 6). */
      expect(figures.map((figure) => figure.style.getPropertyValue('--pm-notice-ratio'))).toEqual([
        '797 / 1217',
        '882 / 446'
      ]);
    });

    /* jsdom lays nothing out, so the rule is read from the stylesheet. A column
       that scrolls must not center with `justify-content`: the overflow goes
       above the scroll origin, and a short editor pane cut off the first
       call-out (PR #334 review). Auto margins center only the spare room. */
    it('centers the media with auto margins, so shots taller than the well start at its top', () => {
      const css = fs.readFileSync(
        path.resolve(__dirname, '../../../../../presentation/webview/styles/workshop/session.css'),
        'utf8'
      );
      const rule = (selector: string): string => {
        const start = css.indexOf(`[data-pm-surface="workshop"] ${selector} {`);
        expect(start).toBeGreaterThanOrEqual(0);
        return css.slice(start, css.indexOf('}', start));
      };
      const media = rule('.pm-ws-notice-media');
      expect(media).toContain('overflow: auto');
      expect(media).not.toMatch(/justify-content/);
      expect(rule('.pm-ws-notice-media > :first-child')).toContain('margin-top: auto');
      expect(rule('.pm-ws-notice-media > :last-child')).toContain('margin-bottom: auto');
    });

    /* Okey, 2.19 design patches item 6: the box keeps one height on every
       notice, so the arrows never move under the pointer. */
    it('sizes the box by the dialog, never by the notice on screen', () => {
      const css = fs.readFileSync(
        path.resolve(__dirname, '../../../../../presentation/webview/styles/workshop/session.css'),
        'utf8'
      );
      const rule = (selector: string): string => {
        const start = css.indexOf(`[data-pm-surface="workshop"] ${selector} {`);
        expect(start).toBeGreaterThanOrEqual(0);
        return css.slice(start, css.indexOf('}', start));
      };
      expect(rule('.pm-ws-notice-modal')).toMatch(/\bheight: min\(760px, 92vh\)/);
      expect(rule('.pm-ws-notice-modal')).toContain('overflow: hidden');
      expect(rule('.pm-ws-notice-body')).toContain('min-height: 0');
      expect(rule('.pm-ws-notice-media')).not.toMatch(/max-height/);
    });

    it('shows the Conversation Controller tabs as three captioned thumbnails', () => {
      renderModal();
      fireEvent.click(screen.getByRole('button', { name: 'Notice 60' }));

      const captions = Array.from(document.querySelectorAll('.pm-ws-notice-thumb figcaption'));
      expect(captions.map((node) => node.textContent)).toEqual([
        'Behavior',
        'About you',
        'Advanced'
      ]);
    });
  });

  describe('project-configuration guide', () => {
    it('is reachable from the setup notice and returns to the same page', () => {
      renderModal();
      fireEvent.click(screen.getByRole('button', { name: 'Notice 58' }));

      fireEvent.click(screen.getByRole('button', { name: /How to configure your project/ }));

      const guide = screen.getByRole('dialog', { name: 'How to configure your project' });
      expect(within(guide).getByText('Suggest from my folders')).toBeTruthy();
      /* Full-surface: the notice steps aside rather than stacking. */
      expect(screen.queryByText('Start with an open project folder')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /Back to the tour/ }));
      expect(screen.getByText(/58 \/ 62/)).toBeTruthy();
      expect(screen.getByText('Start with an open project folder')).toBeTruthy();
    });

    it('is reachable from the agents notice and returns to the LAST page', () => {
      renderModal();
      fireEvent.click(screen.getByRole('button', { name: 'Notice 62' }));

      fireEvent.click(screen.getByRole('button', { name: /Context Resource Paths/ }));
      expect(screen.getByRole('dialog', { name: 'How to configure your project' })).toBeTruthy();

      /* The boundary page is where an index-reset or PAGES.length - 1 off-by-one
         hides while passing on an interior page (PR #94 review, Cal). */
      fireEvent.click(screen.getByRole('button', { name: /Back to the tour/ }));
      expect(screen.getByText(/62 \/ 62/)).toBeTruthy();
      expect(screen.getByText('Agents can work with your project')).toBeTruthy();
      const next = screen.getByRole('button', { name: 'Next notice' }) as HTMLButtonElement;
      expect(next.disabled).toBe(true);
    });

    /**
     * The guide-link sentence had a "Locations ." spacing bug that only a
     * full-textContent assertion catches — a loose regex on the button name
     * passes either way (PR #94 review, Cal/Parker).
     */
    it('renders the guide-link sentences with correct spacing and punctuation', () => {
      renderModal();

      fireEvent.click(screen.getByRole('button', { name: 'Notice 58' }));
      expect(document.querySelector('.pm-ws-notice-guide-note')?.textContent).toBe(
        'Then follow How to configure your project for the whole walkthrough.'
      );

      fireEvent.click(screen.getByRole('button', { name: 'Notice 62' }));
      expect(document.querySelector('.pm-ws-notice-guide-note')?.textContent).toBe(
        'Project-file reading depends on the paths set in Context Resource Paths.'
      );
    });

    it('keeps "Don\'t show again" checked across a trip through the guide', () => {
      const { onDismiss } = renderModal();
      fireEvent.click(screen.getByRole('checkbox'));
      fireEvent.click(screen.getByRole('button', { name: 'Notice 58' }));

      fireEvent.click(screen.getByRole('button', { name: /How to configure your project/ }));
      fireEvent.click(screen.getByRole('button', { name: /Back to the tour/ }));

      expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('true');
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
      expect(onDismiss).toHaveBeenCalledWith(true);
    });

    it('closes on Escape without touching the notice dismissal', () => {
      const { onClose, onDismiss } = renderModal();
      fireEvent.click(screen.getByRole('button', { name: 'Notice 58' }));
      fireEvent.click(screen.getByRole('button', { name: /How to configure your project/ }));

      fireEvent.keyDown(window, { key: 'Escape' });

      expect(screen.queryByRole('dialog', { name: 'How to configure your project' })).toBeNull();
      expect(screen.getByText('Start with an open project folder')).toBeTruthy();
      expect(onClose).not.toHaveBeenCalled();
      expect(onDismiss).not.toHaveBeenCalled();
    });

    /**
     * The notice shell and the guide each manage focus. React flushes every
     * effect cleanup before any setup, so the closing overlay used to hand page
     * focus back before the opening one captured it — focus visibly left the
     * dialog on each trip and the return target was corrupted (PR #94 review,
     * Sam). Focus must stay inside the overlays for the whole round trip, and
     * come back to the real opener only at the end.
     */
    it('never hands focus back to the page mid-handoff', async () => {
      const opener = document.createElement('button');
      opener.textContent = 'Open the Workshop';
      document.body.appendChild(opener);
      opener.focus();
      const openerFocus = jest.spyOn(opener, 'focus');

      const { unmount } = render(
        <WorkshopNoticeModal open onClose={jest.fn()} onDismiss={jest.fn()} />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Notice 58' }));

      fireEvent.click(screen.getByRole('button', { name: /How to configure your project/ }));
      await Promise.resolve();
      expect(openerFocus).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /Back to the tour/ }));

      fireEvent.click(screen.getByRole('button', { name: /Back to the tour/ }));
      await Promise.resolve();
      expect(openerFocus).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close notices' }));

      /* Only when the last overlay goes away does the page get focus back. */
      unmount();
      await Promise.resolve();
      expect(openerFocus).toHaveBeenCalledTimes(1);

      opener.remove();
    });
  });

  it('dismisses WITHOUT recording when the checkbox is unchecked', () => {
    const { onDismiss } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledWith(false);
  });

  it('dismisses WITH recording when "Don\'t show again" is checked', () => {
    const { onDismiss } = renderModal();
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(checkbox.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledWith(true);
  });

  it('plain close invokes onClose and never records a dismissal', () => {
    const { onClose, onDismiss } = renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Close notices' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
