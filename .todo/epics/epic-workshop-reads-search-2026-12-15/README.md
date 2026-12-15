# D · Persona reads and search

**2.20 · Medium · Merged in #480 · Omission hint in release review** · `epic/workshop-reads-search` → `release/v2.20.0`

A persona needs the next match, the exact line number and control over which statistics or examples use the room’s remaining space.

[#84 · R1–R6](../../features/feature-workshop-resource-search-paging/README.md) · [#77 · N1–N8](../../features/feature-workshop-read-line-numbers/README.md) · [#83 · W1–W9](../../features/feature-workshop-search-result-sections/README.md)

[Build and review kickoff](kickoff-prompt.md) · [Architecture runway](../../releases/v2.20.0-bundle-runway.md) · [Live pass](live-pass.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 0 | `sprint/workshop-reads-search-00-adr` | Amend 2026-11-14 for #84 then #77. Add #83 to 2026-11-30 and 2026-11-20’s Category addendum. |
| 1 | `sprint/workshop-reads-search-01-paging` | #84 · Totals, live 20-match pages, explicit lower bounds, no changes to the sidebar. |
| 2 | `sprint/workshop-reads-search-02-numbers` | #77 · Numbered reads, byte and room fit, exact hints and unmodified source identity. |
| 3 | `sprint/workshop-reads-search-03-sections` | #83 · Two defaults, requested sections, cursor and persisted Category choice, unmodified full report. |
| 4 | `sprint/workshop-reads-search-04-section-hint` | Clarify omitted sections without changing search defaults, totals or cursors. |

**Owners and dependencies.** D owns the resource family, measurement rows and Category delivery. Keep the sidebar report stable. Reserve native fields before A’s reads, and reconcile shared run controls with B.

## Defaults taken

Finding numbers refer to the [2.20 design check](../../releases/v2.20.0-design-check.md).

| Implementation choice | Reason |
|---|---|
| Put each file's own name hit before its lines. | Preserve existing name matches while applying R3’s file-first ordering. |
| Reject duplicate section names at both codecs. | One canonical selection feeds row rendering, the estimate key and Rewind identity. |
| Carry incomplete listing information per group through the search. | A provider that skips an unreadable directory cannot substantiate an exact total. Give a lower bound for that group. |
| Escape carriage return and line feed as numeric references in continuations. | A line break can split a call, and XML can change a carriage return on the second read. |
| Report bytes delivered with numbers separately from source size. | Added line prefixes can make the delivered text longer than the source. |
| P3-10 · Align numbers to the last line delivered for each file in a multi-file read. | Each file has its own header and range. The prefix fits that file’s delivered lines and its share of the result budget. |
| P3-9 · Tell the persona to start a fresh search and list every section it wants. Explicit sections replace the defaults. | Saying “add” can cause a follow-up to lose summary and files. A continuation must still decode as a complete call with the original section choice. |
| P3-11 · Reconcile the shared lists against the actual release after every merge. | The [integration checks](../../releases/v2.20.0-bundle-handoff.md#integrating-the-five-branches) cover route registration, native fields, prompts, session shapes, help and composition. |

## Progress

- [#467](https://github.com/okeylanders/prose-minion-vscode/pull/467) · Slice 00 merged into `epic/workshop-reads-search` at [`eb8075b59`](https://github.com/okeylanders/prose-minion-vscode/commit/eb8075b599b503a5dbc8cd90fb2d8a9a80c8b3f4).
- [#470](https://github.com/okeylanders/prose-minion-vscode/pull/470) · Slice 01 merged into `epic/workshop-reads-search` at [`4673477ae`](https://github.com/okeylanders/prose-minion-vscode/commit/4673477aedba1aeb4c363892d1e33430ca80dab3).
- [#474](https://github.com/okeylanders/prose-minion-vscode/pull/474) · Slice 02 merged into `epic/workshop-reads-search` at [`978a7f0ac`](https://github.com/okeylanders/prose-minion-vscode/commit/978a7f0ac25405ebc6ea51a693c1601dcc9b7aae).
- [#476](https://github.com/okeylanders/prose-minion-vscode/pull/476) · Slice 03 merged into `epic/workshop-reads-search` at [`c0fb4a1f1`](https://github.com/okeylanders/prose-minion-vscode/commit/c0fb4a1f1d08e99bf0cafcc2ddf7d0fb81659e76).
- [#480](https://github.com/okeylanders/prose-minion-vscode/pull/480) · [Approved](https://github.com/okeylanders/prose-minion-vscode/pull/480#issuecomment-7725831547) at [`d813613a9`](https://github.com/okeylanders/prose-minion-vscode/commit/d813613a9d066bf2413bf7c44efb80b61ec15889). Ada merged this into `release/v2.20.0` at [`ea7712512`](https://github.com/okeylanders/prose-minion-vscode/commit/ea7712512f01a4d77a3069fb46ef2b96dc70ddf6).
- [#489](https://github.com/okeylanders/prose-minion-vscode/pull/489) · Slice 04 merged into `epic/workshop-reads-search` at [`22571b16b`](https://github.com/okeylanders/prose-minion-vscode/commit/22571b16bfd8c495ce333369ac71ef6be05a4fd7).
- [#493](https://github.com/okeylanders/prose-minion-vscode/pull/493) · [Sent for review](https://github.com/okeylanders/prose-minion-vscode/pull/493#issuecomment-7726400261) at [`bfa5e602e`](https://github.com/okeylanders/prose-minion-vscode/commit/bfa5e602ecf7489631919e53f33e8853deb97bbf). [CI](https://github.com/okeylanders/prose-minion-vscode/actions/runs/49482638942) passed. The release integration passed 17,597 tests and kept only the hint, its ADR, regression tests and review report.

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
