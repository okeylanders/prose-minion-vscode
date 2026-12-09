# Kickoff prompt: Recall Paging and the Session Store (2.19, lane A)

The 2.19 bundle orchestrator, 2026-12-09. Run it unattended. [The bundle's ground rules](../../releases/v2.19.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

Read **Workshop Session Recall**, **Workshop To-do Status** (the named-session lock) and **Workshop File Reads** in `AGENTS.md`, ADR 2026-10-05 with its 2026-12-07 amendment (to-dos paging), and `.todo/features/feature-workshop-session-search-pages/kickoff-todos-paging.md`: to-dos paging shipped in 2.18 (#418) and is the pattern to follow.

## Slice 1: search and catalog page (#55, High)

- **Spec:** the [#55 note](../../features/feature-workshop-session-search-pages/README.md), SP1–SP5, and its unchecked completion criteria.
- **Same rule as to-dos:** a page is the next run of sessions up to the window or the byte budget, whichever stops it first; the next page starts at the first session the last one didn't open; the cursor is keyset (last covered session's `updatedAt` and id), checked again against a fresh listing; a session saved since the walk began is disclosed, never silently skipped. Reuse #418's cursor and page modules where they fit rather than writing a second walk.
- **Hits stay ranked within a page** (SP1). The result says what it covered ("Searched sessions 1–200 of 640, newest first"), and the next call is written whole exactly when a later page exists.
- **Every continuation decodes as written:** the recall prompt sync test follows search and catalog hints, as it does to-dos'.
- The writer's own session browser search is out of scope (SP2).

## Slice 2: the backfill's ADR slice

- Write the ADR amendment the [legacy-overflow note](../../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) asks for: the background index writer (trigger, per-run budget, resume, cancellation, drain at shutdown through `shutDownExtension`), its freshness under `WorkshopNamedSessionLock`, and the product rule for "while the backfill runs". **Lean for that rule:** recall stays read-only and says coverage is incomplete; a copied id stays refused; unrelated listed to-dos stay available.
- **Coordinate with lane B:** #72 adds a watcher on `prose-minion/sessions/*.json` and a host-started reload. Read lane B's ADR (`epic/workshop-tab-sync`, its slice 2) if it has landed, and say in yours that the backfill's index writes don't trigger a tab reload. If it hasn't, ask the orchestrator before merging the ADR.
- **Send the orchestrator the ADR PR before merging it.** It's the bundle's subtlest new concurrency; the orchestrator may ask for a review session.

## Slice 3: the backfill build

Build to the slice 2 ADR, with the note's three tests plus backfill and lock tests. Close #418's P3-4 and the legacy-overflow note; archive the note.

## Slice 4: #418's P3s

The [note](../../archive/tech-debt/2026-12-08-todo-paging-review-p3s.md)'s recommendations: P3-2 first (a continuation that makes progress, with the grow-between-stat-and-read test), P3-1 by the wording lean, P3-3 counted and said. Archive the note. This slice touches only recall's to-do page and cursor, so it may run before slice 3 if slice 2's ADR waits on lane B.

## Done

All four slices merged into `epic/recall-paging`; the release PR into `release/v2.19.0` APPROVED and merged; the #55 note's criteria checked and its status updated; help and `AGENTS.md` current; `live-pass.md` complete.
