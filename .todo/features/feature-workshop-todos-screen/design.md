# A To-dos Screen in the Sessions Menu: On-screen Design

**Date:** 2026-12-03
**Status:** Design approved by Okey on 2026-12-03, with every recommendation below (Q1–Q6) and the leans it agrees with (T2–T6). No product code. A short note: the screen follows the Bookmarks screen closely.
**Feature:** [README](README.md) (#68). T1 is decided; T2–T6 are leans, and this design agrees with each.
**Mockups:** [`assets/`](assets/), built on the webview's own stylesheets.

## Summary

- **"To-dos…" in the sessions menu, directly under "Bookmarks…"** (T1).
- **The screen is the Bookmarks screen's shape:** the shared saved-item
  browser, this conversation first, then saved sessions a page at a time,
  search with a coverage note, and Load more.
- **A Show filter:** Open (the default), Completed, Dismissed, All, each
  with its count.
- **Rows are grouped by session.** Each shows the to-do's text, its
  priority, who it came from and when, and a **Details** disclosure with the
  finding it was promoted from.
- **Open rows have Complete and Dismiss. Closed rows have Reopen.** A row
  just changed stays in place with **Undo**.
- **Open at message** opens the session at the to-do's source message.
  **Show in thread** does the same for this conversation.
- **No delete, and no adding, rewording or reordering here** (T2, T6). The
  footer says where those live.

![The screen](assets/02-screen-open.png)

## What the code does today

Read on `release/v2.18.0`.

| # | Finding |
|---|---|
| 1 | The rail's list calls them **tasks**: "Mark task complete", "Dismiss task", "Reopen task", "Edit task". The menu item and this screen say **to-dos**. One word should win (Q1). |
| 2 | The Bookmarks screen passes `readOnly` to the shared browser, so its rows have no utility actions. The To-dos screen can do the same: its actions are the row's own buttons. |
| 3 | A bookmark row's primary column already holds up to four buttons (Remember this, Preview, Open session, Open at bookmark). A to-do row with Complete, Dismiss, Preview, Open session and Open at message would hold five. This design keeps three on the row and puts Preview and Open session under Details. |
| 4 | The rail's to-do classes are `pm-ws-todo-*` (`styles/workshop/shell.css`), and `.pm-ws-todo-actions` styles its buttons as bare icons. The screen's classes need their own prefix. My first render collided with it. |
| 5 | The session browser already has the lock states' words as badges: "Being saved in another window" and "Recovery required". The screen reuses both. |

## The menu

![The sessions menu](assets/01-sessions-menu.png)

**To-dos…** sits under **Bookmarks…** and above **Memory…**. The second
menu is a sketch with #69's **Reactions…** in place.

## The screen

| Part | Words |
|---|---|
| Eyebrow | Workshop · To-dos |
| Heading | **To-dos** |
| Description | Every to-do you kept from a reply or a report, in this conversation and in your saved sessions. Complete or dismiss one, preview the message it came from, or open its session there. |
| Search field's name | Search to-dos |
| Placeholder | Search to-dos, findings and session names… |
| Search tag | searches to-dos |
| Group by | **Session** (the default), Date |
| Filter's name | Show to-dos |
| Filter | Open 9 · Completed 14 · Dismissed 3 · All 26 |
| Coverage | Read 12 of 37 saved sessions. |
| First section | This conversation, "as its list orders them" |
| Second section | Saved sessions, "newest first" |
| Footer | Saved sessions are read a page at a time. To add, reword or reorder a to-do, open its session: that's done in the room's own list. |
| Footer button | **Load more** |
| Close button's name | Close to-dos |

- **The filter is a radio group** of four chips. The counts cover what has
  been read so far, and grow as pages load.
- **The filter is remembered per window.** It opens on Open the first time.
- **Grouped by session,** each group's label is the session's title and its
  count for the current filter. Grouped by date, the session's title moves
  into each row's meta line.

### A row

| Part | What it shows |
|---|---|
| Mark | A circle (open), a circle with a check (completed), a circle with a bar (dismissed) |
| Title | The to-do's text, two lines at most. Closed ones are struck through. |
| Badges | "High priority", "Medium priority", "Low priority"; "Completed" or "Dismissed"; "Earlier excerpt" for a stale one; the session's lock state |
| Meta | From Jill · 5 days ago · **Details** |
| Closed rows add | closed by you · closed by Wren |
| Buttons, open | **Complete**, **Dismiss**, **Open at message** |
| Buttons, closed | **Reopen**, **Open at message** |
| This conversation | **Show in thread** in place of Open at message |

- **Accessible names carry the to-do:** "Complete: Move the key onto the
  glass table before Alice shrinks.", "Open {session} at the message for:
  …".
- **A click on the row previews the source message,** as a bookmark row's
  does.
- **A session open in another tab** shows "Open in another tab". Its
  changes go through that tab's room (T5), and Open at message reveals that
  tab.

### Details

![A row's details](assets/03-row-details.png)

| Row | Words |
|---|---|
| From | Jill's reply, 20 minutes ago |
| Finding | The finding it was promoted from, whole |
| Session | The session's title, or "This conversation" |
| Edited | You changed its wording. It first read: "…" (only when it was edited) |
| Buttons | **Preview the message**, **Open session** |

Details is a disclosure button on the meta line (`aria-expanded`).

## States

### Completed and dismissed

![Completed](assets/04-completed.png)

Closed rows show who closed them and when, and **Reopen**. A to-do a persona
closed says "closed by Wren".

### Just changed, and rows that couldn't change

![Row states](assets/05-row-states.png)

| State | Words | Control |
|---|---|---|
| Just completed | Completed. | **Undo** |
| Just dismissed | Dismissed. | **Undo** |
| Just reopened | Reopened. | **Undo** |
| While it saves | Saving… (the row's buttons wait) | none |
| The session's file changed | This session changed while this screen was open, so nothing was changed. Try again. | **Try again** |
| Busy | This session is being saved in another window. Its to-dos can change once that's done. | none; the badge says it |
| Needs recovery | This session was left mid-save and needs recovery before its to-dos can change. Recover it from Browse all sessions. | none |
| Two files share the session's id | The Bookmarks screen's own line and "Shared session id" badge | none |

- **A changed row stays where it is,** even when the filter no longer
  matches it, until the screen closes or the filter changes. Otherwise a
  completed row would vanish from the Open list and take its Undo with it.
- **Try again** reads the session afresh and repeats the same change.
- **A row whose buttons can't act keeps them focusable,** with the note as
  their description.

### Nothing open

![Nothing open](assets/06-nothing-open.png)

| Where | Words |
|---|---|
| This conversation | No open to-dos in this conversation. |
| Saved sessions, all read | No open to-dos in your saved sessions. Completed and dismissed ones are under Show. |
| Saved sessions, still reading | No open to-dos in the saved sessions read so far. |
| No to-dos anywhere, on All | No to-dos yet. Keep one from a reply or a report, and it shows here. |
| No workspace | The session browser's own unavailable line. This conversation's to-dos still show. |

### Search and coverage

![Search and coverage](assets/07-search-and-coverage.png)

- Search covers the to-do's text, its finding, who it came from and the
  session's title. Matches are marked, bold and underlined.
- **While saved sessions are still being read,** a note says so: "This
  search covers the 12 saved sessions read so far." with **Load more**.
- **No match:** "No to-dos match this search in this conversation." and
  "No to-dos read so far match this search."
- **A session that can't be read** joins the Bookmarks screen's line:
  "Couldn't read: {titles}."

## Narrow widths

![The screen in a 480px tab](assets/narrow-02-screen-480.png)

The browser's own narrow rules apply. The row's buttons drop under its text
and wrap, and the filter's chips wrap under the search.

## Accessibility

- **Keyboard.** Search, Group by, the four filter chips (arrow keys move
  between them, as a radio group), then each row's Details and buttons in
  order. Escape closes an open preview first, then the screen.
- **Announcements, each once:** "9 open to-dos.", after a filter or search;
  "Completed.", "Dismissed.", "Reopened.", "Undone."; and the refusal
  lines, which are alerts.
- **Not color alone.** Status is the mark's shape, a badge in words and the
  strike-through. Priority is words.
- **Focus.** After Complete, focus moves to that row's Undo. After Undo,
  back to Complete.

## On the leans

| # | Lean | This design |
|---|---|---|
| T2 | No delete | **Agrees.** Dismiss is the way to clear one, and Reopen takes it back. A to-do's source and any persona receipt that names it stay intact. |
| T3 | Open only, by default | **Agrees,** with the choice remembered per window after that. |
| T4 | Open session and Open at message | **Agrees.** Open at message is on the row; Open session is under Details, since it's the rarer of the two. |
| T5 | Saved sessions through the compare-and-swap; an open tab through its room | **Agrees.** The row's "changed, try again" and "Open in another tab" are its two visible faces. |
| T6 | No edit, add or reorder | **Agrees.** The footer says where those are. Reordering across sessions has no meaning anyway. |

## Questions, decided

Okey, 2026-12-03: "go with your leans on the questions." Each recommendation below is the decision.

| # | Question | Decision |
|---|---|---|
| Q1 | "To-dos" or "tasks"? | **"To-dos" everywhere,** and rename the rail's accessible names to match ("Mark to-do complete"). Okey's words and the menu item both say to-dos. |
| Q2 | Does a just-changed row stay in a filter it no longer matches? | **Yes, until the filter changes or the screen closes,** with Undo. |
| Q3 | Is there a "Complete all in this session"? | **No.** Each to-do is a separate judgment, and a batch write to a saved session is a new failure mode. |
| Q4 | Does a stale to-do (from an earlier excerpt version) show? | **Yes, tagged "Earlier excerpt".** It is still the writer's to close. |
| Q5 | Do the counts wait for every session? | **No. They count what's been read, beside the coverage line.** |
| Q6 (#69's R1) | Separate screens, or one with tabs? | **Three menu items, one screen with three tabs** (sketch below). Each item opens the screen on its own tab. The three screens share the whole frame: sections, paging, coverage, preview, Open at message. Build To-dos as a second user of the Bookmarks screen's parts now, and fold them into tabs when Reactions arrives. |

![Sketch: one screen, three tabs](assets/08-sketch-one-screen-three-tabs.png)

The tab row sits under the description. It is a sketch only: the Bookmarks
screen's parity with today would need to be held while it moves.

## What the mockups are

- `assets/todos-screen.css` holds the proposed rules, then the page around
  the frames.
- `assets/todos-screen.html` links the product's stylesheets, then that
  file, and builds the frames.
- `assets/render.js` renders one PNG per state at 2x. `--sheet` adds a
  full-page sheet, which git ignores.
- Frames 3 to 7 show the screen without its head, which doesn't change.
- The Workshop is warm-dark only. The to-dos are *Alice*.
