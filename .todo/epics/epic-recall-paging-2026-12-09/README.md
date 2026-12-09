# Epic: Recall Paging and the Session Store (2.19, lane A)

**Status:** Started 2026-12-09. **Branch:** `epic/recall-paging`, cut from `release/v2.19.0`. **Orchestrator:** `session_01UrwceuUECA9pfdWfkDKDBK`.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) (what the release reviewer reviews against).

## Slices

| # | Slice | Branch | Spec | State |
|---|---|---|---|---|
| 1 | `transcript.search` and `transcript.catalog` page by sessions (#55 rest) | `sprint/recall-paging-01-search-catalog` | [#55 note](../../features/feature-workshop-session-search-pages/README.md) SP1–SP5 | In review |
| 2 | ADR slice: the legacy-overflow backfill's index writer | `sprint/recall-paging-02-backfill-adr` | [note](../../tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) | Not started |
| 3 | The backfill build (closes #418's P3-4) | `sprint/recall-paging-03-backfill` | the slice 2 ADR | Not started |
| 4 | #418's P3-1–P3-3 | `sprint/recall-paging-04-todo-paging-p3s` | [note](../../archive/tech-debt/2026-12-08-todo-paging-review-p3s.md) | In review |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
| Slice 1 | Field name for search's and catalog's continuation | `<cursor>`, as to-dos: the token form is the to-dos one with the end key and offset empty. `<page>` stays the open-room page number, never a position in saved sessions. |
| Slice 1 | `all` scope past the first saved window | Its last room page hands older saved sessions to the saved-only call, so a result prints at most one next call. `<cursor>` with `current` or `all` is `conflicting-scope`. |
| Slice 1 | The query's all-terms / any-term rule across pages | Each page's own, said on the page (hits stay ranked within a page, SP1). Only `<match>`'s session rule is frozen by the cursor, as for to-dos. |
| Slice 1 | Lineage de-duplication across pages | Within a page: a turn shared with a session on another page can show on both. |
| Slice 1 | Binding a cursor to its operation | Search and catalog sign the call name in the checksum; to-dos' tokens are unchanged so outstanding continuations keep working. |
| Slice 4 | P3-2's fix | No code fix: a first cold read always has the whole allowance less legacy discovery, so a file that grows past it already reads as unreadable and the page continues after it. Only discovery can leave a first read short (P3-4, slice 3). A regression test grows the first file between `stat` and `readFile`. |
| Slice 4 | P3-1 | The note's lean: wording, not a keyed checksum. |
| Slice 4 | P3-3's scope | All three paged reads share the walk, so search and the catalog say it too, only on a continued page whose walk would still have covered the open room. |

