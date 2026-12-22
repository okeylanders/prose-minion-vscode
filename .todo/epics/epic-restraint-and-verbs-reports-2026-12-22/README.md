# F · Two new writing-tool reports: Restraint & Resonance, Verbs & Vitality

**2.21 · Medium · Building** · `fix/restraint-and-verbs-reports` → `release/v2.21.0`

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
| Both prompts ship word for word as approved, with no added line for the Style boundary | On Haiku 5.5 both reports analysed a one-off inflated sentence that D7 gives to Style. The Verbs draft never states that rule. Two small wordings, ten runs in all, didn't fix it reliably. It's a live-pass check on a stronger model. |
