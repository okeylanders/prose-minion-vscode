# A screen for everything Prose Minion has kept: saved reports first, then a curated, narrated library of the project folder

**Status:** **Phase 1 merged into `release/v2.21.0`** ([#508](https://github.com/okeylanders/prose-minion-vscode/pull/508), `c7101c1`, 2026-12-17; [epic](../../epics/epic-workshop-reports-tab-2026-12-16/README.md), [live pass](../../epics/epic-workshop-reports-tab-2026-12-16/live-pass.md)). Phase 2 comes after it, ADR first. **Designed and decided** (Okey, 2026-12-15: "1: lean, 2: lean, 3: lean, 4: text and names, 5: yes, 6: lean, 7: later, 8: 2.21").
- **Placement (D-Q1):** phase 1 is a fourth tab, **Reports**, in the saved-items screen. Phase 2 is the **Library** as a full tab, like the Lightbox. This is Fable's recommendation, which replaces L2.
- **The modal's four tabs stay (D-Q2)** as the Workshop's quick view.
- **Names (D-Q3):** "Library", and a file's page is "Everything on this file".
- **Search (D-Q4), different from the lean:** phase 1 searches **report text and names**. The text search runs on the host, like the dictionary history's definitions search (`DictionaryHistoryStore.searchDefinitions`):
  - folded case and accents, plain substring, never a pattern built from the query;
  - answered by request id with ids and bounded snippets, never a report body;
  - only the pending answer taken;
  - logs carry counts only, never the query.
  D9 changes accordingly.
- **Narration may read the chapter's text (D-Q5), as an option, different from the lean.**
  - Off by default: Narrate reads only what the page lists.
  - With it on, Narrate also reads the file's saved text, within a word bound. The price shown first covers it, and quotes from the chapter are checked against the text it read.
  - Private instrument conversations stay out either way.
- **Who narrates (D-Q6):** the helper model by default, with a persona of the writer's choice as an option.
- **Narrate the project (D-Q7):** later, not in phase 2. A file's narration comes first.
- **When (Q2):** phase 1 in 2.21.

Filed with leans L1–L8; the decisions above settle them where they differ.
**Priority:** Medium
**Size:**
- **Phase 1 (saved reports on a screen):** small to medium. #81 (2.20) already has the store, its per-file list and the private reads, so this is a tab over them.
- **Phase 2 (the project library):** medium to large. It needs a short ADR: a deterministic index of the project folder, plus an on-demand, priced narration.

**Index row:** 86

## The idea

Okey, 2026-12-15:

> do you think we might want a screen like todos, reactions, etc under the session menu for "Saved Reports" or "Data Store ( that may be vague )" that shows a larger screen with all the reports and entries saved? It'd also be expandable to provide "narrated/curated" exploration of the entire prose minion project folder as the data store. We could start with the saved reports. Do you wanna have fable design it with a phase 2 design that handles the narrated/currated exploration of the entire PM project folder? I haven't decided yet if it should be a tab in the todos/bookmarks/reactions modal or not.. It kinda makes sense there, but then a dedicated screen might give more flexibilty but it makes sense to keep it the existing modal as that does kinda explore all the session data.

## What exists

- **The saved-items screen** (2.18, ADR 2026-12-04 D9). One modal with three tabs: Bookmarks, To-dos and Reactions (`savedScreens/WorkshopSavedScreenTabs.tsx`, `useWorkshopSavedScreen`).
  - Each sessions-menu item opens it on its own tab.
  - It is built on the full tabs' shared `SavedItemBrowserModal` and `SavedItemRow`, with date buckets.
  - Everything in it today comes from saved sessions.
- **Saved reports (#81, 2.20, in review as #494).** One store, one folder per manuscript file (`prose-minion/reports/files/<slug>-<hash>/`), every version kept and marked current or earlier by SHA-256.
  - The writer's list opens over the Assistant from a count beside the file name: one file at a time. Its design is `../feature-file-datastore/design.html`.
  - Personas read the store through the private `reports.*` reads.
  - The dictionary history is readable through `dictionary.history` and `dictionary.entry`.
- **What else lives in `prose-minion/`:**
  - `sessions/` (with image `assets/`);
  - `memory/` (project memory);
  - `history/` (the dictionary history);
  - `reports/` (saved reports, and dated report exports);
  - `boards/` (Lightbox boards, per source file);
  - `lenses/` (Lexical Gravity);
  - `exports/` and `recovery/`;
  - `pinned-context.json`.

  Each has its own store and rules. Nothing shows them together.

## Leans

**L1. Phase 1 is a fourth tab, "Reports", in the saved-items screen,** with a sessions-menu item "Saved reports".
- The screen's job is already "what you've kept", and a tab reuses its chrome, search, date buckets and keyboard behaviour.
- The tab lists every saved report across the project:
  - grouped by file by default, with by-date and by-tool views;
  - each report marked current or from an earlier version;
  - Open, Delete, and Open file.
- #81's per-file list over the Assistant stays: it's the in-context view, and this tab is the whole-project view.

**L2. Phase 2 grows that screen into a project "Library", rather than adding a second screen.** Okey's reasoning is right: the screen already explores what Prose Minion keeps. The design should test whether a modal has room for:
- a section list (Sessions, Bookmarks, To-dos, Reactions, Reports, Memory, Dictionary, Boards, Lenses);
- a "by file" view.

If it doesn't, the Library opens as a full tab like the Lightbox, and the menu items open it at the right section. **The Fable pass mocks both placements and recommends one;** Okey decides.

**L3. "By file" is phase 2's spine: a file's dossier.** #81 keys everything by manuscript file, so "everything Prose Minion knows about chapter 6.13" is one view:
- its saved reports;
- the sessions that read it, with their bookmarks and to-dos;
- the memory notes that cite it;
- its Lightbox boards;
- the dictionary lookups made from it.

All of it is gathered deterministically by host code, with no model call.

**L4. "Narrated" means on demand, priced, and grounded.** A **Narrate** button on a file's dossier, or the project overview, asks the helper model (or a chosen persona) for a short guided overview of what's there.
- It shows the price first and cites the items it drew on, as links into the Library.
- It never runs on its own, it reads only what the dossier lists, and private instrument conversations stay out.
- It could also save as a report on the file (#81's store).

**L5. "Curated"** means the host's ranking and grouping: newest first, current before earlier versions, and by kind. It stays deterministic and testable, with no model involved (Okey's own rule: deterministic for indexing, models for synthesis).

**L6. Names.** Not "Data Store": it's vague, and it names the mechanism, not what the writer sees. Phase 1's tab is "Reports", and its menu item "Saved reports" (the persona-facing name #81 settled). For phase 2: "Library", or "Project library".

**L7. Privacy and logs, as everywhere:** private instrument turns stay out; logs carry counts and kinds, never titles, paths, report text or looked-up words; demo text is *Alice*.

**L8. Order.**
- Design now, both phases.
- Build phase 1 after #494 merges. It can join 2.20 as a small follow-up slice, if Okey wants, or open 2.21.
- Phase 2 later, ADR first.

## Design

**The study:** [`design.html`](design.html). It is self-contained: open it in a browser and switch between Dark, Light, High contrast and Warm dark. Its frames are drawn by the webview's own stylesheets, copied in by [`render.js`](render.js) (`--sync-css`), which also writes the captures in [`screenshots/`](screenshots/). No product code.

**Recommendation: A for phase 1, B for phase 2.** This differs from L2.

- **Phase 1 is a fourth tab, "Reports", in the saved-items screen** (L1 holds).
- **Phase 2 is a full editor tab, "Library".** The modal can list the nine sections, but it is the wrong home for a file's page and its narration:
  - It covers the conversation. A file's page is for reading while you work, and a tab sits beside the Workshop or the chapter.
  - It belongs to the Workshop. Boards, lenses, the dictionary and reports are the project's, and a tab opens from the Assistant sidebar, the Lightbox and the command palette too.
  - Narration is a paid run with a Stop button, and Escape closes a modal.
  - A citation moves you to another item, which needs a way back. In a modal that is a sheet over a sheet.
  - At the modal's real size (1180 by 850) the file's head and the priced card fill the first screen, and the file's items start below the fold (frame 12).
- **Nothing from phase 1 is thrown away.** The Reports tab stays as the Workshop's quick view. Its rows, routes and report sheet become the Library's Reports section.

### Phase 1: every saved report

| | Capture |
|---|---|
| Sessions menu, today and both placements | [01](screenshots/01-sessions-menu-phase-1.png) |
| **A:** the Reports tab, by file | [02](screenshots/02-a-reports-tab-by-file.png) · [light](screenshots/light-02-a-reports-tab-by-file.png) · [high contrast](screenshots/hc-02-a-reports-tab-by-file.png) · [warm dark](screenshots/warm-02-a-reports-tab-by-file.png) · [760px](screenshots/w760-02-a-reports-tab-by-file.png) · [760px light](screenshots/w760-light-02-a-reports-tab-by-file.png) |
| A: by date, all versions, with the delete confirm | [03](screenshots/03-a-by-date-all-versions.png) |
| A: by tool, current only | [04](screenshots/04-a-by-tool.png) |
| A: search while files are still being read | [05](screenshots/05-a-search-and-coverage.png) |
| A: a file that has moved; files that didn't read | [06](screenshots/06-a-file-moved.png) |
| A: session only (no folder, or several) | [07](screenshots/07-a-session-only.png) |
| A: nothing saved yet, and loading | [08](screenshots/08-a-empty-and-loading.png) |
| A: a report, opened | [09](screenshots/09-a-open-report.png) · [light](screenshots/light-09-a-open-report.png) |
| **B:** Saved reports as a full tab | [10](screenshots/10-b-reports-full-tab.png) · [1240px](screenshots/w1240-10-b-reports-full-tab.png) · [760px](screenshots/w760-10-b-reports-full-tab.png) |

![The Reports tab](screenshots/02-a-reports-tab-by-file.png)

### Phase 2: the Library

| | Capture |
|---|---|
| Entry points, both placements | [11](screenshots/11-entry-points-phase-2.png) |
| **A:** the modal grown, a file's page with the priced card | [12](screenshots/12-a-library-modal-file-page.png) · [light](screenshots/light-12-a-library-modal-file-page.png) · [760px](screenshots/w760-12-a-library-modal-file-page.png) |
| **B:** Library, Overview | [13](screenshots/13-b-library-overview.png) · [light](screenshots/light-13-b-library-overview.png) |
| B: a file's page | [14](screenshots/14-b-file-page.png) · [1240px](screenshots/w1240-14-b-file-page.png) |
| B: Narrate…, what it will read and the price | [15](screenshots/15-b-narrate-priced.png) · [light](screenshots/light-15-b-narrate-priced.png) · [high contrast](screenshots/hc-15-b-narrate-priced.png) · [760px](screenshots/w760-15-b-narrate-priced.png) |
| B: running | [16](screenshots/16-b-narrate-running.png) |
| B: the narration, with its sources | [17](screenshots/17-b-narration-with-sources.png) · [light](screenshots/light-17-b-narration-with-sources.png) · [high contrast](screenshots/hc-17-b-narration-with-sources.png) · [warm dark](screenshots/warm-17-b-narration-with-sources.png) · [760px](screenshots/w760-17-b-narration-with-sources.png) · [760px light](screenshots/w760-light-17-b-narration-with-sources.png) |
| B: a section (Dictionary) | [18](screenshots/18-b-section-dictionary.png) |

![The narration, with its sources](screenshots/17-b-narration-with-sources.png)

### Decisions

**Phase 1**

- **D1. Names.** The tab is "Reports". The heading and the menu item are "Saved reports" (#81's name).
- **D2. Group by File (the default), Date or Tool.** By file, each file is a group heading with its counts and **Open file**. By date and by tool, each row names its file and has its own **Open file**.
- **D3. Two filters, in #81's words.** Show: Newest per tool (the default) or All versions. Version: Any, Current or Earlier. Each chip has its count.
- **D4. Many versions.** Under Newest per tool, a row has an "N earlier versions" button that opens them beneath it, each with Open and Delete.
- **D5. Standing is two badges:** "Current" (green) and "From an earlier version" (amber), #81's words.
- **D6. Open** shows the report read-only in the Workshop's text sheet, with Copy, Open file and Delete. An earlier version says so and offers the current one.
- **D7. Delete is the shared row's:** the utility button on hover or focus, then tick to delete or × to keep, with focus on Keep. Rows aren't renamed.
- **D8. No "This conversation" section.** Reports belong to files, not to sessions. This is the one way the tab differs from its three neighbours.
- **D9. Search covers file names and tool names,** in the webview, over what it holds. It doesn't search report text (D-Q4).
- **D10. Many files are read a page at a time,** with a coverage line and Load more, as saved sessions are.
- **D11. A file no longer at its path keeps its reports.** Open file is off but focusable, and says why. Renames aren't followed (#81's limit).
- **D12. Report files that don't read are counted, never named.**
- **D13. Session only** (no folder, or several) uses #81's sentence, and lists what this session made.

**Phase 2**

- **D14. Name: "Library".** The tab's title is "Library", the command is "Prose Minion: Open Library", and the menu item is "Open Library" (no ellipsis: it opens a tab, not a dialog).
- **D15. The rail is the section list:** Overview and By file, then Kept: Sessions, Bookmarks, To-dos, Reactions, Reports, Memory, Dictionary, Boards and Lenses, each with its count. It is page navigation (`aria-current`), and it opts into the shell's collapsible rail, so under 900px it is a strip of icons.
- **D16. Overview:** one tile per section, the files with the most kept, and what was kept lately. Exports, images, recovery copies and pinned context are one line with Reveal folder, not sections.
- **D17. A file's page** ("Everything on this file" to the writer; "dossier" stays our word). Its sections, in order: Reports, To-dos, Sessions that read this file, Bookmarks, Memory notes that cite it, Boards, Dictionary lookups made from it. (The captures leave Bookmarks out for length.)
- **D18. "Curated" is shown in words.** Each section's heading says the host's order ("current first, then newest", "open first"). No model is involved.
- **D19. Each item opens where it lives:** a report in the reader, a to-do or bookmark at its message, a session in the Workshop, a board in the Lightbox. The Library is read-only but for deleting a report.
- **D20. Narrate… opens a card, and sends nothing.** The card lists what it will read, by kind, with a tick box and a size for each. It reads only what is ticked.
- **D21. What narration never reads:** the chapter's text, a session's conversation, and private tool conversations. Sessions give names and topics; boards give counted figures; lookups give the words.
- **D22. The price is #81's batch card's:** "≈ $…", "Estimated cost", Run and Cancel, "Only Run sends text to the model." While running, Stop stands where Run was.
- **D23. The narration cites by number.** Each number is a link to an item on the page, which is numbered and ringed there. A "Drew on N of M" list follows. Host code drops a citation to an item the model wasn't shown, and counts it.
- **D24. A narration can go stale, and says so** ("2 items newer than this"). It is never rerun automatically.
- **D25. Save as a report on this file** puts the narration in #81's store. Narrate again… and Discard are the other two choices.

**Both**

- **D26. Keyboard.**
  - The tab row is the existing tablist, with a fourth tab: arrows, Home and End move and choose.
  - Filters are radio groups with one tab stop each.
  - The Narrate card takes focus on its heading when it opens, and focus returns to Narrate… on Cancel.
  - A citation is a link. Its name is "Source 3: Dialogue & Beats report".
- **D27. Names start with the visible label,** then say which item: "Open Fresh on 07-a-mad-tea-party.md, 15 Dec 2026 at 14:06".
- **D28. Themes.** Every colour is a frame token, so the tab follows the VS Code theme. The captures use the product's own follow palette on a dark, a light and a high-contrast theme, and warm dark.
- **D29. Narrow widths** use the existing rules: the modal's at 760px, and the shell's collapsible rail under 900px. In placement A for phase 2, the section list becomes a select at 800px.
- **D30. Nothing is above the Chromium 114 floor:** plain grid and flex, `color-mix`, no subgrid, no nesting.

### What the code needs (found while drawing)

- **The shared row has no "delete without rename".** `SavedItemRow` draws Rename whenever it isn't `readOnly`. The Reports tab needs a small opt-in that leaves Rename out.
- **The filter chips and the tab row are scoped to the Workshop** (`[data-pm-surface="workshop"]` in `savedScreens.css`). A Library tab needs them under the frame, as the saved-item browser's rules already are.
- **Follow mode has two primaries.** `.pm-ws-session-primary` is the coral accent; `--pm-primary` follows the theme's button colour (blue on the stock themes). The mock keeps the screen's coral for Run and Narrate…, so a page has one primary. The Workshop's paid cards use the other.
- **`WorkshopSavedScreenTab`** gains `reports`; the controller's record and the sessions menu gain one entry each.

### Questions for Okey (from the design; all settled 2026-12-15, see Status)

- **D-Q1. Placement.** A for phase 1 and B for phase 2 (recommended)? Or A for both (L2), or B for both?
- **D-Q2. If B wins phase 2, do the four tabs stay?** Lean: yes. The modal stays the Workshop's quick view, and the Library is the whole-project one.
- **D-Q3. Names.** "Library" (lean) or "Project library"? And for a file's page: "Everything on this file" (lean), "File page", or "Dossier"?
- **D-Q4. Search report text in phase 1?** Lean: no. Names only in phase 1; an "Also search report text" toggle, host-side as the dictionary history has, can follow.
- **D-Q5. What narration may read.** Lean: only what the page lists, and never the chapter. Should it be allowed the chapter's text as an option? It would cost more and read more.
- **D-Q6. Who narrates** (Q3 above). The mock offers both in one select, with the helper as the default.
- **D-Q7. Narrate the project** (on Overview). In phase 2, or later? Lean: later. A file's narration first.

## Questions for Okey (after the design; all settled 2026-12-15, see Status)

- **Q1.** Placement: a tab in the existing screen (lean), or a dedicated screen or full tab?
- **Q2.** Phase 1 in 2.20 (a small follow-up to #81), or in 2.21?
- **Q3.** Phase 2's narration: the helper model (cheap), or a persona of the writer's choice (richer, pricier)?

## Related

- [#81 saved reports](../feature-file-datastore/README.md) and its [design](../feature-file-datastore/design.html).
- The 2.18 saved-screens epic (`.todo/epics/epic-workshop-saved-screens-2026-12-04/`): [To-dos screen](../feature-workshop-todos-screen/README.md), [Reactions screen](../feature-workshop-reactions-screen/README.md).
- #1, [research agent](../feature-workshop-research-agent/README.md): a natural reader of a file's dossier.
