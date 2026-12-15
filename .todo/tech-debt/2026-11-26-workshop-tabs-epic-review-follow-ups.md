# Workshop Tabs: Epic-Review Follow-ups

**Date Identified**: 2026-11-26
**Reviewed**: 2026-11-26
**Status**: Item 0 resolved (2026-12-09, `fix/about-you-import-bio` into `release/v2.19.0`). **Item 0b resolved in 2.20** by [#482](https://github.com/okeylanders/prose-minion-vscode/pull/482) (`d6aa048`, 2026-12-15). **Item 1 deferred out of 2.20** (Okey, 2026-12-15: "go with lean - #1"; see below). The Low items (0c, 2–7) are identified and wait
**Priority**: High (item 0, resolved), Medium (items 0b and 1), Low (the rest)
**Estimated Effort**: Items 0 and 1 are each about a day. Each of the rest is a small patch with a test.

## Context

These came from the epic-level review of
[PR #312](https://github.com/okeylanders/prose-minion-vscode/pull/312) (`epic/workshop-tabs` into `main`).
Items 0 and 0b come from the integration review. Items 1–7 lose no writer data and keep the close and flush guarantees in
[ADR 2026-11-25](../../docs/adr/2026-11-25-workshop-tabs.md) D3a, so none
blocked the merge. Fix item 0 first, then item 1, which is a regression from `main`.

## 0. An import can keep sending the writer bio after About you is off (High) · Resolved 2026-12-09

**Resolved** on `fix/about-you-import-bio`, into `release/v2.19.0` ([ADR 2026-11-25 D2a](../../docs/adr/2026-11-25-workshop-tabs.md)). The install records the profile its prompts were built with as it binds (`adoptInstalledPrompts`), and rebuilds them when About you moved during the import. An apply that captured its targets before an install, or before a rollback that followed one, records nothing (`WorkshopPromptedProfile`'s generation). A rollback after an install leaves the restored prompts unknown, so the next send rebuilds them. A failed rebuild keeps the record, and the send's check retries it and refuses the send. `WorkshopAboutYouOffDuringInstall.test.ts` covers Open, Rewind, a failing rebuild and a rolled-back Rewind; `WorkshopConversationSettingsInstalledPrompts.test.ts` covers an apply still rebuilding when the install binds.

From the [integration review](../../docs/pr-reviews/pr-312-workshop-tabs-integration-90b60837.md)
P1, confirmed by reading the code. Okey accepted it as a follow-up rather than
a merge blocker (2026-11-26). The window is narrow, and the provider already
received the bio, with consent, on the conversation's earlier turns. What the
bug breaks is the opt-out going forward.

**Evidence.** The failure takes four steps:

1. `importWorkshopConversationArchive` captures `getWriterProfile()` and then
   awaits prompt construction (`WorkshopSessionPersistenceCoordinator.ts`,
   about line 1564).
2. If About you turns off during that await, `apply()` rebuilds only
   `replacementTargets()`, which are still the old bindings. It then sets
   `appliedWriterProfile` to the new profile
   (`WorkshopConversationSettingsService.ts`).
3. The import installs bindings whose system prompts still hold the bio.
4. `syncWriterProfile` sees the effective profile equal to the applied one and
   returns early.

From then on, every send in those conversations carries the bio, usually as a
cache hit. Prompt caching does not stop the text from being sent: every
request carries the full prompt. Rewind and checkpoint hydration go through the
same install step.

**Fix.** Do one of the following:

- Record the profile the import built prompts with against the conversations
  it installs, or against their generation.
- After the install, compare that profile with the effective setting, and
  rebuild if they differ.

Either way, if the rebuild fails, refuse the send.

**Test.** With a controlled local transport, toggle About you off during an
import. The first send after the import must carry no bio. Cover Rewind's
shared install step too.

## 0c. An install can keep an earlier behavior or grammar (Low)

Found while fixing item 0. The same window applies to what else the import builds its prompts from. `installRoom` reads the room's behavior before its await, and the prompt grammars (project memory, file edits, persona reactions, the suggestion level) are read live while each prompt is assembled. A settings apply during the await rebuilds only the conversations being replaced and records the new behavior and grammars. The installed conversations can keep the earlier interaction mode or grammar until the next settings change. No writer data leaves the machine that the writer had not allowed: the bio was item 0's privacy edge, and this is a correctness gap. The fix has item 0's shape: record what the install built with, beside `WorkshopPromptedProfile`, and rebuild when it differs.

## 0b. A Branch retry loses its editable starting text (Medium)

From the integration review's P2. When opening the destination tab fails, the
saved branch reopens from Sessions with its cut history, but the composer or
widget seed it carried is lost. That seed is returned only to the first
destination. Persist a seed scoped to the destination, and clear it only after
the destination consumes it. Do this without creating a duplicate room or
touching the source's draft.

## 1. A stale rolling lock leaves the primary room stuck in recovery (Medium)

**Deferred out of 2.20 (Okey, 2026-12-15: "go with lean - #1").** The 2.20 lane's two-process tests showed that staging inside the claim directory alone still lets a late rename win (1 in 1,500 races: the writer had resolved its parent before recovery retired it). The only fix that held used a native OS lock, which Okey declined. Item 1 stays open with today's manual workaround (delete `prose-minion/sessions/.current.json.lock/`). A later fix without native code can try a recovery that only ever copies and never restores over the room. Item 0b shipped in 2.20 (sprint #472).

**No native dependency (Okey, 2026-12-15).** The 2.20 lane's ADR (2026-11-25 D9a) added `fs-native-extensions` for an OS lock. The [2.20 design check](../releases/v2.20.0-design-check.md) (P2-1) proposed the repo's own fence instead, and Okey agreed: stage inside the claim's private directory (`.current.json.lock/<token>/next.json`) so that a recovered claim leaves a stalled writer nothing to publish. No guard file and no native module.

**Evidence.** `writeCurrent` now holds `withRollingLock` on
`.current.json.lock/` (`WorkshopSessionStore.ts`, `writeCurrent`). On `main`,
`current.json` had no lock. If VS Code crashes while the lock is held, the
lock outlives its lease and reads `recovery-required`. Nothing removes it:

- `recoverRollingRoom` copies the slot into a new room and never moves or
  removes the lock (`WorkshopNamedSessionLock.rollingClaim`).
- The registry offers that copy only for secondary rooms (`secondaryRoom` in
  `WorkshopRoomRegistry.ts`). The primary room gets no Recover… at all.

**Effect.** Every later autosave of the primary unsaved room fails with
`WorkshopRollingCheckpointRecoveryRequiredError`. The coordinator then writes
the work to a "(local recovery)" session (`markDirty` → `recoveryCopy.keep`).
The save status stays on error, and each reload hydrates the stale
`current.json`. No work is lost. The only fix today is deleting
`prose-minion/sessions/.current.json.lock/` by hand. The window is small (the
lock is held only during a write), but autosave runs after every mutation.

**Smallest credible fix.** Give rolling slots the named-session Recover… path
from D6e: an explicit, confirmed restore that settles a `recovery-required`
rolling lock after the copy. Offer it for the primary room on the save-error
notice. Never add an automatic takeover (D6e).

## 2. `presence.enter` throwing escapes room creation and restore (Low)

`WorkshopRoomRegistry.ts` (`acquire`, about lines 228 and 242) and
`WorkshopPanelProvider.deserializeWebviewPanel` (about line 356) both reach
`presence.enter`, which can throw synchronously
(`WorkshopRoomPresenceUnavailableError`, or busy during another window's
delete). There are two effects:

- On restore, the throw escapes the serializer and leaves a blank editor.
- On a fresh room, the services `this.build(roomId)` created are never
  released.

Catch the error, release what was built, and show the writer a notice.

## 3. A failed hydration reports itself as a failed save (Low)

When hydration rejects, the registry entry is deleted, and `finishClose` then
rejects on `room.hydrated`. The writer sees "could not finish saving" for a
room that never loaded. Report a hydration failure in its own words.

## 4. The shutdown error path uses the raw output channel (Low)

`WorkshopPanelProvider.ts` (about lines 433–435) calls `outputChannel.appendLine`
and `showErrorMessage` during shutdown. The store uses the
`workshopPersistenceLog` wrapper instead. If VS Code has already closed the
channel, the raw call throws, and the result is an unhandled rejection. Route
it through the wrapper.

## 5. Reopen Closed Room can list a restored editor that is not yet revived (Low)

`reopenClosedRoom` (`WorkshopPanelProvider.ts`, about line 215) filters out
only attached tabs. A native editor that VS Code has restored but not yet
revived can be listed and opened a second time. When that editor revives, it
gets a fresh, empty room. Apply the same `nativeRoomsKnown` guard that Unsaved
Sessions uses.

## 6. A room kept after a failed close holds its named session with no tab (Low)

Opening that session from another tab's browser gets
`WorkshopSessionOwnedError`, and `revealWorkshopRoom` returns false. Only the
sidebar's recent-session path (`retainedNamedRoom`) reaches the room again. Let
the browser's Open reattach the kept room the same way.

## 7. A Lightbox tile can read "staged" after the room was replaced (Low)

`room-changed` is now one of `LOST_ANSWERS`, and the reconciliation reads the
captured tab's receipt. If New or Open replaces the room after the host
commits the tile but before the webview answers, the Lightbox says "staged",
but the tile left with the old room. In the other direction, a tab that is
already closed skips its receipt (`WorkshopPanelTab` transport returns early
when closed), which gives a false refusal. Either is a wrong message, not
corrupted data.

## Completion criteria

- Item 0: the post-import send test above passes, Rewind included. **Done** (2026-12-09).
- Item 1: a witness test crashes mid-write (the lock stays), reloads, and
  recovers the primary room through the explicit path.
- Items 0b, 0c and 2–7: each fixed with a regression test, or recorded here as accepted.
