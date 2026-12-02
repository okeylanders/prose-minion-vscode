import { readFileSync } from 'node:fs';
import { CadenceSnapshots, type CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import { CadenceService } from '@services/measurement/CadenceService';
import { decodeCadenceListenReply } from '@services/cadenceListen/CadenceListenReplyCodec';
import { cadenceListenPhrasingFault } from '@services/cadenceListen/cadenceListenPhrasing';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { buildCadenceTestAsset } from '@/__tests__/tools/measure/cadence/cadenceTestAsset';

const examplePath = require.resolve('../../../../../../resources/system-prompts/cadence-listen/10-example.md');
const example = readFileSync(examplePath, 'utf8');
const source = JSON.parse(/## Request\s+```\n([\s\S]*?)\n```/u.exec(example)![1]).passage as string;
const reply = /## Response\s+```\n([\s\S]*?)\n```/u.exec(example)![1];
const open = '===CADENCE_LISTEN_V1===\n';
const end = '\n===END_CADENCE_LISTEN_V1===';
const frame = (claims: unknown[], other = {}) => open + JSON.stringify({ version: 1, claims, ...other }) + end;
const basic = { sentences: ['F1:S1'], measure: 'syllables', stance: 'serves', who: 'the narration',
  moment: 'The narrator watches.', reading: 'The pace quickens.', suggestion: null, line: null };
const against = { ...basic, stance: 'works-against', suggestion: 'The pace could quicken.' };
let snapshot: CadenceSnapshotRecord;
let snapshots: CadenceSnapshots;
const scan = jest.fn((line: string) => snapshots.measureSuggestedLine(snapshot.id, line));
const decode = (raw: string, cut = false, data = snapshot) => decodeCadenceListenReply(raw, cut, data, scan);

beforeAll(async () => {
  const asset = await buildCadenceTestAsset();
  const cadence = new CadenceService(async () => asset, () => ({}));
  snapshots = new CadenceSnapshots({ cadenceFileMetadata: jest.fn(), captureCadenceSource: () => ({
    text: source, startUtf16: 0, endUtf16: source.length, startLine: 1, endLine: 1, fileName: 'excerpt.md',
    uriString: 'file:///excerpt.md', fileRevision: 'revision-1', version: 1, dispose() {}, reveal: async () => true
  }) }, cadence);
  const result = await snapshots.measure('activeFile');
  if (result.status !== 'measured') { throw new Error('Cadence fixture did not scan'); }
  snapshot = snapshots.lookup(result.snapshot.id)!;
});
beforeEach(() => scan.mockClear());
afterAll(() => snapshots.dispose());

it('reads the shipped example using the original dictionary and scans its one suggested line once', async () => {
  const read = await decode(reply);
  expect(read.status).toBe('read');
  if (read.status !== 'read') { throw new Error(read.reason); }
  expect(read).toMatchObject({ cutoff: false, dropped: 0, completeClaims: 4, ignoredFields: 0 });
  expect(read.claims.map(c => c.evidence)).toEqual([
    'Twin · S2 matches S1 · 8 syllables each', 'Pileup · cramped + script · 6 consonants',
    'Ending · weak', 'Syllables · S6 13 · S7 4'
  ]);
  expect(scan.mock.calls).toEqual([['Her name was on the front.']]);
  expect(read.claims[2].line).toMatchObject({ text: 'Her name was on the front.', stress: '011001', terminal: 'stressed', syllables: 6 });
});

it.each([
  ['leading blank lines and spaces', '\n\t  ' + reply + ' \n'],
  ['a surrounding plain fence', '```\n' + reply + '\n```'],
  ['a BOM, CRLF, and a surrounding JSON fence', '\uFEFF \r\n ```json  \r\n\r\n' + reply.replace(/\n/g, '\r\n') + '\r\n\r\n ``` \r\n']
])('reads the shipped worked example with %s', async (_name, wrapped) => {
  const baseline = await decode(reply);
  scan.mockClear();
  expect(await decode(wrapped)).toEqual(baseline);
  expect(scan).toHaveBeenCalledTimes(1);
});

it('requires a matched single wrapper for complete replies and refuses extra prose or fences on either finish reason', async () => {
  const full = frame([basic]);
  const fenced = '```json\n' + full + '\n```';
  for (const raw of ['comment\n' + fenced, fenced + '\ncomment', '```\ncomment\n' + full + '\n```',
    '```\n' + full + '\ncomment\n```', '```\n' + fenced + '\n```', fenced + '\n```', full + '\n```',
    full.slice(0, -end.length) + '\n```' + end, '```javascript\n' + full + '\n```', '```json\n[]\n```']) {
    for (const cut of [false, true]) {
      expect(await decode(raw, cut)).toMatchObject({ status: 'failed', reason: 'unreadable' });
    }
  }
  expect(await decode('```json\n' + full)).toMatchObject({ status: 'failed', reason: 'unreadable' });
  expect(await decode('```\n' + full.slice(0, -end.length) + '\n```')).toMatchObject({ status: 'failed', reason: 'unreadable' });
  expect(scan).not.toHaveBeenCalled();
});

it('recovers only complete claims when a length stop cuts a fenced response at each framing boundary', async () => {
  const full = frame([basic]);
  const expected = await decode(full, true);
  expect(expected).toMatchObject({ status: 'read', completeClaims: 1, cutoff: true });
  const partial = open + '{"version":1,"claims":[' + JSON.stringify(basic) + ',\n{"who":"unfinished';
  for (const body of [partial, partial + '\n```', full.slice(0, -end.length), full.slice(0, -6), full,
    full + '\n`', full + '\n``', full + '\n```']) {
    expect(await decode('\uFEFF\n```json\n' + body, true)).toEqual(expected);
  }
  for (const raw of ['``', '```js', '```json\n', '```json\n===CADENCE_LIS', '```\n' + open,
    '```\n' + open + '{"version":1,"claims":[{"who":"unfinished']) {
    expect(await decode(raw, true)).toMatchObject({ status: 'failed', reason: 'cutoffEmpty' });
  }
  expect(scan).not.toHaveBeenCalled();
});

it('projects stress, sags and breaths from the frozen passage, including its unknown beats', async () => {
  const read = await decode(frame(['stress', 'sags', 'breaths'].map(measure => ({ ...basic, sentences: ['F1:S4'], measure }))));
  expect(read).toMatchObject({ status: 'read', claims: [
    { evidence: 'Stress · S4 ' + snapshot.sentences[3].stress },
    { evidence: 'Sags · and at the · corner of the · across the' },
    { evidence: 'Breaths · 13 · 10 · 9 syllables' }
  ] });
  expect(scan).not.toHaveBeenCalled();
});

it('drops false measures, invalid cites, unsuitable stances and missing fields, while counting ignored fields', async () => {
  const row = snapshot.sentences[0];
  const unknown = { ...row, syllables: 0, stress: '??', terminal: 'unknown' as const, breaths: [], sags: [], pileups: [], twin: null };
  const unsupported = ['twin', 'sags', 'terminal', 'stress', 'syllables', 'breaths', 'pileups', '__proto__'].map(measure => ({ ...basic, measure }));
  const falseIds = [[], ['S1'], ['F1:S1', 'F1:S1'], ['F1:S2', 'F1:S1'], ['F1:S99'], [3]].map(sentences => ({ ...basic, sentences }));
  const { who: _missing, ...incomplete } = basic;
  const raw = frame([...unsupported, ...falseIds, incomplete, { ...basic, stance: 'praise' },
    { ...basic, suggestion: 'The pace could quicken.' }, { ...basic, sentences: ['F1:S2'], invented: 'six' }], { note: 'ignored' });
  expect(await decode(raw, false, { ...snapshot, sentences: [unknown, ...snapshot.sentences.slice(1)] })).toMatchObject({
    status: 'read', dropped: 17, ignoredFields: 2, claims: [{ evidence: 'Syllables · S2 8' }],
    droppedByReason: { measure: 8, citation: 6, malformed: 3 }
  });
});

it('reads multiple claims above their asks; caps free prose, citation count and total returned claims only at safety limits', async () => {
  const limits = PROMPT_BUDGETS.cadence.listen;
  const who = Array(limits.whoWords + 1).fill('Alice').join(' ');
  const long = Array(limits.readingWords * limits.safetyMultiple + 1).fill('quiet').join(' ');
  const citations = snapshot.sentences.slice(0, limits.claimSentences + 1).map(s => s.id);
  const claims = Array(limits.claimsCeiling + 2).fill({ ...basic, who, reading: long, sentences: citations });
  const read = await decode(frame(claims));
  expect(read).toMatchObject({ status: 'read', dropped: 2, completeClaims: limits.claimsCeiling + 2, droppedByReason: { ceiling: 2 } });
  if (read.status !== 'read') { throw new Error(read.reason); }
  expect(read.claims).toHaveLength(limits.claimsCeiling);
  expect(read.claims[0]).toMatchObject({ sentences: citations, who, reading: Array(limits.readingWords * limits.safetyMultiple).fill('quiet').join(' ') + '…' });
  expect(await decode(frame([{ ...basic, sentences: Array(limits.claimSentences * limits.safetyMultiple + 1).fill('F1:S1') }])))
    .toMatchObject({ status: 'failed', reason: 'allInvalid', droppedByReason: { citation: 1 } });
});

it('fences each model-written field before publishing or scanning a proposed line', async () => {
  const invalid = [
    { ...against, moment: 'A single long breath carries it.' },
    { ...against, who: 'the brilliant writer' },
    { ...against, reading: 'The phrase lands, then move on.' },
    { ...against, suggestion: 'The “turn” could linger.', line: 'The letter waits.' }
  ];
  expect(await decode(frame([...invalid, basic]))).toMatchObject({
    status: 'read', dropped: 4, droppedByReason: { figure: 1, forbidden: 1, instruction: 1, quoted: 1 }
  });
  expect(scan).not.toHaveBeenCalled();
});

it('checks quoted source spans in the passage and rejects an invented, partial or double-quoted quotation', async () => {
  const quoted = ['The word ‘saucer’ returns.', 'The word ‘invented’ returns.', 'The word ‘saucer returns.', 'The word “saucer” returns.'];
  expect(await decode(frame(quoted.map(reading => ({ ...basic, reading }))))).toMatchObject({
    status: 'read', claims: [{ reading: quoted[0] }], dropped: 3, droppedByReason: { quoted: 3 }
  });
});

it('withholds ineligible replacement wording independently and measures only eligible single-citation lines', async () => {
  const valid = 'Open the door, and cut the thread.';
  const read = await decode(frame([
    { ...against, line: valid }, { ...against, line: 'Two sentences. Stay still.' },
    { ...against, line: 'Numbers ٣.' }, { ...against, line: 'A “quote”.' },
    { ...against, line: 2 }, { ...basic, line: valid }, { ...against, sentences: ['F1:S1', 'F1:S2'], line: valid },
    { ...against, line: Array(PROMPT_BUDGETS.cadence.listen.lineWords * PROMPT_BUDGETS.cadence.listen.safetyMultiple + 1).fill('quiet').join(' ') }
  ]));
  expect(read).toMatchObject({ status: 'read', dropped: 0 });
  if (read.status !== 'read') { throw new Error(read.reason); }
  expect(read.claims.map(c => c.line?.text ?? null)).toEqual([valid, null, null, null, null, null, null, null]);
  expect(scan.mock.calls).toEqual([[valid], ['Two sentences. Stay still.']]);
});

it('salvages only finished array items on a provider length stop and distinguishes zero, all-invalid, cutoff-empty and unreadable', async () => {
  const partial = open + '{"version":1,"claims":[' + JSON.stringify(basic) + ',{"who":"unfinished';
  expect(await decode(partial, true)).toMatchObject({ status: 'read', completeClaims: 1, cutoff: true, claims: [expect.objectContaining({ who: 'the narration' })] });
  expect(await decode(partial)).toMatchObject({ status: 'failed', reason: 'unreadable' });
  expect(await decode(frame([]))).toMatchObject({ status: 'read', completeClaims: 0, claims: [] });
  expect(await decode(frame([null]))).toMatchObject({ status: 'failed', reason: 'allInvalid' });
  expect(await decode(open + '{"version":1,"claims":[{"who":"unfinished', true)).toMatchObject({ status: 'failed', reason: 'cutoffEmpty' });
  expect(await decode(open + '{"version":1,"claims":[' + JSON.stringify(basic) + ']}\n===END_CAD', true))
    .toMatchObject({ status: 'read', cutoff: true, completeClaims: 1 });
  for (const invalid of ['ignored\n' + frame([]), frame([]) + '\nignored', open + '[]' + end,
    frame([], { version: 2 }), open + '{"other":[]}' + end, open + 'null' + end]) {
    expect(await decode(invalid)).toMatchObject({ status: 'failed', reason: 'unreadable' });
  }
});

it.each([
  ['Three weak beats carry it.', 'figure'], ['BOTH FEET continue.', 'figure'], ['The room holds ７.', 'figure'],
  ['Here it sounds x / x.', 'figure'], ['It trails ???', 'figure'], ['A flawless cut of cloth.', 'forbidden'],
  ['The phrase needs to rise.', 'forbidden'], ['A wonderfully soft answer.', 'forbidden'], ['The reading is awkward.', 'forbidden'],
  ['Perhaps just end here.', 'instruction'], ['The turn arrives, and shorten the pause.', 'instruction'],
  ['Open doors stand here.', 'instruction'], ['His “pause” lingers.', 'quoted'],
  ['Two gestures answer each other.', undefined], ['The sentence could end on a stress.', undefined],
  ['The weak ending softens the moment.', undefined], ['The relaxed fox crosses the road.', undefined]
])('checks the English lists and marks in %s', (input, expected) => {
  expect(cadenceListenPhrasingFault(input!)).toBe(expected);
});

it('compares source quotes across case, accents and apostrophe style while keeping the displayed quote', async () => {
  const reading = "The sound in ‘quillaby's café’ lingers.";
  const invented = 'The sound in ‘missing café’ lingers.';
  const result = await decode(frame([{ ...basic, reading }, { ...basic, reading: invented }]), false,
    { ...snapshot, text: 'Quillaby’s cafe lay in shadow.' });
  expect(result).toMatchObject({ status: 'read', claims: [{ reading }], dropped: 1, droppedByReason: { quoted: 1 } });
});
