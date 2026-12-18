/**
 * The writer's words for a dropped trailer's warning (ADR 2026-12-04 D1;
 * #71's design, "What it says"): a phrase for every recorded reason, fixed
 * words only, no pronoun, and the design's sentences.
 */

import {
  WORKSHOP_HIGHLIGHT_FRAME_REASON_WRITER_WORDS,
  WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS,
  workshopTrailerWarningText
} from '@shared/constants/workshopTrailerWarningWords';
import { WORKSHOP_TRAILER_DROP_REASON_WORDS } from '@shared/constants/workshopTrailerOutcomeWords';
import { WORKSHOP_HIGHLIGHT_FRAME_REASONS } from '@shared/types/workshopTrailerOutcomes';
import type { WorkshopTrailerWarningView } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const PHRASES = [
  ...Object.values(WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS),
  ...Object.values(WORKSHOP_HIGHLIGHT_FRAME_REASON_WRITER_WORDS)
];

describe('the writer\'s reason phrases', () => {
  it('cover every reason the persona\'s table covers, and every highlight reason', () => {
    expect(Object.keys(WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS).sort()).toEqual(Object.keys(WORKSHOP_TRAILER_DROP_REASON_WORDS).sort());
    expect(Object.keys(WORKSHOP_HIGHLIGHT_FRAME_REASON_WRITER_WORDS).sort()).toEqual([...WORKSHOP_HIGHLIGHT_FRAME_REASONS].sort());
  });

  it('name no one by pronoun and use digits only for fixed character limits', () => {
    const limits = PROMPT_BUDGETS.workshopFileEdits;
    const allowed = [
      limits.rewriteCharacters, limits.findCharacters, limits.replaceWithCharacters, limits.insertCharacters,
      limits.createCharacters, PROMPT_BUDGETS.workshopResource.pathCharacters
    ]
      .map(value => `${value.toLocaleString('en-US')}-character limit`);
    for (const phrase of PHRASES) {
      expect(phrase).not.toMatch(/\b(she|he|her|his|him|they|them|their)\b/i);
      expect(allowed.reduce((text, limit) => text.replace(limit, ''), phrase)).not.toMatch(/["“”0-9]/);
    }
  });

  it('use the design\'s words where it drew them', () => {
    expect(WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS.malformed).toBe("the request wasn't written in a form Prose Minion can read");
    expect(WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS['unknown-group']).toBe("it named a group that isn't one of your context groups");
    expect(WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS['no-excerpt']).toBe('it named the excerpt, and this conversation has none');
    expect(WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS['todo-not-open']).toBe("the to-do it named isn't open");
  });
});

const view = (rows: WorkshopTrailerWarningView['rows'], retry: WorkshopTrailerWarningView['retry'] = 'offered'): WorkshopTrailerWarningView =>
  ({ rows, retry });

describe('the warning\'s sentences', () => {
  it('names the limit when a whole-note rewrite exceeded it', () => {
    const text = workshopTrailerWarningText(view([{ kind: 'file-edit', kept: 2, reasons: [{ reason: 'rewrite-too-long', count: 1 }] }]), 'Jill');
    expect(text.why).toBe('the whole-note rewrite exceeded the 88,000-character limit.');
  });

  it('explains the platform limit for a fresh request', () => {
    const text = workshopTrailerWarningText(view([{ kind: 'file-edit', kept: 0, reasons: [{ reason: 'provider-limit', count: 1 }] }]), 'Jill');
    expect(text.why).toContain('Create is unavailable on Windows');
  });

  it('explains why no creation was staged across multiple roots', () => {
    const text = workshopTrailerWarningText(view([{ kind: 'file-edit', kept: 0, reasons: [{ reason: 'one-folder', count: 1 }] }]), 'Jill');
    expect(text.why).toContain('exactly one trusted local folder');
  });

  it('names both fixed limits for an oversized new file request', () => {
    const text = workshopTrailerWarningText(view([{ kind: 'file-edit', kept: 0, reasons: [{ reason: 'too-long', count: 1 }] }]), 'Jill');
    expect(text.why).toBe('the new file exceeded the 65,536-character limit or its path exceeded the 500-character limit.');
  });

  it('one dropped request: the design\'s first sentence', () => {
    expect(workshopTrailerWarningText(view([{ kind: 'passage-search', kept: 0, reasons: [{ reason: 'unknown-group', count: 1 }] }]), 'Jill'))
      .toEqual({
        lead: "Jill's passage search couldn't run:",
        why: "it named a group that isn't one of your context groups.",
        lines: [],
        label: "A request in Jill's reply didn't go through"
      });
  });

  it('counts first when some landed beside the dropped ones', () => {
    const text = workshopTrailerWarningText(view([{ kind: 'file-edit', kept: 1, reasons: [{ reason: 'malformed', count: 2 }] }]), 'Jill');
    expect(text.lead).toBe("2 of Jill's 3 suggested edits couldn't be shown:");
  });

  it('a change to a note reads as one, and off names the kind\'s setting', () => {
    expect(workshopTrailerWarningText(view([{ kind: 'memory', kept: 0, reasons: [{ reason: 'find-not-found', count: 1 }] }]), 'Jill').lead)
      .toBe("Jill's change to a memory note couldn't be shown:");
    expect(workshopTrailerWarningText(view([{ kind: 'file-edit', kept: 0, reasons: [{ reason: 'off', count: 1 }] }], 'turned-off'), 'Jill'))
      .toEqual(expect.objectContaining({
        why: 'suggested file edits are turned off.',
        note: 'Turn them on under Conversation behavior, then ask Jill again.'
      }));
  });

  it('several reasons in one kind are each counted', () => {
    expect(workshopTrailerWarningText(view([{ kind: 'todos', kept: 0, reasons: [
      { reason: 'malformed', count: 1 }, { reason: 'todo-not-open', count: 2 }
    ] }]), 'Jill')).toEqual(expect.objectContaining({
      lead: "Jill's 3 to-do changes weren't made:",
      why: "the request wasn't written in a form Prose Minion can read (1); the to-do it named isn't open (2)."
    }));
  });

  it('several kinds: a count in words, then a line a kind', () => {
    expect(workshopTrailerWarningText(view([
      { kind: 'passage-search', kept: 0, reasons: [{ reason: 'unknown-group', count: 1 }] },
      { kind: 'highlights', kept: 0, reasons: [{ reason: 'no-target', count: 1 }] }
    ], 'not-latest'), 'Jill')).toEqual({
      lead: "Two requests in Jill's reply didn't go through:",
      lines: [
        "Passage search couldn't run: it named a group that isn't one of your context groups.",
        "Highlights couldn't be placed: no file was named, and the excerpt has no source file."
      ],
      note: 'Jill was told with your next message.',
      label: "Requests in Jill's reply didn't go through"
    });
  });

  it('says the persona has left, for a warning that offers Dismiss alone', () => {
    expect(workshopTrailerWarningText(view([{ kind: 'go-to', kept: 0, reasons: [{ reason: 'not-delivered', count: 1 }] }], 'author-left'), 'Jill').note)
      .toBe("Jill isn't in this conversation now.");
  });
});
