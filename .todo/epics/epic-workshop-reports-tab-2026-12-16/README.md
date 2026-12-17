# A · Reports tab

**2.21 · Medium · Slices 00–01 merged; 02 in review (#504)** · `epic/workshop-reports-tab` → `release/v2.21.0`

Every saved report across the project, as a fourth tab (**Reports**) in the Workshop's saved-items screen, opened from a **Saved reports…** item in the sessions menu. Search covers report names and report text; the text search runs on the host.

[#86 phase 1 · D1–D13, Okey's decisions in Status](../../features/feature-workshop-library-screen/README.md) · [Design](../../features/feature-workshop-library-screen/design.html) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 00 | `sprint/workshop-reports-tab-00-adr` | Addendum to ADR 2026-12-15 (saved reports): the tab's routes, paging, the host-side text search and its bounds, Delete from the tab, D9 replaced. |
| 01 | `sprint/workshop-reports-tab-01-tab` | The tab and menu item over the store: grouping (file, date, tool), filters, earlier versions, Open, Delete, moved files, unread counts, session only, paging. Shared-row and CSS changes keep the other tabs' markup. |
| 02 | `sprint/workshop-reports-tab-02-search` | Name search in the webview; report text search on the host by request id, ids and bounded snippets, only the pending answer taken; counts-only logs. Help section, AGENTS.md, evidence. |

## Defaults taken

| Implementation choice | Reason |
|---|---|
| The Reports tab's rules live in `savedScreens.css`, not a new stylesheet | A new file would need changes to jest's style stub list and to the Workshop cascade's ordered import list. |
| A file no longer at its path shows its rows as "Saved source unavailable" | ADR D3: no comparison is possible, so no standing is claimed. Design frame 06 drew "From an earlier version" there. |
