# Kickoff prompt: Workshop Saved-Item Screens (#68, #69)

The 2.18 bundle orchestrator, 2026-12-04. Run it unattended. [The bundle's ground rules](../../releases/v2.18.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

You're building two Workshop screens and one persona read, as one epic shipped in 2.18. #68 is fully decided and designed. #69's R1 is decided; R2–R4 are leans Okey is answering now. Build slices 0 and 1 straight away. **Don't start slice 2 until the orchestrator sends you Okey's R2–R4 answers.**

## Read first

- **The [epic README](README.md):** the slice table you keep current, and E1.
- **#68's [note](../../features/feature-workshop-todos-screen/README.md) and [design](../../features/feature-workshop-todos-screen/design.md)** with its `assets/` (the HTML and screenshots are the spec for layout, states and copy). The completion criteria are the slice's tests.
- **#69's [note](../../features/feature-workshop-reactions-screen/README.md).** The three-tab sketch is #68's `assets/08-sketch-one-screen-three-tabs.png`.
- **`AGENTS.md`:** **Workshop Session Recall** (bookmarks, the Bookmarks screen, the saved-session window), **Workshop To-do Status** (the write port, `WorkshopNamedSessionLock`, the receipt and Undo), **Workshop tab ownership** (a session open in a tab), **Workshop Earlier Turns** (the bookmark jump), **Workshop Message Reactions** (D7, split-reply parts), and the shared saved-item menu and browser under **Presentation Hooks**.
- **ADR 2026-11-05** (bookmark recall, D8 the screen), **ADR 2026-11-19** D1–D10 and D6a–D6e (to-do writes), **ADR 2026-11-07** (reactions, D7).

## The slices

### 0. Runway and ADR

- **`runway.md`** in this folder, on the epic branch: per slice, the files it touches, checked against `release/v2.18.0` with paths, and where a note's "What exists" no longer matches the code.
- **One ADR before code** (`docs/adr/2026-12-04-workshop-saved-item-screens.md`), covering:
  - the To-dos screen's routes: listing to-dos across the open room and saved sessions a page at a time (as the Bookmarks screen pages, through the recall service's writer-facing seams or the store's read-only listing, never `WORKSHOP_LIST_SESSIONS`), and the screen's Complete / Dismiss / Reopen / Undo, each with a webview-minted `requestId`;
  - T5: a saved session's change goes through `WorkshopSavedSessionTodos` (compare-and-swap, under the lock); a session open in a tab is changed through that tab's room; a changed, busy or recovery-required file says so on the row and changes nothing;
  - the one screen with three tabs (design Q6), opened on a tab by each menu item;
  - #69: the ADR 2026-11-07 D7 amendment (`transcript.reactions` is the one door; rows carry reaction ids and counts, never a glyph a model wrote), the Reactions tab's reads, and the live-room port (a types-only port in `recall/`, only turns the reader could see, publication withheld as bookmarks' is). Write R2–R4 as leans, marked "pending Okey".

### 1. #68: the To-dos screen

As the note and design say, including:
- **"To-dos…" under "Bookmarks…"** in the sessions menu; the screen reuses the shared saved-item parts (`components/fulltab/SavedItem*`) and the Bookmarks screen's pieces; keep the Bookmarks screen's markup and tests unchanged unless you change it on purpose.
- **Rows:** the open room's first, then saved sessions' newest first, grouped by session; the Show filter (Open default, Completed, Dismissed, All); search over text, finding, persona name and session title, with the coverage note while saved sessions load.
- **Complete, Dismiss and Reopen** leave the row in place with Undo. Undo reverses only the screen's own change, only while the to-do still holds it.
- **Open session** and **Open at message** (the source turn, through the Earlier Turns jump outside the window); a session open in another tab is revealed there.
- **The Decisions widget goes:** its card, its id in `WorkshopWidgetId`, and the concept note marked retired. "To-dos" everywhere the rail says "tasks", accessible names included (Q1).
- **Logs** carry counts, ids and outcomes only.

### 2. #69: the Reactions tab (after Okey's R2–R4)

The screen becomes one screen with three tabs. Reactions lists reacted messages across the open room and saved sessions, filtered by reaction (the palette's glyphs as chips) and by who reacted, with search over the message text, preview, Open session and Open at message (a split reply's part named and landed on, if R3 holds). Read-only.

### 3. #69: `transcript.reactions`

Shaped like `transcript.bookmarks`: `<scope>` current / saved / all, optional `<reaction>` ids and `<by>`; each row the turn's ref, its reactions and authors, a short snippet. The grammar goes in `transcript-recall-capability.md`, with every taught form and continuation decoded through the codec by the prompt sync test.

**Sequencing with lane A2:** lane A2 (`epic/workshop-session-name-summary`) changes recall's catalog and search for #18. Before slice 3, merge `release/v2.18.0` into your epic. If A2's recall slice hasn't reached `release/v2.18.0` yet, ask the orchestrator before you edit `WorkshopTranscriptRecallRenderer`, the recall codec or the recall prompt file.

## Done

Every slice merged into the epic, the release PR open and APPROVED, merged with a merge commit, both notes' completion criteria checked, help and `AGENTS.md` current, and `live-pass.md` complete.
