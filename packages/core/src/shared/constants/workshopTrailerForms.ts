/**
 * One form per trailer kind, shown when a persona writes a trailer as a
 * capability call (ADR 2026-12-04 D10): `passage.search` named in a
 * `<prose-minion-tool-call>` is a trailer, written at the very end of a reply.
 * Fixed text, no model. Each form is the kind's taught example cut to one
 * frame, and `workshopTrailerForms.test.ts` decodes each through the
 * production extractor and its kind's judge with no rejection.
 */

import type { WorkshopTrailerWarningKind } from '@shared/types/messages/workshop/trailerWarning';

export interface WorkshopTrailerForm {
  /** The trailer's tag, as the persona prompt teaches it. */
  readonly tag: string;
  /** What the request is called in the correction's words. */
  readonly noun: string;
  /** One well-formed frame of the kind. */
  readonly form: string;
}

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the warning's kebab-case kinds. */
export const WORKSHOP_TRAILER_FORMS: Readonly<Record<WorkshopTrailerWarningKind, WorkshopTrailerForm>> = Object.freeze({
  'passage-search': {
    tag: 'prose-minion-passage-search',
    noun: 'passage search',
    form: '<prose-minion-passage-search>\n<question>Find every time Jasper adjusts his glasses.</question>\n<group>chapters</group>\n</prose-minion-passage-search>'
  },
  'category-search': {
    tag: 'prose-minion-category-search',
    noun: 'category search',
    form: '<prose-minion-category-search>\n<category>Expressions that suggest hesitation</category>\n<excerpt/>\n</prose-minion-category-search>'
  },
  'report-batch': {
    tag: 'prose-minion-report-batch',
    noun: 'report batch request',
    form: '<prose-minion-report-batch>\n<toolId>fresh</toolId>\n<group>chapters</group>\n</prose-minion-report-batch>'
  },
  'read-aloud': {
    tag: 'prose-minion-read-aloud',
    noun: 'read aloud request',
    form: '<prose-minion-read-aloud>\n<path group="chapters">alice/03.md</path>\n<startLine>12</startLine>\n<endLine>18</endLine>\n</prose-minion-read-aloud>'
  },
  'draft-edit-run': {
    tag: 'prose-minion-draft-edit-run',
    noun: 'Draft Edit request',
    form: '<prose-minion-draft-edit-run>\n<pass>proofread</pass>\n<group>excerpt</group>\n</prose-minion-draft-edit-run>'
  },
  'file-edit': {
    tag: 'prose-minion-file-edit',
    noun: 'suggested file edit',
    form: '<prose-minion-file-edit>\n  <excerpt/>\n  <why>The Rabbit\'s line lands harder alone.</why>\n  <find>said the Rabbit, quite out of breath.</find>\n  <replace-with>said the Rabbit.</replace-with>\n</prose-minion-file-edit>'
  },
  memory: {
    tag: 'prose-minion-memory-proposal',
    noun: 'memory note',
    form: '<prose-minion-memory-proposal>\n  <title>The Hatter might know the Rabbit</title>\n  <kind>idea</kind>\n  <summary>A possibility, not chosen: the Hatter and the White Rabbit knew each other before Alice arrived.</summary>\n</prose-minion-memory-proposal>'
  },
  locations: {
    tag: 'prose-minion-locations-proposal',
    noun: 'context-path suggestion',
    form: '<prose-minion-locations-proposal>\n  <group name="characters">\n    <pattern>Cast/**/*</pattern>\n  </group>\n</prose-minion-locations-proposal>'
  },
  todos: {
    tag: 'prose-minion-todo-status',
    noun: 'to-do change',
    form: '<prose-minion-todo-status>\n  <session>current</session>\n  <todo>todo-3-1763500000000</todo>\n  <status>completed</status>\n</prose-minion-todo-status>'
  },
  'go-to': {
    tag: 'prose-minion-go-to-turn',
    noun: 'link to a message',
    form: '<prose-minion-go-to-turn>current@room-id/turn-12</prose-minion-go-to-turn>'
  },
  'next-prompt': {
    tag: 'prose-minion-next-prompt',
    noun: 'suggested next message',
    form: '<prose-minion-next-prompt>Can you show me where the Rabbit\'s hurry first slows down?</prose-minion-next-prompt>'
  },
  highlights: {
    tag: 'prose-minion-highlights',
    noun: 'highlights',
    form: '<prose-minion-highlights>\n{\n  "title": "Mara\'s sweater",\n  "places": [\n    { "start": { "quote": "wool sweater" }, "note": "This is the blue sweater Mara puts on." }\n  ]\n}\n</prose-minion-highlights>'
  }
});
/* eslint-enable @typescript-eslint/naming-convention */

/** A name folded for comparison: case, `.`, `-` and `_` gone, then a leading `proseminion` (D10's rule, after D3's). */
export function foldWorkshopTrailerCallName(name: string): string {
  return name.toLowerCase().replace(/[._-]/g, '').replace(/^proseminion/, '');
}

/** The trailer a capability call's operation names, when it folds to one; undefined otherwise. */
export function workshopTrailerWrittenAsCall(operation: string | undefined): WorkshopTrailerWarningKind | undefined {
  if (!operation) {
    return undefined;
  }
  const folded = foldWorkshopTrailerCallName(operation);
  return (Object.keys(WORKSHOP_TRAILER_FORMS) as WorkshopTrailerWarningKind[])
    .find((kind) => foldWorkshopTrailerCallName(WORKSHOP_TRAILER_FORMS[kind].tag) === folded);
}
