# Feature #56: Remove All Context Files in a Fresh Room

**Date Identified:** 2026-12-01
**Status:** Idea. Small. R1–R3 open.
**Priority:** Medium
**Origin:** Okey, 2026-12-01 (with a screenshot of "30 attachments · 30 pinned"): "for new sessions (that haven't had a message yet), in case the user forgot to hit full reset. We should also include a button at the top that clears all pinned files."

## What exists

- **The Context panel** (`ContextPanel.tsx`) shows "N attachments · M pinned", **Refresh changed files**, and a pill per file with its own remove (`WORKSHOP_REMOVE_CONTEXT_ATTACHMENT`).
- **A new room can arrive with many files.** New carries the room's files and tops up the pinned ones; a full reset seeds the pinned list (ADR 2026-11-04).
- **Emptying it means removing every pill by hand:** 30 clicks in the screenshot.

## Idea

- **A "Remove all" button at the top of the Context panel,** while the room has no messages yet.
- **It removes every attachment from this room only.** The project's pinned list doesn't change.
- **It runs as one room operation,** not one message per file, since ordered sends are not ordered completions (AGENTS.md, Excerpt Re-read).
- **It confirms first:** "Remove all 30 files from this room? Your pinned list isn't changed."

## Open questions

| # | Question | Ada's lean |
|---|---|---|
| R1 | Only before the first message, or always? | Only before. After a message, the persona has read the files, and removing them one by one is the deliberate path. |
| R2 | Remove every attachment, or only the pinned ones? | Every attachment. In a fresh room they're the same thing in practice. |
| R3 | Should starting an empty room be more visible instead? | Separately, yes: "Start empty" may deserve a place beside New. Remove all still helps when the writer forgot. |

## Completion criteria

- [ ] Remove all empties a fresh room's context in one operation, and leaves the pinned list unchanged (tests).
- [ ] It's offered only as R1 decides (test).
- [ ] A room replacement during the operation can't land it in the wrong room (test).
- [ ] The help section on context mentions it.

## Related files

- `packages/core/src/presentation/webview/components/workshop/ContextPanel.tsx`
- `packages/core/src/application/handlers/domain/workshop/WorkshopContextHandler.ts`
- `docs/adr/2026-11-04-workshop-pinned-context.md`
