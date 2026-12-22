# F · Two new writing-tool reports: Restraint & Resonance, Verbs & Vitality

**2.21 · Medium · Merged into release (#516, `5c85fde`)** · `fix/restraint-and-verbs-reports` → `release/v2.21.0`

Two Craft & Voice reports, built as two `WRITING_TOOL_DEFINITIONS` entries and their `focus/*.md` prompts, exactly as the approved design lays them out.

[#89 note](../../features/feature-restraint-and-verbs-reports/README.md) · [Approved design](../../features/feature-restraint-and-verbs-reports/design.md) (Okey, 2026-12-22: "Approve design as is") · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Acceptance

Everything in design.md §4–§6:
- the table entries (D1 ids, labels, status labels and file prefixes; D8 icons; D9 chips);
- both full `focus/<id>.md` prompts, with role, instruction and fallback;
- help, plus its sync test;
- the section-sync and deferral-sync tests;
- the changelog line;
- the live pass.

Also include the scoped `eslint-disable … naming-convention` line on the table's kebab keys (#514 review nit).

**Not in scope:** D6's Decision Points carve-out and §7's follow-ups.

## Defaults taken

| Implementation choice | Reason |
|---|---|
| D7's boundary is written into both prompts and both fallbacks, and held by a test (release review of #516, P2) | The approved drafts didn't carry design §3.3, so both reports could claim a one-off inflated sentence that belongs to Style. This restores D7. Style comes first, even when the sentence is also parked. On Haiku 5.5 the last run was still a partial miss: Restraint pointed to Style but analysed the sentence too, and Verbs analysed it with no pointer. |
| Four corrections to the approved text, where it contradicted itself (`/code-review high`; accepted by the orchestrator, 2026-12-22) | **A.** The Volume Ladder's plainest rung keeps every preserved line heightened, not only one. **B.** The Gryphon example's Structural and Discovery lines now show what their definitions ask for. **C.** "Three to seven" candidates gains "(fewer, or none, if the passage supports fewer)" in three places. **D.** The "Show the quietest version" chip names the stretch chosen for the Volume Ladder, since the report ranks none. |

## Left over

- Optional: Restraint's prompt uses "parked" without defining it (release review of #516). Fix it with the next edit to that prompt.
