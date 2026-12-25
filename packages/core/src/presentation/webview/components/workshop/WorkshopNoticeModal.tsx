/**
 * WorkshopNoticeModal — the paged "Workshop · beta" startup notice, in the
 * wide screenshot format from the 2026-07-27 design drop
 * (docs/design/pm-wk-notify.js + `Prose Minion - Notice Modal.html`). The
 * release's new features lead the tour (ADR 2026-09-30, Sprint 03 kickoff
 * decision 5): every machine sees the whole box again after a version bump,
 * so what changed comes first. The tour is also the writer's full guide, so
 * a previous release's `new` pages never retire: they stay on as `primer`
 * pages right after the newest, newest release first and in their original
 * order, ahead of the standing tour.
 *
 * Layout is two columns: an annotated media well on the left (screenshots of
 * the real controls, with numbered call-out boxes and a matching legend) and
 * the copy on the right, over a docked footer carrying "Don't show again",
 * the pager, and Dismiss.
 *
 * The call-out boxes are positioned in PERCENTAGES of their figure, so a
 * re-shot screenshot of the same crop keeps its annotations. Boxes are
 * decorative (`aria-hidden`); the legend below the well is the accessible
 * description of what each number points at.
 *
 * Dismissal semantics are unchanged: the footer's checkbox applies to the
 * whole box and is honored only by Dismiss — closing via X/Escape/backdrop
 * never records anything, so the tour returns next launch.
 *
 * Content is deterministic presentation copy and lives HERE, not in shared
 * constants: the host only ever needs the version string and the screenshot
 * names (shared/constants/workshopNotices.ts).
 */

import * as React from 'react';
import { WorkshopNoticeShot } from '@shared/constants/workshopNotices';
import { Icon, IconName } from '@components/shared/Icon';
import { getNoticeShotUri } from '@utils/proseMinionAssets';
import { WorkshopModalShell } from './WorkshopModalShell';
import { WorkshopConfigureGuide } from './WorkshopConfigureGuide';

/** A numbered call-out, sized and placed as a percentage of its figure. */
interface NoticeCallout {
  label: string;
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
}

interface NoticeFigure {
  kind: 'figure';
  shot: WorkshopNoticeShot;
  alt: string;
  /** Widest the figure is allowed to render, from the comp. */
  maxWidthPx: number;
  /** `aspect-ratio` for the figure box — also the visible crop when cropped. */
  ratio: string;
  /**
   * Image width as a percentage of the figure box. Present only for shots the
   * comp crops to their top-left region (the VS Code File menu), where the
   * source frame carries chrome the notice does not need.
   */
  cropWidthPercent?: number;
  callouts?: NoticeCallout[];
}

/** Three side-by-side thumbnails — the Conversation Controller's tabs. */
interface NoticeThumbRow {
  kind: 'thumbs';
  thumbs: Array<{ shot: WorkshopNoticeShot; alt: string; caption: string }>;
}

/**
 * A row of the thread's own action buttons, drawn inline because no screenshot
 * of them exists yet. Decorative, like a figure's call-outs: the legend is the
 * accessible description, keyed by each action's call-out label.
 */
interface NoticeActionRow {
  kind: 'actions';
  /** Where the row appears, e.g. "Under a reply". */
  caption: string;
  actions: ReadonlyArray<{ label: string; icon: IconName; callout?: string }>;
}

type NoticeMedia = NoticeFigure | NoticeThumbRow | NoticeActionRow;

/**
 * One legend row — the same "what does call-out N point at" data as
 * {@link NoticeCallout}, so it reads by property name too rather than by
 * position (PR #94 review, Parker).
 */
interface NoticeLegendRow {
  /** Matches the {@link NoticeCallout} label it explains. */
  label: string;
  /** The control's name, as it appears in the UI. */
  term: string;
  detail: string;
}

interface NoticePage {
  title: string;
  tag: 'new' | 'beta' | 'setup' | 'primer';
  upgradeWarning?: React.ReactNode;
  body: React.ReactNode;
  /** A second, quieter paragraph under the body, set off like the guide note. */
  note?: React.ReactNode;
  /** Heading over the media well ("Where to look"). */
  wellTitle: string;
  media: readonly NoticeMedia[];
  legend: readonly NoticeLegendRow[];
  /**
   * Sentence pointing at the full project-configuration walkthrough. The
   * renderer owns ALL spacing: `lead` gets a space after it, and `trail`
   * continues the sentence immediately, so a closing period reads "Locations."
   * and a following clause needs no hand-typed leading space. An earlier
   * revision made spacing the caller's job and promptly shipped "Locations ."
   * (PR #94 review, Parker/Cal) — a contract no type could enforce.
   */
  guideLink?: {
    lead: string;
    label: string;
    /** Continues straight after the link: punctuation, or ` and then …`. */
    trail?: string;
  };
}

const COMPOSER_CONTROLS_ALT = 'The Workshop composer control bar';

const PAGES: readonly NoticePage[] = [
  /* 2.21 pages (2.21.0 ships inside 2.21.1). */
  {
    title: 'New: Every saved report in one place',
    tag: 'new',
    upgradeWarning: (
      <>
        <b>Update every computer that shares this project before opening its sessions.</b>{' '}
        Once a session has a reply made in 2.21, 2.20 can&rsquo;t open it. To be able to go back,
        copy the entire <code>prose-minion/sessions/</code> folder, including{' '}
        <code>assets/</code>, before you continue.
      </>
    ),
    body: (
      <>
        Choose <b>Sessions → Saved reports…</b> to see every report Prose Minion has saved on your
        files, from the Assistant, the Workshop and batches. Group them by <b>File</b>,{' '}
        <b>Date</b> or <b>Tool</b>. <b>Open</b> reads a report without running the tool again, and{' '}
        <b>Delete</b> asks first and never touches your chapter.
      </>
    ),
    note: (
      <>
        Search by file or tool name, or for words inside the reports themselves. <b>Show</b>{' '}
        switches between the newest report from each tool and all versions, and an earlier version
        offers the current one.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'reports-tab-search',
        alt: 'The Reports tab of the saved-items screen, beside Bookmarks, To-dos and Reactions: “pepper” in the search box, Group by File, Date or Tool, and Show with Newest per tool and All versions',
        maxWidthPx: 250,
        ratio: '1008 / 450',
        callouts: [
          { label: '1', leftPercent: 50.2, topPercent: 4.3, widthPercent: 15.7, heightPercent: 17.3 },
          { label: '2', leftPercent: 7.7, topPercent: 25.6, widthPercent: 55.5, heightPercent: 19.1 },
          { label: '3', leftPercent: 68.2, topPercent: 46.9, widthPercent: 29.6, heightPercent: 16 },
          { label: '4', leftPercent: 16.1, topPercent: 67.4, widthPercent: 47.1, heightPercent: 15.1 }
        ]
      },
      {
        kind: 'figure',
        shot: 'reports-tab-text-hit',
        alt: 'A Restraint & Resonance report on chapters/07-a-mad-tea-party.md found by its text: the words around “pepper” under the report’s date and model, with Delete and Open',
        maxWidthPx: 225,
        ratio: '1008 / 600',
        callouts: [
          { label: '5', leftPercent: 15.5, topPercent: 44.3, widthPercent: 76.4, heightPercent: 14.8 },
          { label: '6', leftPercent: 15.5, topPercent: 78.7, widthPercent: 13.1, heightPercent: 13.3 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Reports', detail: 'every saved report in the project, beside Bookmarks, To-dos and Reactions.' },
      { label: '2', term: 'Search', detail: 'matches file and tool names, and words inside the reports.' },
      { label: '3', term: 'Group by', detail: 'File, Date or Tool.' },
      { label: '4', term: 'Show', detail: 'the newest report from each tool, or all versions.' },
      { label: '5', term: 'A hit in the text', detail: 'the words around the match, from inside the report.' },
      { label: '6', term: 'Open', detail: 'reads the report without running the tool again.' }
    ]
  },
  {
    title: 'New: Restraint & Resonance, and Verbs & Vitality',
    tag: 'new',
    body: (
      <>
        Two writing tools join <b>Craft &amp; Voice</b>. <b>Restraint &amp; Resonance</b> asks what
        a passage could lose so its strongest lines are heard. It only cuts, uses plainer words or
        moves a line. <b>Verbs &amp; Vitality</b> asks where each sentence&rsquo;s energy sits: in
        the verb, or somewhere quieter.
      </>
    ),
    note: (
      <>
        Both list what to keep before they suggest a change. Run either from <b>Tools</b>, or ask a
        persona to run one on a passage or a chapter.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'tools-restraint-verbs',
        alt: 'The Writing tools picker’s Craft & Voice group: Scansion, then the new Restraint & Resonance and Verbs & Vitality cards with their descriptions',
        maxWidthPx: 205,
        ratio: '1084 / 632',
        callouts: [
          { label: '1', leftPercent: 50.3, topPercent: 2, widthPercent: 48.6, heightPercent: 47.7 },
          { label: '2', leftPercent: 1.1, topPercent: 50.6, widthPercent: 48.6, heightPercent: 47.7 }
        ]
      },
      {
        kind: 'figure',
        shot: 'restraint-volume-ladder',
        alt: 'Part of a Restraint & Resonance report on made-up text: the Volume Ladder, with the stretch as written, then a Quieter version, what is heard now and what is lost',
        maxWidthPx: 225,
        ratio: '956 / 610',
        callouts: [
          { label: '3', leftPercent: 2.1, topPercent: 62.3, widthPercent: 95.8, heightPercent: 17.2 }
        ]
      },
      {
        kind: 'figure',
        shot: 'verbs-parked-energy',
        alt: 'Part of a Verbs & Vitality report on made-up text: a candidate sentence, where its energy sits, then a Minimal version',
        maxWidthPx: 225,
        ratio: '956 / 416',
        callouts: [
          { label: '4', leftPercent: 7.1, topPercent: 44.7, widthPercent: 90.8, heightPercent: 25.3 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Restraint & Resonance', detail: 'under Craft & Voice in Tools.' },
      { label: '2', term: 'Verbs & Vitality', detail: 'in the same group.' },
      { label: '3', term: 'Quieter', detail: 'a Volume Ladder rung, with the surplus cut.' },
      { label: '4', term: 'Where the energy sits', detail: 'the words holding the action, not the verb.' }
    ]
  },
  {
    title: 'New: Reports that finish',
    tag: 'new',
    body: (
      <>
        On the default settings, a model could use its whole limit thinking and return an empty
        report. <b>Max Tokens</b> is now the length of the reply, and thinking gets its own room on
        top, set by the model&rsquo;s <b>Reasoning</b> level.
      </>
    ),
    note: (
      <>
        Thinking is billed on top of the reply, and a price shown before a run counts a typical
        amount of it. If a model still spends everything thinking, you see why and which settings
        to change, and no persona comments on a report that never came.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'settings-max-tokens',
        alt: 'The Max Tokens setting, 10000: Maximum length of a reply. A model that thinks first gets extra room for it, set by its Reasoning level, and that thinking is billed on top',
        maxWidthPx: 320,
        ratio: '1254 / 447',
        callouts: [
          { label: '1', leftPercent: 2.4, topPercent: 54.5, widthPercent: 95.2, heightPercent: 38.3 }
        ]
      },
      {
        kind: 'figure',
        shot: 'no-reply-at-limit',
        alt: 'A Fresh run in the Workshop that returned no report: the app’s line says the model spent its output tokens thinking, and to lower Reasoning, raise Max Tokens or choose another model',
        maxWidthPx: 310,
        ratio: '1016 / 536',
        callouts: [
          { label: '2', leftPercent: 4.9, topPercent: 33.1, widthPercent: 90.2, heightPercent: 42.2 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Max Tokens', detail: 'the length of the reply. Thinking gets its own room on top.' },
      { label: '2', term: 'The app’s line', detail: 'says the model spent its limit thinking, and which settings to change.' }
    ]
  },
  {
    title: 'New: Costs that say who billed you',
    tag: 'new',
    body: (
      <>
        If you use your own OpenAI or Anthropic key through OpenRouter, a cost now names that key,
        such as &ldquo;$0.04, billed to your OpenAI key&rdquo;, where it used to read
        &ldquo;$0.00&rdquo;.
      </>
    ),
    note: (
      <>
        When the provider&rsquo;s charge isn&rsquo;t reported, you see an estimate marked
        &ldquo;≈&rdquo;. A reply that mixes your key and OpenRouter&rsquo;s own capacity shows each
        part. Saved reports, batches, Proofread, Craft Flags and Lightbox boards use the same words.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'reply-cost-own-key',
        alt: 'Jill’s reply with its usage line: $0.04, your Anthropic key, 6,200 fresh, 0 cached',
        maxWidthPx: 320,
        ratio: '1008 / 310',
        callouts: [
          { label: '1', leftPercent: 29.5, topPercent: 31.6, widthPercent: 65.9, heightPercent: 17.9 }
        ]
      },
      {
        kind: 'figure',
        shot: 'reply-cost-call-table',
        alt: 'A reply’s usage table with three calls: an estimate billed to your Anthropic key, a charge billed to your OpenAI key and one billed by OpenRouter, a total, and a sentence that lists each part',
        maxWidthPx: 270,
        ratio: '940 / 1024',
        callouts: [
          { label: '2', leftPercent: 79.3, topPercent: 11.1, widthPercent: 16.9, heightPercent: 54.8 },
          { label: '3', leftPercent: 3.8, topPercent: 65.5, widthPercent: 92.3, heightPercent: 8.6 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Usage line', detail: 'the cost, and the key that was billed.' },
      { label: '2', term: 'Cost', detail: 'each call’s figure and who billed it. ≈ marks an estimate.' },
      { label: '3', term: 'Each part', detail: 'your keys and OpenRouter, listed separately.' }
    ]
  },
  {
    title: 'New: Untouched tabs, and smaller touches',
    tag: 'new',
    body: (
      <>
        Close a Workshop tab you never used and it leaves nothing under <b>Unsaved Sessions</b>,
        even in a project with pinned context. Open a saved session from one and it opens in that
        tab.
      </>
    ),
    note: (
      <>
        A tab from before this update can still count its pinned files until you press <b>New</b>{' '}
        in it. Decision Points leaves plain <i>said</i>, <i>told</i> and <i>asked</i> alone, six
        tools have corrected descriptions under <b>Tools</b>, and nine more models join the
        pickers.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'launcher-unsaved-sessions',
        alt: 'The sidebar’s Workshop sessions menu, open from the arrow beside Workshop: Recent Saved Sessions, then Unsaved Sessions with one session and its last message, and Manage…',
        maxWidthPx: 200,
        ratio: '936 / 864',
        callouts: [
          { label: '1', leftPercent: 86.6, topPercent: 2.8, widthPercent: 10.9, heightPercent: 17.9 },
          { label: '2', leftPercent: 4.2, topPercent: 48.5, widthPercent: 91.7, heightPercent: 35.1 }
        ]
      },
      {
        kind: 'figure',
        shot: 'tools-technical-descriptions',
        alt: 'The Writing tools picker’s Technical group: Style, Editor, Continuity and Fresh, each with its description',
        maxWidthPx: 260,
        ratio: '1084 / 632',
        callouts: [
          { label: '3', leftPercent: 1.1, topPercent: 1.9, widthPercent: 48.6, heightPercent: 47.7 },
          { label: '4', leftPercent: 1.1, topPercent: 50.6, widthPercent: 48.6, heightPercent: 47.7 },
          { label: '5', leftPercent: 50.3, topPercent: 50.6, widthPercent: 48.6, heightPercent: 47.7 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Workshop sessions', detail: 'the arrow beside Workshop in the sidebar.' },
      { label: '2', term: 'Unsaved Sessions', detail: 'only tabs you worked in. An untouched tab leaves no entry.' },
      { label: '3', term: 'Style', detail: 'tense drift, POV breaks and register shifts.' },
      { label: '4', term: 'Continuity', detail: 'logic inside the scene: positions, props and timeline.' },
      { label: '5', term: 'Fresh', detail: 'whether a reader keeps going.' }
    ]
  },
  /* 2.20.0 pages, now primers. */
  {
    title: 'Saved reports, and a batch of them',
    tag: 'primer',
    body: (
      <>
        Prose Minion now keeps a copy of each finished analysis of a file or a selection. In the
        Assistant, select <b>Saved reports</b> beside the file name, then <b>Open</b> to read an
        earlier report without running the tool again. Ask a persona to check saved reports, or a
        past dictionary entry, before it runs anything.
      </>
    ),
    note: (
      <>
        Ask a persona for a batch, such as Fresh on each chapter. The card shows the files, the
        tools and an estimated price. <b>Run</b> approves the calls and saves each result;{' '}
        <b>Stop</b> keeps what is already saved. Turn off <b>Reports: Save Automatically</b> to
        stop new copies.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'saved-reports-list',
        alt: 'The Saved reports list for chapters/alice-ch1.md: Newest per tool and All versions, and the newest Fresh report with Open and Delete',
        maxWidthPx: 270,
        ratio: '1260 / 780',
        callouts: [
          { label: '1', leftPercent: 2.6, topPercent: 31.2, widthPercent: 28.2, heightPercent: 14.2 },
          { label: '2', leftPercent: 55.8, topPercent: 78.8, widthPercent: 18.8, heightPercent: 14.2 }
        ]
      },
      {
        kind: 'figure',
        shot: 'report-batch-card',
        alt: 'The foot of a Workshop card, Save a batch of reports: one request per tool for each whole file, four requests, an estimated price, Run and Cancel',
        maxWidthPx: 330,
        ratio: '900 / 368',
        callouts: [
          { label: '3', leftPercent: 2.9, topPercent: 40.5, widthPercent: 40.6, heightPercent: 36.2 },
          { label: '4', leftPercent: 62.2, topPercent: 52.3, widthPercent: 18.2, heightPercent: 21.7 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Newest per tool', detail: 'one report for each tool. All versions lists every earlier one.' },
      { label: '2', term: 'Open', detail: 'reads the report without running the tool again.' },
      { label: '3', term: 'Estimated cost', detail: 'the model, the requests and an estimated price.' },
      { label: '4', term: 'Run', detail: 'approves the calls shown. Cancel sends nothing.' }
    ]
  },
  {
    title: 'A persona proposes a new file',
    tag: 'primer',
    body: (
      <>
        Ask for a character note, a theme document, or a new chapter. The card shows the group,
        the path, any new folders and the whole proposed file. <b>Create</b> saves it and opens it
        beside the conversation; <b>Decline</b> leaves your project alone. A file already at that
        path is never replaced.
      </>
    ),
    note: (
      <>
        <b>Remove</b> moves the file to the Trash after you confirm, while it is still unchanged.
        Create needs VS Code desktop on macOS or Linux with one trusted local project folder; on
        Windows it is unavailable for now. <b>Suggested file edits</b> turns these suggestions
        off too.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'create-file-card',
        alt: 'A New file card, pending: the Characters group, the path characters/cheshire-cat.md, the new folder characters/, Proposed contents, Create and Decline',
        maxWidthPx: 315,
        ratio: '900 / 602',
        callouts: [
          { label: '1', leftPercent: 2.2, topPercent: 12.9, widthPercent: 95.6, heightPercent: 31.5 },
          { label: '2', leftPercent: 2.2, topPercent: 61.5, widthPercent: 95.6, heightPercent: 8.6 },
          { label: '3', leftPercent: 2.2, topPercent: 85.8, widthPercent: 19.3, heightPercent: 11.3 }
        ]
      },
      {
        kind: 'figure',
        shot: 'create-file-created',
        alt: 'The foot of the same card after Create: Saved to disk, how to recover the file from the Trash, Open and Remove',
        maxWidthPx: 315,
        ratio: '900 / 464',
        callouts: [
          { label: '4', leftPercent: 2.2, topPercent: 81.5, widthPercent: 13.7, heightPercent: 14.6 },
          { label: '5', leftPercent: 16, topPercent: 81.5, widthPercent: 16.4, heightPercent: 14.6 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'The file', detail: 'its group, its path and any new folders.' },
      { label: '2', term: 'Proposed contents', detail: 'opens the whole file before anything is saved.' },
      { label: '3', term: 'Create', detail: 'saves the file and opens it beside the conversation.' },
      { label: '4', term: 'Open', detail: 'shows the new file again.' },
      { label: '5', term: 'Remove', detail: 'moves the unchanged file to the Trash after you confirm.' }
    ]
  },
  {
    title: 'A persona asks for Proofread or Craft Flags',
    tag: 'primer',
    body: (
      <>
        Try &ldquo;Proofread the file behind this excerpt&rdquo; or &ldquo;Check Chapter 7 for
        gestures and continuity.&rdquo; The card shows the file, the whole file or your pinned
        lines, the model and an estimated price. <b>Run</b> opens the file beside the Workshop and
        starts the pass. Flags land in the editor and <b>Problems</b>, and you choose what to fix.
      </>
    ),
    note: (
      <>
        <b>Stop</b> on the card cancels the run. Once it has started, it finishes even if you close
        the Workshop; choose <b>Cancel</b> in VS Code&rsquo;s progress notification to stop it then.
        Your next message to the persona carries the counts.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'draft-edit-card',
        alt: 'A Craft Flags card for chapters/alice-ch2.md: Whole file or Excerpt, lines 12–40, Gesture and Continuity, two requests, an estimated price, Run and Cancel',
        maxWidthPx: 290,
        ratio: '900 / 640',
        callouts: [
          { label: '1', leftPercent: 3.4, topPercent: 25, widthPercent: 90.8, heightPercent: 11.4 },
          { label: '2', leftPercent: 2.9, topPercent: 65.5, widthPercent: 40.5, heightPercent: 21.1 },
          { label: '3', leftPercent: 62.2, topPercent: 72.5, widthPercent: 18.2, heightPercent: 12.5 }
        ]
      },
      {
        kind: 'figure',
        shot: 'draft-edit-result',
        alt: 'The same card, complete: 7 flags in Problems, 5 gesture and 2 continuity, and what was spent',
        maxWidthPx: 290,
        ratio: '900 / 588',
        callouts: [
          { label: '4', leftPercent: 2.9, topPercent: 41, widthPercent: 94.2, heightPercent: 12.6 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Whole file or Excerpt', detail: 'the whole file, or only your pinned lines.' },
      { label: '2', term: 'Estimated cost', detail: 'the model, the requests and an estimated price.' },
      { label: '3', term: 'Run', detail: 'opens the file beside the Workshop and starts the pass.' },
      { label: '4', term: 'The result', detail: 'how many flags landed in Problems. Your text is unchanged.' }
    ]
  },
  {
    title: 'Searches that page, and reads with line numbers',
    tag: 'primer',
    body: (
      <>
        A persona&rsquo;s search of your project files now pages through every match, 20 at a
        time, with the total and how many files matched. When you mention a line in a to-do, a
        Problem or a search result, a persona can read the file with its real line numbers.
      </>
    ),
    note: (
      <>
        Search results send only the sections a persona asks for: a summary and counts by file,
        or context and clusters when it needs them. The Category Search card shows which
        sections the persona will receive.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'numbered-read-card',
        alt: 'A Project Resources card for alice-ch1.md, lines 21–26 of 148, delivered with line numbers: each line of the passage starts with its number',
        maxWidthPx: 305,
        ratio: '968 / 906',
        callouts: [
          { label: '1', leftPercent: 3, topPercent: 10.6, widthPercent: 91.7, heightPercent: 6.6 },
          { label: '2', leftPercent: 5.4, topPercent: 59.5, widthPercent: 89.3, heightPercent: 38.7 }
        ]
      },
      {
        kind: 'figure',
        shot: 'category-search-sections',
        alt: 'The top of a Category Search card for Clocks and time, with the row Sections for Jill: summary, context',
        maxWidthPx: 400,
        ratio: '988 / 290',
        callouts: [
          { label: '3', leftPercent: 1.5, topPercent: 72, widthPercent: 97, heightPercent: 25 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'With line numbers', detail: 'the card says which lines it holds, and that they are numbered.' },
      { label: '2', term: 'Numbered lines', detail: 'each line starts with its number in the file.' },
      { label: '3', term: 'Sections for Jill', detail: 'the parts of the result the persona will receive.' }
    ]
  },
  {
    title: 'Tidier context rows, and smaller touches',
    tag: 'primer',
    body: (
      <>
        In <b>Material → Context</b>, each file takes its own row, with its × at the right. Remove
        one and focus moves to the next ×, so you can click the same spot to clear several.
      </>
    ),
    note: (
      <>
        <b>Save session</b> suggests a name after a Tools run, even before you type a message.
        A whole file chosen as the Assistant&rsquo;s excerpt dims the text behind its name. When a
        suggested edit is too long or can&rsquo;t be applied, the warning says why, and{' '}
        <b>Copy replacement</b> lets you paste it yourself.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'context-rows',
        alt: 'Material, Context: four files, each on its own row with its word count and an × at the right, the second × focused',
        maxWidthPx: 330,
        ratio: '702 / 452',
        callouts: [
          { label: '1', leftPercent: 86.9, topPercent: 39.4, widthPercent: 6.8, heightPercent: 54.6 }
        ]
      },
      {
        kind: 'figure',
        shot: 'assistant-whole-file-excerpt',
        alt: 'The Assistant’s excerpt box holding a whole file: chapters/alice-ch1.md and Saved reports (3) over the dimmed text',
        maxWidthPx: 330,
        ratio: '1224 / 678',
        callouts: [
          { label: '2', leftPercent: 9, topPercent: 44.5, widthPercent: 46.5, heightPercent: 19 }
        ]
      }
    ],
    legend: [
      { label: '1', term: '×', detail: 'removes that file. Focus moves to the next ×, in the same spot.' },
      { label: '2', term: 'A whole file', detail: 'its name sits over the dimmed text of the Assistant’s excerpt.' }
    ]
  },
  /* 2.19.0 and 2.18.0 pages, now primers. */
  {
    title: 'Show a persona a picture',
    tag: 'primer',
    body: (
      <>
        Attach a map, a marked-up page, or a screenshot to your next message. Choose{' '}
        <b>Attach image…</b> in the composer&rsquo;s <b>+</b> menu, paste an image, or drop image
        files on the composer. Up to four PNG, JPEG, WebP, or GIF images ride one message, and a
        model that can see images is sent the picture.
      </>
    ),
    note: (
      <>
        The model browser marks the models that can see images <b>sees images</b>. If this
        conversation&rsquo;s model can&rsquo;t, a line under the pills says so and nothing is
        sent. Click a sent image to open it, or <b>Open in editor tab</b> to zoom. Images are
        kept in <code>prose-minion/sessions/assets/</code> and need one project folder open.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'image-pills-staged',
        alt: 'The composer with two image pills, PNG 1200×800 and JPEG 1176×1568 scaled, beside a file pill, above a message about a garden map',
        maxWidthPx: 440,
        ratio: '1524 / 534',
        callouts: [
          { label: '1', leftPercent: 4.2, topPercent: 9.7, widthPercent: 27.7, heightPercent: 15 },
          { label: '2', leftPercent: 5.1, topPercent: 66.5, widthPercent: 4.7, heightPercent: 13.5 }
        ]
      },
      {
        kind: 'figure',
        shot: 'image-sent-thumbnails',
        alt: 'The sent message with its two image thumbnails and a file chip above the bubble',
        maxWidthPx: 440,
        ratio: '1464 / 592',
        callouts: [
          { label: '3', leftPercent: 67.9, topPercent: 4.7, widthPercent: 30.2, heightPercent: 32.4 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'An image', detail: 'press its thumbnail to open it, or × to remove it.' },
      { label: '2', term: '+', detail: 'holds Attach image…. You can also paste or drop one.' },
      { label: '3', term: 'Sent images', detail: 'sit above the message. Click one to open it.' }
    ]
  },
  {
    title: 'The tabs follow your VS Code theme',
    tag: 'primer',
    body: (
      <>
        The Workshop and Lightbox tabs now draw in your VS Code theme, light, dark, or high
        contrast, as the sidebar does, and the coral accent stays. One <b>Theme</b> setting
        covers the sidebar and every tab, and the toggle in this tab&rsquo;s header switches
        them all at once.
      </>
    ),
    note: (
      <>
        The setting was renamed, so if you had pinned Prose Minion&rsquo;s warm-dark palette,
        pin it again with the toggle. Warm-dark looks exactly as it did.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'theme-toggle-light',
        alt: 'The Workshop header under a light VS Code theme, with the Editor theme toggle on at its right',
        maxWidthPx: 440,
        ratio: '1400 / 344',
        callouts: [
          { label: '1', leftPercent: 77.5, topPercent: 62, widthPercent: 20, heightPercent: 26 }
        ]
      },
      {
        kind: 'figure',
        shot: 'theme-toggle-high-contrast',
        alt: 'The same header under VS Code’s High Contrast theme: black, with bright borders around each control and the coral toggle',
        maxWidthPx: 440,
        ratio: '1400 / 344',
        callouts: [
          { label: '2', leftPercent: 6, topPercent: 62, widthPercent: 71.5, heightPercent: 27 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Editor theme', detail: 'on, the sidebar and every tab follow your VS Code theme. Off, they use warm-dark.' },
      { label: '2', term: 'High Contrast', detail: 'borders come from your theme, and the coral accent stays.' }
    ]
  },
  {
    title: 'A suggested next message',
    tag: 'primer',
    body: (
      <>
        When a persona sees a clear next step, it can suggest your next message as faint text in
        the empty message box. Press <b>Tab</b> to make it your draft, or <b>Esc</b> to dismiss
        it. It is never sent unless you send it, and most replies carry none.
      </>
    ),
    note: (
      <>
        Turn suggestions off under <b>Conversation settings → Advanced → Next prompt
        suggestions</b>. The choice saves at once and applies from your next message.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'next-prompt-ghost',
        alt: 'The empty message box showing a faint suggested message, with the hint Tab to use Jill’s suggestion, Esc to dismiss',
        maxWidthPx: 440,
        ratio: '1524 / 490',
        callouts: [
          { label: '1', leftPercent: 5.1, topPercent: 16.3, widthPercent: 89, heightPercent: 21.6 },
          { label: '2', leftPercent: 30, topPercent: 40.5, widthPercent: 40, heightPercent: 9.5 }
        ]
      },
      {
        kind: 'figure',
        shot: 'advanced-drawings-next-prompt',
        alt: 'Conversation settings, Advanced: the Drawings in replies and Next prompt suggestions rows, each with a switch',
        maxWidthPx: 440,
        ratio: '1180 / 560',
        callouts: [
          { label: '3', leftPercent: 89.3, topPercent: 51.4, widthPercent: 8.1, heightPercent: 13.5 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'The suggestion', detail: 'faint text in the empty message box.' },
      { label: '2', term: 'Tab or Esc', detail: 'Tab makes it your draft. Esc dismisses it.' },
      { label: '3', term: 'Next prompt suggestions', detail: 'turns them off, under Conversation settings → Advanced.' }
    ]
  },
  {
    title: 'Drawings in replies, and “What’s new?”',
    tag: 'primer',
    body: (
      <>
        Turn on <b>Conversation settings → Advanced → Drawings in replies</b> and a persona can
        draw when a picture explains better than prose: a flowchart of plot beats, a timeline, a
        mind map, or a small sketch. Prose Minion removes anything in a drawing that could run or
        load. Drawings are off by default, because they cost output tokens.
      </>
    ),
    note: (
      <>
        Ask a host or guest &ldquo;What&rsquo;s new?&rdquo; or &ldquo;When did Find in chat
        arrive?&rdquo; and it answers from the release notes that ship with Prose Minion.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'advanced-drawings-next-prompt',
        alt: 'Conversation settings, Advanced: the Drawings in replies and Next prompt suggestions rows, each with a switch',
        maxWidthPx: 440,
        ratio: '1180 / 560',
        callouts: [
          { label: '1', leftPercent: 89.3, topPercent: 5.2, widthPercent: 8.1, heightPercent: 13.5 }
        ]
      },
      {
        kind: 'figure',
        shot: 'drawing-in-reply',
        alt: 'Jill’s reply with a flowchart of four plot beats drawn on a light card between two paragraphs',
        maxWidthPx: 440,
        ratio: '1448 / 884',
        callouts: [
          { label: '2', leftPercent: 3.7, topPercent: 25.3, widthPercent: 92.5, heightPercent: 37.1 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Drawings in replies', detail: 'turns drawings on, under Conversation settings → Advanced.' },
      { label: '2', term: 'A drawing', detail: 'shown as a picture on a light card.' }
    ]
  },
  {
    title: 'A tab that keeps up with git pull',
    tag: 'primer',
    body: (
      <>
        A Workshop tab follows its session file on disk. After a <code>git pull</code>, a
        checkout, or a save in another window, a tab with nothing unsaved reloads in place and
        keeps your draft. A tab with unsaved work keeps it as a &ldquo;(local recovery)&rdquo;
        session first, then asks: <b>Reload</b> or <b>Save mine as a copy</b>.
      </>
    ),
    note: (
      <>
        A reply in progress, or a persona&rsquo;s search with results you haven&rsquo;t sent, is
        never interrupted. If the file is removed, choose <b>Save again</b> or <b>Close</b>.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'session-file-changed',
        alt: 'A banner under the Workshop header: This session changed on disk. Your unsaved changes are kept as a local recovery session, with Reload and Save mine as a copy',
        maxWidthPx: 440,
        ratio: '1120 / 214',
        callouts: [
          { label: '1', leftPercent: 5.6, topPercent: 51, widthPercent: 11.1, heightPercent: 30 },
          { label: '2', leftPercent: 17.2, topPercent: 51, widthPercent: 22.9, heightPercent: 30 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Reload', detail: 'shows the session as it is on disk now.' },
      { label: '2', term: 'Save mine as a copy', detail: 'goes on in the “(local recovery)” session that holds your work.' }
    ]
  },
  {
    title: 'Hear how a passage moves with Cadence',
    tag: 'primer',
    body: (
      <>
        Open <b>Metrics → Cadence</b> in the sidebar, choose <b>Selection</b> or{' '}
        <b>Active File</b>, and press <b>Measure</b>. Prose Minion counts syllables and maps
        stress on your machine, for free. Each sentence shows its beats, and the key switches on
        overlays for sags, consonant pileups, breaths, and twin sentences.
      </>
    ),
    note: (
      <>
        Jump from a measured sentence to its place in the editor. When a word&rsquo;s stress is
        unknown or wrong, say how it&rsquo;s stressed once and Cadence uses that for the whole
        project. Stress is how a word is said alone, so speech can shift it.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'cadence-measured',
        alt: 'The Cadence tab after measuring seven lines of tea-party.md: Measure again, Listen, and Scansion Report above the Measured tab, a key of overlays, and three sentences with stress marks under each word',
        maxWidthPx: 240,
        ratio: '888 / 1698',
        callouts: [
          { label: '1', leftPercent: 5.4, topPercent: 15.8, widthPercent: 43.7, heightPercent: 4.2 },
          { label: '2', leftPercent: 5.2, topPercent: 53.7, widthPercent: 89.6, heightPercent: 11.5 },
          { label: '3', leftPercent: 5.2, topPercent: 66.8, widthPercent: 89.6, heightPercent: 31.6 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Measure', detail: 'counts syllables and maps stress, with no model.' },
      { label: '2', term: 'Key', detail: 'switch overlays for sags, pileups, breaths, and twins.' },
      { label: '3', term: 'Sentences', detail: 'each word’s beats, with a count and how the line ends.' }
    ]
  },
  {
    title: 'Listen, and a Scansion Report',
    tag: 'primer',
    body: (
      <>
        On a measured passage, <b>Listen</b> shows an estimated price, then asks a model whether
        the rhythm serves the moment. Each claim names the sentences it is about, and Cadence
        checks every claim against the measured sentences before showing it.{' '}
        <b>Cadence model (Listen)</b> follows the Workshop model until you choose one.
      </>
    ),
    note: (
      <>
        <b>Scansion Report</b> measures the passage before any model call. The report opens with
        a <b>Quick Diagnostic</b> and ends with a measured table, and suggested revisions are
        measured too. Find it on the Cadence tab, under <b>Craft &amp; Voice → Scansion</b> in
        Writing Tools, and in the Workshop&rsquo;s <b>Tools</b> picker. Listen and the report
        each make one model call.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'cadence-reading',
        alt: 'A Listen reading of four claims. The first serves the moment and names sentences S1 and S2. The third works against the moment and offers one way the sentence could go, with its measured beats',
        maxWidthPx: 250,
        ratio: '888 / 1336',
        callouts: [
          { label: '1', leftPercent: 5.2, topPercent: 11.1, widthPercent: 89.6, heightPercent: 21.9 },
          { label: '2', leftPercent: 8.1, topPercent: 73.2, widthPercent: 84.2, heightPercent: 24.1 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'A claim', detail: 'says what the rhythm does, for the sentences it names.' },
      { label: '2', term: 'One way it could go', detail: 'a suggested line, measured like your own.' }
    ]
  },
  {
    title: 'Personas measure your prose',
    tag: 'primer',
    body: (
      <>
        Ask a host or guest how often you use a word, where your sentences run long, or whether
        lines end on the same beat. A persona can run prose statistics, style flags, word
        frequency, word search, and cadence on the excerpt, Selected Text, your configured
        groups, and files in them.
      </>
    ),
    note: (
      <>
        These measures run on your machine, with no separate model call. A card in the thread
        names the measure, and opening it shows the counts the persona answered from.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'persona-measure-card',
        alt: 'A Prose Measures card for a Word search requested by Jill, opened to its rows: four occurrences of suddenly in chapter one, each with its line and the words around it',
        maxWidthPx: 480,
        ratio: '1328 / 1028',
        callouts: [
          { label: '1', leftPercent: 2.7, topPercent: 9.9, widthPercent: 94.6, heightPercent: 7.6 },
          { label: '2', leftPercent: 2.6, topPercent: 17.5, widthPercent: 94.9, heightPercent: 61.5 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'The measure', detail: 'which one ran, and who asked for it.' },
      { label: '2', term: 'The counts', detail: 'every figure comes from your own text.' }
    ]
  },
  {
    title: 'Session names and summaries',
    tag: 'primer',
    body: (
      <>
        <b>Save session</b> starts with a name built from the excerpt&rsquo;s file, the host
        persona, and the day the room started, such as &ldquo;alice-ch3.md - Jill - Nov 4,
        2026&rdquo;. In an unnamed room, the helper can suggest a few words for the middle and
        draft <b>Topics discussed</b>. It never replaces what you typed.
      </>
    ),
    note: (
      <>
        <b>Changes performed</b> lists the session&rsquo;s file edits, to-dos, notes, and
        searches from its own records. Session browser search matches summaries, and personas
        see them when they look through past sessions. Each suggestion is a small call on the
        helper model. Turn them off with <b>Workshop › Helper Drafts</b> in Settings.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'session-save-summary',
        alt: 'The Save session sheet: a session name suggested by the helper, a Topics discussed box drafted by the helper with Draft again beside it, and Changes performed listing file edits, to-dos, memory notes, and a passage search',
        maxWidthPx: 480,
        ratio: '1620 / 945',
        callouts: [
          { label: '1', leftPercent: 1.4, topPercent: 5.9, widthPercent: 97.3, heightPercent: 10.2 },
          { label: '2', leftPercent: 3.3, topPercent: 47.3, widthPercent: 93.3, heightPercent: 16.2 },
          { label: '3', leftPercent: 3.3, topPercent: 73.5, widthPercent: 93.3, heightPercent: 24.5 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Session name', detail: 'file, a few words, and the day the room started.' },
      { label: '2', term: 'Topics discussed', detail: 'yours to edit, and searchable in the session browser.' },
      { label: '3', term: 'Changes performed', detail: 'listed from the session’s records.' }
    ]
  },
  {
    title: 'To-dos, Reactions, and Bookmarks on one screen',
    tag: 'primer',
    body: (
      <>
        <b>Sessions → To-dos…</b> lists every to-do in this conversation and your saved
        sessions. <b>Complete</b>, <b>Dismiss</b>, or <b>Reopen</b> one where it is listed, and{' '}
        <b>Undo</b> the change. <b>Sessions → Reactions…</b> lists every message with a
        reaction, filtered by reaction and by who reacted.
      </>
    ),
    note: (
      <>
        Bookmarks, To-dos, and Reactions share one screen with a tab for each.{' '}
        <b>Open at message</b> opens a saved session in the tab that already has it, or in a new
        tab, so the room you are in stays put. Personas can list reacted messages too.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'saved-screen-todos',
        alt: 'The To-dos screen with tabs for Bookmarks, To-dos, and Reactions, a Show filter for Open, Completed, Dismissed, and All, and an open to-do with Complete, Dismiss, and Show in thread',
        maxWidthPx: 440,
        ratio: '1456 / 786',
        callouts: [
          { label: '1', leftPercent: 1, topPercent: 1.8, widthPercent: 35, heightPercent: 10.4 },
          { label: '2', leftPercent: 5.7, topPercent: 38, widthPercent: 46, heightPercent: 8.4 },
          { label: '3', leftPercent: 10.5, topPercent: 84.2, widthPercent: 23.5, heightPercent: 11.2 }
        ]
      },
      {
        kind: 'figure',
        shot: 'saved-screen-reactions',
        alt: 'The Reactions tab: a row of reaction filters with counts, a By row for Anyone, You, or A persona, and a reacted message from this conversation with Preview and Show in thread',
        maxWidthPx: 440,
        ratio: '1456 / 610',
        callouts: [
          { label: '4', leftPercent: 10.6, topPercent: 2, widthPercent: 65.7, heightPercent: 10.5 },
          { label: '5', leftPercent: 10.6, topPercent: 13.4, widthPercent: 34, heightPercent: 10.2 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Tabs', detail: 'Bookmarks, To-dos, and Reactions on one screen.' },
      { label: '2', term: 'Show', detail: 'open, completed, dismissed, or all.' },
      { label: '3', term: 'Complete · Dismiss', detail: 'change a to-do where it is listed, then Undo if you need to.' },
      { label: '4', term: 'Reaction', detail: 'show one reaction, or several.' },
      { label: '5', term: 'By', detail: 'anyone, you, or a persona.' }
    ]
  },
  {
    title: 'See a request that didn’t go through',
    tag: 'primer',
    body: (
      <>
        When a persona&rsquo;s search, suggested edit, memory note, to-do change, link, or
        highlights can&rsquo;t be used, a warning under the reply says what kind of request it
        was and why. <b>Dismiss</b> removes it. <b>Try again</b>, on the latest reply, asks the
        persona to send the request again.
      </>
    ),
    note: (
      <>
        For a passage or category search, the helper can suggest a corrected request. It sees
        only the request&rsquo;s shape, and Prose Minion checks the correction before the
        persona sees it. Turn that off with <b>Workshop › Tool Call Repair</b>. A persona can
        also link to a saved session or a message it found. The link under the reply opens it in
        a new tab, or brings forward the tab that already has it.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'trailer-warning',
        alt: 'Under Jill’s reply, a warning reads Jill’s passage search couldn’t run: it named a group that isn’t one of your context groups, with Try again and Dismiss',
        maxWidthPx: 440,
        ratio: '1376 / 634',
        callouts: [
          { label: '1', leftPercent: 38.2, topPercent: 81.5, widthPercent: 12.5, heightPercent: 11.8 },
          { label: '2', leftPercent: 50.9, topPercent: 81.5, widthPercent: 10.8, heightPercent: 11.8 }
        ]
      },
      {
        kind: 'figure',
        shot: 'saved-session-link',
        alt: 'Jill’s reply about an earlier decision, with a link under it that opens a saved session in a new tab at this message',
        maxWidthPx: 440,
        ratio: '1376 / 746',
        callouts: [
          { label: '3', leftPercent: 3.6, topPercent: 84, widthPercent: 77.4, heightPercent: 10 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Try again', detail: 'asks the persona to send the request again.' },
      { label: '2', term: 'Dismiss', detail: 'removes the warning.' },
      { label: '3', term: 'Open … in a new tab', detail: 'goes to the saved session, at the message when the persona names one.' }
    ]
  },
  {
    title: 'Find in chat, and a Searched list',
    tag: 'primer',
    body: (
      <>
        Press <b>Ctrl+F</b> (<b>⌘F</b> on macOS) in a Workshop tab to find a message anywhere
        in the open conversation, earlier turns included. You can also ask a persona to find a
        message in this conversation, or in this conversation and your saved sessions, then
        choose a result to go to it.
      </>
    ),
    note: (
      <>
        On the <b>Material</b> tab, <b>Searched</b> sits under <b>Read in</b>. It lists the
        passage, category, and session searches personas ran in this conversation. Press a row
        to go to its card.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'find-in-chat',
        alt: 'The Find in chat bar above the thread with watch typed in it, reading 2 of 5 results, and the word marked in a message below',
        maxWidthPx: 440,
        ratio: '1456 / 660',
        callouts: [
          { label: '1', leftPercent: 4.4, topPercent: 10.9, widthPercent: 91.2, heightPercent: 15.5 }
        ]
      },
      {
        kind: 'figure',
        shot: 'searched-well',
        alt: 'The Searched list under Read in: a Passage Search and a session search, each with what it found, when, and who ran it',
        maxWidthPx: 220,
        ratio: '710 / 650',
        callouts: [
          { label: '2', leftPercent: 5.9, topPercent: 40.3, widthPercent: 88.2, heightPercent: 27.4 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Find in chat', detail: 'type a word, then step through the results.' },
      { label: '2', term: 'A search', detail: 'press it to go to its card in the thread.' }
    ]
  },
  {
    title: 'Rooms keep your work, and the Assistant takes a file',
    tag: 'primer',
    body: (
      <>
        Opening a saved session never loses an unsaved room. An Open from <b>Sessions</b>, the
        session browser, or the Bookmarks, To-dos, or Reactions tab replaces the room only when
        there is nothing to lose. Otherwise the session opens in the tab that already has it, or
        in a new tab. <b>Branch from here</b> now works from any room, saved or unsaved, and
        Rewind&rsquo;s and Edit&rsquo;s confirmations offer <b>Branch in new tab instead</b>.
      </>
    ),
    note: (
      <>
        In the sidebar&rsquo;s Assistant, <b>Choose file</b> beside <b>Paste</b> takes a whole
        project file as the excerpt. When pasted text matches a place in your Chapters or
        Manuscript files, the source line names the file and its lines. If several places match,{' '}
        <b>Choose…</b> lists them. That search runs on your machine.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'assistant-excerpt-source',
        alt: 'The Assistant’s excerpt box with Choose file beside the paste button. Under it, the source line reads chapters/alice-ch1.md, line 9, found, above the pasted sentence',
        maxWidthPx: 400,
        ratio: '856 / 526',
        callouts: [
          { label: '1', leftPercent: 67, topPercent: 5.5, widthPercent: 21, heightPercent: 12.5 },
          { label: '2', leftPercent: 2, topPercent: 20.5, widthPercent: 64, heightPercent: 10.5 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Choose file', detail: 'take a whole project file as the excerpt.' },
      { label: '2', term: 'Source', detail: 'the file and lines a pasted excerpt was found at.' }
    ]
  },
  {
    title: 'Work in several Workshop tabs',
    tag: 'primer',
    body: (
      <>
        Keep two chapters and two conversations side by side. In the sidebar, <b>Workshop</b>{' '}
        opens your main room or brings its tab forward. Once a Workshop tab is open, <b>+</b>{' '}
        opens another room with its own excerpt, host, history, and reply in progress. You can
        send or stop in one room while the other keeps working. <b>New Workshop Tab</b> in the
        Command Palette does the same.
      </>
    ),
    note: (
      <>
        The arrow beside <b>+</b> lists <b>Recent Saved Sessions</b> and{' '}
        <b>Unsaved Sessions</b>, the closed rooms that still hold work you haven&rsquo;t saved.{' '}
        <b>Branch from here</b> opens an unsaved copy at that turn in a new tab. Before you send a
        selection or a Lightbox tile to the Workshop, focus the tab that should receive it.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'workshop-tabs-menu',
        alt: 'The sidebar’s Workshop button with + and an arrow beside it. The open menu lists three recent saved sessions, one unsaved room, and Manage',
        maxWidthPx: 380,
        ratio: '800 / 754',
        callouts: [
          { label: '1', leftPercent: 50.6, topPercent: 3, widthPercent: 8.8, heightPercent: 13.1 },
          { label: '2', leftPercent: 3.8, topPercent: 17.4, widthPercent: 70.5, heightPercent: 46.3 },
          { label: '3', leftPercent: 3.8, topPercent: 63.5, widthPercent: 70.5, heightPercent: 26 }
        ]
      }
    ],
    legend: [
      { label: '1', term: '+', detail: 'open another Workshop tab.' },
      { label: '2', term: 'Recent Saved Sessions', detail: 'open a named session, or return to the tab that has it.' },
      { label: '3', term: 'Unsaved Sessions', detail: 'reopen a closed room that still has unsaved work.' }
    ]
  },
  {
    title: 'Pin a model to a session',
    tag: 'primer',
    body: (
      <>
        Open the model chip in the Workshop header and select a model. Under the selected card,{' '}
        <b>Speed &amp; price</b> offers <b>Economy</b>, <b>Standard</b>, or <b>Fast</b> where the
        model&rsquo;s providers support them. <b>Reasoning</b> shows the levels the model
        accepts. Each choice applies at once, and the picker remembers it for that model and
        tool.
      </>
    ),
    note: (
      <>
        Choose <b>Pin</b> beside the model name to keep the model, speed, and reasoning with this
        session when you save, reopen, rewind, or branch. Rooms without a pin keep following the
        Workshop setting. Choose <b>Pinned</b> to follow the setting again. A new speed starts a
        new cache.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'model-speed-reasoning',
        alt: 'The model picker with Gemini 4 Neon selected. Below it, Speed & price offers Economy, Standard, and Fast, and Reasoning offers Low through Extra high',
        maxWidthPx: 480,
        ratio: '1276 / 606',
        callouts: [
          { label: '1', leftPercent: 19.6, topPercent: 54.1, widthPercent: 42.6, heightPercent: 13.9 },
          { label: '2', leftPercent: 19.6, topPercent: 67.3, widthPercent: 40.6, heightPercent: 13.9 }
        ]
      },
      {
        kind: 'figure',
        shot: 'model-pin-header',
        alt: 'The Workshop header: the model chip reads Gemini 4 Neon, Economy, and the button beside it reads Pinned',
        maxWidthPx: 480,
        ratio: '1164 / 134',
        callouts: [
          { label: '3', leftPercent: 82.3, topPercent: 14.6, widthPercent: 16, heightPercent: 69.8 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Speed & price', detail: 'the percentages compare each speed with Standard.' },
      { label: '2', term: 'Reasoning', detail: 'how much the model thinks before it answers.' },
      { label: '3', term: 'Pinned', detail: 'this session keeps its model, speed, and reasoning.' }
    ]
  },
  {
    title: 'See what a reply used and cost',
    tag: 'primer',
    body: (
      <>
        A reply&rsquo;s usage line shows the speed tier OpenRouter served, the cost it billed,
        and how much of the prompt was read <b>fresh</b> at full price or <b>cached</b>. Hover or
        focus the line for the breakdown by call. A turn that reads files makes several calls.
        The total appears only when OpenRouter reports a cost for every call.
      </>
    ),
    note: (
      <>
        Below the composer, a clock estimates how long the selected participant&rsquo;s cache
        stays warm. Gemini 4 Neon shows about three minutes after a reported cache hit.{' '}
        <b>Tokens Processed</b> totals the prompt and completion tokens reported across this VS
        Code window. If Economy capacity is busy, a request can retry at Standard, and the reply
        says so.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'reply-usage-breakdown',
        alt: 'Jill’s reply on Gemini 4 Neon. Its usage line reads Economy, a billed cost, two calls, and fresh and cached tokens, with a table of each call open below it. The figures are demo content',
        maxWidthPx: 480,
        ratio: '1148 / 504',
        callouts: [
          { label: '1', leftPercent: 34.6, topPercent: 16.8, widthPercent: 62.1, heightPercent: 10.2 },
          { label: '2', leftPercent: 19.2, topPercent: 37.4, widthPercent: 75.6, heightPercent: 34.7 }
        ]
      },
      {
        kind: 'figure',
        shot: 'composer-footer-stats',
        alt: 'The Workshop composer. Under it, an estimated cache time of three minutes, Tokens Processed, and the OpenRouter balance',
        maxWidthPx: 480,
        ratio: '1176 / 438',
        callouts: [
          { label: '3', leftPercent: 1.7, topPercent: 83.2, widthPercent: 44.6, heightPercent: 13.1 },
          { label: '4', leftPercent: 47, topPercent: 83.3, widthPercent: 51.3, heightPercent: 13 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Usage line', detail: 'tier, billed cost, calls, and fresh and cached input.' },
      { label: '2', term: 'By call', detail: 'what each call read, wrote, and cost.' },
      { label: '3', term: 'Est. Cache Time Remaining', detail: 'an estimate of the cache window, never a guarantee.' },
      { label: '4', term: 'Tokens Processed', detail: 'this window’s total, beside your OpenRouter balance.' }
    ]
  },
  {
    title: 'Highlight passages from the Workshop',
    tag: 'primer',
    body: (
      <>
        Name a configured project file or use your pinned excerpt. Ask a persona to
        &ldquo;highlight where Alice stops to think, and leave a note on each.&rdquo; Workshop asks before anything is drawn.{' '}
        <b>Apply highlights</b> keeps the set with the reply and, when the file is open, marks
        the passages in your editor. <b>Skip</b> discards it. Hover a mark to read its note, or
        step through the marks in the <b>Problems</b> panel.
      </>
    ),
    note: (
      <>
        <b>Show</b> on a saved reply opens the file and redraws its set, and <b>Clear</b>{' '}
        removes its marks. Sets
        from several replies can sit together. Highlights never change your text. A persona can
        also read a file&rsquo;s current Problems, including Proofread and Craft Flags marks. Ask
        &ldquo;What&rsquo;s marked in the editor for this chapter?&rdquo;
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'highlights-apply',
        alt: 'A dialog asking Apply Jill’s highlights? It names four highlights for chapter one, with Skip and Apply highlights',
        maxWidthPx: 460,
        ratio: '1024 / 452',
        callouts: [
          { label: '1', leftPercent: 67.1, topPercent: 67.8, widthPercent: 25.1, heightPercent: 18.6 }
        ]
      },
      {
        kind: 'figure',
        shot: 'highlights-chip',
        alt: 'Jill’s reply after the set was kept. Its footer names the set, 4 highlights, with Show and Clear',
        maxWidthPx: 480,
        ratio: '1448 / 546',
        callouts: [
          { label: '2', leftPercent: 3.2, topPercent: 79.1, widthPercent: 46.3, heightPercent: 13.2 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Apply highlights', detail: 'keep this set with the reply and mark the open file.' },
      { label: '2', term: 'Show · Clear', detail: 'redraw this reply’s set, or remove its marks.' }
    ]
  },
  {
    title: 'Ask a persona for a Category Search',
    tag: 'primer',
    body: (
      <>
        Ask a host or guest which words carry a category, such as verbs that convey hesitation.
        The persona proposes a <b>Category Search</b> of the excerpt, your configured groups, or
        files in them. Its card shows where it will look, the options, the planned calls, and an
        estimated price. Nothing runs until you choose <b>Run</b>.
      </>
    ),
    note: (
      <>
        The Category Search model picks candidate terms, and Prose Minion counts them in your
        text. A complete search can go straight back to the persona. If you stop it or a batch
        fails, choose <b>Send partial results</b>, read everything with <b>Open report</b>, or{' '}
        <b>Discard</b>. A room runs one paid search at a time.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'workshop-category-search-request',
        alt: 'Jill’s proposed Category Search for verbs that convey hesitation, narrowed to two chapters, with its options, a four-call estimate, Run, and Cancel',
        maxWidthPx: 480,
        ratio: '1380 / 456',
        callouts: [
          { label: '1', leftPercent: 2.5, topPercent: 76.2, widthPercent: 7.2, heightPercent: 16.4 }
        ]
      },
      {
        kind: 'figure',
        shot: 'workshop-category-search-partial',
        alt: 'A stopped Category Search with nine matching terms from three of four calls, and the choices Send partial results to Jill, Open report, and Discard',
        maxWidthPx: 480,
        ratio: '1380 / 402',
        callouts: [
          { label: '2', leftPercent: 2.5, topPercent: 72.8, widthPercent: 26.2, heightPercent: 18.7 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Run', detail: 'approve the search and estimate on this card.' },
      { label: '2', term: 'Send partial results', detail: 'let the persona work with what was counted.' }
    ]
  },
  {
    title: 'Pasted text, and replies in parts',
    tag: 'primer',
    body: (
      <>
        Paste 500 characters or more into the composer and the text becomes a{' '}
        <b>Pasted text</b> pill, leaving your draft as you typed it. Click the pill to read or
        edit it. Press its clipboard button to put the text into your message, or send the pill
        on its own. Click an attachment on a sent message to read what went with it.
      </>
    ),
    note: (
      <>
        A persona can answer distinct points in separate bubbles, each with its own reaction
        button. React to one bubble and the persona hears which part you meant. Copy, Bookmark,
        Rewind, and Branch still act on the whole reply. Messages now show their time, and your
        preferred name when you have set one.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'pasted-text-pill',
        alt: 'The Workshop composer with a Pasted text pill of 742 words above a typed question',
        maxWidthPx: 480,
        ratio: '1456 / 356',
        callouts: [
          { label: '1', leftPercent: 1.4, topPercent: 4.2, widthPercent: 29.8, heightPercent: 19.1 }
        ]
      },
      {
        kind: 'figure',
        shot: 'split-reply-reaction',
        alt: 'Jill’s reply in three bubbles. The second bubble carries a heart reaction, and each bubble has its own reaction button',
        maxWidthPx: 480,
        ratio: '1448 / 962',
        callouts: [
          { label: '2', leftPercent: 85.7, topPercent: 51.4, widthPercent: 6.3, heightPercent: 7.5 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Pasted text', detail: 'goes with your next message as an attachment.' },
      { label: '2', term: 'Reaction', detail: 'on one bubble of a reply in several parts.' }
    ]
  },
  {
    title: 'Find a recurring moment with Passage Search',
    tag: 'primer',
    body: (
      <>
        In the sidebar, open <b>Search → Passage Search</b>. Choose one <b>Scope</b>:{' '}
        <b>Active File</b>, <b>Manuscripts</b>, <b>Chapters</b>, or <b>Selection</b>. To read
        other files, type project paths or patterns in <b>Path / Pattern</b>. Then ask a question
        such as “Where does the White Rabbit worry about being late?” Press <b>Estimate</b> to
        see the number of calls, approximate cost, and model. <b>Run</b> starts the search.
      </>
    ),
    note: (
      <>
        Each match quotes your manuscript. Select its file and line to read it in place.
        Turn on <b>Organize the results</b> before estimating to include one more call for
        an analysis. Its numbered citations jump to the passages behind each claim. Copy
        the report or save it as Markdown.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'passage-search-scope',
        alt: 'The Passage Search scope buttons with Manuscripts chosen, a Path / Pattern field showing the chapters pattern, and the Passage Search Model picker',
        maxWidthPx: 420,
        ratio: '916 / 570',
        callouts: [
          { label: '1', leftPercent: 4.6, topPercent: 17.2, widthPercent: 90.8, heightPercent: 19.9 },
          { label: '2', leftPercent: 1.1, topPercent: 78.5, widthPercent: 97.8, heightPercent: 18.9 }
        ]
      },
      {
        kind: 'figure',
        shot: 'passage-search-estimate',
        alt: 'Organize the results checked, Estimate and Run, and a five-call estimate for four files',
        maxWidthPx: 420,
        ratio: '876 / 372',
        callouts: [
          { label: '3', leftPercent: 2.3, topPercent: 18.9, widthPercent: 21.8, heightPercent: 27.7 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Scope', detail: 'one at a time. Path / Pattern shows what it reads.' },
      { label: '2', term: 'Passage Search Model', detail: 'follows Category Search until you choose one.' },
      { label: '3', term: 'Estimate', detail: 'check the planned calls and price before running.' }
    ]
  },
  {
    title: 'Run a Passage Search from the Workshop',
    tag: 'primer',
    body: (
      <>
        Ask a persona to trace a gesture or motif across drafts. Its card names the question
        and where it would look. It can search the room’s excerpt, a configured file, or a
        group narrowed by a pattern. Review the model, calls, and estimated cost, then choose{' '}
        <b>Run</b> or <b>Cancel</b>. If the plan changes, you get a fresh estimate to approve.
      </>
    ),
    note: (
      <>
        When every planned read finishes and the room is free, the results go back to the
        persona for a reply. If you stop early or a read is incomplete, choose whether to{' '}
        <b>send partial results</b>, inspect them with <b>Open report</b>, or discard them.
        The persona’s reply is a separate model request.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'workshop-passage-search-proposal',
        alt: 'Jill’s proposed Passage Search, narrowed to the opening chapters, with its five-call estimate, Run, and Cancel',
        maxWidthPx: 480,
        ratio: '1344 / 424',
        callouts: [
          { label: '1', leftPercent: 2.2, topPercent: 77.5, widthPercent: 6.9, heightPercent: 15.8 }
        ]
      },
      {
        kind: 'figure',
        shot: 'workshop-passage-search-partial',
        alt: 'A stopped search with two matches from two of four reads, and the choices Send partial results to Jill, Open report, and Discard',
        maxWidthPx: 480,
        ratio: '1344 / 292',
        callouts: [
          { label: '2', leftPercent: 2.2, topPercent: 67, widthPercent: 25.7, heightPercent: 22.9 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Run', detail: 'approve the search described on this card.' },
      { label: '2', term: 'Send partial results', detail: 'let the persona work with the passages found so far.' }
    ]
  },
  {
    title: 'Close to-dos across Workshop sessions',
    tag: 'primer',
    body: (
      <>
        After revising a chapter, ask your host or a guest to go through its open to-dos.
        A persona can mark them <b>Done</b> or <b>Dismissed</b> in the current conversation
        and in saved sessions. The receipt under the reply names each to-do, its session,
        and what changed. <b>Undo</b> reopens an item from that receipt while the change
        still applies.
      </>
    ),
    note: (
      <>
        If a window leaves a named session mid-save, close any other window using that
        workspace. Open <b>Sessions</b>, choose <b>Recover…</b> on the affected session,
        and confirm. Recovery keeps available unsaved work in a separate local recovery session.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'todo-status-receipt',
        alt: 'Jill’s receipt marks the key reminder Done in this session and the Rabbit’s second entrance Dismissed in Hall of Doors, with an Undo button for each',
        maxWidthPx: 480,
        ratio: '1440 / 644',
        callouts: [
          { label: '1', leftPercent: 4.4, topPercent: 41.5, widthPercent: 65.5, heightPercent: 22.8 },
          { label: '2', leftPercent: 86.5, topPercent: 57.3, widthPercent: 8.2, heightPercent: 6.9 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Receipt', detail: 'see the new status and which session holds the to-do.' },
      { label: '2', term: 'Undo', detail: 'reopen this item in the room where the persona closed it.' }
    ]
  },
  {
    title: 'Ask what changed in a draft',
    tag: 'primer',
    body: (
      <>
        Ask “How has this ending changed since the last commit?” In a trusted Git workspace,
        a host or guest can look up commits for the excerpt’s file or a configured project file.
        It can compare two commits, or a commit with the draft saved on disk. Save your
        editor changes first if you want them included.
      </>
    ),
    note: (
      <>
        The comparison lines up paragraphs and marks the words you added or cut. After the
        persona replies, select the file history entry under <b>Material → Read in</b> to
        jump to its comparison card.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'history-compare',
        alt: 'An expanded File History card comparing a commit with the saved draft, with “waited” struck out beside “knelt” and “cold” replaced by “warm”',
        maxWidthPx: 480,
        ratio: '1440 / 840',
        callouts: [
          { label: '1', leftPercent: 4.2, topPercent: 14.9, widthPercent: 66, heightPercent: 7.2 },
          { label: '2', leftPercent: 4.2, topPercent: 67.7, widthPercent: 90, heightPercent: 11.4 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'File History', detail: 'the file and revisions the persona compared.' },
      { label: '2', term: 'Changed words', detail: 'read an edit in its surrounding paragraph.' }
    ]
  },
  {
    title: 'Set up context paths from your folders',
    tag: 'primer',
    body: (
      <>
        Open <b>Settings → Context Resource Paths</b> and choose <b>Suggest from my folders</b>.
        One helper-model request uses your folder and file names to suggest patterns for
        chapters, characters, and other project material. You can also ask a Workshop
        persona to check patterns with you and propose them on a card.
      </>
    ),
    note: (
      <>
        Review the match counts and example files. Tick the groups you want and press{' '}
        <b>Apply</b> to write those groups to your user settings, which apply across projects.
        Groups with workspace overrides show up with their checkboxes disabled.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'context-paths-review',
        alt: 'The folder suggestion review with Characters checked, Locations & Settings unchecked, example files, and Apply',
        maxWidthPx: 460,
        ratio: '1152 / 918',
        callouts: [
          { label: '1', leftPercent: 2.7, topPercent: 10.7, widthPercent: 30.1, heightPercent: 9.3 },
          { label: '2', leftPercent: 2.5, topPercent: 37.1, widthPercent: 93, heightPercent: 23.6 },
          { label: '3', leftPercent: 3, topPercent: 88.6, widthPercent: 10.1, heightPercent: 8 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Suggest from my folders', detail: 'ask for patterns based on file and folder names.' },
      { label: '2', term: 'Characters', detail: 'check the new pattern against the example files.' },
      { label: '3', term: 'Apply', detail: 'write the patterns for just the groups you ticked.' }
    ]
  },
  {
    title: 'See what fills a persona’s context',
    tag: 'primer',
    body: (
      <>
        Open a persona&rsquo;s <b>context</b> row above the composer and look under{' '}
        <b>By part</b>. A bar and a table split the total into the persona&rsquo;s instructions,
        its tool-use instructions, project memory, to-dos, room notes, your excerpt and
        attachments, what the persona asked to read, and the conversation itself. A part with an
        underlined name opens to its pieces, so you can see whether a long conversation or one
        large file is taking the room.
      </>
    ),
    note: (
      <>
        Most parts are estimates, and the table says which. <b>Conversation</b> is the rest of
        the total the provider measured. Before a reply has been measured, after opening or
        rewinding a conversation for instance, the panel shows the parts it knows and leaves the
        shares out. Nothing here changes what is sent.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'context-by-part',
        alt: 'The By part summary of Jill’s context: a bar in eight colored segments, and a table of each part’s tokens, share, and how it was measured, with Excerpt and context opened to three pieces',
        maxWidthPx: 480,
        ratio: '1732 / 636',
        callouts: [
          { label: '1', leftPercent: 1.6, topPercent: 10.6, widthPercent: 96.8, heightPercent: 7.8 },
          { label: '2', leftPercent: 1.6, topPercent: 53.6, widthPercent: 60, heightPercent: 24.8 },
          { label: '3', leftPercent: 1.6, topPercent: 83.6, widthPercent: 60, heightPercent: 6.6 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'The bar', detail: 'one segment per part, sized by its share.' },
      { label: '2', term: 'A part, opened', detail: 'press an underlined name to see its pieces.' },
      { label: '3', term: 'Conversation', detail: 'the rest of the measured total.' }
    ]
  },
  {
    title: 'Earlier turns, and bookmarks that jump to them',
    tag: 'primer',
    body: (
      <>
        A long conversation shows its most recent turns. Choose <b>Show earlier turns</b> at the
        top of the thread to load older messages in place, a page at a time, each with its usual
        actions. A bookmark marked <b>Earlier in thread</b> now does the walking for you: open it
        from the <b>Notes</b> tab and the Workshop loads the pages it needs and scrolls to the
        message.
      </>
    ),
    note: (
      <>
        A bookmark more than about 300 turns back opens in the read-only reader instead. Press{' '}
        <b>Escape</b> to stop a jump; pages already loaded stay. Earlier turns are not kept when
        the window reloads or the conversation is replaced, and nothing about them changes what
        the personas remember.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'earlier-turns-control',
        alt: 'The top of a Workshop thread: a Show earlier turns button reading 212 not shown, over the line They’re kept in full: export, bookmarks and the personas still have them, then the oldest message on screen',
        maxWidthPx: 440,
        ratio: '1376 / 294',
        callouts: [
          { label: '1', leftPercent: 33, topPercent: 7.4, widthPercent: 34, heightPercent: 26 }
        ]
      },
      {
        kind: 'figure',
        shot: 'bookmarks-earlier-in-thread',
        alt: 'The Notes tab’s Bookmarks list: three bookmarks, the first two tagged Earlier in thread, and All bookmarks',
        maxWidthPx: 300,
        ratio: '702 / 548',
        callouts: [
          { label: '2', leftPercent: 5.4, topPercent: 15.6, widthPercent: 82, heightPercent: 25 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Show earlier turns', detail: 'loads the page before the oldest turn on screen.' },
      { label: '2', term: 'Earlier in thread', detail: 'a bookmark outside what is shown; opening it loads its way there.' }
    ]
  },
  {
    title: 'Type @ to attach a project file',
    tag: 'primer',
    body: (
      <>
        Type <b>@</b> in the composer and a few letters of a file&rsquo;s name. A list of your
        configured project files opens above the composer: move with the arrow keys and press{' '}
        <b>Enter</b> or <b>Tab</b> to pick one, or choose <b>Browse project&hellip;</b> for the
        full picker. The file is staged as a pill above the composer and goes with your next
        message only.
      </>
    ),
    note: (
      <>
        The pill is what gets sent. The <b>@</b> text a pick leaves in your message is ordinary
        text: deleting it keeps the pill, and removing the pill keeps the text.{' '}
        <b>Escape</b> closes the list and keeps what you typed. The list shows files from the
        resource locations in sidebar settings.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'composer-at-mention',
        alt: 'The Workshop composer with @chap typed and a Files list above it: four chapter files, the second highlighted, then Browse project',
        maxWidthPx: 480,
        ratio: '1716 / 622',
        callouts: [
          { label: '1', leftPercent: 1, topPercent: 17.6, widthPercent: 98, heightPercent: 10.8 },
          { label: '2', leftPercent: 1, topPercent: 45.4, widthPercent: 22, heightPercent: 10.6 }
        ]
      },
      {
        kind: 'figure',
        shot: 'composer-at-mention-pill',
        alt: 'The composer after a pick: a pill for 02-the-pool-of-tears.md, 2,134 words, marked rides the next message only, and the file’s @ text in the message',
        maxWidthPx: 480,
        ratio: '1716 / 334',
        callouts: [
          { label: '3', leftPercent: 0.4, topPercent: 2.4, widthPercent: 30.6, heightPercent: 19.6 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'The file list', detail: 'narrows as you type; Enter or Tab picks the highlighted file.' },
      { label: '2', term: 'Browse project…', detail: 'opens the project picker for this message.' },
      { label: '3', term: 'The pill', detail: 'the file that will go with your next message.' }
    ]
  },
  {
    title: 'Memory controls, and answers about Prose Minion',
    tag: 'primer',
    body: (
      <>
        The <b>Memory</b> tab of conversation settings has two choices.{' '}
        <b>Suggest notes</b> sets how readily personas offer a memory note:{' '}
        <b>Sparingly</b>, <b>Readily</b>, or <b>Aggressively</b>.{' '}
        <b>List at the start of each conversation</b> sets how much of your memory each new
        conversation starts with: <b>Standard</b>, <b>Larger</b>, or <b>Largest</b>. You can also
        ask a persona how Prose Minion works. It can search the built-in help for features,
        commands, and settings, and it can list and read your Lexical Gravity lenses to explain
        what one does.
      </>
    ),
    note: (
      <>
        Both memory choices are saved as soon as you make them. The list size applies from the
        next conversation. A persona&rsquo;s help answers come from the reference bundled with
        this version, and a look-up shows as a card in the thread. Personas are also told when a
        note or edit they proposed did not reach you as a card.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'memory-suggest-notes',
        alt: 'The Suggest notes row of the Memory tab: Sparingly selected, then Readily and Aggressively',
        maxWidthPx: 480,
        ratio: '1848 / 362',
        callouts: [
          { label: '1', leftPercent: 0.8, topPercent: 16, widthPercent: 98.4, heightPercent: 50 }
        ]
      },
      {
        kind: 'figure',
        shot: 'help-read-card',
        alt: 'A Prose Minion Help card in the thread, requested by Jill, and Jill’s reply explaining where the Suggest notes setting is',
        maxWidthPx: 440,
        ratio: '1736 / 916',
        callouts: [
          { label: '2', leftPercent: 2.6, topPercent: 10.2, widthPercent: 94.8, heightPercent: 10.2 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Suggest notes', detail: 'how readily personas offer a memory note.' },
      { label: '2', term: 'Prose Minion Help', detail: 'the section of the built-in help the persona read before answering.' }
    ]
  },
  {
    title: 'Selected Text on a message',
    tag: 'primer',
    body: (
      <>
        Ask about a few lines without changing your excerpt. Turn on{' '}
        <b>Include selected text</b> beside the composer, and whatever you select in the editor
        shows above it as a <b>Selected Text</b> pill, with its file, lines, and word count. It
        follows your selection until you send, then goes with that one message. Or right-click a
        selection and choose <b>Prose Minion</b> &rarr; <b>Add Selection to Workshop Message</b>{' '}
        to attach it by hand. The persona reads those lines as a selection, apart from the
        excerpt.
      </>
    ),
    note: (
      <>
        The toggle starts off and is remembered. A selection over 5,000 words is cut to its first
        5,000, and the pill says so before you send. The message carries the selection shown on
        the pill. If that selection is no longer available or the room has changed, the message
        is held back and your draft returned. <b>Send Selection to Workshop</b> is now
        named <b>Send to New Workshop Excerpt</b>.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'selected-text-composer',
        alt: 'The Workshop composer with a Selected Text pill above it, naming a chapter file, lines 14 to 19 and 96 words, and the Include selected text toggle turned on',
        maxWidthPx: 480,
        ratio: '1886 / 370',
        callouts: [
          { label: '1', leftPercent: 1, topPercent: 3.8, widthPercent: 55.3, heightPercent: 18.6 },
          { label: '2', leftPercent: 6.8, topPercent: 61.7, widthPercent: 17.6, heightPercent: 22.6 }
        ]
      },
      {
        kind: 'figure',
        shot: 'selected-text-sent',
        alt: 'A sent Workshop message with its Selected Text pill above the bubble',
        maxWidthPx: 480,
        ratio: '1896 / 284',
        callouts: [
          { label: '3', leftPercent: 61.2, topPercent: 4.9, widthPercent: 38.1, heightPercent: 22.2 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Selected Text', detail: 'the editor’s selection, attached to your next message.' },
      { label: '2', term: 'Include selected text', detail: 'on: the pill follows what you select. Off: the current selection is not attached automatically.' },
      { label: '3', term: 'On the sent message', detail: 'the pill stays with the message it went with.' }
    ]
  },
  {
    title: 'Bigger reads, a folding rail, and Re-read from file',
    tag: 'primer',
    body: (
      <>
        Ask a persona to compare chapters and it can now read up to ten files in one go, shown as
        one card. Each read is fitted to the room left in the model&rsquo;s context window: a long
        file stops early and the persona can ask for the rest, instead of the turn failing. The
        side pane now folds away: press <b>Side pane</b> in the header, or the arrow on the rail,
        and it collapses to a strip of icons with its counts. And when a new conversation keeps a
        chapter from the last one, <b>Re-read from file</b> picks up the edits you made since;
        choosing <b>Continue</b> on a carried chapter re-reads it for you.
      </>
    ),
    note: (
      <>
        A conversation begun before this version keeps reading one file a call. In a narrow
        window the side pane starts folded and opens over the conversation. Re-read is offered
        for a chapter chosen as a file, not for pasted or selected text.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'multi-file-read-card',
        alt: 'A Project Resources card in the thread: 3 files, two named and one more, requested by Jill, success',
        maxWidthPx: 480,
        ratio: '1684 / 186',
        callouts: [
          { label: '1', leftPercent: 1.9, topPercent: 51.9, widthPercent: 76.4, heightPercent: 29.9 }
        ]
      },
      {
        kind: 'figure',
        shot: 'rail-collapsed',
        alt: 'The Workshop with its side pane folded to a strip: an arrow, then the Material and Notes icons with their counts, beside the conversation',
        maxWidthPx: 400,
        ratio: '1120 / 416',
        callouts: [
          { label: '2', leftPercent: 0, topPercent: 4.3, widthPercent: 10, heightPercent: 76 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Project Resources', detail: 'one card for the whole read, naming its files.' },
      { label: '2', term: 'The strip', detail: 'Material and Notes with their counts; the arrow opens the pane again.' }
    ]
  },
  {
    title: 'Search your Dictionary history',
    tag: 'primer',
    body: (
      <>
        In the sidebar&rsquo;s Dictionary, open <b>Lookup history</b> and type in the new search
        box. It narrows the list as you type, matching each lookup&rsquo;s word, its context, and
        the file it came from. Tick <b>Also search definitions</b> to look inside the saved
        entries too: each result then shows the line that matched. Opening a result restores the
        lookup without generating it again.
      </>
    ),
    note: (
      <>
        Search reads your saved history only and asks no model. The arrows beside the Dictionary
        heading still step through the whole history, not just the matches.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'dictionary-history-search',
        alt: 'The Dictionary’s Lookup history popup searched for sweet, with Also search definitions ticked, 3 of 8 matching, and the first result showing the matching line of its definition',
        maxWidthPx: 340,
        ratio: '960 / 668',
        callouts: [
          { label: '1', leftPercent: 2.1, topPercent: 27.5, widthPercent: 95.8, heightPercent: 13.7 },
          { label: '2', leftPercent: 2.1, topPercent: 40.4, widthPercent: 30, heightPercent: 8.1 },
          { label: '3', leftPercent: 5, topPercent: 78.4, widthPercent: 84, heightPercent: 12.9 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Search', detail: 'words, context, and file names, as you type.' },
      { label: '2', term: 'Also search definitions', detail: 'looks inside each saved entry.' },
      { label: '3', term: 'In the definition', detail: 'the line that matched, under its lookup.' }
    ]
  },
  {
    title: 'Suggested edits you apply',
    tag: 'primer',
    body: (
      <>
        A persona can now suggest an edit to a file in your project: a note, a chapter, or the
        excerpt&rsquo;s document. Each one arrives as a card under the reply, with every change
        shown against your text. <b>Apply</b> lands it as one change you can undo,{' '}
        <b>Review in editor&hellip;</b> opens it in VS Code&rsquo;s Refactor Preview first, and{' '}
        <b>Decline</b> sets it aside. The file is never saved for you. When a reply names small
        fixes or writes out a rewrite, chips in its footer ask its author for exactly those edits:
        one for the fixes, and one for each version of a rewrite.
      </>
    ),
    note: (
      <>
        Unasked, a persona keeps its edits to your chapters small; a larger rewrite comes only
        from a chip you pressed. Turn suggestions off under <b>Suggested file edits</b> on the
        Behavior tab of conversation settings.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'reply-edit-offers',
        alt: 'The foot of a reply from Jill: its action row, then As edits with a 3 fixes chip and a chip for each rewrite, On the bank and In her head',
        maxWidthPx: 480,
        ratio: '1768 / 340',
        callouts: [
          { label: '1', leftPercent: 10, topPercent: 64.1, widthPercent: 8.1, heightPercent: 22.4 },
          { label: '2', leftPercent: 17.7, topPercent: 64.1, widthPercent: 22.3, heightPercent: 22.4 }
        ]
      },
      {
        kind: 'figure',
        shot: 'file-edit-card',
        alt: 'A suggested edit card for a chapter file: three Replace changes shown against the text, then Apply, Review in editor, and Decline',
        maxWidthPx: 480,
        ratio: '1684 / 544',
        callouts: [
          { label: '3', leftPercent: 2, topPercent: 25.6, widthPercent: 46, heightPercent: 46.3 },
          { label: '4', leftPercent: 2, topPercent: 80.9, widthPercent: 33.2, heightPercent: 13.2 }
        ]
      }
    ],
    legend: [
      { label: '1', term: '3 fixes', detail: 'asks the reply’s author for the small fixes it named, as a card.' },
      { label: '2', term: 'One chip per version', detail: 'asks for that written-out rewrite as an edit.' },
      { label: '3', term: 'Replace', detail: 'each change, shown against your text.' },
      { label: '4', term: 'Apply · Review in editor… · Decline', detail: 'nothing changes in the file until you choose.' }
    ]
  },
  {
    title: 'Project Memory',
    tag: 'primer',
    body: (
      <>
        Give the Workshop a memory of your project. Turn it on in conversation settings, on the{' '}
        <b>Memory</b> tab. With <b>Ask first</b>, a persona can suggest a note under its reply, and
        it is saved only when you choose <b>Save</b>. With <b>Save and tell me</b>, personas save
        what&rsquo;s worth keeping and say so in the thread. Save any message yourself with{' '}
        <b>Save to memory&hellip;</b>: the sheet opens at once, and a helper drafts its title,
        summary, and kind while you look. Later conversations in this project start knowing every
        memory&rsquo;s title and summary, and a persona opens the full note when it needs it.
      </>
    ),
    note: (
      <>
        Memories are Markdown files in <b>prose-minion/memory/</b>. Browse, edit, archive,
        or delete them from <b>Sessions</b> &rarr; <b>Memory&hellip;</b>. A suggested note that
        speaks of you near a personal word is held as a card for you to decide, and is never saved
        on its own. Project Memory is off until you turn it on.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'memory-suggested-card',
        alt: 'A Suggested for project memory card under a reply, kind Canon, with its title, summary, and Save, Edit, and Dismiss',
        maxWidthPx: 480,
        ratio: '1684 / 352',
        callouts: [
          { label: '1', leftPercent: 2, topPercent: 70.5, widthPercent: 25, heightPercent: 20.4 }
        ]
      },
      {
        kind: 'figure',
        shot: 'memory-sheet-draft',
        alt: 'The Save to project memory sheet with its title, the Canon kind, and its summary filled in',
        maxWidthPx: 480,
        ratio: '2080 / 882',
        callouts: [
          { label: '2', leftPercent: 2.1, topPercent: 40.4, widthPercent: 95.8, heightPercent: 57.6 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Save · Edit… · Dismiss', detail: 'a suggested memory waits until you decide.' },
      { label: '2', term: 'Title, kind, and summary', detail: 'drafted for you; anything you type first is kept, and the note is never changed.' }
    ]
  },
  {
    title: 'Pinned context',
    tag: 'primer',
    body: (
      <>
        Stop attaching the same files to every conversation. Open conversation settings, choose
        the <b>Pinned context</b> tab, and pin the files most conversations need: characters,
        places, the project brief. Every new conversation in this project then starts with them
        attached, in your order, read as they are at that moment. In the Context panel a pinned
        file carries a pin. After the start, a conversation&rsquo;s context is its own: removing a
        file there doesn&rsquo;t unpin it, and unpinning doesn&rsquo;t remove it from conversations
        already under way.
      </>
    ),
    note: (
      <>
        <b>New session</b> and <b>New session: full reset</b> start with the pinned files;{' '}
        <b>full reset, empty context</b> starts with none. Opening, branching, or rewinding a
        saved session leaves its context as it was. The list is a file in your project,{' '}
        <b>prose-minion/pinned-context.json</b>, of up to 50 files.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'pinned-context-tab',
        alt: 'The Pinned context tab: Attached to every new conversation, 4 files and about 2,814 words, and the first two pinned files with their order arrows, Open, and Unpin',
        maxWidthPx: 480,
        ratio: '1840 / 710',
        callouts: [
          { label: '1', leftPercent: 75.6, topPercent: 6.5, widthPercent: 22.3, heightPercent: 9 },
          { label: '2', leftPercent: 76.8, topPercent: 66, widthPercent: 20.6, heightPercent: 28.1 }
        ]
      },
      {
        kind: 'figure',
        shot: 'context-pinned-pills',
        alt: 'The Workshop Context panel: 3 attachments, 3 pinned, and three files each marked with a pin',
        maxWidthPx: 300,
        ratio: '694 / 384',
        callouts: [
          { label: '3', leftPercent: 3.5, topPercent: 42, widthPercent: 65.9, heightPercent: 53.9 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Files and words', detail: 'pinned files count toward the 100,000-word context limit.' },
      { label: '2', term: 'Arrows · Open · Unpin', detail: 'set the order, read a file, or take it off the list.' },
      { label: '3', term: 'Pin', detail: 'marks the pinned files attached to this conversation.' }
    ]
  },
  {
    title: 'Bookmarks, reactions, and a two-tab rail',
    tag: 'primer',
    body: (
      <>
        The rail now has two tabs: <b>Material</b> holds the excerpt, the context, and what a
        persona read in, and <b>Notes</b> holds your to-dos and bookmarks. <b>Bookmark</b> any
        message, then open <b>Sessions</b> &rarr; <b>Bookmarks&hellip;</b> to browse every
        bookmark in this conversation and in your saved sessions. Preview one, open its session at
        the bookmark, or choose <b>Remember this</b> to save it as a project memory. Ask a persona
        what you bookmarked, and it can look. Each reply&rsquo;s header now names the model that
        wrote it. And you can react: pick an emoji under a reply, and its author hears of it with
        your next message.
      </>
    ),
    note: (
      <>
        Now and then a persona reacts to your message too, at most once a reply. Turn that off
        with the <b>Workshop &rsaquo; Reactions: Personas</b> setting. A reaction never starts a
        model call on its own.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'bookmarks-screen',
        alt: 'The Bookmarks screen: two bookmarks from this conversation with Remember this, Preview, and Show in thread, then one from a saved session with Open session and Open at bookmark',
        maxWidthPx: 480,
        ratio: '2360 / 906',
        callouts: [
          { label: '1', leftPercent: 67.4, topPercent: 25.1, widthPercent: 10.8, heightPercent: 10.6 },
          { label: '2', leftPercent: 83.4, topPercent: 83.9, widthPercent: 11.9, heightPercent: 10.6 }
        ]
      },
      {
        kind: 'figure',
        shot: 'reaction-palette',
        alt: 'The reaction palette open under a reply, in Warm, Curious, and Negative groups, and Jill’s heart on the corner of the writer’s message',
        maxWidthPx: 360,
        ratio: '1234 / 744',
        callouts: [
          { label: '3', leftPercent: 52.7, topPercent: 15.9, widthPercent: 33.1, heightPercent: 68.8 },
          { label: '4', leftPercent: 86.3, topPercent: 17.8, widthPercent: 11, heightPercent: 10.7 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Remember this', detail: 'saves the bookmarked message as a project memory, with its source.' },
      { label: '2', term: 'Open at bookmark', detail: 'opens the saved session at that message.' },
      { label: '3', term: 'Add reaction', detail: 'warm, curious, or negative; press yours again to remove it.' },
      { label: '4', term: 'A persona’s reaction', detail: 'sits on the corner of your own message.' }
    ]
  },
  {
    title: 'Lightbox',
    tag: 'primer',
    body: (
      <>
        Hold a chapter up to the light. Choose <b>Open File in Lightbox</b> from the editor&rsquo;s
        title bar or the Explorer, or select a passage and choose <b>Open Selection in Lightbox</b>{' '}
        from the editor&rsquo;s <b>Prose Minion</b> menu. The chapter opens on a board in its own
        tab, measured by code with no model and no cost: a paragraph ribbon, the numbers, top
        words, repeated phrases, and every sentence behind a count. Readings come only when you
        press <b>Run AI analyses</b>, and its estimated price shows first. Each reading cites a
        quote that code checks against your chapter, and a claim whose quote isn&rsquo;t found is
        withheld.
      </>
    ),
    note: (
      <>
        Pin a reading and choose <b>Bring to Workshop</b> to stage its claim and checked quotes
        above this composer. Nothing is sent until you send it.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'lightbox-run-line',
        alt: 'The top of a Lightbox board: One chapter, held up to the light, the Measured and Read legend, and 6 calls, est. $0.28 beside Run AI analyses',
        maxWidthPx: 480,
        ratio: '1520 / 520',
        callouts: [
          { label: '1', leftPercent: 29.6, topPercent: 64.2, widthPercent: 65.4, heightPercent: 10.4 },
          { label: '2', leftPercent: 2, topPercent: 80.4, widthPercent: 39.6, heightPercent: 16.2 }
        ]
      },
      {
        kind: 'figure',
        shot: 'lightbox-checked-evidence',
        alt: 'A pinned reading’s evidence, checked against the text: three quotes with their paragraph numbers, each found verbatim',
        maxWidthPx: 280,
        ratio: '582 / 544',
        callouts: [
          { label: '3', leftPercent: 3.8, topPercent: 10.7, widthPercent: 92.4, heightPercent: 29 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Measured · Read', detail: 'solid tiles are counted by code; dashed tiles are a model’s reading.' },
      { label: '2', term: 'Run AI analyses', detail: 'reads the chapter with the lenses you turned on; its price shows first.' },
      { label: '3', term: 'Evidence', detail: 'each quote is checked against your chapter; one not found is withheld.' }
    ]
  },
  {
    title: 'Proofread and Craft Flags',
    tag: 'primer',
    body: (
      <>
        Right-click a Markdown or plain-text file and open the <b>Prose Minion</b> menu.{' '}
        <b>Proofread and Flag</b> marks spelling, punctuation, and consistency slips, and shifts in
        tense or person, in the editor and the Problems panel, with a quick fix where one is safe.
        By default, <b>Proofread and Fix</b> opens its fixes in VS Code&rsquo;s Refactor Preview:
        tick the ones to keep, then <b>Apply</b>. They land as one change you can undo, and the
        file is never saved for you. <b>Craft Flags</b> leaves line notes on clichés, register,
        gestures, and continuity, and shows its estimated cost before it sends anything.
      </>
    ),
    note: (
      <>
        Tense, agreement, and other judgment calls are only ever flagged, and Craft Flags never
        edits your text. Proofread has its own model; Craft Flags follows the Workshop&rsquo;s until
        you choose one.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'draft-edit-menu',
        alt: 'The editor’s right-click Prose Minion menu: Open File in Lightbox, Proofread and Flag, Proofread and Fix, and Craft Flags',
        maxWidthPx: 420,
        ratio: '1106 / 268',
        callouts: [
          { label: '1', leftPercent: 72.3, topPercent: 32.8, widthPercent: 27.1, heightPercent: 35.1 },
          { label: '2', leftPercent: 72.3, topPercent: 76.5, widthPercent: 27.1, heightPercent: 18.7 }
        ]
      },
      {
        kind: 'figure',
        shot: 'proofread-refactor-preview',
        alt: 'Refactor Preview with two Proofread fixes, each with a tick box, above Apply and Discard',
        maxWidthPx: 440,
        ratio: '1000 / 275',
        callouts: [
          { label: '3', leftPercent: 5.8, topPercent: 30.9, widthPercent: 5.4, heightPercent: 30.5 },
          { label: '4', leftPercent: 3.8, topPercent: 79.6, widthPercent: 8.4, heightPercent: 16 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Proofread and Flag · Fix', detail: 'the whole file, or your selection.' },
      { label: '2', term: 'Craft Flags', detail: 'line notes, priced before anything is sent.' },
      { label: '3', term: 'Tick', detail: 'the fixes to keep.' },
      { label: '4', term: 'Apply', detail: 'one change you can undo; the file is not saved.' }
    ]
  },
  {
    title: 'Show vs. Tell Playground',
    tag: 'primer',
    body: (
      <>
        A Workshop widget for one beat. Open it from <b>Widgets</b>, paste or select a told beat,
        add the passage around it, and pick a point on a five-position continuum from{' '}
        <b>State it</b> to <b>Inhabit</b>. The readout under it shows what each position gains
        and costs, and no bar is a score. One generation returns four groups of alternatives:
        told cleanly, shown as evidence, shown from inside, and mixed. Keep the ones worth
        using, as prose or as a short direction, and commit them to the thread. Nothing is
        inserted into your manuscript: commit hands directions to the room.
      </>
    ),
    note: (
      <>
        Your host or a guest can suggest a beat to try and prefill the sheet, but only you
        generate, keep, and commit.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'show-vs-tell-continuum',
        alt: 'The Show vs. Tell continuum with Hinge selected, its tradeoff line, and the seven-row tradeoff readout',
        maxWidthPx: 480,
        ratio: '1460 / 668',
        callouts: [
          { label: '1', leftPercent: 38.6, topPercent: 16.4, widthPercent: 22.6, heightPercent: 27.5 },
          { label: '2', leftPercent: 0.4, topPercent: 49, widthPercent: 98.4, heightPercent: 29 }
        ]
      },
      {
        kind: 'figure',
        shot: 'show-vs-tell-kept-variant',
        alt: 'A kept Shown as evidence variant with its direction, gains, costs, and Commit as: prose variant or direction only',
        maxWidthPx: 480,
        ratio: '1484 / 492',
        callouts: [
          { label: '3', leftPercent: 1.6, topPercent: 4.5, widthPercent: 7.6, heightPercent: 21 },
          { label: '4', leftPercent: 2.4, topPercent: 81, widthPercent: 42, heightPercent: 11 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Continuum', detail: 'five named positions, State it to Inhabit; Hinge is the default.' },
      { label: '2', term: 'Tradeoff readout', detail: 'what a position gains and costs; no model call, and no bar is a score.' },
      { label: '3', term: 'Keep', detail: 'the variants worth carrying into the room.' },
      { label: '4', term: 'Commit as', detail: 'the variant itself as prose, or only its direction.' }
    ]
  },
  {
    title: 'Chromatic Palettes',
    tag: 'primer',
    body: (
      <>
        Dictionary entries can now end with named color palettes. Each palette has a strip of
        its colors, and each swatch has a name, a short definition, and its hex value. A palette
        is <b>literal</b> when it shows colors the word names or implies (a pigment, a metal, a
        light) and <b>evocative</b> when it carries the word&rsquo;s mood. Turn palettes on or off
        with the <b>Chromatic Palettes</b> switch beside Topic &amp; Related Lexicon in the
        sidebar&rsquo;s <b>Dictionary</b> tab. It starts on and remembers your choice for both
        standard and Fast lookups.
      </>
    ),
    note: (
      <>
        When a host or guest looks up a word for you in the Workshop, palettes are left out. Hex
        values are approximations, not paint or Pantone matches.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'dictionary-palette-switch',
        alt: 'The Chromatic Palettes switch in the Dictionary tab, turned on',
        maxWidthPx: 420,
        ratio: '748 / 228',
        callouts: [
          { label: '1', leftPercent: 75.5, topPercent: 33, widthPercent: 19.5, heightPercent: 33 }
        ]
      },
      {
        kind: 'figure',
        shot: 'dictionary-palette-entry',
        alt: 'The start of a Chromatic Palettes section: the Madder Dye Vat palette, with Alizarin Crimson and Madder Lake swatches',
        maxWidthPx: 320,
        ratio: '680 / 620',
        callouts: [
          { label: '2', leftPercent: 3.8, topPercent: 17.5, widthPercent: 89.2, heightPercent: 20.5 },
          { label: '3', leftPercent: 3.8, topPercent: 39, widthPercent: 89.2, heightPercent: 28.5 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Chromatic Palettes', detail: 'the switch beside Topic & Related Lexicon; on by default.' },
      { label: '2', term: 'Palette', detail: 'a title, literal or evocative, and a strip of its colors.' },
      { label: '3', term: 'Swatch', detail: 'a named color with a short definition and its hex value.' }
    ]
  },
  {
    title: 'Export a conversation',
    tag: 'primer',
    body: (
      <>
        Use <b>Sessions &rarr; Export&hellip;</b> to save a Workshop conversation as a file:{' '}
        <b>Markdown</b> to paste into another agent or your notes, <b>JSON</b> for scripts, or{' '}
        <b>styled HTML</b> to share or print to PDF. It holds your messages and every reply,
        including older turns the thread no longer shows. Files land in{' '}
        <b>prose-minion/exports/</b>, and an earlier export is never replaced: if the name is
        taken, a number is added. Markdown and JSON open beside the Workshop; HTML opens in your
        browser.
      </>
    ),
    note: (
      <>
        Exports leave out the excerpt text, context and attachment contents, widget payloads,
        tool evidence, and token usage. Attachments and widgets appear by name only.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'sessions-menu-export',
        alt: 'The Sessions menu, opened from the session name, with Export… highlighted',
        maxWidthPx: 280,
        ratio: '692 / 530',
        callouts: [
          { label: '1', leftPercent: 15.6, topPercent: 1.9, widthPercent: 69.1, heightPercent: 16.9 },
          { label: '2', leftPercent: 4.6, topPercent: 78.5, widthPercent: 90.8, heightPercent: 16.6 }
        ]
      },
      {
        kind: 'figure',
        shot: 'export-transcript-formats',
        alt: 'Export transcript: Markdown, JSON, and Styled HTML, the export name, and its path under prose-minion/exports',
        maxWidthPx: 480,
        ratio: '1428 / 586',
        callouts: [
          { label: '3', leftPercent: 1.5, topPercent: 10.5, widthPercent: 96.9, heightPercent: 41.6 },
          { label: '4', leftPercent: 1.7, topPercent: 82.7, widthPercent: 96.6, heightPercent: 14.5 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Sessions menu', detail: 'opens from the session name in the header.' },
      { label: '2', term: 'Export…', detail: 'saves this conversation as a file.' },
      { label: '3', term: 'Format', detail: 'Markdown, JSON, or styled HTML.' },
      { label: '4', term: 'prose-minion/exports/', detail: 'where the file lands; an earlier export is never replaced.' }
    ]
  },
  {
    title: 'Personas can read your saved sessions',
    tag: 'primer',
    body: (
      <>
        Ask about earlier work, like a decision from last week or a to-do still open, and your
        host or a guest can look it up in the other sessions you&rsquo;ve saved by name in this
        project. They can list and search those sessions, read the turns that matter, and find
        to-dos. Each look-up shows in the thread as a <b>Session Recall</b> card, and the reply
        names the session and turns it used. They&rsquo;re reading saved records, not
        remembering, so check the cited turns before relying on an answer. Attachment contents,
        widget payloads, and hidden tool evidence stay out.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'recall-card-and-reply',
        alt: 'A Session Recall card reading turns 12-19 of a saved session, above Jill’s reply citing that session and turns 14–17',
        maxWidthPx: 460,
        ratio: '1168 / 762',
        callouts: [
          { label: '1', leftPercent: 5.5, topPercent: 16.4, widthPercent: 79.8, heightPercent: 13.6 },
          { label: '2', leftPercent: 2, topPercent: 65.1, widthPercent: 78.6, heightPercent: 6.8 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Session Recall', detail: 'what a persona looked up, and in which saved session.' },
      { label: '2', term: 'Citation', detail: 'the reply names the session and turns, so you can check them.' }
    ]
  },
  {
    title: 'Prompt caching, with a cache clock',
    tag: 'primer',
    body: (
      <>
        Workshop asks Claude, and supported Alibaba/Qwen routes, to cache retained
        conversations, so later turns can reuse what the model has already read. Other providers
        keep their own caching. Once the provider reports cache activity, a clock below the
        composer estimates how much of the cache window is left. It is an estimate, not a
        promise: the <b>cached</b> count on a reply is what shows real reuse. For Claude, choose a
        five-minute (default) or one-hour cache in Prose Minion Settings under <b>General</b>.
      </>
    ),
    note: (
      <>
        Cache writes cost more than ordinary input, and one-hour writes cost more than five-minute
        writes. Pick the window that fits how long you pause between messages.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'composer-cache-clock',
        alt: 'The Workshop composer. Below it, Est. Cache Time Remaining: 30 min, Tokens Processed, and the OpenRouter balance',
        maxWidthPx: 460,
        ratio: '1456 / 350',
        callouts: [
          { label: '1', leftPercent: 1.2, topPercent: 78.4, widthPercent: 30.1, heightPercent: 17.4 }
        ]
      },
      {
        kind: 'figure',
        shot: 'reply-cached-badge',
        alt: 'A reply header: 125,922 processed, 118,842 cached',
        maxWidthPx: 320,
        ratio: '525 / 100',
        callouts: [
          { label: '2', leftPercent: 51.1, topPercent: 20.1, widthPercent: 42, heightPercent: 59.8 }
        ]
      },
      {
        kind: 'figure',
        shot: 'settings-cache-duration',
        alt: 'The Claude Cache Duration setting, set to 1 hour',
        maxWidthPx: 420,
        ratio: '1174 / 286',
        callouts: [
          { label: '3', leftPercent: 3.1, topPercent: 20.5, widthPercent: 37, heightPercent: 38.3 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Est. Cache Time Remaining', detail: 'time left in the estimated cache window; not a guaranteed hit.' },
      { label: '2', term: 'cached', detail: 'prompt tokens the provider reported reading from cache.' },
      { label: '3', term: 'Claude Cache Duration', detail: 'five minutes (default) or one hour, in General settings.' }
    ]
  },
  {
    title: 'Room for more context',
    tag: 'primer',
    body: (
      <>
        Standing context holds up to <b>100,000 words</b>, and a single message can carry up
        to <b>seven attachments</b> of up to 10,000 words each. When you change standing context,
        Workshop sends only what you added, changed, or removed, not the whole list again. Your
        model still needs room for the excerpt, the conversation, and its reply: if a send is
        estimated to overflow a known model&rsquo;s window, Workshop stops before sending and gives
        you your draft back.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'attach-menu',
        alt: 'The composer + menu: Attach to this message, or Add to standing context',
        maxWidthPx: 260,
        ratio: '544 / 409',
        callouts: [
          { label: '1', leftPercent: 7.4, topPercent: 9.8, widthPercent: 85.3, heightPercent: 32.8 },
          { label: '2', leftPercent: 7.4, topPercent: 43.6, widthPercent: 85.3, heightPercent: 26.1 }
        ]
      },
      {
        kind: 'figure',
        shot: 'message-attachment-slots',
        alt: 'The message attachment picker: 1 of 7 remaining slots',
        maxWidthPx: 180,
        ratio: '301 / 136',
        callouts: [
          { label: '3', leftPercent: 8, topPercent: 38, widthPercent: 84, heightPercent: 43.2 }
        ]
      },
      {
        kind: 'figure',
        shot: 'context-intake-meter',
        alt: 'The context meter: 37,342 of 100,000 words, Attachment intake limit',
        maxWidthPx: 360,
        ratio: '682 / 256',
        callouts: [
          { label: '4', leftPercent: 52.5, topPercent: 10.2, widthPercent: 45.7, heightPercent: 23 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Attach to this message', detail: 'files ride one message, then become history.' },
      { label: '2', term: 'Add to standing context', detail: 'stays with every message for the whole session.' },
      { label: '3', term: 'Remaining slots', detail: 'up to seven attachments per message, 10,000 words each.' },
      { label: '4', term: 'Attachment intake limit', detail: '100,000 words of standing context.' }
    ]
  },
  {
    title: 'Rewind, edit, and branch',
    tag: 'primer',
    body: (
      <>
        Replies and your own messages have actions underneath. <b>Rewind to here</b> returns
        the room to a reply: the thread, and what every participant remembers, go back to that
        point, and everything after it is removed. On a message you sent, <b>Edit from here</b>{' '}
        removes it and everything after it, then puts it back in the composer (or reopens its
        widget) so you can change it and send it again. <b>Branch from here</b> leaves this
        tab open and opens an unsaved copy in a new Workshop tab. Branch from a writer message
        to edit it in the new tab’s composer, or reopen its widget there. You can also choose <b>Branch in new tab instead</b> when
        confirming a rewind. Your excerpt and context always stay as they are now.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'actions',
        caption: 'Under a reply',
        actions: [
          { label: 'Copy', icon: 'copy' },
          { label: 'Rewind to here', icon: 'history', callout: '1' },
          { label: 'Branch from here', icon: 'branch', callout: '3' }
        ]
      },
      {
        kind: 'actions',
        caption: 'Under a message you sent',
        actions: [
          { label: 'Edit from here', icon: 'history', callout: '2' },
          { label: 'Branch from here', icon: 'branch' }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Rewind to here', detail: 'keep this reply; remove everything after it.' },
      { label: '2', term: 'Edit from here', detail: 'your message comes back to edit and send again.' },
      { label: '3', term: 'Branch from here', detail: 'open an unsaved copy in a new Workshop tab.' }
    ]
  },
  {
    title: 'Craft Steering',
    tag: 'primer',
    /* "creative variations" stays lower case on purpose: in title case it is a
       Workshop widget's name, which the feature-boundary guard in
       boundaries.test.ts reserves for that widget's own family. */
    body: (
      <>
        An analysis tool under <b>Craft &amp; Voice</b>, inspired by Ursula K. Le Guin&rsquo;s{' '}
        <i>Steering the Craft</i>. It listens to sound, rhythm, and how each sentence carries you
        into the next. The report names what to preserve, audits sound and narrative control, and
        traces the handoffs between sentences. Its sample revisions and creative variations each
        explain what they gain and what they cost. Pauses, repetition, and fragments you meant
        are judged by their effect, not smoothed away. Run it from{' '}
        <b>Tools</b> on a pinned excerpt, or ask your host or a guest to run it on a passage from
        the conversation.
      </>
    ),
    note: (
      <>
        Craft Steering is in the sidebar&rsquo;s Writing Tools too, under Craft &amp; Voice.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'composer-controls',
        alt: 'The composer control bar, with Tools highlighted',
        maxWidthPx: 560,
        ratio: '1320 / 338',
        callouts: [
          { label: '1', leftPercent: 77.2, topPercent: 52.5, widthPercent: 11.2, heightPercent: 22 }
        ]
      },
      {
        kind: 'figure',
        shot: 'tools-craft-steering',
        alt: 'The Tools picker, with the Craft Steering card selected',
        maxWidthPx: 460,
        ratio: '1242 / 364',
        callouts: [
          { label: '2', leftPercent: 2.7, topPercent: 9.3, widthPercent: 46.9, heightPercent: 81.4 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Tools', detail: 'runs a tool directly on the pinned excerpt.' },
      { label: '2', term: 'Craft Steering', detail: 'under Craft & Voice; one run, and the report lands in the thread.' }
    ]
  },
  {
    title: 'Topic & Related Lexicon',
    tag: 'primer',
    body: (
      <>
        Dictionary entries can end with an encyclopedia entry: the topics a word belongs to,
        related vocabulary, examples for your writing, and possible reference books for each
        topic. Turn it on or off with the <b>Topic &amp; Related Lexicon</b> switch above the
        lookup buttons in the sidebar&rsquo;s <b>Dictionary</b> tab. It starts on and remembers
        your choice for both standard and Fast lookups.
      </>
    ),
    note: (
      <>
        When a host or guest looks up a word for you in the Workshop, the encyclopedia entry is
        left out.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'dictionary-topic-switch',
        alt: 'The Topic & Related Lexicon switch in the Dictionary tab, turned on',
        maxWidthPx: 420,
        ratio: '948 / 208',
        callouts: [
          { label: '1', leftPercent: 80.6, topPercent: 32.2, widthPercent: 16, heightPercent: 35.6 }
        ]
      },
      {
        kind: 'figure',
        shot: 'dictionary-topic-entry',
        alt: 'The start of a Topic & Related Lexicon entry for "fricative"',
        maxWidthPx: 360,
        ratio: '964 / 696',
        callouts: [
          { label: '2', leftPercent: 4.4, topPercent: 4.9, widthPercent: 52.9, heightPercent: 10.3 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Topic & Related Lexicon', detail: 'the switch above the lookup buttons; on by default.' },
      { label: '2', term: 'Encyclopedia entry', detail: 'added at the end: topics, related vocabulary, examples, and possible reference books.' }
    ]
  },
  {
    title: 'Welcome to the Workshop beta',
    tag: 'beta',
    body: (
      <>
        The Workshop is a conversation space for working with a host, focused guests, and
        analysis instruments. It is still settling, so this short tour points to the controls
        that matter most. You decide when to send a message, run a tool, attach context, or apply
        text; Prose Minion never changes project files on its own.
      </>
    ),
    wellTitle: 'What you are looking at',
    media: [
      {
        kind: 'figure',
        shot: 'header-cluster',
        alt: 'The Workshop header, with the host chip and the model picker',
        maxWidthPx: 520,
        ratio: '884 / 150'
      },
      {
        kind: 'figure',
        shot: 'composer-controls',
        alt: COMPOSER_CONTROLS_ALT,
        maxWidthPx: 560,
        ratio: '1320 / 338'
      }
    ],
    legend: []
  },
  {
    title: 'Start with an open project folder',
    tag: 'setup',
    body: (
      <>
        Open your writing project folder in VS Code. Then use the <b>Prose Minion Settings</b>{' '}
        gear in the sidebar to tell the extension where character sheets, locations, project
        notes, drafts, and manuscript chapters live. For the best results, split drafts and
        manuscripts into individual chapter files so assistants can find and read the right
        material without treating a whole novel as one document.
      </>
    ),
    wellTitle: 'Where to do it',
    media: [
      {
        kind: 'figure',
        shot: 'vscode-open-folder',
        alt: 'The VS Code File menu, with Open Folder highlighted',
        /* Narrower than the comp's 216/400 so this page's two tall shots both
           fit the media well without scrolling — they point at two separate
           places, and hiding the second behind a scroll defeats the picture. */
        maxWidthPx: 180,
        ratio: '797 / 1217',
        cropWidthPercent: 161.3,
        callouts: [
          { label: '1', leftPercent: 23.2, topPercent: 26.4, widthPercent: 68.4, heightPercent: 4.8 }
        ]
      },
      {
        kind: 'figure',
        shot: 'sidebar-settings-gear',
        alt: 'The Prose Minion sidebar header, with the settings gear highlighted',
        maxWidthPx: 340,
        ratio: '882 / 446',
        callouts: [
          { label: '2', leftPercent: 91.3, topPercent: 7.4, widthPercent: 5.2, heightPercent: 13.2 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'File → Open Folder…', detail: 'point VS Code at the project root before anything else.' },
      { label: '2', term: 'Settings gear', detail: 'open Settings and scroll to Context Resource Paths.' }
    ],
    guideLink: {
      lead: 'Then follow',
      label: 'How to configure your project',
      trail: ' for the whole walkthrough.'
    }
  },
  {
    title: 'Choose a host, then invite guests',
    tag: 'primer',
    body: (
      <>
        Every session has a <b>host</b>. Jill is the default, but you can choose a different host
        before the conversation begins. You can also invite <b>guest personas</b> with focused
        specialties such as rhythm &amp; pacing, continuity, dialogue, or voice &amp; POV; they work
        beside the host, never replace it. For especially distinctive persona voices and strong
        judgment about when to read project resources or run another analysis, try <b>Gemini 3.6
        Flash</b>. <b>GPT-5.6 Terra</b> and <b>GPT-5.6 Sol</b> are also excellent choices.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'header-cluster',
        alt: 'The Workshop header, with the host chip and the model picker highlighted',
        maxWidthPx: 520,
        ratio: '884 / 150',
        callouts: [
          { label: '1', leftPercent: 6.4, topPercent: 19, widthPercent: 18.9, heightPercent: 52 },
          { label: '2', leftPercent: 67, topPercent: 19, widthPercent: 31.4, heightPercent: 52 }
        ]
      },
      {
        kind: 'figure',
        shot: 'talking-to-rail',
        alt: 'The "Talking to" rail above the composer, with the invite-guest chip',
        maxWidthPx: 340,
        ratio: '516 / 140',
        callouts: [
          { label: '3', leftPercent: 22.9, topPercent: 33, widthPercent: 24.8, heightPercent: 45 },
          { label: '4', leftPercent: 48.4, topPercent: 33, widthPercent: 41.9, heightPercent: 45 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Host chip', detail: 'set before the conversation begins.' },
      { label: '2', term: 'Model picker', detail: 'Gemini 3.6 Flash, GPT-5.6 Terra, GPT-5.6 Sol.' },
      { label: '3', term: 'Talking to', detail: 'who is currently in the room.' },
      { label: '4', term: 'Invite guest', detail: 'add a focused specialist beside the host.' }
    ]
  },
  {
    title: 'Set the room\'s conversation style',
    tag: 'primer',
    body: (
      <>
        Find the diamond-shaped <b>Conversation Controller</b> chip in the composer controls.
        The <b>Behavior</b> tab sets how host and guest personas respond: <b>mode</b> (how opinionated),{' '}
        <b>expression</b> (how much they say), and <b>depth</b> (how far they read into things).
        Those choices are per-session, stay visible, and never change silently. The <b>About
        you</b> tab lets you choose how the room addresses you and share a short writer profile
        as background context. In <b>Advanced</b>, you can let personas research the live web
        when it helps; search queries may use active room context and run through OpenRouter and
        search providers, so enable it only for material you are comfortable sharing. Their
        replies show each source as a clickable citation pill. These
        conversation controls do not apply to direct instrument threads.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'composer-controls',
        alt: 'The composer control bar, with the Conversation Controller chip highlighted',
        maxWidthPx: 560,
        ratio: '1320 / 338',
        callouts: [
          { label: '1', leftPercent: 32.4, topPercent: 52.5, widthPercent: 28.7, heightPercent: 22 }
        ]
      },
      {
        kind: 'thumbs',
        thumbs: [
          {
            shot: 'controller-behavior',
            alt: 'The Behavior tab: mode, expression, and depth',
            caption: 'Behavior'
          },
          {
            shot: 'controller-about-you',
            alt: 'The About you tab: preferred name and writer profile',
            caption: 'About you'
          },
          {
            shot: 'controller-advanced',
            alt: 'The Advanced tab: live web research',
            caption: 'Advanced'
          }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Conversation Controller', detail: 'the diamond chip in the composer bar; three tabs inside.' }
    ]
  },
  {
    title: 'Tools — run them directly, or ask a persona',
    tag: 'primer',
    body: (
      <>
        Run any analysis tool directly against a pinned excerpt and its report lands
        visibly in the thread. Or ask your host or a guest to run an isolated analysis on a
        specific line, variation, or question from the conversation. Just ask: the persona can
        decide when a tool would help and bring the useful result back into the room. Direct tool
        runs unlock when an excerpt is set.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'composer-controls',
        alt: 'The composer control bar, with Tools and the attach button highlighted',
        maxWidthPx: 560,
        ratio: '1320 / 338',
        callouts: [
          { label: '1', leftPercent: 77.2, topPercent: 52.5, widthPercent: 11.2, heightPercent: 22 },
          { label: '2', leftPercent: 3.5, topPercent: 52.5, widthPercent: 6, heightPercent: 22 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Tools', detail: 'analysis tools; enabled once an excerpt is pinned.' },
      { label: '2', term: '+', detail: 'pin the excerpt and attach project context.' }
    ]
  },
  {
    title: 'Agents can work with your project',
    tag: 'primer',
    body: (
      <>
        With project paths configured, hosts and guests can <b>find and read relevant project
        files</b> when the conversation calls for them — you do not need to attach every file by
        hand. They can also use the dictionary, run analyses, and inspect a particular variation
        without derailing the main conversation. The <b>Widgets</b> browser opens the widgets that
        are ready now and previews the ones still to come.
      </>
    ),
    wellTitle: 'Where to look',
    media: [
      {
        kind: 'figure',
        shot: 'composer-controls',
        alt: 'The composer control bar, with Widgets highlighted',
        maxWidthPx: 560,
        ratio: '1320 / 338',
        callouts: [
          { label: '1', leftPercent: 63.8, topPercent: 52.5, widthPercent: 12.4, heightPercent: 22 }
        ]
      }
    ],
    legend: [
      { label: '1', term: 'Widgets', detail: 'ready-now widgets open here; the rest are previews.' }
    ],
    guideLink: {
      lead: 'Project-file reading depends on the paths set in',
      label: 'Context Resource Paths',
      trail: '.'
    }
  }
];

const NoticeCallouts: React.FC<{ callouts?: readonly NoticeCallout[] }> = ({ callouts }) => (
  <>
    {(callouts ?? []).map((callout) => (
      <span
        key={callout.label}
        className="pm-ws-notice-callout"
        aria-hidden="true"
        style={{
          left: `${callout.leftPercent}%`,
          top: `${callout.topPercent}%`,
          width: `${callout.widthPercent}%`,
          height: `${callout.heightPercent}%`
        }}
      >
        <i>{callout.label}</i>
      </span>
    ))}
  </>
);

const NoticeActions: React.FC<{ row: NoticeActionRow }> = ({ row }) => (
  <div className="pm-ws-notice-actions" aria-hidden="true">
    <span className="pm-ws-notice-actions-caption">{row.caption}</span>
    <span className="pm-ws-notice-actions-row">
      {row.actions.map((action) => (
        <span
          key={action.label}
          className={`pm-ws-notice-action${action.callout ? ' pm-ws-notice-action-called' : ''}`}
        >
          {action.callout && <i>{action.callout}</i>}
          <Icon name={action.icon} size={13} /> {action.label}
        </span>
      ))}
    </span>
  </div>
);

const NoticeMediaWell: React.FC<{ media: readonly NoticeMedia[] }> = ({ media }) => (
  <>
    {media.map((entry, index) =>
      entry.kind === 'actions' ? (
        <NoticeActions row={entry} key={`actions-${index}`} />
      ) : entry.kind === 'thumbs' ? (
        <div className="pm-ws-notice-thumbs" key={`thumbs-${index}`}>
          {entry.thumbs.map((thumb) => (
            <figure className="pm-ws-notice-thumb" key={thumb.shot}>
              <span className="pm-ws-notice-thumb-frame">
                <img src={getNoticeShotUri(thumb.shot)} alt={thumb.alt} />
              </span>
              <figcaption>{thumb.caption}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <figure
          className="pm-ws-notice-figure"
          key={`${entry.shot}-${index}`}
          /* The ratio arrives as a custom property and the stylesheet turns it
             into `aspect-ratio`, so the figure reserves its box before the
             image decodes without the component hand-writing layout rules. */
          style={
            {
              '--pm-notice-ratio': entry.ratio,
              maxWidth: `${entry.maxWidthPx}px`
            } as React.CSSProperties
          }
        >
          <img
            src={getNoticeShotUri(entry.shot)}
            alt={entry.alt}
            /* A cropped shot is absolutely placed and over-wide, so the figure
               box shows only its top-left region. */
            className={entry.cropWidthPercent ? 'pm-ws-notice-figure-crop' : undefined}
            style={entry.cropWidthPercent ? { width: `${entry.cropWidthPercent}%` } : undefined}
          />
          <NoticeCallouts callouts={entry.callouts} />
        </figure>
      )
    )}
  </>
);

interface WorkshopNoticeModalProps {
  open: boolean;
  /** Plain close (X/Escape/backdrop) — never records a dismissal. */
  onClose: () => void;
  /** The Dismiss button — records host-side only when the checkbox is on. */
  onDismiss: (dontShowAgain: boolean) => void;
}

export const WorkshopNoticeModal: React.FC<WorkshopNoticeModalProps> = ({
  open,
  onClose,
  onDismiss
}) => {
  const [index, setIndex] = React.useState(0);
  const [dontShowAgain, setDontShowAgain] = React.useState(false);
  const [guideOpen, setGuideOpen] = React.useState(false);

  /* Every open starts the tour from page one with the checkbox clear. */
  React.useEffect(() => {
    if (open) {
      setIndex(0);
      setDontShowAgain(false);
      setGuideOpen(false);
    }
  }, [open]);

  const page = PAGES[index];
  const closeGuide = React.useCallback(() => setGuideOpen(false), []);

  return (
    <>
      {/* The guide takes the whole surface, so the notice steps aside while it
          is up — its page and checkbox state survive, because this component
          stays mounted and only the shell unmounts. */}
      <WorkshopModalShell
        open={open && !guideOpen}
        titleId="pm-ws-notice-title"
        closeLabel="Close notices"
        className="pm-ws-notice-modal"
        onClose={onClose}
      >
        <div className="pm-ws-notice">
          <WorkshopModalShell.CloseButton />
          <div className="pm-ws-notice-eyebrow">
            <span className="pm-ws-eyebrow">Workshop</span>
            <span className="pm-ws-notice-beta">beta</span>
          </div>
          {/* Reset the stacked page and the media scroller together so the warning
              and first screenshot are visible when returning to a page. */}
          <div className="pm-ws-notice-body" key={index}>
            {page.upgradeWarning && <p className="pm-ws-notice-upgrade">{page.upgradeWarning}</p>}
            <div className="pm-ws-notice-well">
              <div className="pm-ws-notice-well-title">{page.wellTitle}</div>
              <div className="pm-ws-notice-media">
                <NoticeMediaWell media={page.media} />
              </div>
              {page.legend.length > 0 && (
                <ul className="pm-ws-notice-legend">
                  {page.legend.map((row) => (
                    <li key={row.label}>
                      <span className="pm-ws-notice-legend-num">{row.label}</span>
                      <span>
                        <b>{row.term}</b> — {row.detail}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="pm-ws-notice-page">
              <span className="pm-ws-notice-counter">
                <b>
                  {index + 1} / {PAGES.length}
                </b>{' '}
                · {page.tag}
              </span>
              <h2 id="pm-ws-notice-title">{page.title}</h2>
              <p>{page.body}</p>
              {page.note && <p className="pm-ws-notice-note">{page.note}</p>}
              {page.guideLink && (
                <p className="pm-ws-notice-guide-note">
                  {`${page.guideLink.lead} `}
                  <button
                    type="button"
                    className="pm-ws-notice-guide-link"
                    onClick={() => setGuideOpen(true)}
                  >
                    <Icon name="doc" size={13} />
                    {page.guideLink.label}
                  </button>
                  {page.guideLink.trail}
                </p>
              )}
            </div>
          </div>
          <div className="pm-ws-notice-foot">
            <button
              type="button"
              role="checkbox"
              aria-checked={dontShowAgain}
              className={`pm-ws-notice-dsa${dontShowAgain ? ' pm-ws-notice-dsa-on' : ''}`}
              onClick={() => setDontShowAgain((current) => !current)}
            >
              <span className="pm-ws-notice-dsa-box" aria-hidden="true">
                <Icon name="check" size={9} />
              </span>
              Don&rsquo;t show again{' '}
              <span className="pm-ws-notice-dsa-all">· applies to all {PAGES.length} notices in this box</span>
            </button>
            <div className="pm-ws-notice-nav">
              <button
                type="button"
                className="pm-ws-notice-arrow pm-ws-notice-arrow-prev"
                aria-label="Previous notice"
                disabled={index === 0}
                onClick={() => setIndex((current) => Math.max(0, current - 1))}
              >
                <Icon name="chevDown" size={14} />
              </button>
              <div className="pm-ws-notice-dots">
                {PAGES.map((_entry, dotIndex) => (
                  <button
                    key={dotIndex}
                    type="button"
                    className={`pm-ws-notice-dot${dotIndex === index ? ' pm-ws-notice-dot-on' : ''}`}
                    aria-label={`Notice ${dotIndex + 1}`}
                    aria-current={dotIndex === index}
                    onClick={() => setIndex(dotIndex)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="pm-ws-notice-arrow pm-ws-notice-arrow-next"
                aria-label="Next notice"
                disabled={index === PAGES.length - 1}
                onClick={() => setIndex((current) => Math.min(PAGES.length - 1, current + 1))}
              >
                <Icon name="chevDown" size={14} />
              </button>
              <button
                type="button"
                className="pm-ws-notice-dismiss"
                onClick={() => onDismiss(dontShowAgain)}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      </WorkshopModalShell>
      <WorkshopConfigureGuide open={open && guideOpen} onClose={closeGuide} />
    </>
  );
};
