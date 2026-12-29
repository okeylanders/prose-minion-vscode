/**
 * Prompt-side input budgets.
 *
 * Keep static inference bounds here so every caller shares the same units and
 * provenance rules. User-configurable response limits remain settings-driven;
 * route-specific fixed ceilings live here with their corresponding inputs.
 * Batching and presentation-only limits do not belong in this table.
 */

import { WORKSHOP_REPLY_SPLIT_SHAPE } from './workshopReplyParts';

export const CATEGORY_SEARCH_WORD_LIMIT_OPTIONS = [20, 50, 75, 100, 250, 350, 500] as const;

export interface PromptBudgets {
  readonly inferenceContext: Readonly<{
    defaultOutputTokens: number;
    bytesPerToken: number;
    tokensPerWord: number;
    messageOverheadTokens: number;
    headroomFraction: number;
  }>;
  readonly fileExcerpt: Readonly<{ words: number; bytes: number }>;
  readonly personaExcerpt: Readonly<{ words: number; characters: number }>;
  readonly contextAttachments: Readonly<{
    words: number;
    characters: number;
    fileBytes: number;
  }>;
  readonly workshopCapability: Readonly<{
    wordCharacters: number;
    contextCharacters: number;
    purposeCharacters: number;
    callsPerTurn: number;
    fullEntriesPerTurn: number;
    analysisRunsPerTurn: number;
  }>;
  /** Successful sidebar measurements retained in this extension window. */
  readonly cadence: Readonly<{
    snapshots: number;
    listen: Readonly<{
      claimSentences: number; momentWords: number; whoWords: number; readingWords: number;
      suggestionWords: number; lineWords: number; safetyMultiple: number; claimsCeiling: number;
      sectionWords: number; passageWords: number; outputTokens: number; minimumReplyTokens: number;
      estimate: { baseTokens: number; perWord: number; perSentence: number; maxTokens: number };
    }>;
    /** The Scansion writing tool: what one report reads, and how its host-written section is drawn. */
    scansion: Readonly<{ passageWords: number; opensWords: number; revisions: number; revisionWords: number }>;
  }>;
  /** A voice model reading a passage (ADR 2026-12-29): what one call takes, and what is kept. */
  readonly readAloud: Readonly<{
    passageWords: number;
    /** A model that takes less than this can't read a manuscript passage. */
    minimumModelCharacters: number;
    /** A passage a persona quotes from the excerpt, and how much of each end a card shows. */
    quoteCharacters: number;
    previewCharacters: number;
    /** How fast a voice reads, for the length and price shown before a call. */
    wordsPerMinute: number;
    /** Audio shorter than this share of the expected length may have stopped early. */
    earlyEndShare: number;
    /** Give up after this long with nothing arriving. */
    silenceMs: number;
    replyBytes: number;
    keptReadings: number;
    /** Voice samples, counted apart from readings. */
    keptSamples: number;
    sampleCharacters: number;
    recentVoices: number;
    /** Seconds between sentences, on top of their words. */
    secondsPerSentence: number;
    /** Thoughts named in a note, how much of each is quoted, and how much before one whose words repeat. */
    thoughts: Readonly<{ named: number; characters: number; before: number }>;
    /** A Scansion Report's comments, at most. The trial's ran to 22,000. */
    reportCharacters: number;
    /** The measured rhythm (ADR 2026-12-29 D5a): breath and tail in syllables, one weight in so many words, and how much longer such a reading runs. */
    rhythm: Readonly<{
      breathSyllables: number; tailSyllables: number; wordsPerWeight: number; notePlaces: number; stretches: number; phraseWords: number; lengthShare: number; keptPicks: number;
    }>;
    keptBytes: number;
  }>;
  readonly workshopMeasure: Readonly<{
    scopes: number;
    files: number;
    fileBytes: number;
    cadenceBytes: number;
    cadenceSentences: number;
    /** Minimum consonant count for a boundary to flag its sentence in the summary. */
    summaryPileupConsonants: number;
    targets: number;
    targetCharacters: number;
    rows: number;
    unknownWindowTokens: number;
    textCharacters: number;
  }>;
  readonly workshopResource: Readonly<{
    queryCharacters: number;
    pathCharacters: number;
    catalogItems: number;
    searchFiles: number;
    searchMatches: number;
    searchContextLines: number;
    searchFileBytes: number;
    searchTotalBytes: number;
    readDefaultLines: number;
    readSourceBytes: number;
    readBytes: number;
    /** Files one `resource.read` names (ADR 2026-11-14 D5). */
    readPaths: number;
    /** A read naming two or more files, before the window fit; also a turn's file reads together when the window is unknown. */
    readBytesMulti: number;
    /** The least a file is given; a read that cannot give it is refused. */
    readMinimumBytes: number;
  }>;
  /**
   * Session Recall (`transcript.*`, ADR 2026-10-05 §5): request field
   * lengths, how much of the saved-session corpus one call may scan, and how
   * much visible transcript it may return. Starting points for the live pass.
   */
  readonly workshopTranscriptRecall: Readonly<{
    queryCharacters: number;
    sessionIdCharacters: number;
    turnSelectionCharacters: number;
    turnRanges: number;
    /** Newest eligible saved sessions for catalog, search and to-dos; also the largest to-do `<recent>`. */
    sessionWindow: number;
    /** Cold parsing for transcript.search. Cached documents cost nothing. */
    searchSourceBytes: number;
    /** Cold parsing for the other recall reads. */
    readSourceBytes: number;
    searchHits: number;
    searchHitsPerSession: number;
    snippetCharacters: number;
    /** A session-label hit on a session's summary shows this much of the topics around the match (ADR 2026-12-04 D6). */
    summarySnippetCharacters: number;
    /**
     * One read's text, shared fairly among its sessions (D9, D11). The
     * renderer takes it as an option, so a caller may lower it (Slice 3's
     * context-window clamp), never below the per-session minimum.
     */
    readCharacters: number;
    /** The most sessions one `transcript.read` names (D9); each share clears the minimum. */
    readSessions: number;
    /**
     * All recall reads in one persona turn together (D11, amended in Slice 4):
     * room for every read the turn allows at full size, so a large first read
     * still leaves the second one. The context-window clamp bounds each read.
     */
    readCharactersPerTurn: number;
    readsPerTurn: number;
    todoItems: number;
    /** The rendered list's hard cap; the renderer takes it as an overridable option. */
    todoCharacters: number;
    todoMatchCharacters: number;
    /**
     * `transcript.bookmarks` (ADR 2026-11-05 D3): the largest `<recent>`,
     * the most `<session>` fields, the bookmarks one list shows, the list's
     * hard cap (the context-window clamp may lower it), one message's cap and
     * the window `<bookmark>` reads it in, the query's length, and the
     * largest `<from>`; the message's own length bounds it again.
     */
    bookmarkSessions: number;
    bookmarkSessionsNamed: number;
    bookmarkItems: number;
    bookmarkCharacters: number;
    bookmarkMessageCharacters: number;
    bookmarkQueryCharacters: number;
    bookmarkFromMax: number;
    /**
     * `transcript.reactions` (ADR 2026-12-04 D11, D12): the saved sessions one
     * call reads (newest first), the reacted messages one page shows, the
     * `<reaction>` filters one call names, the list's hard cap (the
     * context-window clamp may lower it), and each row's snippet.
     */
    reactionSessions: number;
    reactionRows: number;
    reactionFilters: number;
    reactionCharacters: number;
    reactionSnippetCharacters: number;
    /** `transcript.tabs` (ADR 2026-10-05, amendment 2026-12-29): the open tabs one list shows. */
    openTabs: number;
    /** The largest `<last>` on `transcript.read`, in messages. */
    lastMessages: number;
  }>;
  /**
   * Workshop Project Memory (ADR 2026-11-04 D11): the memory fields' bounds
   * (the codec's too), the catalog frame's budgets in tokens by the engine's
   * estimator, and what one `memory.*` call may ask and return. Starting
   * values for the live pass (Slice 6).
   */
  readonly workshopProjectMemory: Readonly<{
    titleCharacters: number;
    summaryCharacters: number;
    bodyCharacters: number;
    catalogEntries: number;
    catalogTokens: number;
    pinnedTokens: number;
    queryCharacters: number;
    memoryIdCharacters: number;
    searchHits: number;
    snippetCharacters: number;
    readMemories: number;
    readCharacters: number;
    readsPerTurn: number;
    autoSavesPerRoom: number;
    /** Suggestions one reply may carry (Slice 6b): frames past it are dropped and counted. */
    proposalsPerReply: number;
    /** Find-and-replace pairs one edit suggestion may carry (Slice 6c). */
    editReplaces: number;
    /** Open-room turns one suggestion may cite (Bookmark Recall D10): with its reply and the writer's message, within `sourceTurns`. */
    citedTurns: number;
    /**
     * The start-of-conversation list at each size the writer may choose
     * (ADR 2026-11-17 D9): the titles-and-summaries tier's tokens and entry
     * cap, and the titles-only tier's tokens. `standard` is `catalogTokens`
     * and `catalogEntries` above. `pinnedTokens` is the same at every size.
     */
    listSizes: Readonly<Record<'standard' | 'larger' | 'largest', Readonly<{
      catalogTokens: number;
      catalogEntries: number;
      titleTokens: number;
    }>>>;
  }>;
  /**
   * A capability's `<page>` field (ADR 2026-11-17 D10): at most this many
   * decimal digits. There is no highest page; the bound only keeps the
   * field syntactic, and no listing the host can hold reaches it.
   */
  readonly workshopCapabilityPaging: Readonly<{
    pageDigits: number;
  }>;
  /**
   * The persona's read-only view of the writer's lens library (ADR
   * 2026-11-17 D20). A `lens.catalog` page lists `catalogItems` lenses; a
   * `lens.read` names at most `readSections` sections, the whole closed
   * list. `<page>`'s bound is `workshopCapabilityPaging.pageDigits`.
   */
  readonly workshopLens: Readonly<{
    catalogItems: number;
    readSections: number;
  }>;
  /** Saved evidence is indivisible. Unknown input windows share one fallback per participant turn. */
  readonly workshopSaved: Readonly<{
    catalogItems: number;
    readItems: number;
    itemBytes: number;
    fallbackTokens: number;
  }>;
  /**
   * The Workshop's Reports tab (ADR 2026-12-15, addendum R9): a walk over the
   * report tree, a page of files at a time, and the host's text search.
   */
  readonly savedReportsBrowser: Readonly<{
    /** File folders one walk lists. */
    listedFiles: number;
    /** Files one page reads. */
    filesPerPage: number;
    /** Record names a walk keeps of one file's folder; the rest are counted, never read (PR #503 P3-4). */
    recordsPerFolder: number;
    /** Rows one page carries. */
    pageRows: number;
    /** Report bytes one page reads. */
    pageBytes: number;
    /** Folded query characters a text search reads. */
    queryCharacters: number;
    /** Report bodies one search reads. */
    searchReports: number;
    /** Report bytes one search reads. */
    searchBytes: number;
    /** Snippets per matching report. */
    snippetsPerReport: number;
    /** Characters per snippet. */
    snippetCharacters: number;
  }>;
  /** Bounds for a page of current file diagnostics. Text limits use UTF-16 code units. */
  readonly workshopProblems: Readonly<{
    rowsPerPage: number;
    sourceCharacters: number;
    messageCharacters: number;
    quoteCharacters: number;
  }>;
  /**
   * A file's git history for personas (ADR 2026-11-19 D17). `history.log`
   * lists `logPageCommits` a page and reads at most `logScanCommits` back;
   * a commit's shown id, subject and author are cut to their characters.
   * `history.diff` refuses a side past `diffSourceBytes`, shows
   * `contextParagraphs` unchanged paragraph(s) beside a run of changes, each
   * cut to `contextCharacters`, and word-diffs a changed paragraph only up
   * to `wordDiffParagraphCharacters` and `maxEditLength` (the algorithm's
   * work bound, never its correctness). With no known window a diff is
   * bounded by `diffBytes`. The paragraph alignment has its own ceiling
   * (D13a; PR #286 F-03): a side past `alignParagraphs` paragraphs, or an
   * alignment past `paragraphEditLength`, refuses the diff in words.
   * `alignCacheEntries` computed change lists are kept per window, so a
   * continuation never aligns again. `gitReadyMs` is how long a host waits for its git to start.
   */
  readonly workshopHistory: Readonly<{
    logPageCommits: number;
    logScanCommits: number;
    shownIdCharacters: number;
    subjectCharacters: number;
    authorCharacters: number;
    diffSourceBytes: number;
    diffBytes: number;
    contextParagraphs: number;
    contextCharacters: number;
    wordDiffParagraphCharacters: number;
    maxEditLength: number;
    alignParagraphs: number;
    paragraphEditLength: number;
    alignCacheEntries: number;
    gitReadyMs: number;
  }>;
  /** Bundled Prose Minion reference (ADR 2026-11-17 D25). */
  readonly workshopHelp: Readonly<{
    queryCharacters: number;
    searchHits: number;
    snippetCharacters: number;
    readSections: number;
    sectionIdCharacters: number;
    sectionCharacters: number;
  }>;
  /**
   * Drawings in persona replies (ADR 2026-12-09 D2): the largest ` ```svg `
   * block drawn, in UTF-8 bytes (`drawings.md` states it in KB, held by a
   * sync test), and the longest alt text taken from its `<title>`.
   */
  readonly workshopDrawings: Readonly<{
    svgBytes: number;
    altCharacters: number;
    /** The longest ` ```mermaid ` block drawn, in characters (D7; stated in `drawings.md`). */
    mermaidCharacters: number;
    /** The largest SVG Mermaid may hand back to the sanitizer (its own styles included), in UTF-8 bytes. */
    mermaidSvgBytes: number;
    /** How many diagrams one HTML export asks the webview to render, and how long it waits (D7). */
    exportDiagrams: number;
    exportWaitMs: number;
    /** How long one diagram may render before it falls back to its code block, in the bubble or for the export. */
    renderWaitMs: number;
  }>;
  /**
   * Workshop message reactions (ADR 2026-11-07 D9). `perSession` is the
   * codec's bound on stored entries; the ledger refuses an add past it.
   * Delivery (D4, D6): a `<workshop-reactions>` frame lists at most
   * `framePerTurn` reactions, newest first, then a count line; each target
   * is quoted by an opening cut on a word boundary at `openingCharacters`.
   * One reply's `reactionDelivery` records at most `deliveredPerReply`
   * reactions (the codec's bound); older ones past it wait for a later turn.
   */
  readonly workshopReactions: Readonly<{
    perSession: number;
    framePerTurn: number;
    openingCharacters: number;
    deliveredPerReply: number;
  }>;
  /**
   * Workshop Pinned Context (ADR 2026-11-04 D6): how many files the list
   * may hold (the codec refuses a longer list whole; the tab refuses a pin
   * past it), and the largest file read or written.
   */
  readonly workshopPinnedContext: Readonly<{
    files: number;
    fileBytes: number;
    pathCharacters: number;
  }>;
  /**
   * Workshop persona file edits (ADR 2026-11-05 D2, D10). The proposal's
   * bounds (Slice 3) are the codec's and the session's; the gateway's
   * (Slice 2) are `rewriteCeilingShare`, `rewriteFloorCharacters`,
   * `fileBytes` and `rewriteFileBytes`, and it enforces `insertWords` on prose.
   */
  readonly workshopFileEdits: Readonly<{
    /** Frames one reply may carry: past it, dropped and counted (Q4). */
    proposalsPerReply: number;
    /** One ordinary edit frame's inside, including its target and markup. */
    frameCharacters: number;
    /**
     * Absolute read bound, checked before decoding: room for a whole file's
     * text (a standalone rewrite's accepted text, or a new file's) plus its
     * target, reason and markup. Only those two operations get it.
     */
    wholeFileFrameCharacters: number;
    /** Entire text of a proposed new project file, told and accepted alike (File Edits D14). */
    createCharacters: number;
    /** The one-line `<why>`. */
    whyCharacters: number;
    /** `<find>` / `<replace-with>` pairs one frame may carry. */
    editReplaces: number;
    /** A `<find>`'s quote. */
    findCharacters: number;
    /** A `<replace-with>`'s text. */
    replaceWithCharacters: number;
    /** An append or a prepend on prose, in words (`/\S+/gu`): the gateway's policy, taught by the prompt. */
    insertWords: number;
    /** Every append and prepend, in characters: the codec's. */
    insertCharacters: number;
    /** The limit the persona sees, including in retry feedback. */
    rewritePromptCharacters: number;
    /** New text accepted by the host and session codec, allowing for estimation error. */
    rewriteCharacters: number;
    /** A landed record's `before` and `after` (D10); past it, only their hashes. */
    revertCharacters: number;
    /** A landed record's context on each side, which anchors a deletion (D10). */
    landedContextCharacters: number;
    /** Prose replaces may change at most this share of the touched paragraphs' characters (D5)... */
    rewriteCeilingShare: number;
    /** ...once they change more than this many characters (D5). */
    rewriteFloorCharacters: number;
    /** A file the gateway edits: `resource.read`'s source ceiling (D11). */
    fileBytes: number;
    /** A notes rewrite's content (D5). */
    rewriteFileBytes: number;
  }>;
  /**
   * A reply's edit offers (ADR 2026-11-10 D1): the declaration a persona ends
   * a reply with, the press's source reply (D4), an answer's "nothing to
   * change" reason (D5) and the fixes policy (D6). Pinned to
   * `workshop-personas/reply-edit-offers.md` by a sync test.
   */
  readonly workshopEditOffers: Readonly<{
    /** Offer frames one reply may keep: one per kind. */
    offersPerReply: number;
    /** One frame's inside: a longer frame is dropped whole, unread. */
    frameCharacters: number;
    /** The largest `<count>`; the least is 1. */
    count: number;
    /** A reply longer than this gets no offers: a press quotes it whole (D4). */
    sourceReplyCharacters: number;
    /** An answer's one-line `<why>` when there is nothing to change (D5). */
    whyCharacters: number;
    /** Changed characters on each side of one fix (D6). */
    fixChangedCharacters: number;
    /** `<option>` elements one rewrites offer may name: alternative versions, a chip each (second addendum). */
    optionsPerOffer: number;
    /** One option's label, trimmed, on one line. */
    optionCharacters: number;
  }>;
  /**
   * Selected Text (ADR 2026-11-14 D15): the editor's selection as a one-shot
   * message attachment. It is cut at capture to `words` and `characters`,
   * whichever is tighter, and the pill says so before the send. The webview
   * sees a one-line preview of `previewCharacters`; the window keeps the
   * newest `snapshots`; a watching composer hears at most one selection per
   * `pushIntervalMs`, trailing edge included.
   */
  readonly workshopPastedText: Readonly<{ thresholdCharacters: number; words: number; characters: number }>;
  /**
   * Images on a Workshop message (ADR 2026-12-09 D2). `intakeBytes` bounds a
   * file as given, before any pixel work; `storedBytes` the file as stored and
   * sent. An image takes one of a message's `workshopThreadArtifacts`
   * `itemsPerMessage` slots, and at most `perMessage` of them are images;
   * `perRoom` counts the image artifacts in the full ledger plus the images
   * staged. A longer edge than `longEdge` pixels is scaled to it (a GIF is
   * never scaled); a thumbnail is WebP within `thumbnailEdge` and
   * `thumbnailBytes`. `tokensPerImage` caps one image's estimate (D7): at
   * the long edge's square, so `ceil(width × height / 750)` stands for any
   * image within it (P15, measured: 2,195 tokens billed for 1568×1045).
   * `requestBytes` bounds the images one request carries, as base64; the
   * newest images within it are sent and older ones as a host line (P15).
   * `decodePixels` bounds a picture's width × height, read from its header
   * before anything decodes it (PR #449 P3-3): a small, highly compressible
   * file can name a size that would take gigabytes to decode. A 48-megapixel
   * phone photo fits. `gifPixels` bounds a GIF, which is stored and sent as
   * given: no more pixels than a still scaled to `longEdge` square.
   */
  readonly workshopImages: Readonly<{
    intakeBytes: number;
    storedBytes: number;
    perMessage: number;
    perRoom: number;
    longEdge: number;
    thumbnailEdge: number;
    thumbnailBytes: number;
    tokensPerImage: number;
    requestBytes: number;
    decodePixels: number;
    gifPixels: number;
  }>;
  readonly workshopSelectedText: Readonly<{
    words: number;
    characters: number;
    previewCharacters: number;
    snapshots: number;
    pushIntervalMs: number;
  }>;
  /**
   * A page of a long room's earlier turns (ADR 2026-11-17 D3). A page stops
   * at `pageTurns` or at `pageBytes` (the UTF-8 size of its turns as sent),
   * whichever comes first counting back from the newest, and always holds at
   * least one turn. The snapshot window stays `WORKSHOP_SNAPSHOT_TURN_WINDOW`.
   *
   * `jumpPages` bounds a jump to a turn outside the window (D6, amended
   * 2026-11-18; Okey's number): the pages one jump may load beyond what the
   * thread holds. The host refuses a target more than `jumpPages *
   * pageTurns` turns back, and the webview stops after `jumpPages` pages
   * (a byte-bounded page can hold fewer turns). Past it the turn opens in
   * the reader instead.
   */
  readonly workshopThread: Readonly<{
    pageTurns: number;
    pageBytes: number;
    jumpPages: number;
  }>;
  /** Find in Chat bounds raw query code points and matching turns returned from the full ledger. */
  readonly workshopFindInChat: Readonly<{ queryCharacters: number; matchingTurns: number }>;
  readonly workshopTodos: Readonly<{
    items: number;
    characters: number;
    headerAllowanceCharacters: number;
  }>;
  /** A persona's to-do status trailers (ADR 2026-11-19 D3, D10), held to the prompt by `todoStatusPromptSync.test.ts`. */
  /**
   * A persona's passage-search request and the delivery of its results
   * (ADR 2026-11-20 D16, D21). The search's own bounds are `passageSearch`.
   */
  readonly workshopHighlights: Readonly<{
    placesPerSet: number;
    quoteCharacters: number;
    titleCharacters: number;
    noteCharacters: number;
  }>;
  readonly workshopPassageSearch: Readonly<{
    /** Places one request may name: groups, files and the excerpt together. */
    scopes: number;
    /** The question's bound, trimmed. */
    questionCharacters: number;
    /** The results directive's bound when the model's window is not known. */
    resultsTokens: number;
    /** Full results a window holds for its cards, newest kept. */
    heldResults: number;
  }>;
  readonly categorySearch: Readonly<{
    outputTokensPerBatch: number;
    itemsPerBatch: Readonly<{ words: number; bigrams: number; trigrams: number }>;
  }>;
  readonly workshopReplySplit: Readonly<{ maxParts: number; minPartCharacters: number }>;
  /**
   * A session's summary (ADR 2026-12-04 D1; design Q7): Topics discussed
   * holds at most `topicsCharacters` UTF-16 code units, the writer's typing
   * and the helper's draft alike.
   */
  readonly workshopSessionDescription: Readonly<{ topicsCharacters: number }>;

  readonly workshopTodoStatus: Readonly<{
    /** Changes one reply may make; a frame past them is dropped as `over-cap`. */
    changesPerReply: number;
    /** Saved sessions one reply may touch; a frame naming one more is `over-cap`. */
    savedSessionsPerReply: number;
    /** An optional note's bound: one line. */
    noteCharacters: number;
  }>;
  /**
   * A dropped trailer's Try again (ADR 2026-12-04 D4, D7, D8): the frames a
   * reply keeps for it, the host's "Did you mean…" names, and what of a
   * failed request's values the helper may see.
   */
  readonly workshopTrailerRepair: Readonly<{
    /** Dropped frames one reply keeps for a retry; the rest go unkept. */
    framesPerReply: number;
    /** A kept frame's text is cut here and marked `cut`. */
    frameCharacters: number;
    /** Names offered per frame, nearest first. */
    suggestedNames: number;
    /** The largest case-folded edit distance a name may be from the one written. */
    nameDistance: number;
    /** A value the skeleton shows (a group, a path, a closed word) is at most this long, else a placeholder. */
    visibleValueCharacters: number;
  }>;
  /**
   * A persona's suggested next message, `<prose-minion-next-prompt>` (ADR
   * 2026-12-04, addendum 2026-12-09, N1): bounds on the decoded text. A frame
   * past either is dropped and counted, never cut.
   */
  readonly workshopNextPrompt: Readonly<{
    characters: number;
    lines: number;
  }>;
  readonly guestJoinSnapshot: Readonly<{
    turns: number;
    characters: number;
    headerAllowanceCharacters: number;
  }>;
  readonly workshopRoom: Readonly<{
    gapMilliseconds: number;
  }>;
  readonly guestOpening: Readonly<{ characters: number }>;
  readonly contextFiles: Readonly<{ words: number; catalogItems: number }>;
  readonly guides: Readonly<{ words: number }>;
  readonly assistantExcerptFind: Readonly<{
    minimumWords: number; excerptCharacters: number; discoveryQueries: number; files: number; fileBytes: number; totalBytes: number; places: number;
  }>;
  readonly sourceDocument: Readonly<{ words: number; bytes: number }>;
  /**
   * Lightbox (ADR 2026-10-19 D4, D7, D8). `sourceWords` is the hard ceiling: a
   * longer source is refused, with its count, before anything is measured.
   * `chapterWords` is the soft "book-sized" threshold the Read button's cost
   * line names. `ribbonColumns` is the most columns the paragraph ribbon
   * draws; above it each column covers a contiguous range of paragraphs, and
   * the tension arc is read per column (open question 3, Slice 2B).
   *
   * The rest bound one reading group's call (Slice 2B): its output ceiling
   * (the engine's `maxTokens`, which the fit check reserves and the provider
   * enforces), the whole response the prompt asks for, and the per-field and
   * per-block numbers the prompt bundle states. Slice 3 adds gravity's
   * borrowed fields, their terms, collisions and literal set-asides, and the
   * palette's clusters, cluster words, swatches and swatch words.
   *
   * **Asks, not gates (Slice 4H, epic decisions 37–40).** Every character
   * and item number below that a prompt states is what the prompt *asks*
   * for. The codec no longer withholds a field, an item or a block for
   * running past one: a longer note, or more quotes or beats than asked, is
   * shown. What still withholds is a real fault (a missing or mistyped
   * field, a value outside its vocabulary, fewer items than a stated
   * minimum, a quote the verifier cannot find, a structural rule such as
   * movements tiling the chapter). One safety ceiling, `safetyMultiple`
   * times a field's ask (never stated in a prompt), clips a runaway field
   * with an ellipsis, counted and logged; it never withholds.
   */
  readonly lightbox: Readonly<{
    sourceWords: number;
    chapterWords: number;
    ribbonColumns: number;
    groupOutputTokens: number;
    groupResponseCharacters: number;
    quoteCharacters: number;
    claimCharacters: number;
    frictionCharacters: number;
    /** Titles, names, genres, archetypes and counted terms. */
    labelCharacters: number;
    /** One-line fields: the headline sentence, gists, traits, notes, the reader promise. */
    noteCharacters: number;
    quotesPerClaim: number;
    termsPerClaim: number;
    motifs: number;
    characters: number;
    genreNeighbors: number;
    tensionPeaks: number;
    gravityFields: number;
    /** Terms one borrowed field may name, each with its degree. */
    gravityTerms: number;
    gravityCollisions: number;
    /** The literal set-asides a gravity block must name (at least one). */
    gravityLiterals: number;
    paletteClusters: number;
    clusterWords: number;
    swatches: number;
    swatchWords: number;
    /** Adjacent stories one lineage block may draw (Slice 4). */
    lineageStories: number;
    /** Stances one story may carry: matches, departs, subverts, each at most once. */
    lineageStances: number;
    /** Stories a lineage block may list as checked and set aside. */
    lineageSetAsides: number;
    subtextPairs: number;
    /** Quotes a said/meant pair may add beside its said line, from the narration around it. */
    subtextContextQuotes: number;
    sparks: number;
    /** One spark's question. */
    sparkCharacters: number;
    /** Beats one stock block may classify into the cognitive-economy tiers (Slice 4B). */
    stockBeats: number;
    signaturePhrases: number;
    familiarPhrases: number;
    airLocks: number;
    echoes: number;
    /** Adjacent-sentence samples one rhythm block may give. */
    handoffs: number;
    /** Usage readings one numbers block may give: at most one per measured figure. */
    numberReadings: number;
    /** Beats one template block may mark as aligning, subverting or departing (Slice 4C). */
    templateBeats: number;
    /** Threads one pressure block may draw. */
    pressureThreads: number;
    /** Escalation quotes one thread may give between its plant and its resolution. */
    threadEscalations: number;
    /** Objects one artifacts block may name. */
    artifacts: number;
    /** Quoted states one object's arc may give. */
    artifactSteps: number;
    /** Movements one summary block may draw; they tile the chapter. */
    movements: number;
    /** Quotes a synopsis may give; at least two must be found. */
    synopsisQuotes: number;
    /** Sentences a synopsis is asked to run to (the prose-stats sentence rule). */
    synopsisSentences: number;
    /**
     * The Opinion's digest of the board (Slice 4D), in the engine's own
     * estimated tokens: what group F may read, and what its estimate prices
     * it at ("up to"), since the digest is built only when the call starts.
     */
    opinionDigestTokens: number;
    /** Found quotes the digest shows for one tile, citable as q0, q1, … */
    opinionQuotesPerItem: number;
    /** Paragraph addresses one digest line lists before "and n more". */
    opinionParagraphsPerLine: number;
    /** Sections of the Sections lane the digest names; past them it says how many more. */
    opinionSections: number;
    /** Observations one Opinion may give (at least two). */
    opinionObservations: number;
    /** Board items one observation may cite. */
    opinionCitesPerObservation: number;
    opinionObservationCharacters: number;
    /** A view's headline, body and Why points: asks. Bring clips each to the Workshop tile's title, claim and point at that surface (Slice 4H). */
    opinionHeadlineCharacters: number;
    opinionBodyCharacters: number;
    /** Why points one view may give (at least one), each citing at most `opinionCitesPerObservation` observations. */
    opinionWhyPoints: number;
    opinionWhyCharacters: number;
    /** Instance notes craft steering may give for one figure (Slice 4F). */
    steeringNotes: number;
    /** A note's why: one line on how the instance works where it stands. */
    steeringWhyCharacters: number;
    /** A note's nudge: the craft move, named, worth a look. An ask; Bring clips it to a Workshop tile's point (Slice 4H). */
    steeringNudgeCharacters: number;
    /** A note's one example (epic decision 23): its `before`, a run of the checked quote, in words. */
    steeringExampleBeforeWords: number;
    /** Its `after`, one way the move could go, in words: phrase-level, as asked. */
    steeringExampleAfterWords: number;
    /** Either side of the example, in characters, as asked. Bring clips the pair, with the arrow between, to one Workshop tile point (Slice 4H). */
    steeringExampleCharacters: number;
    /**
     * The one safety ceiling (Slice 4H): a field runs to at most this many
     * times its ask before the codec clips it with an ellipsis, and a whole
     * response to this many times `groupResponseCharacters` before it is
     * refused. Never stated in a prompt: it protects layout and file sizes
     * against a runaway field, and nothing else.
     */
    safetyMultiple: number;
  }>;
  /**
   * Workshop tool initial runs' composite catalog (Sprint 12 Phase 6): the
   * excerpt's configured source resource plus at most `neighborItems`
   * same-group neighbors, with one combined evidence word cap across
   * everything a run loads.
   */
  readonly workshopToolCatalog: Readonly<{ neighborItems: number; words: number }>;
  /**
   * One-shot writer message attachments (Sprint 12 Phase 6B; ADR 2026-07-18
   * thread-artifacts). Per-artifact head-slice word cap and a per-message
   * item cap — thread artifacts ride one turn and have NO standing budget.
   */
  readonly workshopThreadArtifacts: Readonly<{ itemsPerMessage: number; words: number }>;
  /**
   * Conversation Widgets (ADR 2026-07-22). Gesture Playground pre-commit
   * surface: caps on writer/persona-prefilled inputs, the recommendation
   * frame's syntax allowance, the writer-facing dictionary, the generated
   * menu accepted by fail-closed parsers, and what a commit may carry. The
   * exploration cloud stays in the re-openable config but is excluded from
   * the rail — only selections and the writer's note influence the turn.
   * Creative Variations adds bounded passage/context inputs, typed card and
   * risk fields, the complete provider envelope, and the compact artifact.
   * Show vs. Tell (Sprint 05, frozen at Slice 0) bounds a one-line beat, the
   * four-group workup, and a 600-character artifact sized to always fit.
   */
  readonly workshopWidgets: Readonly<{
    gestureTargetPhraseCharacters: number;
    gestureWriterInstructionsCharacters: number;
    gestureContextCharacters: number;
    gestureCharacterNotesCharacters: number;
    gestureSourceReferences: number;
    gestureSourceReferenceCharacters: number;
    gestureReferencedSourceCharacters: number;
    gestureOutputTokens: number;
    gestureMenuOnlyOutputTokens: number;
    gestureMoreOutputTokens: number;
    gestureRecommendationFrameAllowanceCharacters: number;
    gestureDictionaryCharacters: number;
    gestureNoteCharacters: number;
    gestureMenuGroupsMinimum: number;
    gestureMenuGroups: number;
    gestureOptionsPerGroupMinimum: number;
    /** Maximum options returned by one generation call. */
    gestureGeneratedOptionsPerGroup: number;
    /** Maximum accumulated options retained after "More gestures" merges. */
    gestureOptionsPerGroup: number;
    gestureOptionCharacters: number;
    gestureSelectionsPerCommit: number;
    creativeSubjectCharacters: number;
    creativeSubjectPreviewCharacters: number;
    creativeProvenancePathCharacters: number;
    /** Maximum surrounding context the writer may author or paste into the widget. */
    creativeContextCharacters: number;
    /** Maximum surrounding prose a persona may copy into a recommendation prefill. */
    creativeRecommendationContextCharacters: number;
    creativeSourceReferences: number;
    creativeSourceReferenceCharacters: number;
    creativeMustSurviveCharacters: number;
    creativeMustNotChangeCharacters: number;
    creativeAimCharacters: number;
    creativeNoteCharacters: number;
    creativeWorkupIdCharacters: number;
    creativeApproachCharacters: number;
    creativeDirectionCharacters: number;
    creativeProseCharacters: number;
    creativeTradeoffCharacters: number;
    creativeFlagsPerCard: number;
    creativeFlagNoteCharacters: number;
    creativeOutputTokens: number;
    creativeResponseCharacters: number;
    creativeArtifactCharacters: number;
    creativeRecommendationFrameAllowanceCharacters: number;
    showVsTellBeatCharacters: number;
    /** Maximum surrounding passage: the writer's text plus every resolved source, together. */
    showVsTellContextCharacters: number;
    /** Maximum surrounding prose a persona may copy into a recommendation prefill. */
    showVsTellRecommendationContextCharacters: number;
    /** Zero to this many context sources; the host resolves their text at generation. */
    showVsTellSourceReferences: number;
    showVsTellSourceReferenceCharacters: number;
    showVsTellProvenancePathCharacters: number;
    showVsTellPovFocalCharacterCharacters: number;
    showVsTellMustSurviveCharacters: number;
    showVsTellMustNotChangeCharacters: number;
    showVsTellNoteCharacters: number;
    showVsTellWorkupIdCharacters: number;
    showVsTellVariantsPerGroupMinimum: number;
    showVsTellVariantsPerGroup: number;
    showVsTellVariantsMinimum: number;
    showVsTellVariants: number;
    /** Maximum channels one variant uses; every variant uses at least one. */
    showVsTellChannelsPerVariant: number;
    showVsTellProseCharacters: number;
    showVsTellDirectionCharacters: number;
    showVsTellGainsCharacters: number;
    showVsTellCostsCharacters: number;
    showVsTellFlagsPerVariant: number;
    showVsTellFlagNoteCharacters: number;
    showVsTellOutputTokens: number;
    showVsTellResponseCharacters: number;
    /**
     * Writer-visible ceiling on the compiled artifact body. Field limits keep a
     * maximal beat, both invariants, the longest position line, and one
     * direction-only variant under it (585); a test pins that arithmetic.
     */
    showVsTellArtifactCharacters: number;
    showVsTellRecommendationSubjectCharacters: number;
    showVsTellRecommendationFrameAllowanceCharacters: number;
    lexicalRecommendationFrameCharacters: number;
    lexicalLensNameCharacters: number;
    lexicalLensSlugCharacters: number;
    lexicalLensVariantCharacters: number;
    lexicalLensDescriptionCharacters: number;
    lexicalLogicPremiseCharacters: number;
    lexicalAttentionItemsMinimum: number;
    lexicalAttentionItems: number;
    lexicalAttentionItemCharacters: number;
    lexicalLogicAxesMinimum: number;
    lexicalLogicAxes: number;
    lexicalLogicIdCharacters: number;
    lexicalLogicNameCharacters: number;
    lexicalAxisPoleCharacters: number;
    lexicalLogicRolesMinimum: number;
    lexicalLogicRoles: number;
    lexicalRoleDescriptionCharacters: number;
    lexicalLogicDynamicsMinimum: number;
    lexicalLogicDynamics: number;
    lexicalDynamicMovementCharacters: number;
    lexicalDynamicEntailmentCharacters: number;
    lexicalDynamicAffordanceCharacters: number;
    lexicalLogicGuardrailsMinimum: number;
    lexicalLogicGuardrails: number;
    lexicalGuardrailCharacters: number;
    lexicalTermCharacters: number;
    lexicalTermsPerBucket: number;
    lexicalGradientTerms: number;
    lexicalCliches: number;
    lexicalPhraseCharacters: number;
    lexicalSampleCharacters: number;
    lexicalBuildQueryCharacters: number;
    lexicalBuildCandidates: number;
    lexicalBuildOutputTokens: number;
    lexicalBuildResponseCharacters: number;
    lexicalPreviewCharacters: number;
    lexicalPreviewResponseCharacters: number;
    lexicalPreviewPositions: number;
    lexicalPreviewElementCharacters: number;
    lexicalPreviewAxisPositionCharacters: number;
    lexicalPreviewSignificanceCharacters: number;
    lexicalPreviewEntailmentCharacters: number;
    lexicalPreviewOutputTokens: number;
    lexicalDirectiveCharacters: number;
  }>;
  /**
   * Proofread (ADR 2026-10-21 D6 and its Thresholds table): starting values,
   * each in one place, tuned against the writer's manual fixture run.
   */
  readonly proofread: Readonly<{
    /** Words per model call, cut on paragraph boundaries. */
    chunkWords: number;
    /** Chunks in flight at once. */
    concurrency: number;
    /** Output ceiling per chunk; a reply that reaches it is rejected, never salvaged. */
    outputTokens: number;
    /** Typical reply tokens per chunk for the Workshop price, before reasoning. */
    typicalOutputTokens: number;
    /** A whole-file run over this many words asks first; a selection never does. */
    confirmWholeFileWords: number;
    /** A reply longer than this is refused before it is read. */
    responseCharacters: number;
    /** A quoted span longer than this is malformed: proofreading quotes the shortest span. */
    quoteCharacters: number;
    /** Context either side of a quote is clipped to this, nearest the quote kept. */
    contextCharacters: number;
    /** An explanation is clipped to this. */
    explanationCharacters: number;
  }>;
  /**
   * Craft Flags (ADR 2026-10-21, Amendment 2026-10-26: Slice 3c): one call
   * per category over the whole chapter. Starting values, tuned against the
   * writer's fixture run.
   */
  readonly craftFlags: Readonly<{
    /** The most a call reads: a whole chapter at or under this; over it, a selection alone. */
    chapterWords: number;
    /** Output ceiling per call; a reply that reaches it is rejected, never salvaged. */
    outputTokens: number;
    /** The reply the cost estimate prices: a typical chapter's flags, not the ceiling. */
    typicalOutputTokens: number;
    /** A reply longer than this is refused before it is read. */
    responseCharacters: number;
    /** A quoted phrase longer than this is malformed: a flag quotes the phrase, not its sentence. */
    quoteCharacters: number;
    /** Context either side of a quote is clipped to this, nearest the quote kept. */
    contextCharacters: number;
    /** A flag's why is clipped to this. */
    whyCharacters: number;
    /** A flag's suggestion is clipped to this. */
    suggestionCharacters: number;
    /** A register reply's line naming the register the narration keeps is clipped to this. */
    registerCharacters: number;
  }>;
  /**
   * The project's context paths (ADR 2026-11-19 D20, D22, D28): the
   * names-only folder scan (`scanEntries` read, `scanDepth` deep,
   * `scanFolders` kept, `sampleNames` names a folder, each cut to
   * `sampleNameCharacters`), the checker's bounds (`patternsPerGroup`,
   * `patternCharacters`, `examples` files shown), and the persona family's
   * `foldersPerPage` and `checkPatterns` (C2). A group narrowed by patterns
   * (ADR 2026-11-20 S42, S46: a passage search's `<group match="…">`,
   * `resource.catalog`'s `<match>`) names 1 to `matchPatterns`, each held
   * to `patternCharacters`, and a list as written is at most
   * `matchCharacters` before it is split.
   */
  readonly contextPaths: Readonly<{
    scanEntries: number;
    scanDepth: number;
    scanFolders: number;
    sampleNames: number;
    sampleNameCharacters: number;
    patternsPerGroup: number;
    patternCharacters: number;
    examples: number;
    foldersPerPage: number;
    checkPatterns: number;
    matchPatterns: number;
    matchCharacters: number;
  }>;
  /**
   * The helper agent's tasks (ADR 2026-11-05 D1), one entry per task. A
   * task's answer fields are bounded where the data they fill is (the
   * memory draft's title and summary by `workshopProjectMemory`).
   */
  readonly helper: Readonly<{
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'memory-draft': Readonly<{
      /** The turn's text sent to the helper is cut to this, as the sheet's body is. */
      inputCharacters: number;
      /** Output ceiling; a reply that reaches it is rejected, never salvaged. */
      outputTokens: number;
      /** A reply longer than this is refused before it is read. */
      responseCharacters: number;
    }>;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'reading-weight': Readonly<{ outputTokens: number; responseCharacters: number }>;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'session-draft': Readonly<{
      /** A sampled message's text is cut to this (ADR 2026-11-05 amendment D7.2). */
      turnCharacters: number;
      /** Each of the latest three writer messages, sent beside the sample on a longer room, is cut shorter. */
      recentWriterCharacters: number;
      /** The messages and changes together, as JSON, are held within this by sending fewer messages. */
      inputCharacters: number;
      /** The name's middle: one line, 1–10 words, within this. */
      nameSummaryCharacters: number;
      /** Output ceiling; a reply that reaches it is rejected, never salvaged. */
      outputTokens: number;
      /** A reply longer than this is refused before it is read. */
      responseCharacters: number;
    }>;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'project-locations': Readonly<{
      /** Folders of the scan sent at most; the rest are left out, and the request says so. */
      folders: number;
      /** The request's data, as JSON, is held within this by sending fewer folders. */
      inputCharacters: number;
      /** Output ceiling; a reply that reaches it is rejected, never salvaged. */
      outputTokens: number;
      /** A reply longer than this is refused before it is read. */
      responseCharacters: number;
    }>;
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'tool-call-repair': Readonly<{
      /** The request's data, as JSON, is held within this: the grammar's tail goes first, then names, then the attempt's tail. */
      inputCharacters: number;
      /** The failed request's skeleton is cut to this, never inside a placeholder. */
      attemptCharacters: number;
      /** The persona prompt's section for the request is cut to this. */
      grammarCharacters: number;
      /** The host's nearest configured names sent at most. */
      names: number;
      /** Output ceiling; a reply that reaches it is rejected, never salvaged. */
      outputTokens: number;
      /** A reply longer than this is refused before it is read; `corrected` is held to it too. */
      responseCharacters: number;
      /** `whatChanged`: one line, at most this long. */
      whatChangedCharacters: number;
    }>;
  }>;
  /**
   * Passage Search (ADR 2026-11-20 D5–D12a): a search that reads. One call
   * per chunk, a few at a time. Lengths and counts a prompt states are asks
   * (D8); the bounds on a plan (D6) are refusals. Starting values for the
   * live pass (Q2).
   */
  readonly passageSearch: Readonly<{
    /** Words a call reads, its overlap included (D5a); lowered to fit half a known window. */
    chunkWords: number;
    /** Below this the lowered budget refuses the plan (`model-too-small`). */
    minChunkWords: number;
    /** The most of the previous chunk's last paragraph a chunk repeats; over it, only its closing sentences. */
    overlapWords: number;
    /** Calls in flight at once. */
    concurrency: number;
    /** This many provider failures in a row, no call answered between them, stop a run starting calls (`provider-failed`). */
    failureStreak: number;
    /** Maximum extra dispatches per read, before its terminal outcome counts. */
    retryAttempts: number;
    retryBaseMs: number;
    retryMaxWaitMs: number;
    /** Scopes one request names. */
    scopes: number;
    /** Files one plan reads. */
    files: number;
    /** Read calls one plan makes. */
    calls: number;
    /** A file larger than this refuses the plan before it is read. */
    fileBytes: number;
    /** The question's length, in characters. */
    questionCharacters: number;
    /** Output ceiling per read call; a reply that reaches it keeps its finished instances (D8). */
    outputTokens: number;
    /** The reply the estimate prices per read call: not the ceiling. */
    typicalOutputTokens: number;
    /** A reply longer than this is that call's failure. */
    responseCharacters: number;
    /** Asked of a quote; over `safetyMultiple` times it, the instance is malformed. */
    quoteCharacters: number;
    /** Asked of a note; clipped at `safetyMultiple` times it. */
    noteCharacters: number;
    /** Asked of a label; over `safetyMultiple` times it, the instance is malformed. */
    labelCharacters: number;
    /** Asked of one reply's instances; never a gate. */
    instancesPerCall: number;
    /** Instances one run keeps; past it the run stops starting calls (`instance-limit`). */
    instances: number;
    /** Incomplete files named in a card, report or directive. */
    unsearchedFilesShown: number;
    /** Source text shown either side of an instance's quote. */
    contextCharacters: number;
    /** A field over this many times its ask is past the safety ceiling. */
    safetyMultiple: number;
    /** The organizing pass (D12, D12a, D13; Slice 3 builds it). */
    organize: Readonly<{
      /** What the first estimate allows for the pass's input: its instances do not exist yet. */
      allowanceInputTokens: number;
      /** The pass's whole rendered request stays within this, or half the window if smaller. */
      inputTokens: number;
      /** Output ceiling of the pass. */
      outputTokens: number;
      /** The reply the estimate prices for the pass. */
      typicalOutputTokens: number;
      /** Labels in the pass's table, most used first; the rest are one counted line. */
      labels: number;
      /** Asked of the headline. */
      headlineCharacters: number;
      /** Asked of a section's title. */
      titleCharacters: number;
      /** Asked of the sections. */
      sections: number;
      /** Asked of a section's claims. */
      claims: number;
      /** Asked of a claim. */
      claimCharacters: number;
      /** Characters of source quotes the quotation check may search for one reply; past it a text that quotes anything fails closed. Never in a prompt. */
      quotationWork: number;
    }>;
  }>;
  /**
   * The thinking budget each reasoning level names, in tokens, sent on top
   * of a reply's own ceiling (ADR 2026-10-21, reasoning levels). `off` has
   * none; `light` is the smallest budget Anthropic accepts.
   */
  readonly reasoning: Readonly<{
    light: number;
    standard: number;
    deep: number;
    /**
     * The room thinking gets on top of a reply's ceiling, by the effort it is
     * asked for (ADR 2026-07-10, addendum 2026-12-22 T2). Room, never a cap
     * the model is held to: on a 240-word scene `high` used 8,063 to 13,773.
     */
    allowance: Readonly<{ low: number; medium: number; high: number; max: number }>;
    /**
     * The share of an allowance a price shown before a run counts as thinking
     * (T6). An estimate from 2026-12-22's live runs on Sonnet 5.5: three at
     * `high` thought for 20%, 32% and 34% of its allowance, one at `medium`
     * and nine at `low` for none. A run can think for more, and the price says so.
     */
    typicalShare: number;
    /**
     * The time each token of an allowance adds to a run's own timeout, so
     * thinking isn't cut off by a clock set for the reply. The live runs wrote
     * 4 to 15 ms a token.
     */
    allowanceMsPerToken: number;
  }>;
}

const PERSONA_EXCERPT = { words: 25_000, characters: 300_000 };
// Standard's list is the list as it has always been; `memory.catalog` pages by the same entry count.
const MEMORY_CATALOG = { catalogEntries: 40, catalogTokens: 2_000 };
// Raised to 100k for long-form Workshop rooms (Okey 2026-10-03).
// A configurable ceiling is tracked in the context-attachment-budget-setting debt note.
const CONTEXT_ATTACHMENTS = { words: 100_000, characters: 840_000, fileBytes: 5 * 1024 * 1024 };

export const PROMPT_BUDGETS: PromptBudgets = {
  inferenceContext: {
    defaultOutputTokens: 10_000,
    bytesPerToken: 4,
    tokensPerWord: 1.5,
    messageOverheadTokens: 12,
    headroomFraction: 0.05
  },
  fileExcerpt: { words: 25_000, bytes: 5 * 1024 * 1024 },
  personaExcerpt: PERSONA_EXCERPT,
  contextAttachments: CONTEXT_ATTACHMENTS,
  workshopCapability: {
    wordCharacters: 100,
    contextCharacters: 4_000,
    purposeCharacters: 500,
    callsPerTurn: 15,
    fullEntriesPerTurn: 3,
    analysisRunsPerTurn: 2
  },
  cadence: {
    snapshots: 8,
    listen: {
      claimSentences: 4, momentWords: 25, whoWords: 8, readingWords: 45, suggestionWords: 25, lineWords: 40,
      sectionWords: 80, safetyMultiple: 4, claimsCeiling: 48, passageWords: 1500, outputTokens: 8000, minimumReplyTokens: 128,
      estimate: { baseTokens: 900, perWord: 2, perSentence: 55, maxTokens: 4200 }
    },
    scansion: { passageWords: 2000, opensWords: 6, revisions: 12, revisionWords: 400 }
  },
  readAloud: {
    passageWords: 1500, minimumModelCharacters: 1000, quoteCharacters: 12_000, previewCharacters: 160,
    // Three pages heard: 112 words in 2 sentences ran 36 s, 273 in 58 ran 119 s, 1,445 ran about 450 s.
    wordsPerMinute: 200, secondsPerSentence: 0.65,
    thoughts: { named: 20, characters: 160, before: 40 }, reportCharacters: 40_000,
    earlyEndShare: 0.6,
    silenceMs: 120_000, replyBytes: 64 * 1024 * 1024, keptReadings: 20, keptSamples: 40, sampleCharacters: 200, recentVoices: 5, keptBytes: 300 * 1024 * 1024,
    // The call Okey chose marked 7 breaths and weighted 6 words in 112. A model that charges by length ran a third longer.
    rhythm: { breathSyllables: 8, tailSyllables: 6, wordsPerWeight: 18, notePlaces: 40, stretches: 20, phraseWords: 5, lengthShare: 4 / 3, keptPicks: 20 }
  },
  workshopMeasure: {
    scopes: 8, files: 100, fileBytes: 1024 * 1024,
    targets: 8, targetCharacters: 120,
    cadenceBytes: 64 * 1024, cadenceSentences: 8, summaryPileupConsonants: 5,
    rows: 200, unknownWindowTokens: 1200, textCharacters: 160
  },
  workshopResource: {
    queryCharacters: 200,
    pathCharacters: 500,
    catalogItems: 100,
    searchFiles: 100,
    searchMatches: 20,
    searchContextLines: 1,
    searchFileBytes: 256 * 1024,
    searchTotalBytes: 2 * 1024 * 1024,
    readDefaultLines: 400,
    readSourceBytes: 2 * 1024 * 1024,
    readBytes: 64 * 1024,
    readPaths: 10,
    readBytesMulti: 256 * 1024,
    readMinimumBytes: 2_048
  },
  workshopTranscriptRecall: {
    queryCharacters: 200,
    sessionIdCharacters: 100,
    turnSelectionCharacters: 200,
    turnRanges: 10,
    sessionWindow: 200,
    searchSourceBytes: 256 * 1024 * 1024,
    readSourceBytes: 64 * 1024 * 1024,
    searchHits: 20,
    searchHitsPerSession: 5,
    snippetCharacters: 280,
    summarySnippetCharacters: 240,
    readCharacters: 150_000,
    readSessions: 10,
    readCharactersPerTurn: 300_000,
    readsPerTurn: 10,
    todoItems: 60,
    todoCharacters: 16_000,
    todoMatchCharacters: 200,
    bookmarkSessions: 50,
    bookmarkSessionsNamed: 10,
    bookmarkItems: 60,
    bookmarkCharacters: 24_000,
    bookmarkMessageCharacters: 4_000,
    bookmarkQueryCharacters: 200,
    bookmarkFromMax: 999_999,
    reactionSessions: 50,
    reactionRows: 25,
    reactionFilters: 5,
    reactionCharacters: 16_000,
    reactionSnippetCharacters: 280,
    openTabs: 40,
    lastMessages: 100
  },
  workshopProjectMemory: {
    titleCharacters: 120,
    summaryCharacters: 280,
    bodyCharacters: 8_000,
    ...MEMORY_CATALOG,
    pinnedTokens: 5_000,
    queryCharacters: 200,
    memoryIdCharacters: 16,
    searchHits: 20,
    snippetCharacters: 280,
    readMemories: 5,
    readCharacters: 40_000,
    readsPerTurn: 5,
    autoSavesPerRoom: 5,
    proposalsPerReply: 10,
    editReplaces: 5,
    citedTurns: 30,
    // The entry caps past Standard are the orchestrator's default (ADR 2026-11-17 Q1, open).
    listSizes: {
      standard: { ...MEMORY_CATALOG, titleTokens: 2_000 },
      larger: { catalogTokens: 5_000, catalogEntries: 100, titleTokens: 3_000 },
      largest: { catalogTokens: 10_000, catalogEntries: 200, titleTokens: 4_000 }
    }
  },
  workshopCapabilityPaging: { pageDigits: 9 },
  workshopLens: { catalogItems: 50, readSections: 7 },
  workshopSaved: { catalogItems: 20, readItems: 8, itemBytes: 256 * 1024, fallbackTokens: 16_000 },
  savedReportsBrowser: {
    listedFiles: 5_000,
    filesPerPage: 40,
    recordsPerFolder: 5_000,
    pageRows: 2_000,
    pageBytes: 32 * 1024 * 1024,
    queryCharacters: 100,
    searchReports: 500,
    searchBytes: 32 * 1024 * 1024,
    snippetsPerReport: 2,
    snippetCharacters: 240
  },
  workshopProblems: { rowsPerPage: 16, sourceCharacters: 80, messageCharacters: 800, quoteCharacters: 240 },
  workshopHistory: {
    logPageCommits: 20,
    logScanCommits: 1_000,
    shownIdCharacters: 10,
    subjectCharacters: 200,
    authorCharacters: 80,
    diffSourceBytes: 2 * 1024 * 1024,
    diffBytes: 64 * 1024,
    contextParagraphs: 1,
    contextCharacters: 400,
    wordDiffParagraphCharacters: 20_000,
    maxEditLength: 10_000,
    alignParagraphs: 5_000,
    paragraphEditLength: 1_000,
    alignCacheEntries: 4,
    gitReadyMs: 5_000
  },
  workshopHelp: {
    queryCharacters: 200,
    searchHits: 8,
    snippetCharacters: 280,
    readSections: 3,
    sectionIdCharacters: 100,
    sectionCharacters: 6_000
  },
  workshopDrawings: {
    svgBytes: 32 * 1024,
    altCharacters: 120,
    mermaidCharacters: 6_000,
    mermaidSvgBytes: 512 * 1024,
    exportDiagrams: 40,
    exportWaitMs: 20_000,
    renderWaitMs: 8_000
  },
  workshopReactions: {
    // Generous: 19 writer reactions on each of a few hundred replies, plus the personas'.
    perSession: 5_000,
    framePerTurn: 8,
    openingCharacters: 80,
    // A codec bound no prompt states: generous, so a long room's join hears every standing reaction.
    deliveredPerReply: 1_000
  },
  workshopPinnedContext: {
    // 50, tuned in the Slice 5 live pass (Okey, 2026-11-05): the first real
    // project pinned 22, past the starting value of 20.
    files: 50,
    // 256 KiB, not less: 50 entries at a 4,096-character path encode to about
    // 206 KB, and the bound must never refuse a list the codec otherwise reads.
    fileBytes: 256 * 1024,
    // The longest entry path, in UTF-16 code units: the codec's path rule, every
    // pin route and the tab's entry keys all hold this one bound (PR #210 F07).
    pathCharacters: 4096
  },
  workshopFileEdits: {
    proposalsPerReply: 5,
    frameCharacters: 24_000,
    // A whole file's text (64K, 2026-12-17) never fits the ordinary frame:
    // `rewriteCharacters` plus 2,000 for the envelope, as before.
    wholeFileFrameCharacters: 90_000,
    // 64K (Okey, 2026-12-17): a new file's whole text, front matter included.
    createCharacters: 65_536,
    whyCharacters: 200,
    editReplaces: 8,
    findCharacters: 2_000,
    replaceWithCharacters: 4_000,
    insertWords: 400,
    insertCharacters: 4_000,
    // 64K (Okey, 2026-12-17), the limit the persona is taught.
    rewritePromptCharacters: 65_536,
    // About a third above the taught limit, the slack 32,000 gave 24,000:
    // a model's count of its own characters errs in proportion to length.
    rewriteCharacters: 88_000,
    revertCharacters: 4_000,
    landedContextCharacters: 80,
    // D5: prose replaces may change at most 60% of the touched paragraphs' characters, past a 300-character floor.
    rewriteCeilingShare: 0.6,
    rewriteFloorCharacters: 300,
    // resource.read's source ceiling: a file a persona cannot read whole is never edited.
    fileBytes: 2 * 1024 * 1024,
    // D5: a notes rewrite replaces at most 64 KiB (2026-12-17; was 32 KiB).
    rewriteFileBytes: 64 * 1024
  },
  workshopEditOffers: {
    offersPerReply: 2,
    frameCharacters: 600,
    count: 99,
    sourceReplyCharacters: 48_000,
    whyCharacters: 200,
    fixChangedCharacters: 40,
    optionsPerOffer: 4,
    optionCharacters: 40
  },
  workshopPastedText: { thresholdCharacters: 500, words: 20_000, characters: 240_000 },
  workshopImages: {
    intakeBytes: 10 * 1024 * 1024,
    storedBytes: 10 * 1024 * 1024,
    perMessage: 4,
    perRoom: 20,
    longEdge: 1_568,
    thumbnailEdge: 256,
    thumbnailBytes: 32 * 1024,
    tokensPerImage: 3_300,
    requestBytes: 32 * 1024 * 1024,
    decodePixels: 50_000_000,
    gifPixels: 1_568 * 1_568
  },
  workshopSelectedText: { words: 5_000, characters: 40_000, previewCharacters: 120, snapshots: 8, pushIntervalMs: 150 },
  workshopFindInChat: { queryCharacters: 200, matchingTurns: 200 },
  workshopThread: { pageTurns: 100, pageBytes: 1024 * 1024, jumpPages: 3 },
  workshopTodos: { items: 12, characters: 12_000, headerAllowanceCharacters: 600 },
  categorySearch: { outputTokensPerBatch: 7500, itemsPerBatch: { words: 400, bigrams: 200, trigrams: 150 } },
  workshopReplySplit: WORKSHOP_REPLY_SPLIT_SHAPE,
  workshopSessionDescription: { topicsCharacters: 600 },
  workshopTodoStatus: { changesPerReply: 20, savedSessionsPerReply: 10, noteCharacters: 160 },
  workshopNextPrompt: { characters: 600, lines: 4 },
  workshopTrailerRepair: { framesPerReply: 8, frameCharacters: 4_000, suggestedNames: 3, nameDistance: 4, visibleValueCharacters: 200 },
  workshopHighlights: { placesPerSet: 24, quoteCharacters: 400, titleCharacters: 80, noteCharacters: 300 },
  workshopPassageSearch: { scopes: 8, questionCharacters: 300, resultsTokens: 6_000, heldResults: 4 },
  guestJoinSnapshot: {
    turns: 100,
    characters: 100_000,
    headerAllowanceCharacters: 1_200
  },
  workshopRoom: {
    gapMilliseconds: 60 * 60 * 1_000
  },
  guestOpening: { characters: 2_000 },
  contextFiles: { words: 50_000, catalogItems: 100 },
  guides: { words: 50_000 },
  assistantExcerptFind: {
    minimumWords: 4, excerptCharacters: 100_000, discoveryQueries: 100, files: 100, fileBytes: 1024 * 1024, totalBytes: 16 * 1024 * 1024, places: 20
  },
  // Full source priming always has a byte ceiling, including when optional word trimming is off.
  sourceDocument: { words: 50_000, bytes: 1024 * 1024 },
  lightbox: {
    sourceWords: 50_000,
    chapterWords: 12_000,
    ribbonColumns: 96,
    groupOutputTokens: 12_000,
    groupResponseCharacters: 48_000,
    quoteCharacters: 300,
    claimCharacters: 400,
    frictionCharacters: 360,
    labelCharacters: 80,
    noteCharacters: 160,
    quotesPerClaim: 3,
    termsPerClaim: 5,
    motifs: 4,
    characters: 6,
    genreNeighbors: 5,
    tensionPeaks: 3,
    gravityFields: 5,
    gravityTerms: 8,
    gravityCollisions: 3,
    gravityLiterals: 4,
    paletteClusters: 4,
    clusterWords: 6,
    swatches: 6,
    swatchWords: 3,
    lineageStories: 4,
    lineageStances: 3,
    lineageSetAsides: 3,
    subtextPairs: 4,
    subtextContextQuotes: 2,
    sparks: 4,
    sparkCharacters: 300,
    stockBeats: 40,
    signaturePhrases: 4,
    familiarPhrases: 6,
    airLocks: 3,
    echoes: 3,
    handoffs: 3,
    numberReadings: 3,
    templateBeats: 6,
    pressureThreads: 6,
    threadEscalations: 3,
    artifacts: 8,
    artifactSteps: 5,
    movements: 8,
    synopsisQuotes: 3,
    synopsisSentences: 5,
    opinionDigestTokens: 9_000,
    opinionQuotesPerItem: 3,
    opinionParagraphsPerLine: 12,
    opinionSections: 24,
    opinionObservations: 6,
    opinionCitesPerObservation: 3,
    opinionObservationCharacters: 260,
    opinionHeadlineCharacters: 160,
    opinionBodyCharacters: 400,
    opinionWhyPoints: 4,
    opinionWhyCharacters: 160,
    steeringNotes: 4,
    steeringWhyCharacters: 200,
    steeringNudgeCharacters: 160,
    steeringExampleBeforeWords: 8,
    steeringExampleAfterWords: 6,
    steeringExampleCharacters: 72,
    safetyMultiple: 8
  },
  workshopToolCatalog: { neighborItems: 4, words: 50_000 },
  workshopThreadArtifacts: { itemsPerMessage: 7, words: 10_000 },
  workshopWidgets: {
    gestureTargetPhraseCharacters: 300,
    gestureWriterInstructionsCharacters: 1_000,
    gestureContextCharacters: 10_000,
    gestureCharacterNotesCharacters: 1_500,
    gestureSourceReferences: 8,
    gestureSourceReferenceCharacters: 500,
    gestureReferencedSourceCharacters: CONTEXT_ATTACHMENTS.characters + PERSONA_EXCERPT.characters,
    gestureOutputTokens: 50_000,
    gestureMenuOnlyOutputTokens: 8_000,
    gestureMoreOutputTokens: 8_000,
    gestureRecommendationFrameAllowanceCharacters: 2_000,
    gestureDictionaryCharacters: 64_000,
    gestureNoteCharacters: 300,
    gestureMenuGroupsMinimum: 4,
    gestureMenuGroups: 6,
    gestureOptionsPerGroupMinimum: 3,
    gestureGeneratedOptionsPerGroup: 5,
    gestureOptionsPerGroup: 10,
    gestureOptionCharacters: 220,
    gestureSelectionsPerCommit: 8,
    creativeSubjectCharacters: 20_000,
    creativeSubjectPreviewCharacters: 160,
    creativeProvenancePathCharacters: 500,
    creativeContextCharacters: 250_000,
    creativeRecommendationContextCharacters: 20_000,
    creativeSourceReferences: 8,
    creativeSourceReferenceCharacters: 500,
    creativeMustSurviveCharacters: 2_000,
    creativeMustNotChangeCharacters: 2_000,
    creativeAimCharacters: 1_000,
    creativeNoteCharacters: 500,
    creativeWorkupIdCharacters: 64,
    creativeApproachCharacters: 160,
    creativeDirectionCharacters: 600,
    creativeProseCharacters: 20_000,
    creativeTradeoffCharacters: 400,
    creativeFlagsPerCard: 8,
    creativeFlagNoteCharacters: 400,
    creativeOutputTokens: 45_000,
    creativeResponseCharacters: 140_000,
    creativeArtifactCharacters: 20_000,
    creativeRecommendationFrameAllowanceCharacters: 2_500,
    showVsTellBeatCharacters: 160,
    showVsTellContextCharacters: 250_000,
    showVsTellRecommendationContextCharacters: 20_000,
    showVsTellSourceReferences: 8,
    showVsTellSourceReferenceCharacters: 500,
    showVsTellProvenancePathCharacters: 500,
    showVsTellPovFocalCharacterCharacters: 80,
    showVsTellMustSurviveCharacters: 120,
    showVsTellMustNotChangeCharacters: 80,
    showVsTellNoteCharacters: 160,
    showVsTellWorkupIdCharacters: 64,
    showVsTellVariantsPerGroupMinimum: 1,
    showVsTellVariantsPerGroup: 2,
    showVsTellVariantsMinimum: 4,
    showVsTellVariants: 8,
    showVsTellChannelsPerVariant: 2,
    showVsTellProseCharacters: 1_200,
    showVsTellDirectionCharacters: 120,
    showVsTellGainsCharacters: 160,
    showVsTellCostsCharacters: 160,
    showVsTellFlagsPerVariant: 4,
    showVsTellFlagNoteCharacters: 160,
    showVsTellOutputTokens: 16_000,
    showVsTellResponseCharacters: 48_000,
    showVsTellArtifactCharacters: 600,
    showVsTellRecommendationSubjectCharacters: 60,
    showVsTellRecommendationFrameAllowanceCharacters: 1_200,
    lexicalRecommendationFrameCharacters: 1_000,
    lexicalLensNameCharacters: 80,
    lexicalLensSlugCharacters: 64,
    lexicalLensVariantCharacters: 120,
    lexicalLensDescriptionCharacters: 320,
    lexicalLogicPremiseCharacters: 400,
    lexicalAttentionItemsMinimum: 2,
    lexicalAttentionItems: 4,
    lexicalAttentionItemCharacters: 180,
    lexicalLogicAxesMinimum: 2,
    lexicalLogicAxes: 4,
    lexicalLogicIdCharacters: 64,
    lexicalLogicNameCharacters: 80,
    lexicalAxisPoleCharacters: 100,
    lexicalLogicRolesMinimum: 2,
    lexicalLogicRoles: 4,
    lexicalRoleDescriptionCharacters: 240,
    lexicalLogicDynamicsMinimum: 2,
    lexicalLogicDynamics: 4,
    lexicalDynamicMovementCharacters: 200,
    lexicalDynamicEntailmentCharacters: 360,
    lexicalDynamicAffordanceCharacters: 360,
    lexicalLogicGuardrailsMinimum: 2,
    lexicalLogicGuardrails: 4,
    lexicalGuardrailCharacters: 240,
    lexicalTermCharacters: 80,
    lexicalTermsPerBucket: 12,
    lexicalGradientTerms: 12,
    lexicalCliches: 8,
    lexicalPhraseCharacters: 240,
    lexicalSampleCharacters: 800,
    lexicalBuildQueryCharacters: 100,
    lexicalBuildCandidates: 3,
    lexicalBuildOutputTokens: 24_000,
    lexicalBuildResponseCharacters: 200_000,
    lexicalPreviewCharacters: 1_200,
    lexicalPreviewResponseCharacters: 12_000,
    lexicalPreviewPositions: 6,
    lexicalPreviewElementCharacters: 160,
    lexicalPreviewAxisPositionCharacters: 160,
    lexicalPreviewSignificanceCharacters: 320,
    lexicalPreviewEntailmentCharacters: 500,
    lexicalPreviewOutputTokens: 5_000,
    lexicalDirectiveCharacters: 16_000
  },
  proofread: {
    chunkWords: 1_200,
    concurrency: 3,
    outputTokens: 4_000,
    typicalOutputTokens: 750,
    confirmWholeFileWords: 15_000,
    responseCharacters: 40_000,
    quoteCharacters: 300,
    contextCharacters: 120,
    explanationCharacters: 300
  },
  craftFlags: {
    chapterWords: 25_000,
    outputTokens: 8_000,
    typicalOutputTokens: 1_500,
    responseCharacters: 80_000,
    quoteCharacters: 160,
    contextCharacters: 120,
    whyCharacters: 300,
    suggestionCharacters: 200,
    registerCharacters: 160
  },
  contextPaths: {
    scanEntries: 5_000,
    scanDepth: 6,
    scanFolders: 300,
    sampleNames: 3,
    sampleNameCharacters: 80,
    patternsPerGroup: 12,
    patternCharacters: 200,
    examples: 3,
    foldersPerPage: 50,
    checkPatterns: 40,
    matchPatterns: 8,
    // At least `matchPatterns` × `patternCharacters` plus ", " between them, so a continuation's one `<match>` always decodes.
    matchCharacters: 2_000
  },
  helper: {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'memory-draft': {
      inputCharacters: 8_000,
      // A finished draft is about 100 to 130 tokens. 400 left a model that
      // thought or ran on no room, and the live pass's first draft came back
      // cut off (2026-11-06). The decoder still holds title and summary to
      // their bounds and `responseCharacters` still refuses a long reply, so
      // the extra room never makes a draft longer; a cut-off is still refused.
      outputTokens: 1_000,
      responseCharacters: 4_000
    },
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'session-draft': {
      turnCharacters: 1_200,
      recentWriterCharacters: 300,
      inputCharacters: 8_000,
      nameSummaryCharacters: 80,
      outputTokens: 1_000,
      responseCharacters: 4_000
    },
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'reading-weight': {
      // A full passage may ask for 83 numbers, about 300 tokens with their commas.
      outputTokens: 1_000,
      responseCharacters: 2_000
    },
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'project-locations': {
      folders: 200,
      inputCharacters: 16_000,
      outputTokens: 1_500,
      responseCharacters: 6_000
    },
    // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the helper task's kebab-case name.
    'tool-call-repair': {
      inputCharacters: 6_000,
      attemptCharacters: 2_400,
      grammarCharacters: 2_400,
      names: 5,
      // The reply is the corrected skeleton, about the attempt's size, plus
      // one line. Skeleton XML runs near three characters a token, so a
      // corrected attempt at its bound is about 900 tokens; the ceiling
      // leaves room, as the memory draft's live pass taught. The reply's
      // characters sit above `attemptCharacters` for JSON's escapes.
      outputTokens: 1_200,
      responseCharacters: 4_000,
      whatChangedCharacters: 160
    }
  },
  passageSearch: {
    chunkWords: 12_000,
    minChunkWords: 1_500,
    overlapWords: 600,
    concurrency: 4,
    failureStreak: 5,
    retryAttempts: 2,
    retryBaseMs: 2_000,
    retryMaxWaitMs: 30_000,
    scopes: 12,
    files: 200,
    calls: 300,
    fileBytes: 2 * 1024 * 1024,
    questionCharacters: 400,
    // Room for `instancesPerCall` instances at their asked lengths, with slack.
    outputTokens: 12_000,
    typicalOutputTokens: 800,
    responseCharacters: 120_000,
    quoteCharacters: 400,
    noteCharacters: 200,
    labelCharacters: 40,
    instancesPerCall: 80,
    instances: 2_000,
    unsearchedFilesShown: 12,
    contextCharacters: 160,
    safetyMultiple: 4,
    organize: {
      allowanceInputTokens: 6_000,
      inputTokens: 24_000,
      outputTokens: 4_000,
      typicalOutputTokens: 1_200,
      labels: 60,
      headlineCharacters: 160,
      titleCharacters: 60,
      sections: 8,
      claims: 8,
      claimCharacters: 300,
      quotationWork: 20_000_000
    }
  },
  reasoning: {
    light: 1_024,
    standard: 4_000,
    deep: 12_000,
    allowance: { low: 8_000, medium: 16_000, high: 40_000, max: 64_000 },
    typicalShare: 0.25,
    allowanceMsPerToken: 10
  }
};
