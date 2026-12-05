/**
 * The skeleton the helper sees, and the refill of its answer (ADR
 * 2026-12-04 D8; PR #387's review, Astra P2; PR #417's review, Astra P2 and
 * P3-4). The synthetic test at the top is the one the review asked for: a
 * frame carrying manuscript text in every free slot sends none of it. A
 * value in a named slot is shown only when it passes that slot's check, and
 * the refill keeps every value the persona wrote.
 */

import {
  buildWorkshopRepairSkeleton,
  refillWorkshopRepairSkeleton,
  workshopTrailerRepairSlots
} from '@/application/services/workshop/trailerOutcomes/WorkshopRepairSkeleton';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const PASSAGE = workshopTrailerRepairSlots('passage-search', [])!;
const CATEGORY = workshopTrailerRepairSlots('category-search', [])!;
const MANUSCRIPT = '"Curiouser and curiouser!" cried Alice; she was so much surprised that for the moment she quite forgot how to speak good English.';

describe('the skeleton (D8)', () => {
  it('sends no manuscript text from any free slot, text or attribute', () => {
    const frame = [
      '<passage-search>',
      `<question>${MANUSCRIPT}</question>`,
      `<group match="${MANUSCRIPT.replace(/"/g, "'")}">chapters</group>`,
      `<path group="characters">${MANUSCRIPT}\n${MANUSCRIPT}</path>`,
      `<note>${MANUSCRIPT}</note>`,
      '</passage-search>'
    ].join('\n');
    const built = buildWorkshopRepairSkeleton(frame, PASSAGE)!;
    expect(built.skeleton).not.toMatch(/Alice|Curiouser|English/);
    expect(built.skeleton).toBe([
      '<passage-search>',
      '<question>⟦1⟧</question>',
      '<group match="⟦2⟧">chapters</group>',
      '<path group="characters">⟦3⟧</path>',
      '<note>⟦4⟧</note>',
      '</passage-search>'
    ].join('\n'));
    expect(built.values).toHaveLength(4);
    expect(built.hiddenCharacters).toBe(built.values.join('').length);
  });

  it('shows a value in a named slot only when it passes that slot\'s check, never by the slot\'s name alone (PR #417 Astra P2)', () => {
    const frame = [
      '<prose-minion-category-search>',
      `<group>${MANUSCRIPT}</group>`,
      '<group>Alice</group>',
      '<path group="Alice">Drafts/Alice and the Queen.md</path>',
      '<relevance>whatever Alice likes</relevance>',
      '<word-limit>twenty</word-limit>',
      '</prose-minion-category-search>'
    ].join('');
    const built = buildWorkshopRepairSkeleton(frame, CATEGORY)!;
    expect(built.skeleton).not.toMatch(/Alice|Queen|Curiouser|whatever|twenty/);
    expect(built.skeleton).toBe('<prose-minion-category-search><group>⟦1⟧</group><group>⟦2⟧</group><path group="⟦3⟧">⟦4⟧</path>'
      + '<relevance>⟦5⟧</relevance><word-limit>⟦6⟧</word-limit></prose-minion-category-search>');
    expect(built.shown).toEqual([]);
    // A configured path is shown only when the host named it (D7); the persona's own path never is.
    const named = workshopTrailerRepairSlots('passage-search', ['chapters/chapter-02.md'])!;
    expect(buildWorkshopRepairSkeleton('<x><path group="chapters">chapters/chapter-02.md</path><path group="chapters">chapters/ch-2.md</path></x>', named)!.skeleton)
      .toBe('<x><path group="chapters">chapters/chapter-02.md</path><path group="chapters">⟦1⟧</path></x>');
  });

  it('keeps a kind\'s configured groups and closed words visible, within the bound and on one line', () => {
    const frame = '<prose-minion-category-search><category>Hesitant verbs</category><group>chapters</group><relevance>focused</relevance><word-limit>20</word-limit></prose-minion-category-search>';
    expect(buildWorkshopRepairSkeleton(frame, CATEGORY)!.skeleton)
      .toBe('<prose-minion-category-search><category>⟦1⟧</category><group>chapters</group><relevance>focused</relevance><word-limit>20</word-limit></prose-minion-category-search>');
    const long = 'a'.repeat(PROMPT_BUDGETS.workshopTrailerRepair.visibleValueCharacters + 1);
    expect(buildWorkshopRepairSkeleton(`<x><group>${long}</group></x>`, PASSAGE)!.skeleton).toBe('<x><group>⟦1⟧</group></x>');
  });

  it('builds nothing for a frame that is not one well-formed element', () => {
    for (const broken of [
      '<prose-minion-passage-search><question>Where?</prose-minion-passage-search>',
      '<prose-minion-passage-search><question>a < b</question></prose-minion-passage-search>',
      'Before <prose-minion-passage-search></prose-minion-passage-search>',
      '<prose-minion-passage-search></prose-minion-passage-search><extra/>',
      '<prose-minion-passage-search><question>Where?</question>'
    ]) {
      expect(buildWorkshopRepairSkeleton(broken, PASSAGE)).toBeUndefined();
    }
  });
});

describe('the refill (D8; PR #417 P3-4)', () => {
  // A misspelled group: hidden (it is no configured group), and the host names the nearest one (D7).
  const NAMES = ['chapters'];
  const SLOTS = workshopTrailerRepairSlots('passage-search', NAMES)!;
  const attempt = buildWorkshopRepairSkeleton('<passage-search>\n<question>Where does the White Rabbit &amp; the Duchess meet?</question>\n<group>chaptrs</group>\n</passage-search>', SLOTS)!;
  const refill = (corrected: string) => refillWorkshopRepairSkeleton(corrected, attempt, SLOTS, NAMES);

  it('hides the misspelled group, and marks it as one a host name may replace', () => {
    expect(attempt.skeleton).toBe('<passage-search>\n<question>⟦1⟧</question>\n<group>⟦2⟧</group>\n</passage-search>');
    expect(attempt.replaceable).toEqual([false, true]);
  });

  it('puts each placeholder back as the persona wrote it, and takes a host name in the misspelled group\'s place', () => {
    expect(refill('<prose-minion-passage-search>\n<question>⟦1⟧</question>\n<group>chapters</group>\n</prose-minion-passage-search>'))
      .toBe('<prose-minion-passage-search>\n<question>Where does the White Rabbit &amp; the Duchess meet?</question>\n<group>chapters</group>\n</prose-minion-passage-search>');
    // Keeping the persona's own value is a form fix too.
    expect(refill('<prose-minion-passage-search><question>⟦1⟧</question><group>⟦2⟧</group></prose-minion-passage-search>'))
      .toBe('<prose-minion-passage-search><question>Where does the White Rabbit &amp; the Duchess meet?</question><group>chaptrs</group></prose-minion-passage-search>');
  });

  it('refuses invented text, an unknown or repeated placeholder, and a visible slot turned into free text', () => {
    const refuse = (corrected: string) => expect(refill(corrected)).toBeUndefined();
    refuse('<prose-minion-passage-search><question>Where is the Queen?</question><group>chapters</group></prose-minion-passage-search>');
    refuse('<prose-minion-passage-search><question>⟦3⟧</question><group>chapters</group></prose-minion-passage-search>');
    refuse('<prose-minion-passage-search><question>⟦1⟧</question><path group="chapters">⟦1⟧</path></prose-minion-passage-search>');
    refuse(`<prose-minion-passage-search><question>⟦1⟧</question><group>${'chapters '.repeat(40)}</group></prose-minion-passage-search>`);
    refuse('<prose-minion-passage-search><question>⟦1⟧</question>');
  });

  it('refuses a changed value: a configured group neither the attempt showed nor the host named (P3-4)', () => {
    expect(refill('<prose-minion-passage-search><question>⟦1⟧</question><group>manuscript</group></prose-minion-passage-search>')).toBeUndefined();
    // A shown value may be kept, never swapped for another configured group.
    const shownSlots = workshopTrailerRepairSlots('passage-search', [])!;
    const shown = buildWorkshopRepairSkeleton('<passage-search><question>Where?</question><group>chapters</group></passage-search>', shownSlots)!;
    expect(shown.shown).toEqual(['chapters']);
    expect(refillWorkshopRepairSkeleton('<prose-minion-passage-search><question>⟦1⟧</question><group>chapters</group></prose-minion-passage-search>', shown, shownSlots))
      .toBeDefined();
    expect(refillWorkshopRepairSkeleton('<prose-minion-passage-search><question>⟦1⟧</question><group>characters</group></prose-minion-passage-search>', shown, shownSlots))
      .toBeUndefined();
  });

  it('refuses a dropped value: a question or a filter is never left out, and a host name stands in for one value only (P3-4)', () => {
    // The question dropped, with the group replaced: refused.
    expect(refill('<prose-minion-passage-search><group>chapters</group></prose-minion-passage-search>')).toBeUndefined();
    // Two misspelled groups, one host name used: one of them would be dropped unreplaced.
    const two = buildWorkshopRepairSkeleton('<passage-search><question>Where?</question><group>chaptrs</group><group>chapterz</group></passage-search>', SLOTS)!;
    expect(refillWorkshopRepairSkeleton('<prose-minion-passage-search><question>⟦1⟧</question><group>chapters</group></prose-minion-passage-search>', two, SLOTS, NAMES))
      .toBeUndefined();
    expect(refillWorkshopRepairSkeleton('<prose-minion-passage-search><question>⟦1⟧</question><group>chapters</group><group>⟦3⟧</group></prose-minion-passage-search>', two, SLOTS, NAMES))
      .toBeDefined();
  });
});
