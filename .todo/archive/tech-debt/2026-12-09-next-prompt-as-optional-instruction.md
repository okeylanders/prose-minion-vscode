# Next Prompt Suggestions as the Optional Instructions' Second Entry

**Date Identified**: 2026-12-09
**Status**: **Resolved** 2026-12-09 in 2.19 by [drawings D9](../../features/feature-workshop-drawings-in-replies/README.md#d9-next-prompt-becomes-the-tables-second-entry-okey-2026-12-09) ([epic](../../epics/epic-workshop-optional-instructions-d9-2026-12-09/README.md); [ADR 2026-12-09 D9](../../../docs/adr/2026-12-09-workshop-drawings.md#d9-amendment-okey-2026-12-09-next-prompt-is-the-tables-second-entry)). Archived 2026-12-09.
**Priority**: Low
**Estimated Effort**: Small (a table entry, a setting rename with its migration, and the tests that hold the table)

Two 2.19 lanes each added a persona prompt section the writer can turn off: lane C's Next Prompt suggestions (#435) and lane D's drawings (#442). Drawings went in through a closed table, `WORKSHOP_OPTIONAL_INSTRUCTIONS` ([ADR 2026-12-09](../../../docs/adr/2026-12-09-workshop-drawings.md) D8). Its whole purpose is that the next such set is a new entry, not a second path. Next Prompt landed first, with a path of its own. They stay separate while #442 merges. Okey has decided Next Prompt joins the table ([D9 in the #45 note](../../features/feature-workshop-drawings-in-replies/README.md#d9-next-prompt-becomes-the-tables-second-entry-okey-2026-12-09)) as the last item of the 2.19 bundle, once lanes A–E have merged into `release/v2.19.0`. This note keeps what that work will need: the seams to remove and the questions to settle.

## Problem

Next Prompt repeats, by hand, what the table does for each entry:

- **Its own boolean:** `proseMinion.workshop.nextPrompt.suggestions`, read by `WorkshopConversationSettingsService.nextPromptOpen` (`WORKSHOP_NEXT_PROMPT_SUGGESTIONS_SETTING`).
- **Its own binding:** `AssistantToolService.setWorkshopNextPromptGrammar`, wired in `extension.ts`.
- **Its own branch in the prompt assembly:** `options.nextPrompt` in `workshopPersonas.ts`, and `WORKSHOP_NEXT_PROMPT_PROMPT_PATH` listed by hand in `WorkshopPersonaSystemPrompt.ts`, both the tool-use paths and the breakdown names.
- **Its own rebuild key:** `nextPrompt` in `WorkshopPromptedGrammars`, and `affects(workshopNextPromptKey)` in `MessageHandler`'s watcher.

The merge kept both, side by side, in each of those places. Every new optional set grows that same seam twice.

## The Work (D9)

Make Next Prompt an entry in `WORKSHOP_OPTIONAL_INSTRUCTIONS`:

- id `nextPrompt`, label "Next prompt suggestions", default `true` (today only an explicit `false` turns it off);
- `onPaths` is today's prompt file, plus an `offPath` holding one line that names the row;
- its help section.

Then delete the four hand-written seams above.

**Open questions for D9** (D9 already settles that the default stays on and that a rename must be deliberate):

1. **The setting key moves** to `proseMinion.workshop.instructions.nextPrompt`. Breaking changes are free before v1.0, but a released 2.19 setting would want the app's rename migration (`renamedSettingMigration.ts`, as `helperDrafts` had).
2. **Off would gain one line** (the table's rule), where today it adds nothing. A persona could then say the row exists.
3. **Its row would move** to Conversation settings → Advanced, beside Drawings, from wherever lane C put it.

## Related Files

- `packages/core/src/shared/constants/workshopOptionalInstructions.ts` (the table)
- `packages/core/src/application/services/workshop/WorkshopConversationSettingsService.ts`
- `packages/core/src/application/services/workshop/WorkshopPromptedGrammars.ts`
- `packages/core/src/infrastructure/api/services/analysis/AssistantToolService.ts`
- `packages/core/src/infrastructure/api/services/analysis/WorkshopPersonaSystemPrompt.ts`
- `packages/core/src/shared/constants/workshopPersonas.ts`
- `packages/core/src/application/handlers/MessageHandler.ts`
- `apps/vscode-extension/src/extension.ts`
- `packages/core/src/__tests__/architecture/optionalInstructionsSync.test.ts`

## Completion Criteria

- D9 is done: one entry, no `nextPrompt`-specific code outside the table's readers, `optionalInstructionsSync.test.ts` holding the entry, and the old key migrated or dropped as Okey decides.

## Resolution (2026-12-09)

- One entry, `nextPrompt` ("Next prompt suggestions", default on, `next-prompt.md` on, `next-prompt-off.md` off); the table needed no new field.
- Q1: the key moved to `proseMinion.workshop.instructions.nextPrompt` with **no migration** (no released build had the old key); the old key left the manifest.
- Q2: off gained the table's one line. Q3: the row is the Advanced tab's, beside Drawings (#75 had no in-app row).
- All four seams removed; `nextPromptPromptSync.test.ts` greps the source for any of them.
