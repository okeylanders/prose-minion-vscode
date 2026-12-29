import { spokenAt, spokenText } from '@/application/services/readAloud/spokenText';

const said = (passage: string) => spokenText(passage).text;

it.each([
  ['front matter and headings', '---\ntitle: Hall\n---\n# The *Long* Hall #\n\nAlice walked.', 'The Long Hall\n\nAlice walked.'],
  ['a heading’s underline', 'The Hall\n===\n\nAlice walked.', 'The Hall\n\nAlice walked.'],
  ['emphasis, kept off words that hold a mark', 'She _ran_ and **ran**. It was snake_case, 3 * 4.', 'She ran and ran. It was snake_case, 3 * 4.'],
  ['a writer’s own bracket, which a voice might act out', '“Curiouser [sic]!” cried Alice.', '“Curiouser sic!” cried Alice.'],
  ['links, images and footnotes', 'To [the door](http://a.b/c "t").[^1] ![a rabbit](r.png)\n\n[^1]: A note.', 'To the door.'],
  ['a link’s definition inside a paragraph', 'Alice sat.\n[door]: http://a.b', 'Alice sat.\n'.trim()],
  ['code blocks and comments', 'Alice sat.\n\n```\nno\n```\n\n<!-- cut this -->\n\nShe rose.', 'Alice sat.\n\nShe rose.'],
  ['words set as code in a sentence', 'The sign read `EAT ME` twice.', 'The sign read EAT ME twice.'],
  ['quotes, lists and breaks', '> A *bold*\n> stroke\n\n- one\n- two\n\n***\n\nDone.', 'A bold\nstroke\n\none\n\ntwo\n\nDone.'],
  ['an escaped mark', 'Five stars\\*, said Alice.', 'Five stars, said Alice.'],
  ['characters written by name or number', 'Caf&eacute;&nbsp;&mdash; &#8220;Oh&#x2026;&#8221; &amp; &nosuch;', 'Café — “Oh…” & &nosuch;'],
  ['a bracket written by number, as a written one', 'He read &#91;whispers&#x5D; Alice.', 'He read whispers Alice.'],
  ['a scene that opens at a break', '---\n\nAlice fell down the hole.\n\n---\n\nShe landed softly.', 'Alice fell down the hole.\n\nShe landed softly.'],
  ['one scene between two breaks', '---\nAlice fell down the hole. She fell a long way.\n\n---', 'Alice fell down the hole. She fell a long way.'],
  ['front matter with lists, and prose after it', '---\ntitle: "Down"\ntags:\n  - hole\n- rabbit\n# draft\npoint of view: Alice\n---\n\nAlice fell.', 'Alice fell.'],
  ['front matter that opens with a comment or a blank line', '---\n# draft\n\ntitle: Down\n---\nAlice fell.', 'Alice fell.'],
  ['a heading after a scene break', '---\n# Down\n\nAlice fell.\n\n---', 'Down\n\nAlice fell.'],
  ['messages with a name in brackets', '[Alice]: I shall be late.\n\n[Rabbit]: Yes.\n\n> [Alice]: Ok', 'Alice: I shall be late.\n\nRabbit: Yes.\n\nAlice: Ok'],
  ['no real definitions', 'Alice sat.\n\n[a]: http://a.b "The title"\n[b]: <c d>\n[c]: ./notes/one\n[d]: door.md\n[e]: #hall', 'Alice sat.'],
  ['a year that opens a paragraph', '1865. It was a hot year.\n\n1866. So was that.\n\n42) A door.', '1865. It was a hot year.\n\n1866. So was that.\n\n42) A door.'],
  ['a numbered list without its numbers', '1. Drink me.\n2. Eat me.\n\nThen she ran.', 'Drink me.\n\nEat me.\n\nThen she ran.'],
  ['a sum with stars', 'It was 2*3*4 or 2**3, *not* **24** or 24*.', 'It was 2*3*4 or 2**3, not 24 or 24.'],
  ['addresses written in the prose', 'Write to alice@tea.party or see www.rabbit.hole. Not [this](http://a.b) or <http://c.d>.', 'Write to alice@tea.party or see www.rabbit.hole. Not this or .'],
  ['nothing for a line that only holds space open', 'Alice sat.\n\n&nbsp;\n\nShe rose.', 'Alice sat.\n\nShe rose.'],
  ['indented prose', '    Alice was tired.', '    Alice was tired.'],
  ['plain prose, untouched', '“Oh dear — oh dear!” It’s late…\r\nHe ran.', '“Oh dear — oh dear!” It’s late…\nHe ran.']
])('says %s', (_name, passage, spoken) => {
  expect(said(passage)).toBe(spoken);
});

it('says nothing of a passage that is all code', () => {
  expect(said('```\nlet a = 1;\n```')).toBe('');
});

it('remembers where every kept stretch stood', () => {
  const passage = '# The _Hall_\n\n> “Curiouser,” [said](http://a.b) *Alice*.\n> She ran.\n\n- one `two`';
  const { text, stretches } = spokenText(passage);
  expect(text).toBe('The Hall\n\n“Curiouser,” said Alice.\nShe ran.\n\none two');
  for (const { at, source, length } of stretches) {
    expect(text.slice(at, at + length)).toBe(passage.slice(source, source + length));
  }
});

it('finds a place on either side of a character written by name', () => {
  const passage = 'Alice&mdash;*so tired.*';
  const spoken = spokenText(passage);
  expect(spoken.text).toBe('Alice—so tired.');
  expect(['A', '&', 'dash', 'so', 'tired'].map(word => spokenAt(spoken, passage.indexOf(word)))).toEqual([0, 5, 5, 6, 9]);
  expect(spoken.italics.map(({ start, end }) => spoken.text.slice(start, end))).toEqual(['so tired.']);
});

it('keeps every place through a scene break, a message and a year', () => {
  const passage = '---\n\n[Alice]: *Late again!*\n\n1865. The end.';
  const spoken = spokenText(passage);
  expect(spoken.text).toBe('Alice: Late again!\n\n1865. The end.');
  for (const word of ['Alice', 'Late', '1865', 'end']) { expect(spokenAt(spoken, passage.indexOf(word))).toBe(spoken.text.indexOf(word)); }
});
