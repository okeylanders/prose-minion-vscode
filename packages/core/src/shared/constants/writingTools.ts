/**
 * The writing tools: one entry per `WritingToolsFocus` (ADR 2026-07-03,
 * addendum of 2026-12-19, W1–W8). This is the one place a writing tool's
 * catalog facts live. The Workshop catalog, the sidebar's picker, the
 * "Streaming …" status label, the saved-report tool names and file prefixes,
 * and `isWritingToolsFocus` all derive from it.
 *
 * The key order is the catalog's order. `satisfies` forces an entry for every
 * member of the union and refuses one that isn't. Icons stay webview-side
 * (`workshopToolIcons.ts`); the role, instruction and fallback prompt stay
 * with the runner (`writingToolsAssistant.ts`), whose `Record`s the compiler
 * already holds complete.
 *
 * Ids, labels, status labels and file prefixes are saved or shown formats:
 * never change one in place. A description is written from what the tool's
 * prompt (`resources/system-prompts/writing-tools-assistant/focus/{id}.md`)
 * does.
 */

import type { WritingToolsFocus } from '@messages';

export type WritingToolGroup = 'Primary' | 'Craft & Voice' | 'Technical';

export interface WritingToolDefinition {
  /** The tool's name in both pickers and on a turn. */
  readonly label: string;
  readonly group: WritingToolGroup;
  /** One line, for the Workshop's Tools palette. */
  readonly description: string;
  /** The sidebar's All tools picker, which has room for more. */
  readonly sidebarDescription: string;
  /**
   * Help's Workshop tool list reads "{label} for {helpPhrase}"
   * (help/workshop.md, "Writing tools and private follow-ups"), which
   * personas read. `writingToolHelpSync.test.ts` holds the two together.
   */
  readonly helpPhrase: string;
  /** Shown as "Streaming {statusLabel}..." while the sidebar's run streams. */
  readonly statusLabel: string;
  /** A saved report's file name starts with this. */
  readonly filePrefix: string;
}

/* eslint-disable @typescript-eslint/naming-convention -- keyed by writing tool id. */
export const WRITING_TOOL_DEFINITIONS = {
  gestures: {
    label: 'Gestures',
    group: 'Primary',
    description: 'Static states turned into live events that change the scene.',
    sidebarDescription: 'Convert static conditions into live events — something happens, something changes, someone must respond.',
    helpPhrase: 'turning static states into live events',
    statusLabel: 'Gesture & Choreographic Events',
    filePrefix: 'gesture-analysis-'
  },
  cliche: {
    label: 'Cliché',
    group: 'Craft & Voice',
    description: 'Surface tired phrasings and stock images.',
    sidebarDescription: 'Dead metaphors, stock phrases, and over-elaborate purple prose — with priority triage.',
    helpPhrase: 'stock phrasing',
    statusLabel: 'Cliché Analysis',
    filePrefix: 'cliche-analysis-'
  },
  repetition: {
    label: 'Repetition',
    group: 'Craft & Voice',
    description: 'Echoed words, structures, and tics across the passage.',
    sidebarDescription: 'Echo words, action-beat tics, metaphor clusters, and sentence structure ruts.',
    helpPhrase: 'echoes',
    statusLabel: 'Repetition Analysis',
    filePrefix: 'repetition-analysis-'
  },
  'decision-points': {
    label: 'Decision Points',
    group: 'Craft & Voice',
    description: 'Safe middle-gradient words and hedges, where the prose could commit.',
    sidebarDescription: 'Middle-gradient word defaults and semantic airlocks — where prose stayed safe instead of committing.',
    helpPhrase: 'safe, hedged word choices',
    statusLabel: 'Decision Points Analysis',
    filePrefix: 'decision-points-analysis-'
  },
  'show-and-tell': {
    label: 'Show & Tell',
    group: 'Craft & Voice',
    description: 'Where you summarize vs. dramatize on the page.',
    sidebarDescription: 'Dramatization balance — under-rendered peaks that should show; over-labored transitions that should tell.',
    helpPhrase: 'where to summarize or dramatize',
    statusLabel: 'Show & Tell Analysis',
    filePrefix: 'show-and-tell-analysis-'
  },
  choreography: {
    label: 'Choreography',
    group: 'Craft & Voice',
    description: 'Spatial logic of movement through a scene.',
    sidebarDescription: 'Scene-wide movement audit — choreography defaults, zone-by-zone staging, and spatial continuity.',
    helpPhrase: 'movement',
    statusLabel: 'Choreography Analysis',
    filePrefix: 'choreography-analysis-'
  },
  'stock-and-signature': {
    label: 'Stock & Signature',
    group: 'Craft & Voice',
    description: 'Generic beats vs. your distinctive authorial moves.',
    sidebarDescription: 'Cognitive economy — maps functional stock, decorated stock, and signature beats at the peaks.',
    helpPhrase: 'stock beats and your signature moves',
    statusLabel: 'Stock & Signature Analysis',
    filePrefix: 'stock-signature-analysis-'
  },
  'craft-steering': {
    label: 'Craft Steering',
    group: 'Craft & Voice',
    description: 'Sound, rhythm, and how each sentence carries you into the next. Inspired by Le Guin’s Steering the Craft.',
    sidebarDescription: 'Sound, rhythm, and how each sentence carries you into the next. Inspired by Le Guin’s Steering the Craft.',
    helpPhrase: 'sound and rhythm',
    statusLabel: 'Craft Steering Analysis',
    filePrefix: 'craft-steering-analysis-'
  },
  placeholders: {
    label: 'Placeholders',
    group: 'Craft & Voice',
    description: 'Vague words to sharpen at the peaks; over-precise ones to soften in the background.',
    sidebarDescription: 'Vague where it should commit (somethings, noun fog, weak gradients); over-precise where it should breathe (loud transitions, stacked modifiers).',
    helpPhrase: 'language too vague at the peaks or too precise in the background',
    statusLabel: 'Placeholder Analysis',
    filePrefix: 'placeholder-analysis-'
  },
  scansion: {
    label: 'Scansion',
    group: 'Craft & Voice',
    description: 'How the passage sounds read aloud, read from measured syllables, stress and breath.',
    sidebarDescription: 'How the passage sounds read aloud — measured syllables, stress, twins, sags and breath, read against the moment, with measured revisions.',
    helpPhrase: 'a read-aloud report built on measured syllables and stress',
    statusLabel: 'Scansion Report',
    filePrefix: 'scansion-report-'
  },
  'restraint-and-resonance': {
    label: 'Restraint & Resonance',
    group: 'Craft & Voice',
    description: 'What could go quiet so the strongest lines are heard, and what to protect.',
    sidebarDescription: 'What should become quieter so something else can be heard — competing images, explanation after a moment has landed, beats and tags that interrupt — with the lines to protect named first.',
    helpPhrase: 'what could go quiet so the strongest lines are heard',
    statusLabel: 'Restraint & Resonance Analysis',
    filePrefix: 'restraint-resonance-analysis-'
  },
  'verbs-and-vitality': {
    label: 'Verbs & Vitality',
    group: 'Craft & Voice',
    description: 'Where each sentence’s energy sits: in its verb or parked around it. Stillness that works is kept.',
    sidebarDescription: 'Where a sentence’s energy sits — who acts, actions turned into nouns, auxiliary and participle weight, verbs bent on purpose — with three levels of change per candidate and the still lines to keep named first. Not a weak-verb count.',
    helpPhrase: 'where a sentence’s energy sits and which still lines to keep',
    statusLabel: 'Verbs & Vitality Analysis',
    filePrefix: 'verbs-vitality-analysis-'
  },
  style: {
    label: 'Style',
    group: 'Technical',
    description: 'Tense drift, POV breaks, and register shifts within the passage.',
    sidebarDescription: 'Style consistency — tense drift, POV breaks, and register shifts within the passage.',
    helpPhrase: 'tense, point of view and register drift',
    statusLabel: 'Style Consistency',
    filePrefix: 'style-consistency-'
  },
  editor: {
    label: 'Editor',
    group: 'Technical',
    description: 'Copyediting: grammar, spelling, dialogue punctuation, and mechanical consistency.',
    sidebarDescription: 'Copyediting pass — grammar, spelling, dialogue punctuation, and mechanical consistency.',
    helpPhrase: 'copyediting',
    statusLabel: 'Editor',
    filePrefix: 'editor-'
  },
  continuity: {
    label: 'Continuity',
    group: 'Technical',
    description: 'Logic inside the scene: positions, props, timeline, and what a character could know.',
    sidebarDescription: 'Internal scene logic — spatial impossibilities, vanishing props, timeline breaks, and info the character couldn\'t know.',
    helpPhrase: 'logic inside a scene',
    statusLabel: 'Continuity Check',
    filePrefix: 'continuity-check-'
  },
  fresh: {
    label: 'Fresh',
    group: 'Technical',
    description: 'Will a reader keep going? Agency, stakes, and pacing for the scene’s place in the story.',
    sidebarDescription: 'Engagement audit — character agency, stakes, and pacing calibrated to the scene\'s position in the story.',
    helpPhrase: 'reader engagement',
    statusLabel: 'Fresh Check',
    filePrefix: 'engagement-check-'
  }
} as const satisfies Record<WritingToolsFocus, WritingToolDefinition>;
/* eslint-enable @typescript-eslint/naming-convention */

/** The writing tools' ids, in catalog order. */
export const WRITING_TOOL_IDS = Object.keys(WRITING_TOOL_DEFINITIONS) as readonly WritingToolsFocus[];

/** True for a writing tool's id; never for an inherited property's name. */
export function isWritingToolId(value: unknown): value is WritingToolsFocus {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(WRITING_TOOL_DEFINITIONS, value);
}

/**
 * One value per writing tool, from its entry. The assertion is sound: every
 * key comes from the table, which `satisfies` holds to the whole union.
 */
export function mapWritingTools<T>(pick: (definition: WritingToolDefinition, id: WritingToolsFocus) => T): Record<WritingToolsFocus, T> {
  const mapped: Partial<Record<WritingToolsFocus, T>> = {};
  for (const id of WRITING_TOOL_IDS) {
    mapped[id] = pick(WRITING_TOOL_DEFINITIONS[id], id);
  }
  return mapped as Record<WritingToolsFocus, T>;
}
