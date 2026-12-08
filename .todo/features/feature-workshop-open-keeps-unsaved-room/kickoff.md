# Kickoff: #74, opening a saved session never loses an unsaved room (for 2.18)

**Written:** 2026-12-08, by Ada (idea inbox), after Okey took U1–U4 as written ("yes on 74").
**Suggested model:** Opus 5.5, high effort.

Paste everything below the line into a new session on `okeylanders/prose-minion-vscode`.

---

You're fixing a Workshop bug for the 2.18 release: opening a saved session from inside a tab can destroy an unsaved room. Read `.todo/features/feature-workshop-open-keeps-unsaved-room/README.md` first. It traces the bug with file references, and its decisions U1–U4 are taken as written (Okey, 2026-12-08). Read `AGENTS.md` too, especially **Workshop tab ownership**, **Workshop Session Recall** (the saved-session link, #70), **Workshop To-dos Screen** and **Workshop Saved-item Screen and Reactions Tab**.

## The bug

In an unsaved room, the writer opened **Sessions → To-dos…** and pressed **Open at message** on a to-do from another session. The tab loaded that session in place, and the unsaved room was gone, not even listed under **Unsaved Sessions**. The same thing happens from the Bookmarks and Reactions tabs and from the session browser's **Open**:

- They all go through `openStoredSession` (`controllers/useWorkshopSessionSurfaces.ts`), which replaces this tab's room after a confirmation ("Your current Workshop room will be replaced.").
- That confirmation is skipped for a room holding only an excerpt and context files.
- On the host, `promoteNamedSession` (`WorkshopSessionPersistenceCoordinator.ts`) keeps displaced work only when it reopens the *same* named session.

## Branch and release rules

- **Branch:** `fix/74-open-keeps-unsaved-room`, cut from `release/v2.18.0`. Use this exact name: the release review queue already lists it.
- **PR target:** `release/v2.18.0`, never `main`.
- **Review:** the release reviewer session reviews it against this kickoff. When your PR is open, message the idea-inbox session (`session_01UrwcesdFro8eFoEfYjoV9i`) with the PR number. If you can't send that message, tell Okey.
- **Merge:** with a merge commit, once the reviewer's PR comment reads `Release review: APPROVED` for your current head. A push after approval needs a fresh approval. Okey has said the idea-inbox session may merge it.
- **Keep `AGENTS.md` a symlink** to `.ai/central-agent-setup.md`: edit the target. Check with `git ls-tree HEAD AGENTS.md` (mode `120000`).

## What to build

### U1: The saved-item screens open the way a persona's saved-session link does

**Open at message** on the Bookmarks, To-dos and Reactions tabs never replaces the room on screen, and needs no confirmation. In order:

1. **This room is that session:** the in-room jump, as now.
2. **Another tab has it open:** that tab is shown and lands on the message. The To-dos and Reactions tabs already ask this through `WORKSHOP_SAVED_SCREEN_REVEAL_AT` (`WorkshopTodoBrowserHandler`, `useWorkshopSavedScreenReveal`).
3. **Otherwise:** the host reads the session, then opens it in a new tab and lands on the message there. Use the same steps #70's `WorkshopSavedSessionOpenHandler` takes after it reads the link: recall's exact `savedSession` read, so a gone, busy, mid-save or shared-id session opens no tab; then the panel's `openSavedWorkshopSession` port (the provider's reveal-or-open); then `WORKSHOP_LAND_ON_TURN` through `WorkshopTurnLandingHold`.

**Lean: extend the reveal route's fallback.** Today, when no tab answers, the webview's `otherwise` opens the session here. Make the host's step 3 the fallback instead, and answer with #70's closed outcomes (`WORKSHOP_SAVED_SESSION_OPEN_OUTCOMES`) and its words.

- **Don't copy #70's handler.** Move the read, open and land steps into one module that both routes call. #70's press still names its reply turn, never a session. The screens may name a session, since their rows are host-built and the reveal route already takes session ids.
- **The Bookmarks tab joins the same route.** It has no reveal step today; it calls `openAtBookmark` directly.
- **A part of a split reply** (the Reactions tab): add an optional `part` to the landing's `turn` kind, so the destination tab lands on the part, as the in-room reveal does.
- **Dead code goes** (AGENTS.md, Alpha Development Guidelines). If no caller of `useWorkshopBookmarkOpenAt` and its `opening`/`opened` phases remains, remove it and its test.

### U2: The session browser's Open uses a new tab when this room has work

Every caller of `openStoredSession` (the session browser and the sessions menu inside the tab):

- **This room has work (U4):** open the session through the same host step 3, with no turn: the tab that holds it, or a new tab. This room stays as it is.
- **Nothing to lose** (an empty room, or a named session with nothing unsaved): open in place, as now.
- **The Open confirmation goes away.** If nothing else uses the `open` confirmation kind, remove it and its copy.

### U3: A safety net in the coordinator

Before `promoteNamedSession` loads over a room whose identity differs from the incoming session and which has work (U4), keep the displaced room as a closed room with recoverable work, so it lists under **Unsaved Sessions** (`WorkshopRoomRegistry.listUnsavedRooms`, from the store's `listUnsavedRooms`):

- **Lean:** write its checkpoint to a fresh UUID rolling slot with no tab, through the store's existing claimed rolling write (ADR 2026-11-25's slot claims). Never through a new write path.
- **A failure aborts the replacement,** with words, as `preserveDisplacedLocalSession`'s failure already does. The writer's room stays.
- **Opening it from Unsaved Sessions brings the room back whole:** turns, provider histories, excerpt, context and to-dos.
- **If the slot write proves to need an ADR-sized change** to the registry or the store, stop and say so in the PR rather than falling back silently. The existing named "(local recovery)" copy is the alternative to propose.

### U4: What counts as work

The same as New's rule: a conversation, to-dos, a live guest, an excerpt, a shelved excerpt, or context files.

- **Webview:** `hasReplaceableSessionState || hasWorkingSet` (`WorkshopApp.tsx` ~802).
- **Host:** name the equivalent predicate once, and have U3 use it.

## ADR, help, AGENTS.md

- **ADR:** an addendum to `docs/adr/2026-11-25-workshop-tabs.md` saying where an Open from inside a tab lands (U1, U2) and that a displaced room with work is kept (U3). Add a line under ADR 2026-12-04 D13 saying the saved-item screens use the same open.
- **Help:** in `resources/help/workshop.md`, the sessions menu section and the saved-item screens' section say where an Open lands. Run the help sync test (`npm test -- --runInBand helpReferenceSync.test.ts`).
- **AGENTS.md** (edit `.ai/central-agent-setup.md`):
  - **Workshop To-dos Screen**'s "Open at message" bullet. It says the screen opens the session here when no tab answers; that changes.
  - **Workshop tab ownership**: add the rule that an Open from inside a tab never destroys a room with work.
- **The #74 note:** tick the criteria you met.

## Tests

- In an unsaved room with a conversation, Open at message from each of the three tabs opens the session in another tab, landing on the message (and on the part, from the Reactions tab). The unsaved room is unchanged.
- The same Open with the session already open in another tab shows that tab, and opens nothing new.
- The same Open when this room *is* that session jumps in place.
- A gone, busy, mid-save or shared-id session opens no tab and answers with its outcome.
- The session browser's Open: a new tab when this room has work (a conversation; only an excerpt; only context files); in place when the room is empty or a fully saved named session.
- U3: a replacement that would load over a room with work keeps it under Unsaved Sessions, and reopening it there restores it whole. A failed slot write aborts the Open and leaves the room.
- #70's reply link still behaves exactly as before.
- Logs carry ids, counts and closed outcomes only: never a title, a turn's text or a file name.

## Don't change

- New and the full reset: each is an explicit "start fresh", with its own confirmation.
- #70's press contract (it names its reply turn) and its outcomes' meanings.
- The named-session lock, and the To-dos screen's status changes and Undo.
- `transcript.*` recall.

## Before you push

Run `npm test` (or at least the Workshop session, saved-screen, saved-session-open, coordinator, registry and boundaries suites), `npm run build`, and lint. Give the PR body a before/after for the To-dos screen's Open at message in an unsaved room.
