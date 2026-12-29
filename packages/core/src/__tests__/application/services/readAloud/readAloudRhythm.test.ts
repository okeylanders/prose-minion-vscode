import { readFileSync } from 'node:fs';
import path from 'node:path';
import { directed } from '@/application/services/readAloud/readAloudDirection';
import { checkedPicks, directionCarrier, planRhythm, type DirectionCarrier } from '@/application/services/readAloud/readAloudRhythm';
import { spokenText } from '@/application/services/readAloud/spokenText';
import { readSpeechListing } from '@/infrastructure/api/speech/SpeechCatalog';
import { buildHelperUserMessage } from '@services/helper/HelperAgentService';
import { readHelperReply } from '@services/helper/HelperReply';
import { READING_WEIGHT_POLICY, decodeReadingWeight } from '@services/helper/tasks/ReadingWeightTask';
import { CadenceService } from '@services/measurement/CadenceService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { countWords } from '@/utils/textUtils';
import { buildCadenceTestAsset } from '../../../tools/measure/cadence/cadenceTestAsset';
import { speechLists } from '../../../mocks/speech';

const root = path.resolve(__dirname, '../../../../../../..');
let cadence: CadenceService;
beforeAll(async () => {
  const dictionary = await buildCadenceTestAsset();
  cadence = new CadenceService(async () => dictionary, () => ({}));
});
const ALICE = `Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, “and what is the use of a book,” thought Alice “without pictures or conversations?”

So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a White Rabbit with pink eyes ran close by her.`;

async function planned(passage: string, carrier: DirectionCarrier = 'marks') {
  const [sentences] = await cadence.scan([{ text: passage }]);
  const spoken = spokenText(passage);
  return { text: spoken.text, rhythm: planRhythm(spoken, sentences, countWords(spoken.text), carrier) };
}
async function voiced(passage: string, words: readonly string[] = [], carrier: DirectionCarrier = 'marks') {
  const { text, rhythm } = await planned(passage, carrier);
  const picks = words.map(word => rhythm!.candidates.findIndex(({ start, end }) => text.slice(start, end) === word) + 1);
  return directed(text, { carrier, thoughts: [], rhythm: rhythm! }, picks);
}

it('marks the long breaths of the passage Okey heard, seven as his chosen reading had, and changes nothing else', async () => {
  const { text } = await voiced(ALICE);
  expect(text.split(' [pause]').map(part => part.split(' ').at(-1)).slice(0, -1)).toEqual(['bank,', 'reading,', 'it,', 'book,”', 'could,', 'stupid),', 'daisies,']);
  expect(text.replaceAll(' [pause]', '')).toBe(ALICE);
});

it('sets the picked words in capitals and leaves the rest as they stood', async () => {
  const { text } = await voiced(ALICE, ['tired', 'nothing', 'suddenly']);
  expect(text).toContain('very TIRED of');
  expect(text).toContain('when SUDDENLY a White');
  expect(text.replaceAll(' [pause]', '').toLowerCase()).toBe(ALICE.toLowerCase());
});

it('offers no weak word, single letter or word already in capitals, and asks for one in eighteen', async () => {
  const { text, rhythm } = await planned('I ran to the EDGE of the river, and there she saw the old boat drifting slowly away from us again.');
  const offered = rhythm!.candidates.map(({ start, end }) => text.slice(start, end));
  expect(offered).toEqual(expect.arrayContaining(['ran', 'river', 'boat', 'slowly']));
  for (const left of ['I', 'EDGE', 'the', 'to']) { expect(offered).not.toContain(left); }
  expect(rhythm!.ask.most).toBe(1);
  expect((await planned(ALICE)).rhythm!.ask.most).toBe(6);
});

it('says a speech tag in the breath of its line', async () => {
  expect((await voiced('“I shall certainly be late for the Duchess,” said the Rabbit.')).text).not.toContain('[pause]');
});

it('finds its places past Markdown, and never touches what isn’t said', async () => {
  const { text } = await voiced('# The *Bank*\n\nShe was so _very_ tired of [sitting] beside her _sister,_ and the long afternoon went on forever.', ['tired']);
  expect(text).toBe('The Bank\n\nShe was so very TIRED of sitting beside her sister, [pause] and the long afternoon went on forever.');
});

it('marks a breath at a dash with no space around it', async () => {
  expect((await voiced('She followed it over the wide green field—and the hedge was only just ahead of her.')).text)
    .toBe('She followed it over the wide green field— [pause] and the hedge was only just ahead of her.');
});

it('writes notes in words the text holds once, or the few that lead to them', async () => {
  const { text, instructions } = await voiced(ALICE, ['tired', 'conversations'], 'notes');
  expect(text).toBe(ALICE);
  expect(instructions).toBe('Take a full breath after each of these words: "bank", "reading", "in it", "a book", "could", "stupid", "daisies". ' +
    'Give extra weight to these words: "tired", "conversations" in "no pictures or conversations".');
});

it('keeps notes to forty places, the longest breaths first', async () => {
  const long = Array.from({ length: 60 }, (_, i) => `The ${i % 7 ? 'patient' : 'extraordinarily patient'} gardener number ${i} painted all the roses, and nobody in the garden asked the reason.`).join(' ');
  const { rhythm } = await planned(long, 'notes');
  expect(rhythm!.ask.most).toBe(20);
  expect(rhythm!.breaths).toHaveLength(20);
  expect(rhythm!.breaths.map(({ at }) => at)).toEqual([...rhythm!.breaths.map(({ at }) => at)].sort((a, b) => a - b));
  expect((await planned(long)).rhythm!.breaths).toHaveLength(60);
});

it('counts only real, distinct numbers, and thins too many evenly', async () => {
  const { rhythm } = await planned(ALICE);
  expect(checkedPicks(rhythm!, [5, 5, 0, -1, 999, 2.5, 3])).toEqual([3, 5]);
  const many = checkedPicks(rhythm!, Array.from({ length: 48 }, (_, i) => i + 1));
  expect(many).toHaveLength(6);
  expect(many.at(-1)).toBeGreaterThan(40);
});

it('has a way to tell fourteen of the models offered, and none to tell the rest', () => {
  const models = readSpeechListing(speechLists.speech, speechLists.models, speechLists.zdr)!.models;
  const by = (carrier?: DirectionCarrier) => models.filter(model => directionCarrier(model) === carrier).map(({ id }) => id);
  expect(by('marks').sort()).toEqual(['elevenlabs/eleven-v3', 'elevenlabs/eleven-v4', 'elevenlabs/eleven-v4-turbo']);
  expect(by('notes')).toHaveLength(11);
  expect(by()).toContain('elevenlabs/eleven-v3-conversational');
});

describe('the reading-weight task', () => {
  const PROMPT = readFileSync(path.join(root, 'packages/core/resources/system-prompts/helper/10-reading-weight.md'), 'utf8');
  const [request, reply] = [...PROMPT.matchAll(/```(?:text|json)\n([\s\S]*?)\n```/g)].map(match => match[1]);

  it('teaches with a request the product builds from its own measure, and a reply its reader takes', async () => {
    const { text, rhythm } = await planned(ALICE.slice(0, ALICE.indexOf(' “and what')).replace(/,$/, '.'));
    expect(request).toBe(buildHelperUserMessage('reading-weight', READING_WEIGHT_POLICY.buildInput(rhythm!.ask)));
    const read = readHelperReply(READING_WEIGHT_POLICY, reply, 'stop');
    if (!read.ok) { throw new Error(read.fault); }
    expect(checkedPicks(rhythm!, read.value.words)).toEqual(read.value.words);
    expect(read.value.words.map(word => text.slice(rhythm!.candidates[word - 1].start, rhythm!.candidates[word - 1].end))).toEqual(['tired', 'nothing']);
  });

  it('gives a report’s comments only to the picker of a model that takes marks', async () => {
    const [sentences] = await cadence.scan([{ text: ALICE }]);
    const spoken = spokenText(ALICE);
    const ask = (carrier: DirectionCarrier) => planRhythm(spoken, sentences, 112, carrier, 'S1 lands on "tired".')!.ask;
    expect(READING_WEIGHT_POLICY.buildInput(ask('marks'))).toMatchObject({ report: 'S1 lands on "tired".' });
    expect(READING_WEIGHT_POLICY.buildInput(ask('notes'))).not.toHaveProperty('report');
    expect(PROMPT).toContain('- `report`:');
  });

  it('takes numbers and nothing else', () => {
    expect(decodeReadingWeight({ words: [] })).toEqual({ ok: true, value: { words: [] } });
    expect(decodeReadingWeight({ words: ['tired'] })).toEqual({ ok: false, fault: 'wrong-type' });
    expect(decodeReadingWeight({ words: [1.5] })).toEqual({ ok: false, fault: 'wrong-type' });
    expect(decodeReadingWeight({ words: [1], note: 'softly' })).toEqual({ ok: false, fault: 'unknown-field' });
  });

  it('leaves room for the most numbers a full passage may ask for', () => {
    const most = Math.floor(PROMPT_BUDGETS.readAloud.passageWords / PROMPT_BUDGETS.readAloud.rhythm.wordsPerWeight);
    expect(JSON.stringify({ words: Array.from({ length: most }, (_, i) => 1000 + i) }, null, 2).length).toBeLessThan(READING_WEIGHT_POLICY.call.responseCharacters);
  });
});
