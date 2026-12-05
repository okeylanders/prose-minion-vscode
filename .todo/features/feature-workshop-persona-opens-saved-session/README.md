# Feature #70: A Persona Opens a Saved Session in a New Tab, at a Message

**Date Identified:** 2026-12-04
**Status:** Built in the 2.18 bundle's lane B (`epic/workshop-trailer-repair`, slice 4, PR #416, merge `8940270`; ADR 2026-12-04 D12, D13); in `release/v2.18.0` through release PR #417 (merge 4cf5e96). Small to medium. O1–O5 decided as written (Okey, 2026-12-04). Builds on round three's slice 12 (`<prose-minion-go-to-turn>`, now in `release/v2.18.0`).
**Epic:** [epic-workshop-trailer-repair-2026-12-04](../../epics/epic-workshop-trailer-repair-2026-12-04/README.md) (2.18 bundle, 2026-12-04).
**Leans decided (Okey, 2026-12-04):** "yes on all": O2, O3, O4 and O5 as written below.
**Priority:** Medium
**Origin:** Okey, 2026-12-04: "Persona can launch a new tab opening a prior session + navigate to bubble if desired."

## What exists (checked on `release/v2.18.0`)

- **A persona can already point at a message in the open room.** Round three's slice 12 added the `<prose-minion-go-to-turn>` trailer, which takes a `current@{roomId}/{turnId}` ref copied from a search result. The reply gets a Go to message control, and the room scrolls once if the writer hasn't moved (`useWorkshopRoomSearchView`, the turn's `goToTurn`). Other refs are refused: "a search result from a different room… cannot supply it".
- **A persona already finds messages in saved sessions.** `transcript.search`, `transcript.bookmarks` and `transcript.read` return saved refs as `{sessionId}/{turnId}` (`transcript-recall-capability.md`).
- **The extension can open a saved session in a new tab.** `WorkshopPanelProvider` does it for a preserved room (`createPanel(randomUUID()).openNamedSession(sessionId)`). A named session open in a tab is revealed there, never opened twice (ADR 2026-11-25).
- **The writer can already open a saved session at a message,** from the Bookmarks screen's Open at bookmark (`useWorkshopBookmarkOpenAt`). But that replaces the room in the current tab, behind Open's confirmation, then jumps through `jumpToTurn` (with the Earlier Turns jump when the turn is outside the window).

## Idea

1. **One trailer, two kinds of ref** (O2). `<prose-minion-go-to-turn>` also takes a saved ref, `{sessionId}/{turnId}`, or a session alone, `{sessionId}`, copied from a recall result.
   - A `current@` ref works as it does today.
   - A saved ref gives the reply a control: **Open "Session title" in a new tab**, or **…at this message**.
2. **The writer presses it** (O1). The host opens the session in a new Workshop tab, or reveals the tab that already has it. That tab then lands on the turn through the Earlier Turns jump.
3. **Checked when the reply commits:** the session exists and the turn is in it, read through recall's projection. A ref that doesn't resolve is dropped and counted in trailer outcomes (a new reason), with no control.
4. **If the turn is gone by the time the writer presses** (the session was rewound or deleted since), the tab opens at the end, or the control says the session no longer exists.
5. **Logs** carry ids and outcomes, never a title or text.

## Design

[On-screen design](design.md), a short note. Okey approved it on 2026-12-04, as drawn: "these look good! approved!"

- **One chip in the reply's footer row,** where Go to message sits: Open "Session title" in a new tab, and with a message, "· at this message".
- **After the press,** the chip has a check and one line under the row says what happened: opened, shown in the tab that already had it, opened at the end because the message is gone, or not opened.
- **It draws O2–O5 as decided,** and settles three questions as drawn: the chip says "· at this message" and doesn't name it (its Q1); it says a session is open elsewhere only after the press; the check doesn't survive a reload.

## Decisions

| # | Question | Decision or lean |
|---|---|---|
| O1 | Does the persona open the tab, or offer a control? | **Decided (Okey, 2026-12-04, with Ada's lean):** a control the writer presses. A tab that opens on its own mid-reply takes focus away from what the writer was reading. |
| O2 | A new trailer, or the existing one? | The existing `<prose-minion-go-to-turn>`, with the ref deciding: `current@` scrolls, a saved ref opens a tab. One grammar to teach, one place to check. |
| O3 | A session already open in another tab? | Reveal that tab and land on the turn there (ADR 2026-11-25: a named open reveals its owner). |
| O4 | Which refs are accepted? | Only refs the persona received in a recall result this conversation, and only what `transcript.read` could read (its projection). Never a guessed id. |
| O5 | A session without a turn? | Allowed: "open that session". The control reads "Open "Session title" in a new tab". |

## Completion criteria

- [x] A saved ref on the trailer draws the control; pressing it opens a new tab, or reveals the owner, at the turn (tests: `WorkshopSavedSessionChip.test.tsx`, `WorkshopSavedSessionOpenHandler.test.ts`, `WorkshopSavedSessionOpening.test.ts`, `useWorkshopSavedSessionOpen.test.ts`).
- [x] A bad or guessed ref is dropped and counted, with no control (tests: `WorkshopReplySavedGoTo.test.ts`, `WorkshopDeliveredSavedRefs.test.ts`).
- [x] The prompt teaches both ref kinds; a sync test decodes every taught form (`transcriptRecallPromptSync.test.ts`).
- [x] Help ("Open a saved session a persona points to") and `AGENTS.md` (**Workshop Session Recall**, **Workshop tab ownership**, **Workshop Earlier Turns**).

## Related files

- `packages/core/resources/system-prompts/workshop-personas/transcript-recall-capability.md` (the go-to rule, refs)
- `packages/core/src/presentation/webview/hooks/domain/workshop/useWorkshopRoomSearchView.ts` (`goToTurn`)
- `packages/core/src/presentation/webview/hooks/domain/workshop/controllers/useWorkshopBookmarkOpenAt.ts` (opening at a turn)
- `apps/vscode-extension/src/application/providers/WorkshopPanelProvider.ts`, `WorkshopPanelTab.ts` (`openNamedSession`)
- [#60 persona room search](../feature-workshop-persona-room-search/README.md); [ADR 2026-11-25](../../../docs/adr/2026-11-25-workshop-tabs.md)
