/**
 * The skeleton the helper sees, and the refill of its answer (ADR
 * 2026-12-04 D8; PR #387's review, Astra P2). The synthetic test at the top
 * is the one the review asked for: a frame carrying manuscript text in every
 * free slot sends none of it.
 */

import {
  buildWorkshopRepairSkeleton,
  refillWorkshopRepairSkeleton,
  WORKSHOP_REPAIR_VISIBLE_SLOTS
} from '@/application/services/workshop/trailerOutcomes/WorkshopRepairSkeleton';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const PASSAGE = WORKSHOP_REPAIR_VISIBLE_SLOTS['passage-search']!;
const CATEGORY = WORKSHOP_REPAIR_VISIBLE_SLOTS['category-search']!;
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

  it('keeps a kind\'s closed words, groups and paths visible, within the bound and on one line', () => {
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

describe('the refill (D8)', () => {
  const attempt = buildWorkshopRepairSkeleton('<passage-search>\n<question>Where does the White Rabbit &amp; the Duchess meet?</question>\n<group>chaptrs</group>\n</passage-search>', PASSAGE)!;

  it('puts each placeholder back as the persona wrote it, and takes a corrected visible value', () => {
    expect(refillWorkshopRepairSkeleton('<prose-minion-passage-search>\n<question>⟦1⟧</question>\n<group>chapters</group>\n</prose-minion-passage-search>', attempt, PASSAGE))
      .toBe('<prose-minion-passage-search>\n<question>Where does the White Rabbit &amp; the Duchess meet?</question>\n<group>chapters</group>\n</prose-minion-passage-search>');
  });

  it('refuses invented text, an unknown or repeated placeholder, and a visible slot turned into free text', () => {
    const refuse = (corrected: string) => expect(refillWorkshopRepairSkeleton(corrected, attempt, PASSAGE)).toBeUndefined();
    refuse('<prose-minion-passage-search><question>Where is the Queen?</question><group>chapters</group></prose-minion-passage-search>');
    refuse('<prose-minion-passage-search><question>⟦2⟧</question><group>chapters</group></prose-minion-passage-search>');
    refuse('<prose-minion-passage-search><question>⟦1⟧</question><path group="chapters">⟦1⟧</path></prose-minion-passage-search>');
    refuse(`<prose-minion-passage-search><question>⟦1⟧</question><group>${'chapters '.repeat(40)}</group></prose-minion-passage-search>`);
    refuse('<prose-minion-passage-search><question>⟦1⟧</question>');
  });
});
