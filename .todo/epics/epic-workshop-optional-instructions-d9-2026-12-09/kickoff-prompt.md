# Kickoff prompt: Next Prompt Joins the Optional Instructions (2.19, D9)

The 2.19 bundle orchestrator, 2026-12-09. Run it unattended. [The bundle's ground rules](../../releases/v2.19.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins. Release PRs are merged by Ada on APPROVED (Okey, 2026-12-09); send the orchestrator each PR and head.

---

**Spec:** [#45 D9](../../features/feature-workshop-drawings-in-replies/README.md#d9-next-prompt-becomes-the-tables-second-entry-okey-2026-12-09) (Okey, 2026-12-09: Next Prompt becomes `WORKSHOP_OPTIONAL_INSTRUCTIONS`' second entry) and [the seams note](../../archive/tech-debt/2026-12-09-next-prompt-as-optional-instruction.md), which lists the four hand-written seams to remove and the open questions. Read ADR 2026-12-09 (drawings, D8) and ADR 2026-12-04's 2026-12-09 addendum (Next Prompt), and the **Workshop Drawings** and **Workshop Recommended Next Prompt** sections of `AGENTS.md`.

**The point of the work:** prove D8's "just an entry". Whatever #75's behavior needs goes into the table, not into a special case. If the table can't express something #75 does, extend the table generally (with its sync test), never add a `nextPrompt` branch.

**Leans for the open questions** (sent to Okey; take them, record each in Defaults taken, and keep each a small change in case he answers otherwise):
1. **The key moves** to `proseMinion.workshop.instructions.nextPrompt`, with **no migration**: Next Prompt first ships in 2.19, so no released build has the old key. Remove the old key from the manifest.
2. **Off gains the table's one line** (that suggestions exist and where to turn them on), as drawings does.
3. **The row moves** to Conversation settings → Advanced, beside Drawings, drawn by the table's one component.

**Unchanged:** the default stays on (R5); a stray trailer while off is still dropped and counted; the ghost, Tab and Escape behave exactly as #75 shipped (its tests pass unchanged except where they name the setting key).

- **Slice 0:** the addenda (both ADRs), before code.
- **Slice 1:** the fold. `optionalInstructionsSync.test.ts` holds the new entry; no `nextPrompt`-specific code outside the table's readers (grep for it). Regenerate the help tables (the manifest changes); help and `AGENTS.md` updated. Screenshots of the Advanced tab with both rows, 760 and 1240 px. Close and archive the seams note; mark D9 done in the #45 note (tell the orchestrator you edited it).
- Release PR into `release/v2.19.0`; `live-pass.md`: toggle both rows, a mid-room change, the off line.

## Done

Both slices merged into the epic; the release PR APPROVED and merged by Ada; the seams note archived; D9 marked done; `live-pass.md` complete.
