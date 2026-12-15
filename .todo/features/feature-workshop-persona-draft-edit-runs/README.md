# A persona can start Proofread and Craft Flags on a file

**2.20** · Price correction merged into the epic in [#485](https://github.com/okeylanders/prose-minion-vscode/pull/485). Hold [#481](https://github.com/okeylanders/prose-minion-vscode/pull/481) for cancellation after closing Workshop. [Epic progress](../../epics/epic-workshop-draft-edit-runs-2026-12-15/README.md) · [Design review](../../releases/v2.20.0-design-review.md)

**Status:** **Decided** (Okey, 2026-12-10: "yes on #82's leans, all four"). P1–P11 stand, and Q1–Q4 are settled as leaned:
- **Q1:** flag only; no Fix on the card.
- **Q2:** both cards show an approximate price, so Proofread gains an estimate.
- **Q3:** the whole file by default, with the excerpt's lines as the alternative.
- **Q4:** a line on the writer's next message, not a reply of its own.

**In 2.20** (Okey, 2026-12-11: "put 82, 83 and 84 in 2.20").

**Priority:** Medium
**Size:** Medium. It needs a short ADR addendum to [ADR 2026-10-21](../../../docs/adr/2026-10-21-draft-edit-engine-and-document-write-back.md) (Draft Edit) and [ADR 2026-11-19](../../../docs/adr/2026-11-19-workshop-persona-tools.md) (Workshop Persona Tools). The parts are one reply trailer, one card, one port into Draft Edit's runs, and a grammar file with its sync test. No new engine.
**Index row:** 82

## The idea

> persona should be able to trigger proofread and craft flags on a file.

A writer talking with a persona about a chapter can be told "I'll run Craft Flags on it". The persona then starts the run on that file, and the flags land in the editor and Problems as if the writer had run the command. The persona can then discuss them with the writer.

## What exists today

- **Three editor commands start a Draft Edit run:** Proofread and Flag (`prose-minion.proofreadFlag`), Proofread and Fix (`prose-minion.proofreadFix`) and Craft Flags (`prose-minion.craftFlags`). Each runs on the active editor: its selection, or the whole file.
- **Each run is a held gesture** (PR #183 F-02). `begin(target, pass)` is taken synchronously when the editor is read, with the document's watch. Then comes `plan`, then `run` once, then `release` however the run ends. Nothing may be awaited between reading the editor and `begin`. The run watches its document from the version it read, and a closed document shows nothing.
- **Craft Flags always asks first.** It confirms with an approximate price, and the approved model is the model every call goes to (`CraftFlagsApproval`, PR #177 F-01). Its categories are `proseMinion.craftFlags.categories`: cliché, register, gesture and continuity, one request each. Over the chapter word bound, it reads a selection alone.
- **Proofread asks only for a long file** ("Proofread all N words of … That is K requests to your Proofread model."). It shows no price.
  - **Proofread and Fix** brings its safe fixes as Refactor Preview, or applies them at once, as `proseMinion.proofread.fixReview` says.
  - Tense and agreement are only ever flagged.
- **One door** (`boundaries.test.ts`). Only the runs (`DraftEditUseCase`, `CraftFlagsUseCase`) and `DraftEditApplier` reach `DocumentEditor` or `IssueAnnotator`, and no Workshop module reaches `DocumentEditor`.
- **A persona can already read the results.** `problems.read` (ADR 2026-11-19, `workshop/problems/`) lists one file's diagnostics, including Proofread's and Craft Flags', with their source, severity and a live quote. It is paged and read-only.
- **A persona can already ask, and the writer authorize, a paid run** on a card: Passage Search and Category Search (`WorkshopPaidSearchPlan`, the run slot, Estimate then Run on the same `planKey`; ADR 2026-11-20 D16–D21).

So the persona can already read flags. What's missing is the start, and the start belongs to the writer under two existing rules:
- Craft Flags never runs without a price the writer saw.
- Draft Edit's runs take a gesture from an editor.

## Leans

**P1. A persona asks; the writer presses Run.** The persona can't start a run by itself.
- A reply may end with one `<prose-minion-draft-edit-run>` trailer that names the pass (`proofread` or `craft-flags`) and the file.
- The trailer becomes a card in the thread with the file, the pass and its cost:
  - for Craft Flags, the same approximate price its confirmation shows;
  - for Proofread, the words and requests (Q2).
- **Run** is the writer's gesture, and the card's price is the confirmation. Nothing is sent before Run.

**P2. Flag only. Proofread and Fix stays the writer's command.** The persona can ask for Proofread and Flag or Craft Flags, never Proofread and Fix. Once Proofread's flags are in the editor, the writer has their quick fixes (*Replace with*, *Fix all*), which follow `fixReview` as today. This keeps every write the writer's. Q1 asks whether you want Fix on the card too.

**P3. Which file.** It can be `<group>excerpt</group>` (the excerpt's file, authorized the way Re-read from file authorizes it) or a configured file by group and path, resolved through `resolveConfiguredResource` as `problems.read` and `history.*` are. Never a free path. A pasted excerpt with no file has nothing to run on, so the frame is dropped with that reason. One file per request and one request per reply. Running on every file in a group is #81's batch, not this.

**P4. The whole file, or the excerpt's lines.**
- The run reads the whole file.
- When the room's excerpt is a verified editor selection of that file, the card offers its lines as the alternative, and the default is the whole file. Q3 asks.
- Craft Flags over its word bound is refused on the card with the command's own words. The writer can pick the lines instead.

**P5. Craft Flags' categories.**
- The persona may name a subset of the categories the writer has on. It can never turn on one the writer turned off, and a category outside the setting is dropped and counted.
- With none named, the run uses the setting, as the command does.
- The card lists them, and the price covers exactly those.

**P6. Run opens the file, then starts the run in the same turn.**
- Run opens the file in an editor beside the Workshop without taking focus, because the flags are for the writer to see and act on.
- Run then reads that editor and calls `begin` with nothing awaited between, as the commands do.
- Settings that a run reads at the gesture are read at Run: the spelling convention, word list, reasoning and categories.
- A document whose version moved between the price and Run is priced again, on the shared rule. A changed plan answers "price changed" and sends nothing.

**P7. One port into Draft Edit, never a reach around it.**
- The Workshop's handler calls a narrow port, `DraftEditRunStarter`. It is built in `extension.ts`, joins `CoreServices`, and wraps the same flow the commands use (`proofreadAndFlag` and `runCraftFlags`), with the card standing in for the confirmation.
- No Workshop module names `DocumentEditor`, `IssueAnnotator`, the applier or a use case. `boundaries.test.ts` gains the port and keeps the one-door rule.
- The command and the card share one function, so the two can't drift.

**P8. A run belongs to the document once it starts.**
- Like a command's run, it replaces that document's flags from its own pass (a whole-file run all of them, a lines run those it overlaps). It doesn't touch the other pass's flags.
- Closing the Workshop tab or replacing its room doesn't stop a run that has started, because the flags are the editor's.
- **Stop** on the card cancels the run, as the command's progress Cancel does.
- One run per card. The room's run slot holds it while it reads.

**P9. The persona hears back by counts, then reads with `problems.read`.**
- The card ends with the host's outcome, in the command's own words: flags by category, what was dropped, and the price when reported.
- The writer's next message to that persona carries one line naming the pass, the file and the counts, and saying `problems.read` lists them. It never carries the flags' text, and it doesn't start a reply by itself.
- Q4 asks whether finishing should start a persona reply instead, as a Passage Search delivery does.

**P10. Session state.** The card is an optional, exact turn field: the pass, the file by catalog key, the categories and the outcome counts. There is no `schemaVersion` bump, and it gets a before-the-field fixture. Status is derived (asked, running, done, stopped, refused); `running` belongs to the handler, never to the file. Transcript and export show one event line with counts.

**P11. Text and logs.** The trailer's grammar is a new `workshop-personas/draft-edit-run-capability.md`, held to the codec by a sync test, with every taught form decoding as written. Trailer outcomes gain a `draftEditRun` side with typed drop reasons. The help reference gets a section saying how to ask a persona to run them. Logs carry the pass, ids, counts and outcomes, never a path, a quote or a flag's text.

## Questions for Okey (all settled 2026-12-10, as leaned)

- **Q1. Fix too?** Lean: no. The persona asks for Proofread and Flag or Craft Flags, and fixing stays with the writer's quick fixes and command. Or should the card also offer Proofread and Fix, which opens Refactor Preview (or applies at once, per your setting)?
- **Q2. A price for Proofread?** Proofread's command shows words and requests, not a price. Lean: the card shows an approximate price for both passes, which means adding an estimate to Proofread. Or keep Proofread's card to words and requests, as its command does?
- **Q3. Lines or the whole file?** Lean: the whole file by default, with the excerpt's lines as the alternative when the excerpt is a selection of that file. Or the whole file only?
- **Q4. When it finishes:** lean, a line on your next message and nothing more. Or should the finished run start the persona's reply about what it found?

## Related

- [The Draft Edit / Proofread note](../feature-proofread/README.md).
- #81, [a datastore for each file](../feature-file-datastore/README.md): a batch over many files belongs there, and a Craft Flags run could be one of its saved reports later.
- [ADR 2026-11-20: Passage Search](../../../docs/adr/2026-11-20-passage-search.md) D16–D21, the ask-then-Run card this follows.
