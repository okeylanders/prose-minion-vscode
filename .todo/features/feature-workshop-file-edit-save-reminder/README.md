# Feature #76: "Applied" Asks the Writer to Save, Instead of Saying "Not Saved Yet"

**Date Identified:** 2026-12-08
**Status:** **Words decided** (Okey, 2026-12-08: "I agree with your proposed words"): S1–S3 as written. **Into 2.18** (Okey, 2026-12-08: "go ahead and do the save wording now"), built on `fix/76-file-edit-save-wording` as [PR #422](https://github.com/okeylanders/prose-minion-vscode/pull/422). **Merged** into `release/v2.18.0` 2026-12-08 (`bb75837`), approved at `9817eb5` with no findings. An older edge it found (a stored reason after an applied line) is in [tech debt](../../tech-debt/2026-12-08-file-edit-card-reason-after-applied.md). Small (three strings and the tests that quote them); no ADR.
**Priority:** Low to Medium (Okey sees it in daily use)
**Origin:** Okey, 2026-12-08, with a screenshot of an applied card on `Drafts/chapter-5.9.md`: "The message here says '... not saved yet' even after I save the file. It doesn't have to detect, we could just change the message: be sure to save the open file. That'd be simple. Unless detection is really easy."

## The problem

After Apply, a persona file edit's card reads **"Applied. The file is not saved yet."** It is true when Apply lands: Persona File Edits never saves for the writer (ADR 2026-11-05; AGENTS.md, "Nothing is saved for the writer"). But the card never changes, so after the writer saves, it still says "not saved yet", which is now false.

## What exists (checked on `release/v2.18.0`)

- **One words table.** `shared/constants/workshopFileEditWords.ts`, `WORKSHOP_FILE_EDIT_STATE_WORDS`, holds the line:
  - `applied`: "Applied. The file is not saved yet."
  - `partial`: "Some of the changes were applied; the rest were not. The file is not saved yet."
  - `WORKSHOP_FILE_EDIT_PARTIAL_UNCERTAIN_WORDS`: "…Check the file before asking again. The file is not saved yet."
- **The card derives its line at render** through `workshopFileEditCardWords(state, reason, outcomes)`, the table the host's `fileEditCopy.ts` shares. Nothing stores the sentence on the turn, so a wording change reaches cards already in saved sessions too.
- **Apply reveals the file** after it lands (`ProjectFileEditGateway.reveal`), so the edited file is open in an editor when the card says it.
- **Nothing in core hears a save.** `DocumentEditor` (the port) has no save or dirty signal. Only the adapter's Lightbox command reads `isDirty`, once, at a gesture.

## Is detection easy? No

Telling the card the file was saved would need:
- a new port member (a save event, or a dirty query) with a VS Code implementation;
- a per-room watch on every applied card's document;
- a rule for what "saved" means when the writer edits further, undoes the change, or closes the editor without saving;
- an answer for a save made while the Workshop tab was closed or the window reloaded.

That's a small feature with its own edge cases, for one sentence. The wording change gives the writer the same help without any of it.

## Leans S1–S3 (Ada's; decided by Okey, 2026-12-08)

| # | Question | Lean |
|---|---|---|
| S1 | Detect or reword? | **Reword only**, as Okey suggested. No new port, no watch. |
| S2 | The words | An instruction that stays true after the save, in the table's voice:<br>• `applied`: "Applied in the editor. Save the file to keep the change."<br>• `partial`: "Some of the changes were applied in the editor; the rest were not. Save the file to keep them."<br>• uncertain partial: "Some of the changes were applied in the editor; for the others, it is not known whether they landed. Check the file before asking again, and save it to keep what landed." |
| S3 | Where else? | Only those three strings. Tests that quote them (`WorkshopFileEditHandler.test.ts`, `ProjectFileEditGateway.test.ts`, `fileEditFixtures.ts`) change with them. Historical review docs and probes under `docs/pr-reviews/` stay as written. No help section quotes the old words (checked); if the Persona File Edits help describes Apply, add one sentence: "Apply changes the file in the editor; save it to keep the change." |

## Open questions

1. ~~**2.18 or 2.19?**~~ **2.18** (Okey, 2026-12-08), the way #421 went in.

## Completion criteria

- [ ] The three lines read as S2 (or Okey's words), and every test that quotes them is updated.
- [ ] A card applied before the change reads the new line after a reload (the line is derived; a test pins it).
- [ ] The help sentence is added where the Persona File Edits help describes Apply.

## Related files

- `packages/core/src/shared/constants/workshopFileEditWords.ts`
- `packages/core/src/application/services/fileEdits/fileEditCopy.ts`
- `packages/core/src/application/services/fileEdits/ProjectFileEditGateway.ts` (the reveal)
- `packages/core/src/__tests__/application/handlers/domain/workshop/WorkshopFileEditHandler.test.ts`
- `packages/core/src/__tests__/application/services/fileEdits/ProjectFileEditGateway.test.ts`
- `packages/core/src/__tests__/application/services/workshop/fileEdits/fileEditFixtures.ts`
- `packages/core/resources/help/` (the Persona File Edits section)
