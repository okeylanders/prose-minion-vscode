# Epic: Next Prompt Joins the Optional Instructions (2.19, D9)

**Status:** Started 2026-12-09, after lanes A–E merged. **Branch:** `epic/workshop-optional-instructions-d9`, cut from `release/v2.19.0`. **Orchestrator:** `session_01UrwceuUECA9pfdWfkDKDBK`.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) (what the release reviewer reviews against).

## Slices

| # | Slice | Branch | Spec | State |
|---|---|---|---|---|
| 0 | ADR addenda: Next Prompt as the table's second entry | `sprint/optional-instructions-d9-00-adr` | [#45 D9](../../features/feature-workshop-drawings-in-replies/README.md#d9-next-prompt-becomes-the-tables-second-entry-okey-2026-12-09), [the seams note](../../archive/tech-debt/2026-12-09-next-prompt-as-optional-instruction.md) | Merged: #450 (`77ecb42`); [ADR 2026-12-09 D9](../../../docs/adr/2026-12-09-workshop-drawings.md#d9-amendment-okey-2026-12-09-next-prompt-is-the-tables-second-entry), [ADR 2026-12-04 N13](../../../docs/adr/2026-12-04-workshop-trailer-repair.md#n13-amendment-2026-12-09-the-setting-is-an-optional-instruction-set) |
| 1 | The fold: one entry, the four seams removed, the row under Advanced | `sprint/optional-instructions-d9-01-fold` | the addenda | Merged: #451 (`a779d73`) |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
| Seams note Q1 | The key | Moves to `proseMinion.workshop.instructions.nextPrompt`, **no migration** (no released build has the old key); the old key leaves the manifest. The kickoff's lean. A migration would be one `renamedSettingMigration.ts` entry. |
| Seams note Q2 | Off | Gains the table's one line (`next-prompt-off.md`), naming Conversation settings → Advanced → Next prompt suggestions. The kickoff's lean. |
| Seams note Q3 | The row | Conversation settings → Advanced, beside Drawings, by the table's row component. #75 had no in-app row to remove. The kickoff's lean. |
| Entry | Label | **Next prompt suggestions**, the seams note's name and the breakdown's existing section name, so the measured section keeps its name. |
| Entry | Order | After Drawings, so the assembled prompt order with both on is what it was. |
