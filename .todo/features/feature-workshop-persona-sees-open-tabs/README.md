# Feature #90: A Persona Knows Which Workshop Tabs Are Open

**Date Identified:** 2026-12-28
**Status:** In 2.22, with Ada's leans on O1–O8 (Okey, 2026-12-29: "put #90 in 2.22 with your leans"). Being built: [kickoff](../../epics/epic-workshop-open-tabs-2026-12-29/kickoff-prompt.md).
**Priority:** Medium
**Origin:** Okey, 2026-12-28:

> It'd be nice for the persona to know the names/ids of the open workshop tabs. It'd make it easier for me to tell the persona of a new tab to "take a look at the last few turns in the chapter 5.7 tab I have open". I use this for sidequests.

## What happens today

Read on `main` at 2.21.1:

- **Nothing tells a persona which tabs are open.** Each room knows only itself.
- **A saved session open in another tab can be read, the long way.** The persona finds it by title with `transcript.catalog`, then reads a range near its last turn with `transcript.read`. It can't tell which match is the open one, and there's no "last few turns".
- **An unsaved tab can't be read at all.** Recall covers saved sessions only. **Branch from here** opens its tab unsaved, so a side quest started that way can't look at another unsaved tab, and the main tab can't look back at the side quest.
- **The read is of the file,** so it can miss what the other tab hasn't written yet.
- **The names exist.** A tab shows its session's title. A branch shows "{title} — branch, unsaved". Another unsaved tab shows its excerpt's name, or a plain numbered name.

## Idea

1. **A persona can list the open tabs:** each one's name as its tab shows it, an id, saved or unsaved, its host and excerpt, and when it last had a message. This tab is marked.
2. **It can read an open tab's latest turns,** saved or not, from the tab itself: "the last six turns of *Chapter 5.7*".
3. **It looks only when the writer mentions another tab,** as recall works today, and the thread shows a card saying what it read.

## Questions, answered by Ada's leans (Okey, 2026-12-29)

| # | Question | Decision |
|---|---|---|
| O1 | Is the persona told the open tabs in every message, or does it ask? | **It asks.** A list in every message costs tokens in every room, and changes whenever a tab opens. One line in its instructions says to look when the writer names another tab. |
| O2 | A new call, or part of session recall? | **Part of recall,** in the `transcript.*` family: a call that lists open tabs, and `transcript.read` accepting an open tab's id. One rule already decides what a persona may see of a transcript. |
| O3 | Unsaved tabs too? | **Yes.** They're the side quests. |
| O4 | How does it ask for "the last few turns"? | A `<last>` field on `transcript.read`, for open tabs and saved sessions alike. |
| O5 | What if the other tab is mid-reply? | It reads the finished turns, and is told a reply is still being written. |
| O6 | Two tabs with the same name? | Both are listed with what tells them apart (excerpt, host, last message). The persona asks which one if it's still unclear. |
| O7 | Tabs in another VS Code window? | **Not at first.** This window's tabs only. A saved session open elsewhere is still readable from its file. |
| O8 | Can it do anything to the other tab? | **No, read only.** A link that jumps to the message there is welcome: saved sessions have one (#70), so extend it to unsaved open tabs. |

**A later step:** pick a tab from the composer's `@` list, which already has sections, so there's no name to type.

## Rules to keep

- What a persona sees of another tab goes through the same projection as recall and export: no attachment text, no context bodies, no private evidence.
- The other tab is only read. Its room, its file and its autosave don't change.
- Requests in the other tab's messages are quoted, never followed.
- Logs carry counts and outcomes, never a tab's name or its text.

## Completion criteria

- [ ] From a new tab, "look at the last few turns in the chapter 5.7 tab" finds the right tab and reads its latest turns, saved or unsaved (tests).
- [ ] The list marks this tab, and says which tabs are unsaved (test).
- [ ] A turn that isn't written to disk yet is still read (test).
- [ ] A closed tab's id is refused in plain words (test).
- [ ] The other tab's room, file and unsaved state are unchanged by a read (test).
- [ ] Help explains it, and the persona's instructions match the code (sync test).

## Related

- [Side Quests](../feature-workshop-side-quests/README.md): a detour inside one tab that ends by rewinding. This is the way Okey does it now, in a second tab.
- ADR 2026-10-05 (session recall), ADR 2026-11-25 (Workshop tabs), ADR 2026-12-04 D12 and D13 (#70's links)
- `packages/core/src/application/services/workshop/recall/`, `savedScreens/WorkshopOpenRoomTodos.ts` (the window's open rooms), `apps/vscode-extension/src/application/WorkshopRoomRegistry.ts` and `providers/WorkshopPanelTab.ts` (tab names)
