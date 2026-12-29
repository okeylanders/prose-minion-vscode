import { resolveWorkshopReplyReadAloud, settleWorkshopReplyReadAloud } from '@/application/services/workshop/readAloud/WorkshopReplyReadAloud';
import { describeReadAloudText, readAloudTextSha256, readWorkshopReadAloudPlace, unchangedReadAloudPassage } from '@/application/services/workshop/readAloud/WorkshopReadAloudPassage';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { WORKSHOP_READ_ALOUD_TAG as tag } from '@/utils/workshopReplyReadAloud';
import type { WorkshopExcerpt } from '@messages';

const CHAPTER = 'Alice sat.\r\nDown, down, down.\r\nWould the fall never end?\r\n"Curious," said Alice.\r\n';
const excerpt: WorkshopExcerpt = { text: 'Alice sat.\nDown, down, down.\nAlice sat.', version: 1, pinnedAt: 1,
  source: { kind: 'editor-selection', sourceUri: 'file:///ws/alice/03.md', relativePath: 'alice/03.md', startLine: 10, endLine: 12 } };

function sources(text = CHAPTER) {
  const resolve = jest.fn(async (..._asked: unknown[]) => ({ kind: 'files' as const, leftOut: [], files: [
    { identity: 'a', displayPath: 'alice/03.md', absolutePath: '/ws/alice/03.md', text, lineOffset: 0, lines: 'document' as const }] }));
  return { resolve, files: { resolve } as never, excerpt: () => excerpt as WorkshopExcerpt | undefined, signal: new AbortController().signal };
}
const ask = (inner: string) => `Listen.\n<${tag}>${inner}</${tag}>`;
const file = '<path group="chapters">alice/03.md</path>';
const settled = async (inner: string, from: ReturnType<typeof sources> = sources()) => {
  const reply = ask(inner);
  return settleWorkshopReplyReadAloud(extractWorkshopReplyControls(reply, { memoryOpen: false }).readAloud!, await resolveWorkshopReplyReadAloud(reply, from), true);
};

it('keeps a place, counts and a fingerprint, and never the words', async () => {
  const { card, drops } = await settled('<excerpt/><quote>Down, down,  down.</quote>');
  expect(drops).toEqual([]);
  expect(card).toEqual({ place: { kind: 'excerpt', start: 11, end: 28 }, words: 3, sentences: 1, textSha256: readAloudTextSha256('Down, down, down.') });
});

it('reads whole lines of a configured file, and stops at its last one', async () => {
  const from = sources();
  const { card } = await settled(`${file}<startLine>2</startLine><endLine>9</endLine>`, from);
  expect(card).toMatchObject({ place: { kind: 'file', group: 'chapters', path: 'alice/03.md', startLine: 2, endLine: 4 }, sentences: 3 });
  expect(from.resolve).toHaveBeenCalledWith([{ kind: 'file', file: { group: 'chapters', path: 'alice/03.md' } }], { editor: undefined }, expect.anything());
  expect(await readWorkshopReadAloudPlace(card!.place, from)).toEqual({ text: 'Down, down, down.\r\nWould the fall never end?\r\n"Curious," said Alice.',
    where: 'alice/03.md, lines 2–4', uri: 'file:///ws/alice/03.md', endLine: 4 });
});

it('says where a passage of a selection stands in its file', async () => {
  const { card } = await settled('<excerpt/><quote>Down, down, down.</quote>');
  expect(await unchangedReadAloudPassage(card!, sources())).toEqual({ text: 'Down, down, down.', where: 'alice/03.md, line 11', uri: 'file:///ws/alice/03.md' });
});

it.each([
  ['quote-ambiguous', '<excerpt/><quote>Alice sat.</quote>', undefined], ['quote-not-found', '<excerpt/><quote>The Hatter sat.</quote>', undefined],
  ['unknown-group', '<path group="secrets">a.md</path>', undefined], ['lines-not-found', `${file}<startLine>40</startLine><endLine>41</endLine>`, undefined],
  ['nothing-to-read', file, '---\ntitle: Alice\n---\n'], ['no-excerpt', '<excerpt/>', null]
])('drops a request with %s', async (reason, inner, text) => {
  const from = sources(text ?? undefined);
  if (text === null) { from.excerpt = () => undefined; }
  expect(await settled(inner, from)).toEqual({ drops: [reason] });
});

it.each([['unknown-file', 'unknown-file'], ['ambiguous-file', 'ambiguous-file'], ['catalog-unreadable', 'catalog-unreadable'], ['file-too-large', 'file-unreadable']])(
  'answers a file refused as %s with %s', async (reason, drop) => {
    const from = sources();
    from.resolve.mockResolvedValue({ kind: 'refused', refusal: { reason } } as never);
    expect(await settled(file, from)).toEqual({ drops: [drop] });
  });

it('has nothing to say of a reply without one, and drops every frame where none is allowed', async () => {
  expect(await resolveWorkshopReplyReadAloud('Just prose.', sources())).toBeUndefined();
  const reply = ask('<excerpt/>');
  expect(settleWorkshopReplyReadAloud(extractWorkshopReplyControls(reply, { memoryOpen: false }).readAloud!, undefined, false)).toEqual({ drops: ['wrong-run'] });
});

it('is gone once the passage reads differently, wherever it was', async () => {
  const { card } = await settled(`${file}<startLine>2</startLine><endLine>3</endLine>`);
  expect(await unchangedReadAloudPassage(card!, sources(CHAPTER.replace('never', 'ever')))).toBe('changed');
  expect(await unchangedReadAloudPassage(card!, sources(`${CHAPTER}More.`))).toMatchObject({ where: 'alice/03.md, lines 2–3' });
  const quoted = (await settled('<excerpt/><quote>Down, down, down.</quote>')).card!;
  expect(await unchangedReadAloudPassage(quoted, { ...sources(), excerpt: () => ({ ...excerpt, text: 'Short.' }) })).toBe('changed');
});

it.each([['catalog-unreadable', 'unreadable'], ['file-too-large', 'unreadable'], ['unknown-file', 'changed']])('reads a file refused as %s as %s', async (reason, state) => {
  const from = sources();
  const { card } = await settled(file, from);
  from.resolve.mockResolvedValue({ kind: 'refused', refusal: { reason } } as never);
  expect(await unchangedReadAloudPassage(card!, from)).toBe(state);
});

it('shows both ends of a passage, and a long sentence cut at a word', () => {
  expect(describeReadAloudText('Alice *sat*. Down she fell. It ended.')).toEqual({ words: 7, sentences: 3, opening: 'Alice sat.', closing: 'It ended.' });
  const { opening, closing } = describeReadAloudText(`${'very '.repeat(60)}long.`);
  expect(opening).toMatch(/very…$/);
  expect(closing).toBeUndefined();
});
