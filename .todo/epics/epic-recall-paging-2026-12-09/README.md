# Epic: Recall Paging and the Session Store (2.19, lane A)

**Status:** All four slices merged 2026-12-09; release PR into `release/v2.19.0` open. **Branch:** `epic/recall-paging`, cut from `release/v2.19.0`. **Orchestrator:** `session_01UrwceuUECA9pfdWfkDKDBK`.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) (what the release reviewer reviews against).

## Slices

| # | Slice | Branch | Spec | State |
|---|---|---|---|---|
| 1 | `transcript.search` and `transcript.catalog` page by sessions (#55 rest) | `sprint/recall-paging-01-search-catalog` | [#55 note](../../features/feature-workshop-session-search-pages/README.md) SP1–SP5 | Merged ([#426](https://github.com/okeylanders/prose-minion-vscode/pull/426), `9948aea`) |
| 2 | ADR slice: the legacy-overflow backfill's index writer | `sprint/recall-paging-02-backfill-adr` | [note](../../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) | Merged ([#431](https://github.com/okeylanders/prose-minion-vscode/pull/431)) |
| 3 | The backfill build (closes #418's P3-4) | `sprint/recall-paging-03-backfill` | the slice 2 ADR | Merged ([#439](https://github.com/okeylanders/prose-minion-vscode/pull/439)), with the P3 from Astra's review of #434 |
| 4 | #418's P3-1–P3-3 | `sprint/recall-paging-04-todo-paging-p3s` | [note](../../archive/tech-debt/2026-12-08-todo-paging-review-p3s.md) | Merged ([#434](https://github.com/okeylanders/prose-minion-vscode/pull/434)) |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
| Slice 1 | Field name for search's and catalog's continuation | `<cursor>`, as to-dos: the token form is the to-dos one with the end key and offset empty. `<page>` stays the open-room page number, never a position in saved sessions. |
| Slice 1 | `all` scope past the first saved window | Its last room page hands older saved sessions to the saved-only call, so a result prints at most one next call. `<cursor>` with `current` or `all` is `conflicting-scope`. |
| Slice 1 | The query's all-terms / any-term rule across pages | Each page's own, said on the page (hits stay ranked within a page, SP1). Only `<match>`'s session rule is frozen by the cursor, as for to-dos. |
| Slice 1 | Lineage de-duplication across pages | Within a page: a turn shared with a session on another page can show on both. |
| Slice 1 | Binding a cursor to its operation | Search and catalog sign the call name in the checksum; to-dos' tokens are unchanged so outstanding continuations keep working. |
| Slice 2 | Product rule while the backfill runs | The orchestrator's lean. Recall stays read-only and decodes nothing past the listing. A known copy stays refused. Unrelated listed to-dos stay shown, with a coverage line. A copy not yet indexed can read as unique on a to-do page. Writes never relied on recall's listing. |
| Slice 2 | Trigger | Listings that meet an unindexed file ask for a run (debounced, one at a time). No file-system watcher, and no run at activation for a workspace with no legacy files. |
| Slice 2 | Freshness (after Astra's review of #431) | Each index records its source's byte length and SHA-256. Readers check the size they already stat, and the digest where they hold the bytes. The backfill takes no named-session lock, so no autosave ever takes the recovery-copy fork. An exact lookup never answers "missing" on an untrusted index. |
| Slice 2 | Same-size external replacement | A stated limit, narrowed by the backfill's once-per-window verification pass and by every reader that decodes the file. |
| Slice 4 | P3-2's fix | No code fix: a first cold read always has the whole allowance less legacy discovery, so a file that grows past it already reads as unreadable and the page continues after it. Only discovery can leave a first read short (P3-4, slice 3). A regression test grows the first file between `stat` and `readFile`. |
| Slice 4 | P3-1 | The note's lean: wording, not a keyed checksum. |
| Slice 4 | P3-3's scope | All three paged reads share the walk, so search and the catalog say it too, only on a continued page whose walk would still have covered the open room. |
| Slice 3 | Which exact lookups decode before "missing" | Exact reads of a known id only. Existence probes (`ignoreUnreadable`) keep the index's word, so a Save isn't slowed until old indexes are upgraded. |
| Slice 3 | Unverified indexes | Listings ask the backfill for these too, so every older workspace is upgraded once. Each `.summary.json` is rewritten once, which a writer who commits sessions sees as one-time git churn. |
| Slice 3 | #434 review P3 (open room owed items) | A to-do cursor that stopped inside a session counts that session as one the walk still owed, so the page names the open room when the writer opened it between pages. |
| Release review (#443) | A thrown index write | Terminal for that file's revision, and it ends the run: one file tried per ask, none retried until it changes. Logged by error code or name. |
| Release review (#443) | Page numbers | Counted over the listing each page reads, so a save or delete between pages can shift them; said in the grammar. Frozen numbers would change to-dos' published token. |
| Slice 3 | A corrupted file with a now-stale index | It drops out of listings, as a legacy corrupt file already does. The to-do corpus counts it as unidentified. Tests that need "listed, then unreadable" make the index unverified first. |

