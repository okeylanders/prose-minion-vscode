# Build kickoff · D · An untouched Workshop tab leaves nothing behind

You're building lane D of 2.21, as a Claude session (Opus). Read these first:

- the [2.21 ground rules](../../releases/v2.21.0-bundle-ground-rules.md), rule 4 included
- this lane's [README](README.md)
- AGENTS.md on `release/v2.21.0`, especially **Workshop tab ownership** (#74: an Open from inside a tab never destroys a room with work)
- **Workshop Pinned Context**
- **Workshop Session Names and Summaries**
- ADR `docs/adr/2026-11-25-workshop-tabs.md` (D6)

Work on one fix branch, `fix/workshop-empty-tab`, cut from the latest `release/v2.21.0`. Commit the ADR amendment first, then the fix, then open a PR into `release/v2.21.0`.

## The two symptoms (Okey, 2026-12-17)

1. **Close.** A Workshop tab with no turns, closed, still shows up under Unsaved Sessions. If there was no interaction, its session should be gone when the tab closes.
2. **Open.** Opening a saved session from a tab with no turns opens it in a new tab. Okey thinks so but isn't sure. An untouched tab should be replaced in place, as #74 intends for "nothing to lose".

## Steps

1. **Reproduce both first,** with tests against `workshopRoomHoldsWork` and `workshopRoomWork`, the close path and the in-tab Open path. Find what makes an untouched room count as work. The README names the likely suspects: pinned context seeded at room start, and an excerpt the writer never chose. Confirm or rule them out. Tell me in a few lines what you found before you write the amendment.
2. **Define "interaction" in the amendment to ADR 2026-11-25 D6.** Lean: a room holds work only through something the writer or a persona did. That means a turn, a to-do, a live guest, an excerpt or context file the writer added, a shelved excerpt, a pending Branch edit, or a name or summary. A seed the host put there (pinned context, a startup turn) is not work, and neither is an automatic excerpt. Decide whether an unsent composer draft counts, say why, and send me the rule before you code it.
3. **Close:** an untouched tab's rolling slot is removed when it closes. Its index entry goes too, and it's never listed under Unsaved Sessions. Remove only the slot this tab owns, and only while the rule holds at close. Removal goes through the store's own path; follow the rolling-slot claim rules and never touch another tab's slot. A named session's file is never deleted.
4. **Open:** from an untouched tab, the in-tab Open replaces the room. With work, it still goes elsewhere through `openWorkshopSavedSessionElsewhere`.
5. **One rule on both sides.** The host's and the webview's work checks must agree. Add a test that holds them together.

Also do the following:
- Update AGENTS.md (Workshop tab ownership) and the help section that describes Unsaved Sessions.
- Logs carry ids and closed outcomes only.
- Use *Alice* fixtures.
- Before release, run the full checks and `/code-review high`, then send me the PR URL and full head SHA.
