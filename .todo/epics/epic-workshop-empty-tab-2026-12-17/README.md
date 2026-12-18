# D · An untouched Workshop tab leaves nothing behind

**2.21 · Small · Merged into release (#513, `624b985`)** · `fix/workshop-empty-tab` → `release/v2.21.0`

Okey, 2026-12-17: "when I close a turnless workshop tab it still saves to unsaved sessions. Sessions should be deleted when the tab closes if there is no interaction. And when I open an existing session from a tab with no turns it still loads in a new tab (I think that's what happened). Can we add this to 2.21"

[Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## What exists

- **"Work" has one rule each side:** `workshopRoomHoldsWork` (host, `application/services/workshop/WorkshopUnsavedRoom.ts`) and `workshopRoomWork` (webview, `presentation/webview/utils/workshop/workshopRoomWork.ts`). New, Open-in-place, close and the displaced-room safety net all ask it (ADR 2026-11-25 D6, #74).
- **Likely cause, unconfirmed:** the rule counts `contextAttachments` and `excerpt`. A new room is seeded with the project's pinned context (ADR 2026-11-04), and a room may take an excerpt the writer never chose. That can make an untouched tab "hold work". It would then be kept as an Unsaved Session when it closes, and an Open would go to a new tab instead of replacing it.

## Order and acceptance

| Slice | Branch | Required evidence |
|---|---|---|
| 00 | `fix/workshop-empty-tab` (ADR commit first) | Reproduce both symptoms in tests first. Then add an amendment to ADR 2026-11-25 D6: what counts as "interaction", and what closing an untouched tab does to its rolling slot (removed, never listed). |
| 01 | same branch | The fix, one rule on both sides. Close removes an untouched tab's slot. Open from an untouched tab replaces it in place. Tests for each, plus AGENTS.md and help. |

## Defaults taken

| Implementation choice | Reason |
|---|---|
| Provenance is stored as `seeded?: true` on a context attachment (optional, exact, forward-only), never inferred from the pinned list | The list can change, and a writer's file that is pinned later must stay work mid-room. |
| An unsent composer draft is not work | It isn't in the checkpoint, close never kept it, and an Open leaves it in the composer. |
| Staged message pills count in the Open rule, on both sides | An in-tab Open would drop them. |
| New's top-up marks carried pinned files as seeded | At a room start the body is what the seed read. This clears a primary tab from before the upgrade. |
| D6c's safety net keeps a room by the close rule | Review: the narrower Open rule would lose a persona switch, a directive or a widget draft. |
| The close rule counts a model pin | Review: a tab whose only change was a pin would have been trimmed. |
