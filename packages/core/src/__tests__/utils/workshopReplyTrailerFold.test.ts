/**
 * A misspelled trailer tag is a drop of its kind (ADR 2026-12-04 D3, #71
 * H10): a marker whose name folds to a trailer's (case, `-`, `_` and a
 * leading `prose-minion` set aside) counts at the tail as that kind's
 * `malformed`, is removed from the bubble, and never becomes a card. In the
 * middle of prose it stays the writer's text, and never swallows the real
 * trailers after it.
 */

import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { findWorkshopReplyTrailerFramesFolded, foldWorkshopTrailerTagName } from '@/utils/workshopReplyTrailerFrames';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';

const INSIDE = '\n<question>Where does the light come from?</question>\n<excerpt/>\n';
const PROSE = 'Alice looked up at the glasshouse roof.';
const read = (reply: string) => extractWorkshopReplyControls(reply, { memoryOpen: true, reactions: { open: true, hasTarget: true } });

describe('the fold (ADR 2026-12-04 D3)', () => {
  it('folds case, hyphens, underscores and the prose-minion prefix', () => {
    expect(foldWorkshopTrailerTagName('prose-minion-passage-search')).toBe('passagesearch');
    expect(foldWorkshopTrailerTagName('Prose_Minion_Passage-Search')).toBe('passagesearch');
    expect(foldWorkshopTrailerTagName('passage-search')).toBe('passagesearch');
    expect(foldWorkshopTrailerTagName('prose-minion-goto-turn')).toBe('gototurn');
  });

  it.each([
    ['an underscore', '<prose-minion-passage_search>', '</prose-minion-passage_search>'],
    ['no prefix', '<passage-search>', '</passage-search>'],
    ['mixed case', '<Prose-Minion-PassageSearch>', '</Prose-Minion-PassageSearch>'],
    ['a misspelled closing tag only', '<prose-minion-passage-search>', '</passage_search>']
  ])('reads a passage search with %s at the tail as malformed, removed from the bubble', (_form, open, close) => {
    const controls = read(`${PROSE}\n\n${open}${INSIDE}${close}`);
    expect(controls.rest).toBe(PROSE);
    expect(controls.trailers.passageSearch).toBe(true);
    expect(controls.passageSearch?.request).toBeUndefined();
    expect(controls.passageSearch?.rejections).toEqual(['malformed:tag']);
  });

  it('never decodes a folded frame, however well formed its inside', () => {
    const controls = read(`<passage-search>${INSIDE}</passage-search>`);
    expect(controls.passageSearch?.request).toBeUndefined();
  });

  it('reads every kind it folds: a go-to link, a memory note and a reaction', () => {
    const controls = read([
      PROSE,
      '<prose-minion-goto-turn>current@room-1/turn-3</prose-minion-goto-turn>',
      '<memory_proposal><kind>fact</kind></memory_proposal>',
      '<prose_minion_reaction>heart</prose_minion_reaction>'
    ].join('\n\n'));
    expect(controls.rest).toBe(PROSE);
    expect(controls.goTo).toEqual({ rejections: ['malformed'] });
    expect(controls.memory).toEqual({ kind: 'frames', proposals: [], rejections: ['malformed:tag'] });
    expect(controls.reaction?.reaction).toBeUndefined();
  });

  it('keeps a folded name in the middle of prose as text', () => {
    const reply = `I could send a <passage-search> for that, or you could read on.\n\nWhat do you think?`;
    const controls = read(reply);
    expect(controls.rest).toBe(reply);
    expect(controls.passageSearch).toBeUndefined();
    expect(controls.trailers.passageSearch).toBeUndefined();
  });

  it('never lets an unclosed folded name in prose swallow the real trailer after it', () => {
    const reply = `Mention <passage-search> here.\n\n<prose-minion-reaction>heart</prose-minion-reaction>`;
    const controls = read(reply);
    expect(controls.rest).toBe('Mention <passage-search> here.');
    expect(controls.reaction?.reaction).toBe('heart');
    expect(controls.passageSearch).toBeUndefined();
  });

  it('marks only folded frames as misspelled, with their markers', () => {
    const reply = `${PROSE}\n\n<passage-search>${INSIDE}</passage-search>\n<prose-minion-reaction>heart</prose-minion-reaction>`;
    const frames = findWorkshopReplyTrailerFramesFolded(reply, ['prose-minion-passage-search', 'prose-minion-reaction']);
    expect(frames.map((frame) => [frame.tag, frame.misspelled === true])).toEqual([
      ['prose-minion-passage-search', true],
      ['prose-minion-reaction', false]
    ]);
    expect(frames[0].foldedMarkers).toHaveLength(2);
  });

  it('keeps a real trailer whose body holds a tag-like word: the word is the frame\'s text, never a frame (PR #417 P3-1)', () => {
    // A passage search whose question quotes a reaction tag, and one quoting a misspelled passage-search tag.
    for (const word of ['<reaction>heart</reaction>', '<passage_search>', '<prose_minion_reaction id="x">']) {
      const reply = `${PROSE}\n\n<prose-minion-passage-search>\n<question>Where does Alice write ${word}?</question>\n<excerpt/>\n</prose-minion-passage-search>`;
      const frames = findWorkshopReplyTrailerFramesFolded(reply, ['prose-minion-passage-search', 'prose-minion-reaction']);
      expect(frames).toHaveLength(1);
      expect(frames[0]).toMatchObject({ tag: 'prose-minion-passage-search', closed: true });
      expect(frames[0].misspelled).toBeUndefined();
      expect(frames[0].nested).toBe(false);
      expect(frames[0].malformedTag).toBeUndefined();
    }
    // The frame's own misspelled closing tag still closes it, and still counts as misspelled.
    const misclosed = findWorkshopReplyTrailerFramesFolded(`${PROSE}\n\n<prose-minion-passage-search>${INSIDE}</passage_search>`, ['prose-minion-passage-search']);
    expect(misclosed).toEqual([expect.objectContaining({ closed: true, misspelled: true, malformedTag: true })]);
  });

  it('leaves a name that folds to no trailer alone', () => {
    const reply = `${PROSE}\n\n<search>light</search>`;
    expect(read(reply).rest).toBe(reply);
  });
});

describe('a misspelled frame is counted once, through completion (H10)', () => {
  it('records a reply of only a folded passage search as one malformed drop', () => {
    const scripted = new ScriptedWorkshopRoom().start('Alice was beginning to get very tired of sitting by her sister on the bank.');
    const reply = scripted.hostMessage('Find the light.', { reply: `<passage-search>${INSIDE}</passage-search>` });
    expect(reply.passageSearchRequest).toBeUndefined();
    expect(reply.trailerOutcomes?.passageSearch).toEqual({ cards: 0, dropped: [{ reason: 'malformed', count: 1 }] });
    expect(reply.content).toBe('Replied without a message.');
  });
});
