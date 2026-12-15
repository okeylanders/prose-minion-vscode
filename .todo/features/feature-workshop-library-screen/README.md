# A screen for everything Prose Minion has kept: saved reports first, then a curated, narrated library of the project folder

**Status:** New idea (Okey, 2026-12-15). Filed with leans L1–L8. A Fable design pass has been asked for (both phases, both placements), and Okey decides the placement after seeing it. Not bundled.
**Priority:** Medium
**Size:**
- **Phase 1 (saved reports on a screen):** small to medium. #81 (2.20) already has the store, its per-file list and the private reads, so this is a tab over them.
- **Phase 2 (the project library):** medium to large. It needs a short ADR: a deterministic index of the project folder, plus an on-demand, priced narration.

**Index row:** 86

## The idea

Okey, 2026-12-15:

> do you think we might want a screen like todos, reactions, etc under the session menu for "Saved Reports" or "Data Store ( that may be vague )" that shows a larger screen with all the reports and entries saved? It'd also be expandable to provide "narrated/curated" exploration of the entire prose minion project folder as the data store. We could start with the saved reports. Do you wanna have fable design it with a phase 2 design that handles the narrated/currated exploration of the entire PM project folder? I haven't decided yet if it should be a tab in the todos/bookmarks/reactions modal or not.. It kinda makes sense there, but then a dedicated screen might give more flexibilty but it makes sense to keep it the existing modal as that does kinda explore all the session data.

## What exists

- **The saved-items screen** (2.18, ADR 2026-12-04 D9). One modal with three tabs: Bookmarks, To-dos and Reactions (`savedScreens/WorkshopSavedScreenTabs.tsx`, `useWorkshopSavedScreen`).
  - Each sessions-menu item opens it on its own tab.
  - It is built on the full tabs' shared `SavedItemBrowserModal` and `SavedItemRow`, with date buckets.
  - Everything in it today comes from saved sessions.
- **Saved reports (#81, 2.20, in review as #494).** One store, one folder per manuscript file (`prose-minion/reports/files/<slug>-<hash>/`), every version kept and marked current or earlier by SHA-256.
  - The writer's list opens over the Assistant from a count beside the file name: one file at a time. Its design is `../feature-file-datastore/design.html`.
  - Personas read the store through the private `reports.*` reads.
  - The dictionary history is readable through `dictionary.history` and `dictionary.entry`.
- **What else lives in `prose-minion/`:**
  - `sessions/` (with image `assets/`);
  - `memory/` (project memory);
  - `history/` (the dictionary history);
  - `reports/` (saved reports, and dated report exports);
  - `boards/` (Lightbox boards, per source file);
  - `lenses/` (Lexical Gravity);
  - `exports/` and `recovery/`;
  - `pinned-context.json`.

  Each has its own store and rules. Nothing shows them together.

## Leans

**L1. Phase 1 is a fourth tab, "Reports", in the saved-items screen,** with a sessions-menu item "Saved reports".
- The screen's job is already "what you've kept", and a tab reuses its chrome, search, date buckets and keyboard behaviour.
- The tab lists every saved report across the project:
  - grouped by file by default, with by-date and by-tool views;
  - each report marked current or from an earlier version;
  - Open, Delete, and Open file.
- #81's per-file list over the Assistant stays: it's the in-context view, and this tab is the whole-project view.

**L2. Phase 2 grows that screen into a project "Library", rather than adding a second screen.** Okey's reasoning is right: the screen already explores what Prose Minion keeps. The design should test whether a modal has room for:
- a section list (Sessions, Bookmarks, To-dos, Reactions, Reports, Memory, Dictionary, Boards, Lenses);
- a "by file" view.

If it doesn't, the Library opens as a full tab like the Lightbox, and the menu items open it at the right section. **The Fable pass mocks both placements and recommends one;** Okey decides.

**L3. "By file" is phase 2's spine: a file's dossier.** #81 keys everything by manuscript file, so "everything Prose Minion knows about chapter 6.13" is one view:
- its saved reports;
- the sessions that read it, with their bookmarks and to-dos;
- the memory notes that cite it;
- its Lightbox boards;
- the dictionary lookups made from it.

All of it is gathered deterministically by host code, with no model call.

**L4. "Narrated" means on demand, priced, and grounded.** A **Narrate** button on a file's dossier, or the project overview, asks the helper model (or a chosen persona) for a short guided overview of what's there.
- It shows the price first and cites the items it drew on, as links into the Library.
- It never runs on its own, it reads only what the dossier lists, and private instrument conversations stay out.
- It could also save as a report on the file (#81's store).

**L5. "Curated"** means the host's ranking and grouping: newest first, current before earlier versions, and by kind. It stays deterministic and testable, with no model involved (Okey's own rule: deterministic for indexing, models for synthesis).

**L6. Names.** Not "Data Store": it's vague, and it names the mechanism, not what the writer sees. Phase 1's tab is "Reports", and its menu item "Saved reports" (the persona-facing name #81 settled). For phase 2: "Library", or "Project library".

**L7. Privacy and logs, as everywhere:** private instrument turns stay out; logs carry counts and kinds, never titles, paths, report text or looked-up words; demo text is *Alice*.

**L8. Order.**
- Design now, both phases.
- Build phase 1 after #494 merges. It can join 2.20 as a small follow-up slice, if Okey wants, or open 2.21.
- Phase 2 later, ADR first.

## Questions for Okey (after the design)

- **Q1.** Placement: a tab in the existing screen (lean), or a dedicated screen or full tab?
- **Q2.** Phase 1 in 2.20 (a small follow-up to #81), or in 2.21?
- **Q3.** Phase 2's narration: the helper model (cheap), or a persona of the writer's choice (richer, pricier)?

## Related

- [#81 saved reports](../feature-file-datastore/README.md) and its [design](../feature-file-datastore/design.html).
- The 2.18 saved-screens epic (`.todo/epics/epic-workshop-saved-screens-2026-12-04/`): [To-dos screen](../feature-workshop-todos-screen/README.md), [Reactions screen](../feature-workshop-reactions-screen/README.md).
- #1, [research agent](../feature-workshop-research-agent/README.md): a natural reader of a file's dossier.
