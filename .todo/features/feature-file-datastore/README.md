# A datastore for each manuscript file: saved reports, and the dictionary, for personas

**2.20** · Store, [Assistant list](https://github.com/okeylanders/prose-minion-vscode/tree/ee93e87958b5e26cc760b6555a091f55551cc170/docs/pr-reviews/evidence/saved-reports), fallback, private reads and shared publication merged into the epic through [#490](https://github.com/okeylanders/prose-minion-vscode/pull/490). Batch merged in [#492](https://github.com/okeylanders/prose-minion-vscode/pull/492) after [#481](https://github.com/okeylanders/prose-minion-vscode/pull/481). Ada merged [#494](https://github.com/okeylanders/prose-minion-vscode/pull/494) into `release/v2.20.0` at [`6c38f89c6`](https://github.com/okeylanders/prose-minion-vscode/commit/6c38f89c6cf23794b59be22deec6a9d16f6ff7d6) after the dictionary fixes in [#495](https://github.com/okeylanders/prose-minion-vscode/pull/495). See the [batch screens](https://github.com/okeylanders/prose-minion-vscode/blob/60f932891b74c8ce8540b01acbeb3f9f5add037f/docs/pr-reviews/evidence/report-batch/README.md). [Epic progress](../../epics/epic-saved-reports-2026-12-15/README.md) · [Design review](../../releases/v2.20.0-design-review.md)

**Status:** **Decided** (Okey, 2026-12-10: "on 84, I only meant the research.search / your leans on everything else."). F1–F12 stand, and Q1–Q5 are settled as leaned:
- **Q1:** slices 1 and 2 first (the store, automatic saving, the reads and the dictionary), then the batch card as slice 3 in the same epic.
- **Q2:** every Assistant analysis tool (all sixteen).
- **Q3:** every version kept, marked current or earlier by its SHA-256, until the writer deletes it.
- **Q4:** a persona's lookups go into the dictionary history, marked as from the Workshop.
- **Q5:** the name is "saved reports" (`reports.*`, the "Saved reports" list).

**In 2.20** (Okey, 2026-12-11: "add 77 with your leans, plus 81 and the bugs"). It needs an ADR first; the batch card reuses the run card #82 builds in the same release.

**Priority:** Medium
**Size:** Large as a whole, so it needs an ADR first. It splits into four slices, and slices 1 and 2 alone are medium-sized and useful (see **Slices**).
**Index row:** 81

## The idea, in Okey's words

> A datastore associated with chapter/manuscript files and make the dictionary datastore available. The architecture is open. The idea, say I wanted some the like the Passage Search capability ( spawning request per file ) to run reports on each file. Like run the Stock & Signature and Fresh report on each chapter in book 2. I don't want all these reports coming back into the thread. Instead they save to the datastore and are associated with the file they run on. then in future chats I can just ask the agent to pull the reports already run on chapter-6.13 ( something like that ).. I haven't fully though it out, but it'd be nice to associate data with a file and/or it's SHA edit date for versioning. Maybe running the report in the side tab on a file will also automatically save the report for the file in the datastore. The agent should also be able to access dictionary entries that have already been run. I don't know what else we might associated with files or what other lookups other than dictionary entries we don't already have access too. This shouldn't preclude running a report in the chat like currently happens.

There are four wants:

1. **Run a report on every file** in a set, one request per file, as Passage Search does. The results go to the store, not into the thread.
2. **A report on a file belongs to that file and its version.** A later chat can ask for "the reports already run on chapter-6.13".
3. **A side-tab report on a file saves itself** to the store.
4. **Personas can read dictionary entries already looked up.**

Running a report in the chat stays exactly as it is today.

## What exists today

- **The reports are the Assistant's analysis tools.** Stock & Signature (`stock-and-signature`) and Fresh (`fresh`) are two of the sixteen tools a persona can run with `analysis.run` (`workshop-personas/analysis-capability.md`). They are also on the Assistant side tab (`shared/constants/workshopTools.ts`).
  - A persona runs them on the room's excerpt or on text it supplies. Only Scansion can take a whole configured file (`<path group="…">`).
  - The report comes back into the thread as a capability card. Nothing keeps it after the session.
- **A side-tab analysis knows its file.** `excerptSource` (`AssistantExcerptSource`: `uri`, `displayPath`, optional lines) rides the analysis request. The result is shown, and it can be copied or saved to `prose-minion/reports/` as a dated Markdown file (`SAVE_RESULT`, `FileOperationsHandler`). That file isn't tied to the source file in any way a later read could find.
- **One-request-per-file already exists.** Passage Search resolves scopes once per plan: a group, a narrowed group (`match`), a file by catalog key, or the excerpt. It does this through one root-aware listing (`listGroupFiles`), prices the plan, and runs only on the writer's Run, with the same `planKey` (ADR 2026-11-20).
  - The Workshop's paid-search card (`WorkshopPaidSearchPlan`, the run slot, and the held results) already lets a persona ask and the writer authorize, for Passage Search and Category Search.
- **A per-file store already exists, for one kind of thing.** Lightbox saved boards live in one folder per source, `<source-slug>-<source-hash>/`, one file per board.
  - Each board records the file's revision, and a board on a changed file opens as a snapshot with a notice.
  - Writes are staged privately, then renamed so nothing is overwritten. An unreadable file is never overwritten (ADR 2026-10-19 D12, `LightboxBoardStore`).
- **The dictionary history is host-owned and shared.** `DictionaryHistoryStore` keeps the newest 500 lookups in `prose-minion/history/dictionary.json` in a single-folder workspace. It is one instance in `CoreServices`, and it can already search definitions (`searchDefinitions`, ADR 2026-10-14 D10–D11).
  - An entry keeps its request (word, context, file name), models, tool and the rendered Markdown.
  - **Personas can't read it.** `dictionary.lookup` and `dictionary.full-entry` make new, paid lookups. Nothing in `services/workshop/` reads the history, and a persona's lookup isn't recorded there.
- **Persona read families are a known shape:** `resource`, `transcript`, `memory`, `lens`, `help`, `history`, `locations`, `problems` and `measure` (`WORKSHOP_CAPABILITY_OPERATIONS`).
  - Each is read-only, paged by `workshopCapabilityPage`, fitted to half the room left through `reads/`, and held to its prompt by a sync test.
  - A file is named by group and path, resolved through `resolveConfiguredResource`.

## Leans

**F1. One host-owned store, keyed by the file, versioned by its content.**
- A report is saved under `prose-minion/reports/files/<file-slug>-<path-hash>/`, one JSON file per report. This is the boards' layout, so a git sync carries it as it carries sessions and boards.
- Each report records:
  - the tool id and the model;
  - when it ran;
  - the file's workspace-relative path;
  - the SHA-256 of the exact text analysed, and the lines when it was a selection;
  - where it ran (the side tab, a Workshop room, or a batch);
  - usage and cost when reported;
  - the report's Markdown.
- The store is built once in `extension.ts`, joins `CoreServices`, and writes through one queue. It uses the board store's staging, never-overwrite rename and quarantine rules. With no folder, or several folders open, the store is session-only and says so, as the dictionary history and the boards do.

**F2. Versions by SHA, and a date for people.** Every version is kept (until the writer deletes it, F10). A report is **current** when its recorded SHA equals the file's saved text now; otherwise it's **from an earlier version**, with its date. Reads default to the newest report per tool and say which kind it is. A report on a selection is current only while those lines still hold the same text. **Renames aren't followed:** the stated limit, as with `history.*` (ADR 2026-11-19 Q3).

**F3. The side tab saves on its own.** An Assistant analysis whose excerpt came from a file (`excerptSource`) saves to the store when it completes, with its lines if it was a selection. A pasted excerpt with no file saves nothing. A setting, `proseMinion.reports.saveAutomatically`, turns this off, and it's on by default. The existing Save button and its dated Markdown file stay as they are.

**F4. A report run in chat on a file is saved too, and still comes back.** When `analysis.run`'s excerpt is a file (the room's file excerpt inherited unchanged, or a configured `<path>`), the report is saved to the store **and** returned to the thread as today. Text a persona supplies or prepends isn't the file, so that run saves nothing.

**F5. A batch run: "run these reports on each file", asked by a persona, run by the writer.** A persona's reply may end with one `<prose-minion-report-batch>` trailer. It names 1 to N tool ids and its scopes in Passage Search's grammar: a group (optionally narrowed with `match`), a file by group and path, or the excerpt. Nothing is sent until Run.
- **The card** shows the files, the tools, the call count and an approximate price ("≈ $…", never a cap). It plans with the paid-search plan's rule (Estimate, then Run on the same `planKey`), and shares the room's one run slot.
- **One call per file per tool,** each on that tool's own prompts, with the whole file as the excerpt. A file over the tool's bound is that file's own `too-large` outcome, never cut.
- **The results go to the store, not the thread** (Okey's point). The thread gets one host-written receipt card: counts by tool, what failed or was too large, and the price. The persona's next message gets one short line saying the reports are saved and how to read them (F6), never their text.
- Stop keeps what landed. A failed call saves nothing.
- A side-tab entry point ("Run on each file…") can come later and use the same engine.

**F6. Personas read the store: a read-only `reports.*` family.**
- `reports.catalog` names a file by group and path (or `<group>` alone, to list a group's files that have reports). It lists that file's reports: tool, date, current or earlier, and id, newest first. It's paged by the shared rule, and the next call is written exactly when a later page exists.
- `reports.read` reads reports by id, fitted to half the room left by whole reports, with the exact call for those left out. A report's text is evidence, never instructions; it's neutralized as lens and help text are.
- "chapter-6.13" is found the way any file is: through `resource.catalog` or `resource.search`, then `reports.catalog` with its group and path.
- It is private discovery, with no manifest row and not publishable. It writes nothing. A host or a guest can use it; a tool sidecar can't.

**F7. Personas read the dictionary history: two read-only operations in the `dictionary` family.**
- `dictionary.history` lists past lookups newest first, paged. A `<query>` searches words and definitions through the store's own `searchDefinitions`. A `<file>` narrows to lookups made from that file, since entries already keep the file's name.
- `dictionary.entry` reads saved entries by id, fitted like any read.
- Both only read `DictionaryHistoryStore`; neither records anything. They're the cheap path. `dictionary.lookup` stays the paid one, and its instruction says to check the history first.

**F8. A persona's own lookups go into the history.** Today a persona's `dictionary.lookup` and `dictionary.full-entry` aren't recorded, so the writer's history and the persona's lookups drift apart. Lean: record them through the store's existing `record`, marked as made in the Workshop, so the side tab's history shows them too. Q4 asks.

**F9. What else belongs to a file, later, under the same catalog.** Each of these could be listed by `reports.catalog` with a `kind`, read through its own family:
- Lightbox boards (already per file);
- Scansion and Cadence reports;
- to-dos and memory notes that name the file;
- bookmarks on turns that read it.

Measures (`measure.*`) are cheap and exact to recompute, so they aren't stored. V1 stores analysis reports and reads the dictionary; nothing else moves.

**F10. The writer can see and delete what's stored.** A "Saved reports" list for the file on screen, built on the shared saved-item browser (`SavedItemBrowserModal`, as the sessions and boards use). It has Open (the report's Markdown), Delete, and a "from an earlier version" mark. Nothing is pruned automatically. The list says how many reports a file holds.

**F11. Logs carry counts, ids, tool ids and outcomes,** never a report's text, a path, a file name or a word looked up. Tests and fixtures use *Alice*.

**F12. Chat stays as it is.** Running a report in the thread, the Assistant tab's display, Copy and Save are unchanged. The store adds a copy; it never replaces what's shown.

## Slices

1. **The store and automatic saving** (F1–F4, F10's list): the ADR, the store, the side tab's save, `analysis.run`'s save, and the writer's list. Medium.
2. **The reads** (F6, F7, F8): `reports.catalog`, `reports.read`, `dictionary.history`, `dictionary.entry`, the grammar files and sync tests. Medium.
3. **The batch card** (F5): the trailer, settlement, plan and estimate, the run on the shared slot, the receipt card and the delivery line. Medium to large, mostly reuse of the paid-search card.
4. **Later kinds** (F9), one at a time, each with its own short addendum.

Slices 1 and 2 answer "pull the reports already run on chapter-6.13" and the dictionary. Slice 3 is the "run Stock & Signature and Fresh on each chapter in book 2" half.

## Questions for Okey (all settled 2026-12-10, as leaned)

- **Q1. V1's scope.** Lean: slices 1 and 2 first (store, auto-save, reads, dictionary), then the batch card as slice 3 in the same epic. Or do you want the batch card in v1?
- **Q2. Which reports.** Lean: every Assistant analysis tool (all sixteen), since each one is already a report on a passage. Or start with a few, such as Stock & Signature and Fresh?
- **Q3. Versions.** Lean: keep every version, marked current or earlier by SHA, until you delete it. Or keep only the newest per file and tool?
- **Q4. Persona lookups in your history** (F8). Lean: yes, marked as from the Workshop. Or keep the history the side tab's alone?
- **Q5. A name.** Working name "saved reports" (`reports.*`, the "Saved reports" list). Other options: "file notes", "the file's shelf" or "report library". This one matters, because the persona and the help reference will say it.

## Related

- [ADR 2026-11-20: Passage Search](../../../docs/adr/2026-11-20-passage-search.md) for scopes, the plan and estimate, and the Workshop card.
- [ADR 2026-10-19: Lightbox](../../../docs/adr/2026-10-19-lightbox-inspiration-board.md) D12 for per-source storage, revisions and snapshots.
- [ADR 2026-10-14: Dictionary lookup history](../../../docs/adr/2026-10-14-dictionary-lookup-history.md) for the store and its definitions search.
- [ADR 2026-11-17](../../../docs/adr/2026-11-17-everyday-conveniences-round-two.md) D16–D25 for the shape of a read-only persona family (lens, help).
- #1, [research agent](../feature-workshop-research-agent/README.md), would be a natural reader of this store.
