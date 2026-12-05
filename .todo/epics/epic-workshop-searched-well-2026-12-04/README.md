# Epic: A "Searched" Well Beside Read In

**Status:** Merged into `release/v2.18.0` on 2026-12-04: release PR #397, merge `6c58e35` (sprint PRs #382, #390). Started 2026-12-04 by the 2.18 bundle orchestrator. Lane C of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md).
**Branch:** `epic/workshop-searched-well`, cut from `release/v2.18.0`. Release PR into `release/v2.18.0` through the release reviewer.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

| # | Item | Note | State |
|---|---|---|---|
| 57 | A "Searched" well under Read in | [note](../../features/feature-workshop-searches-well/README.md) | Decided: S1–S4. |

## Slices

| # | Slice | Sprint branch | State |
|---|---|---|---|
| 0 | Runway (and an ADR addendum only if a message shape changes) | `sprint/searched-well-00-runway` | Done: [runway.md](runway.md), ADR 2026-11-03 D11 |
| 1 | The well: Passage Search, Category Search and session search, in time order, with a jump to each card or turn | `sprint/searched-well-01-well` | Built; [evidence](../../../docs/pr-reviews/evidence/epic-workshop-searched-well/README.md) |

Measures join the well only as a later step (S1); not in this epic.

## Defaults taken

| Where | Default | Why |
|---|---|---|
| Paid search "ran" | A Passage or Category Search is listed once its delivery receipt is in the ledger; one run but held and never sent is not | The receipt is the ledger's only durable proof (ADR 2026-11-20 D19a); "read from the ledger" with no new field |
| Whose searches | Every participant's, each row naming who ran it | The note's "by whom" per row; the well is a room record, unlike Read in |
| Session search ask | The card's request summary (`"…" in this conversation`) | The query is not stored apart from it; it also carries the scope the note asks for |
| Time | When it ran: the receipt reply's time, or the session-search card's | S2's time order, by when the search ran |
| Bound | The newest 100 rows, the rest counted ("12 earlier searches not shown") | Keeps the snapshot bounded in a long room |
| Screenshots | Dark only, at 760 and 1240 px | The full tab is pinned warm dark (`styles/fulltab/tokens.css`); there is no light theme to capture |
| Jump announcement | A row outside the window announces "Showing search: …", not "Showing bookmark" | It shares the bookmarks' earlier-turns jump; the label names what was opened |
| Material badge (PR #397 F5) | A search that lands while Material is hidden badges it, and the tab counts the well's rows; only a new room re-baselines | D1's rule: whatever lands in a hidden tab badges it |
