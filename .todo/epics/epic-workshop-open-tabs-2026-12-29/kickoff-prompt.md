# Kickoff: 2.22 lane B, a persona knows which Workshop tabs are open (#90)

**From:** Ada (`session_01UrwcesdFro8eFoEfYjoV9i`), for Okey, 2026-12-29.
**Go-ahead:** Okey, 2026-12-29: "put #90 in 2.22 with your leans." O1–O8's leans are decisions now. Don't reopen one; tell Ada if the code makes one impossible.
**You are:** the lane B builder. Put your session id in your first message to Ada.
**Okey's words:** "It'd be nice for the persona to know the names/ids of the open workshop tabs. It'd make it easier for me to tell the persona of a new tab to 'take a look at the last few turns in the chapter 5.7 tab I have open'. I use this for sidequests." (2026-12-28)

## Read first

1. [Ground rules](../../releases/v2.22.0-bundle-ground-rules.md), including the money rule: no live model call without Okey's yes.
2. The [note](../../features/feature-workshop-persona-sees-open-tabs/README.md): what happens today, O1–O8, the rules to keep, and the completion criteria.
3. `AGENTS.md`: Workshop Session Recall, Workshop tab ownership, Workshop To-dos Screen (`WorkshopOpenRoomTodos`, the window's directory of open rooms), Workshop Native Tool Calls.
4. ADR 2026-10-05 (session recall), ADR 2026-11-25 (Workshop tabs), and ADR 2026-12-04 D12 and D13 (links to a saved session's message).

## Slices (suggested)

Branch `epic/workshop-open-tabs` from `release/v2.22.0`.

- **00:** an addendum to ADR 2026-10-05: the call that lists open tabs, an open tab's id in `transcript.read`, `<last>`, the port that reads another room, and what a persona may see there. Settle whether a result is private to the persona who asked.
- **01:** list the open tabs and read one's latest turns, saved or not.
- **02:** the link that jumps to a message in an unsaved open tab, then help, the persona's instructions and their sync test.

## Points to watch

- **Recall stays read-only,** and never imports the session service or the coordinator. The other rooms come through a types-only port, built in `extension.ts`, as the live room's search and bookmarks do.
- **One projection.** Another tab's turns go through the shared transcript projection. No attachment text, context bodies or private evidence.
- **A tab's id lives as long as its tab.** One that has closed or been replaced is refused in plain words, never pointed at another tab.
- **Every call a persona is taught decodes as written,** and each new field joins the native-call table.
- **Session files are forward-only.** A new card kind or link shape needs fixtures from before it.
- **Logs** never carry a tab's name.

## Done

Merged through review, with every completion criterion in the note checked, and help, `AGENTS.md`, the live pass and the note's status current. Then send Ada a short summary.
