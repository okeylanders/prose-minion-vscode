import { findWorkshopChatTurns, workshopFindTurnText } from '@/application/services/workshop/transcript/WorkshopFindInChat';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { isWorkshopFindQueryLengthValid } from '@shared/utils/workshopFindTextRuns';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { fixtureTurn, representativeRoom, writerTurn } from './workshopTranscriptFixtures';

describe('Find in Chat over authored message text', () => {
  it('searches a committed ledger in thread order, including each part of one reply, without changing the room or its log', () => {
    const room = new ScriptedWorkshopRoom().start();
    const host = room.hostMessage('A café sign at the corner.', {
      reply: 'I keep returning to the **café** corner.\n<prose-minion-split/>\nOn the other side, the [CAFE](https://hidden.invalid/cafe) door opens.',
      attachment: { label: 'cafe-attachment.txt', content: 'A hidden cafe in the file.' }
    });
    expect(host.replyPartStarts).toHaveLength(1);
    room.inviteGuest('margot', 'Will you join us?');
    const guest = room.guestMessage('margot', 'How does it read?', { reply: 'The cafe feels familiar.' });
    const before = room.session.readRoomLedger();
    const log = [...room.log];
    const writer = before.find(turn => turn.role === 'user' && turn.content.includes('café'))!;
    expect(findWorkshopChatTurns(before, 'CaFÉ')).toEqual({
      hits: [{ turnId: writer.id, matchCount: 1 }, { turnId: host.id, matchCount: 2 }, { turnId: guest.id, matchCount: 1 }],
      truncated: false
    });
    expect(findWorkshopChatTurns(before, 'corner. On')).toEqual({ hits: [], truncated: false });
    expect(room.session.readRoomLedger()).toEqual(before);
    expect(room.log).toEqual(log);
  });

  it('searches visible text within blocks and keeps Markdown destinations, attributes, and hidden content out', () => {
    const reply = fixtureTurn('reply', { content: [
      'Choose **blue** [sky](https://dest.invalid/secret "private-title") &amp; clouds with `x + y`.',
      '',
      '<span hidden>secret-hidden</span><script>secret-script</script><i title="secret-attribute">sun</i>',
      '',
      '![secret-alt](https://dest.invalid/image)',
      '',
      'First line', 'Second line', '',
      '| One | Two |', '| --- | --- |', '| red | green |'
    ].join('\n') });
    expect(workshopFindTurnText(reply)).toEqual([
      'Choose blue sky & clouds with x + y.', 'sun', 'First line', 'Second line', 'One', 'Two', 'red', 'green'
    ]);
    for (const query of ['secret', 'dest.invalid', 'private-title', 'line Second', 'red green']) {
      expect(findWorkshopChatTurns([reply], query).hits).toEqual([]);
    }
    expect(findWorkshopChatTurns([reply], 'blue sky & clouds').hits).toEqual([{ turnId: 'reply', matchCount: 1 }]);
    const literal = writerTurn('writer', { content: '[blue](literal-target)' });
    expect(workshopFindTurnText(literal)).toEqual(['[blue](literal-target)']);
    expect(findWorkshopChatTurns([literal], 'literal-target').hits).toHaveLength(1);
  });

  it('excludes discarded HTML bodies while retaining visible fallbacks of stripped wrappers', () => {
    for (const tag of ['xmp', 'plaintext', 'noscript', 'foreignobject', 'mi', 'selectedcontent', 'script', 'template']) {
      const turn = fixtureTurn('raw', { content: `<${tag}>hidden-corpus</${tag}>` });
      expect(findWorkshopChatTurns([turn], 'hidden-corpus').hits).toEqual([]);
    }
    const visible = fixtureTurn('raw', { content: '<form hidden><b>visible fallback</b></form>\n\n<faded-box hidden>visible fallback</faded-box>' });
    expect(findWorkshopChatTurns([visible], 'visible fallback').hits).toEqual([{ turnId: 'raw', matchCount: 2 }]);
  });

  it('follows transcript admission, includes private writer messages, and omits tools, attachments, controls and synthetic turns', () => {
    const room = representativeRoom();
    const included = room.filter(turn => workshopFindTurnText(turn).length > 0).map(turn => turn.id);
    expect(included).toEqual(['u-1', 'a-1', 'u-2', 'a-2', 'u-4']);
    for (const hidden of ['chapter-3.md', 'Dock history', 'example.org', 'FULL DICTIONARY', 'secret-notes', 'Report body.', 'Gesture Playground']) {
      expect(findWorkshopChatTurns(room, hidden).hits).toEqual([]);
    }
    const receipt = fixtureTurn('receipt', { content: 'Synthetic confirmation.', editOfferAnswer: { sourceTurnId: 'a-1', kind: 'fixes', outcome: 'none', why: 'No change needed.' } });
    expect(workshopFindTurnText(receipt)).toEqual([]);
  });

  it('counts non-overlapping literal occurrences, including case and composed or decomposed accents', () => {
    const words = [writerTurn('one', { content: 'Cafe\u0301 CAFÉ café. (.*) (.*) aaaa' })];
    for (const [query, matchCount] of [['cafe', 3], ['.*', 2], ['aa', 2]] as const) {
      expect(findWorkshopChatTurns(words, query)).toEqual({ hits: [{ turnId: 'one', matchCount }], truncated: false });
    }
    expect(findWorkshopChatTurns(words, '  \t ')).toEqual({ hits: [], truncated: false });
  });

  it('accepts 200 Unicode code points, including supplementary characters, and declines longer input', () => {
    const { queryCharacters } = PROMPT_BUDGETS.workshopFindInChat;
    expect(queryCharacters).toBe(200);
    const emoji = '🐇'.repeat(queryCharacters);
    const turn = writerTurn('emoji', { content: emoji });
    expect(isWorkshopFindQueryLengthValid(emoji)).toBe(true);
    expect(isWorkshopFindQueryLengthValid(emoji + 'a')).toBe(false);
    expect(findWorkshopChatTurns([turn], emoji).hits).toHaveLength(1);
    expect(findWorkshopChatTurns([turn], emoji + 'a').hits).toEqual([]);
  });

  it('reports truncation only on a further matching turn and stops the walk at that turn', () => {
    const { matchingTurns } = PROMPT_BUDGETS.workshopFindInChat;
    expect(matchingTurns).toBe(200);
    const matches = Array.from({ length: matchingTurns }, (_, i) => writerTurn(String(i), { content: 'tea tea' }));
    const other = writerTurn('other', { content: 'coffee' });
    const exact = findWorkshopChatTurns([...matches, other], 'tea');
    expect(exact).toEqual({ hits: matches.map(turn => ({ turnId: turn.id, matchCount: 2 })), truncated: false });
    const last = Object.defineProperty(writerTurn('last'), 'content', { get: () => { throw new Error('Read beyond first omitted match'); } });
    expect(findWorkshopChatTurns([...matches, other, matches[0], last], 'tea')).toEqual({ hits: exact.hits, truncated: true });
  });
});
