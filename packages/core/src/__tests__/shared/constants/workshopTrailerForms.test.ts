/**
 * The trailer forms a correction shows (ADR 2026-12-04 D10): each decodes
 * through the production extractor and its kind's judge with no rejection,
 * each tag is the production tag, and a call's name folds to a trailer as
 * D10 says (case, `.`, `-`, `_`, the `prose-minion` prefix).
 */

import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { WORKSHOP_TRAILER_FORMS, workshopTrailerWrittenAsCall } from '@shared/constants/workshopTrailerForms';
import { WORKSHOP_TRAILER_WARNING_KINDS } from '@messages';
import { WORKSHOP_PASSAGE_SEARCH_TAG } from '@/utils/workshopReplyPassageSearch';
import { WORKSHOP_CATEGORY_SEARCH_TAG } from '@/utils/workshopReplyCategorySearch';
import { WORKSHOP_DRAFT_EDIT_RUN_TAG } from '@/utils/workshopReplyDraftEditRun';
import { WORKSHOP_REPORT_BATCH_TAG } from '@/utils/workshopReplyReportBatch';
import { WORKSHOP_READ_ALOUD_TAG } from '@/utils/workshopReplyReadAloud';
import { WORKSHOP_FILE_EDIT_TAG } from '@/utils/workshopFileEditProtocol';
import { WORKSHOP_MEMORY_PROPOSAL_TAG } from '@/utils/workshopMemoryProposalProtocol';
import { WORKSHOP_LOCATIONS_PROPOSAL_TAG } from '@/utils/workshopReplyLocationsProposal';
import { WORKSHOP_TODO_STATUS_TAG } from '@/utils/workshopReplyTodoStatus';
import { WORKSHOP_GO_TO_TAG } from '@/utils/workshopReplyGoTo';
import { WORKSHOP_HIGHLIGHTS_TAG } from '@/utils/workshopReplyHighlights';
import { WORKSHOP_NEXT_PROMPT_TAG } from '@/utils/workshopReplyNextPrompt';

const TAGS = {
  'passage-search': WORKSHOP_PASSAGE_SEARCH_TAG,
  'category-search': WORKSHOP_CATEGORY_SEARCH_TAG,
  'draft-edit-run': WORKSHOP_DRAFT_EDIT_RUN_TAG,
  'report-batch': WORKSHOP_REPORT_BATCH_TAG,
  'read-aloud': WORKSHOP_READ_ALOUD_TAG,
  'file-edit': WORKSHOP_FILE_EDIT_TAG,
  memory: WORKSHOP_MEMORY_PROPOSAL_TAG,
  locations: WORKSHOP_LOCATIONS_PROPOSAL_TAG,
  todos: WORKSHOP_TODO_STATUS_TAG,
  'go-to': WORKSHOP_GO_TO_TAG,
  'next-prompt': WORKSHOP_NEXT_PROMPT_TAG,
  highlights: WORKSHOP_HIGHLIGHTS_TAG
} as const;

const controlsOf = (form: string) => extractWorkshopReplyControls(`Here it is.\n\n${form}`, {
  memoryOpen: true, fileEditsOpen: true, todoStatus: { openRoomIds: [] }, nextPrompt: { open: true, allowedRun: true }
});

describe('the trailer forms (D10)', () => {
  it('has one form for every warning kind, under the production tag', () => {
    expect(Object.keys(WORKSHOP_TRAILER_FORMS).sort()).toEqual([...WORKSHOP_TRAILER_WARNING_KINDS].sort());
    for (const kind of WORKSHOP_TRAILER_WARNING_KINDS) {
      expect([kind, WORKSHOP_TRAILER_FORMS[kind].tag]).toEqual([kind, TAGS[kind]]);
    }
  });

  it.each(WORKSHOP_TRAILER_WARNING_KINDS)('decodes the %s form through its judge, with no rejection', (kind) => {
    const controls = controlsOf(WORKSHOP_TRAILER_FORMS[kind].form);
    const decoded = {
      'passage-search': () => [controls.passageSearch?.request, controls.passageSearch?.rejections],
      'category-search': () => [controls.categorySearch?.request, controls.categorySearch?.rejections],
      'draft-edit-run': () => [controls.draftEditRun?.request, controls.draftEditRun?.rejections],
      'report-batch': () => [controls.reportBatch?.request, controls.reportBatch?.rejections],
      'read-aloud': () => [controls.readAloud?.request, controls.readAloud?.rejections],
      'file-edit': () => [controls.fileEdits?.kind === 'frames' ? controls.fileEdits.proposals[0] : undefined, controls.fileEdits?.rejections],
      memory: () => controls.memory.kind === 'frames' ? [controls.memory.proposals[0], controls.memory.rejections] : [undefined, []],
      locations: () => [controls.locations?.proposal, controls.locations?.rejections],
      todos: () => [controls.todoStatus?.changes?.[0], controls.todoStatus?.rejections],
      'go-to': () => [controls.goTo?.ref, controls.goTo?.rejections],
      'next-prompt': () => [controls.nextPrompt?.text, controls.nextPrompt?.rejections],
      highlights: () => [controls.highlights?.set, controls.highlights?.rejections]
    }[kind]() as [unknown, readonly unknown[] | undefined];
    expect(decoded[0]).toBeDefined();
    expect(decoded[1] ?? []).toEqual([]);
  });
});

describe('a trailer written as a call', () => {
  it.each([
    ['passage.search', 'passage-search'],
    ['prose_minion_passage_search', 'passage-search'],
    ['Category-Search', 'category-search'],
    ['draft.edit.run', 'draft-edit-run'],
    ['report.batch', 'report-batch'],
    ['file.edit', 'file-edit'],
    ['memory.proposal', 'memory'],
    ['go.to.turn', 'go-to'],
    ['todo_status', 'todos'],
    ['prose-minion-highlights', 'highlights'],
    ['next.prompt', 'next-prompt']
  ])('reads %s as the %s trailer', (name, kind) => {
    expect(workshopTrailerWrittenAsCall(name)).toBe(kind);
  });

  it('reads no capability, and nothing, as a trailer', () => {
    for (const name of ['resource.read', 'memory.catalog', 'secrets.read', '', undefined]) {
      expect(workshopTrailerWrittenAsCall(name)).toBeUndefined();
    }
  });
});
