import type { WorkshopSessionTopics, WorkshopTurn } from '@messages';
import {
  workshopNameDraftLanded,
  workshopNameDraftOpened,
  workshopNameDraftSettled,
  workshopNameDraftTyped,
  workshopNameDraftUndone,
  workshopNameDraftUsed,
  workshopNameKeyTouches,
  workshopNameLine,
  workshopTopicsDraftAsked,
  workshopTopicsDraftLanded,
  workshopTopicsDraftSettled,
  workshopTopicsLine,
  workshopTopicsOfferKept,
  workshopTopicsOfferUsed,
  workshopTopicsOpened,
  workshopTopicsTyped,
  workshopTurnsHoldExchange
} from '@utils/workshop/workshopSessionDraftSheet';

const DEFAULT = 'alice-ch3.md - Jill - Nov 4, 2026';
const DRAFTED = 'alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026';
const helper = (text: string, turnCount = 4): WorkshopSessionTopics => ({ text, by: 'helper', turnCount, writtenAt: '2026-11-05T08:00:00.000Z' });
const mine = (text: string): WorkshopSessionTopics => ({ text, by: 'writer', turnCount: 4, writtenAt: '2026-11-05T08:00:00.000Z' });

describe('the name line (design "The name line")', () => {
  it('lands in an untouched field, with Undo back to the default and Use it forward again', () => {
    const landed = workshopNameDraftLanded(workshopNameDraftOpened(DEFAULT, true), DRAFTED);
    expect(landed.value).toBe(DRAFTED);
    expect(workshopNameLine(landed)).toEqual(expect.objectContaining({ kind: 'landed', words: 'Name suggested by the helper.', control: 'Undo' }));
    const undone = workshopNameDraftUndone(landed);
    expect(undone.value).toBe(DEFAULT);
    expect(workshopNameLine(undone)).toEqual(expect.objectContaining({ kind: 'offered', name: DRAFTED, control: 'Use it' }));
    expect(workshopNameDraftUsed(undone).value).toBe(DRAFTED);
  });

  it('is offered beside a field the writer touched, which keeps its text', () => {
    const typed = workshopNameDraftTyped(workshopNameDraftOpened(DEFAULT, true), 'Rabbit watch');
    const offered = workshopNameDraftLanded(typed, DRAFTED);
    expect(offered.value).toBe('Rabbit watch');
    expect(workshopNameLine(offered)).toEqual(expect.objectContaining({ kind: 'offered', words: 'Suggested:', name: DRAFTED }));
  });

  it('says it is suggesting, then nothing when no name came back', () => {
    const drafting = workshopNameDraftOpened(DEFAULT, true);
    expect(workshopNameLine(drafting)).toEqual({ kind: 'drafting', words: 'Suggesting a name…' });
    expect(workshopNameLine(workshopNameDraftSettled(drafting))).toEqual({ kind: 'none' });
    expect(workshopNameLine(workshopNameDraftOpened(DEFAULT, false))).toEqual({ kind: 'none' });
  });

  it('counts a typing key as touching, and Tab, Enter and Escape as not (design Q2)', () => {
    expect(['a', 'Backspace', 'ArrowLeft'].every(workshopNameKeyTouches)).toBe(true);
    expect(['Tab', 'Enter', 'Escape'].some(workshopNameKeyTouches)).toBe(false);
  });
});

describe('the topics field (design "Summary")', () => {
  it('lands a draft in an empty box, saying the helper drafted it', () => {
    const landed = workshopTopicsDraftLanded(workshopTopicsOpened(undefined, true), helper('The watch.'));
    expect(landed.text).toBe('The watch.');
    expect(workshopTopicsLine(landed, 4)).toEqual(expect.objectContaining({ words: 'Drafted by the helper.', control: 'draft-again' }));
  });

  it('never writes over the writer\'s words: the draft is offered, Use this draft takes it, Keep mine drops it', () => {
    const offered = workshopTopicsDraftLanded(workshopTopicsDraftAsked(workshopTopicsOpened(mine('Mine.'))), helper('Theirs.'));
    expect(offered.text).toBe('Mine.');
    expect(offered.offer?.text).toBe('Theirs.');
    expect(workshopTopicsOfferUsed(offered).text).toBe('Theirs.');
    expect(workshopTopicsLine(workshopTopicsOfferUsed(offered), 4).words).toBe('Drafted by the helper.');
    const kept = workshopTopicsOfferKept(offered);
    expect(kept.text).toBe('Mine.');
    expect(kept.offer).toBeUndefined();
  });

  it('makes a helper\'s draft the writer\'s once edited by one character', () => {
    const edited = workshopTopicsTyped(workshopTopicsOpened(helper('The watch.')), 'The watch!');
    expect(workshopTopicsLine(edited, 4)).toEqual(expect.objectContaining({ words: 'Written by you.', control: 'suggest' }));
  });

  it('clears a helper\'s text for Draft again, and brings it back when the call fails', () => {
    const asked = workshopTopicsDraftAsked(workshopTopicsOpened(helper('Old draft.')));
    expect(asked.text).toBe('');
    expect(workshopTopicsLine(asked, 4)).toEqual(expect.objectContaining({ placeholder: 'Drafting topics…' }));
    const failed = workshopTopicsDraftSettled(asked, 'failed');
    expect(failed.text).toBe('Old draft.');
    expect(workshopTopicsLine(failed, 4)).toEqual(expect.objectContaining({ words: 'Couldn’t draft the topics.', control: 'try-again' }));
  });

  it('replaces a helper\'s own text in place when Draft again lands', () => {
    const landed = workshopTopicsDraftLanded(workshopTopicsDraftAsked(workshopTopicsOpened(helper('Old.'))), helper('New.', 9));
    expect(landed.text).toBe('New.');
    expect(landed.offer).toBeUndefined();
  });

  it('says a named room\'s machine topics have aged, and the reason when there is nothing to draft from', () => {
    expect(workshopTopicsLine(workshopTopicsOpened(helper('The watch.', 14)), 23).words).toBe('Drafted by the helper at 14 turns. 9 turns since.');
    const nothing = workshopTopicsDraftSettled(workshopTopicsOpened(undefined, true), 'nothing-to-draft');
    const line = workshopTopicsLine(nothing, 1);
    expect(line.words).toMatch(/^Nothing to draft from yet/);
    expect(line.control).toBe('suggest');
  });

  it('shows no line but Suggest a draft for an empty box with drafts off', () => {
    const off = workshopTopicsDraftSettled(workshopTopicsOpened(undefined, true), 'off');
    expect(workshopTopicsLine(off, 4)).toEqual({ control: 'suggest', placeholder: 'What was this session about? Optional.' });
  });
});

describe('workshopTurnsHoldExchange (design state 8)', () => {
  it('needs a writer message and a persona reply', () => {
    const writer: WorkshopTurn = {
      id: 'question', timestamp: 1, excerptVersion: 1, role: 'user', kind: 'message', participant: 'writer',
      artifact: 'persona_message', content: 'Does the fall land?'
    };
    const reply: WorkshopTurn = { ...writer, id: 'reply', role: 'assistant', participant: 'host', content: 'It does.' };
    expect(workshopTurnsHoldExchange([writer, reply])).toBe(true);
    expect(workshopTurnsHoldExchange([writer])).toBe(false);
    expect(workshopTurnsHoldExchange([reply, { ...writer, kind: 'divider', artifact: 'session_start' }])).toBe(false);
  });

  it('uses the full room’s status when the public exchange has scrolled out of the thread', () => {
    expect(workshopTurnsHoldExchange([], 'ready')).toBe(true);
    expect(workshopTurnsHoldExchange([], 'private-only')).toBe(false);
  });
});
