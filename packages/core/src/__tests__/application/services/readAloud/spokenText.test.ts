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
