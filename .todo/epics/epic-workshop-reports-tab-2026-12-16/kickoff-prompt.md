# Build kickoff · A · Reports tab (#86 phase 1)

You build lane A of 2.21. You are a Claude session (Opus). Read, in order: the [2.21 ground rules](../../releases/v2.21.0-bundle-ground-rules.md), this epic's [README](README.md), the [feature note](../../features/feature-workshop-library-screen/README.md) (phase 1 only: D1–D13 and Okey's decisions in its Status; phase 2 is **not** yours), Fable's [`design.html`](../../features/feature-workshop-library-screen/design.html) and its screenshots 01–09, and `AGENTS.md` on `release/v2.21.0` (Saved reports; Workshop Saved-item Screen and Reactions Tab; Workshop To-dos Screen; Dictionary History Search).

Branches: the orchestrator cuts `epic/workshop-reports-tab` from `release/v2.21.0`; if it doesn't exist yet, cut it yourself from the latest `release/v2.21.0` and push it. Sprint PRs target the epic; the release PR targets `release/v2.21.0`.

## What's settled

- **Placement:** a fourth tab, **Reports**, in the saved-items screen (`WorkshopSavedScreenTab` gains `reports`; the controller's record and the sessions menu gain one entry each). The menu item is **Saved reports…**. The Assistant's per-file list (#81) stays.
- **Search (replaces D9):** file names and tool names in the webview over what it holds, **and report text on the host**, like `DictionaryHistoryStore.searchDefinitions` / `DictionaryHistorySearchRoute`: case and accents folded through `shared/utils/foldedTextSearch.ts`, plain substring (never a pattern built from the query), the query clipped not refused, answered by a webview-minted request id with report ids and bounded snippets, never a body; only the pending answer taken; nothing persisted; logs carry counts only.
- **Delete** uses the shared row's confirm. `SavedItemRow` has no delete-without-rename: add a small opt-in that leaves Rename out, keeping the other tabs' markup identical (their tests run unchanged).
- **CSS:** the filter chips and tab row are scoped to `[data-pm-surface="workshop"]` in `savedScreens.css`. Leave that unless you need it moved; if you move it, move it under the frame as the saved-item browser's rules are, and keep Workshop parity.
- **Primary colour:** one primary per screen, the coral the screen already uses (the design's note on follow mode's two primaries).

## 00 · ADR addendum before code

Write an addendum to `docs/adr/2026-12-15-saved-reports.md`: the tab's routes (page, open, delete, search; each by request id and observed revision, as the sidebar's `SavedReportsHandler` is), which handler owns them and where it's built (once, in `extension.ts`/`CoreServices`, the window's one `SavedReports`), paging across many files (D10), the text search's bounds in `PROMPT_BUDGETS` (query characters, snippets per report, snippet characters, reports scanned and bytes read per request; a scan that stops short says so as coverage), what's never logged, session-only storage (D13) and the stated limits. Send the orchestrator the PR before slice 01.

## 01 · The tab

D1–D8 and D10–D13 over #81's store and the shared `SavedItemBrowserModal`/`SavedItemRow`. Group by file (default), date or tool; Show and Version filters with counts; "N earlier versions"; Current/Earlier badges in #81's words; Open read-only in the Workshop's text sheet with Copy, Open file and Delete; a moved file keeps its reports with Open file off but focusable; report files that don't read are counted, never named; session-only mode in #81's sentence. A report belongs to a file, never a session (D8).

**Shared files with lane C.** C changes the store's publication files (`publishProjectFile.ts`, `ProjectFilePath.ts`, `prepareLocalFile.ts`, `reportStorage.ts`). Don't edit those until C's fix has merged into release; then merge release into your epic. Tell the orchestrator before you touch any of them.

**The row's cost line (lane B).** B owns one helper for cost words, including BYOK. If it has landed in release when you draw a row's cost, call it; otherwise render through today's path in one place, and tell the orchestrator where, so B can swap it.

## 02 · Search

Webview name search, then the host's text search as above, with tests: folding, a query with regex characters, clipping, a stale answer dropped, coverage when the scan stops short, no body in any answer, no query in any log. Then the help section (`packages/core/resources/help/workshop.md`, a "Saved reports" section, mapped in `help/index.json` if a command or setting is added), AGENTS.md (a Reports-tab paragraph beside the saved-item screen's), Playwright evidence at 760 and 1240 px in dark, light and High Contrast, and the live pass.

## Before release

Merge the latest release into the epic, run the full checks, `/code-review high` on the epic's diff, then open the release PR and send the orchestrator its URL and full head SHA. Repeat on every new head.
