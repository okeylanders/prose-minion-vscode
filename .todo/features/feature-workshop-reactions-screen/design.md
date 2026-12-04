# The Reactions Tab: On-screen Design

**Date:** 2026-12-04
**Status:** Design approved by Okey on 2026-12-04, as drawn, with each of its leans (Q1–Q4). No product code. A short note: the tab reuses [#68's approved design](../feature-workshop-todos-screen/design.md) wherever it applies.
**Feature:** [README](README.md) (#69). R1–R4 are decided (Okey, 2026-12-03 and 2026-12-04), and this design draws each as decided. The persona's `transcript.reactions` draws as any capability card and needs no design.
**Mockups:** [`assets/`](assets/), built on the webview's own stylesheets as they stand on `release/v2.18.0`.

## Summary

- **"Reactions…" in the sessions menu, under "To-dos…".** It opens the one screen on its Reactions tab (R1).
- **The tab is the Bookmarks screen's shape:** this conversation first, then saved sessions a page at a time, search with a coverage note, and Load more.
- **Two filters:** by reaction (a chip per glyph that occurs, with its count) and by who reacted (Anyone, You, A persona).
- **A row is one reacted message:** its opening lines, who said it, where and when, and who reacted with what.
- **A split reply's part is its own row,** tagged "Part 2 of 3" (R3).
- **Preview, Open session and Open at message.** In this conversation, Preview and Show in thread.
- **Read-only.** Reacting and un-reacting stay in the thread, and the footer says so.

![The Reactions tab](assets/02-reactions-tab.png)

## What the code does today

Read on `release/v2.18.0`.

| # | Finding |
|---|---|
| 1 | A bookmark has a label, so its row's title is the label and the message's first lines sit under it. A reaction has none. The row's title is the message's own opening. |
| 2 | The thread draws reactions as a cluster of pills, the writer's ringed in the accent and a persona's with its name (`.pm-ws-reaction-item-writer`, `-persona`). The row's chips take that look, as text, not buttons. |
| 3 | The registry has 19 reactions (`WORKSHOP_REACTIONS`). A chip for each would fill three lines, most of them at zero. The filter shows only those that occur in what has been read. |
| 4 | A reaction is stored with an optional `part`. A split reply drawn before parts existed can hold a whole-reply reaction; the thread labels it "Whole reply". The row uses the same words. |
| 5 | The preview is the Workshop's read-only text sheet (`WorkshopTextSheet`, `turn-preview`): speaker and time, a title, where it's from. Its title is a bookmark's label today; here it is "Wren's reply". |
| 6 | #68's filter chips are named `pm-ws-todoscreen-filter`. Two tabs use them now, so the mockup names them for the shared screen (`pm-ws-marks-filter`). The declarations are unchanged. |

## The menu

![The sessions menu](assets/01-sessions-menu.png)

**Reactions…** sits under **To-dos…** and above **Memory…**, as #68's second menu sketched.

## The tab

| Part | Words |
|---|---|
| Tabs | Bookmarks · To-dos · **Reactions** (as #68's sketch) |
| Eyebrow | Workshop · Reactions |
| Heading | **Reactions** |
| Description | Every message with a reaction, yours or a persona's, in this conversation and in your saved sessions. Preview one, open its session, or open the session at the message. |
| Search field's name | Search reacted messages |
| Placeholder | Search reacted messages and session names… |
| Search tag | searches messages |
| Group by | **Date** (the default, as Bookmarks), Session |
| First filter | Reaction: All 31 · ❤️ 12 · 👍 6 · 🔥 5 · 🤯 3 · ✨ 2 · 👀 2 · 😬 1 |
| Second filter | By: Anyone 31 · You 22 · A persona 9 |
| Coverage | Read 12 of 37 saved sessions. |
| First section | This conversation, "thread order" |
| Second section | Saved sessions, "newest first" |
| Footer | Saved sessions are read a page at a time. To add or remove a reaction, open the message: that's done in the thread. |
| Footer button | **Load more** |
| Close button's name | Close reactions |

### The filters

![Filtered: heart, by you](assets/03-filtered.png)

- **Reaction chips are toggles.** Press one or several; a message shows if it has any of them. **All** clears them.
- **Only reactions that occur get a chip,** in the registry's order. Each chip's name is the reaction's own ("heart, 12"); the glyph is drawn from the registry and nowhere else.
- **By is a radio group** of three, as #68's Show filter is.
- **The two filters work together on one reaction.** "❤️" and "You" shows messages you hearted, not messages you reacted to that someone else hearted.
- **Counts are messages,** over what has been read so far. They grow as pages load (#68's Q5).
- **Both filters are remembered per window,** as #68's is. They open on All and Anyone.

### A row

| Part | What it shows |
|---|---|
| Tile | The first reaction's glyph. A small count when the message has more than one. |
| Title | The message's opening, two lines at most |
| Badges | "Part 2 of 3" or "Whole reply" on a split reply; "Open in another tab"; "Shared session id" |
| Meta | Wren · the session · 5 days ago (the time of the newest reaction) |
| Reactions | A pill each: 🔥 You · ❤️ You · 👍 Jill |
| Buttons, saved | **Preview**, **Open session**, **Open at message** |
| Buttons, this conversation | **Preview**, **Show in thread** |

- **One row per message,** or per part of a split reply. Several reactions on it share the row.
- **The writer's own messages show too,** when a persona reacted to them (R2). The speaker reads "You".
- **A click on the row previews the message,** as a bookmark row's does.
- **Accessible names carry the message's opening:** "Open {session} at Wren's reply: The Dormouse doesn't need a speech…". Each pill reads "You reacted: fire".
- **No "Remember this".** It stays on Bookmarks, where the message has a label to start from.

![Grouped by session, and the row's kinds](assets/04-by-session-and-row-kinds.png)

Grouped by session, the session's title moves from each row's meta line to the group's label, as on the To-dos tab.

## States

### Search and coverage

![Search and coverage](assets/05-search-and-coverage.png)

- Search covers the message's text, who said it and the session's title. Matches are marked, bold and underlined.
- **While saved sessions are still being read,** #68's note: "This search covers the 12 saved sessions read so far." with **Load more**.
- **A session that can't be read** joins the Bookmarks screen's line: "Couldn't read: {titles}."

### Nothing to show

![Nothing to show](assets/06-nothing-to-show.png)

| Where | Words |
|---|---|
| This conversation | No reactions in this conversation yet. |
| Saved sessions, all read | No reactions in your saved sessions. React to a reply in the thread, and it shows here. |
| Saved sessions, still reading | No reactions in the saved sessions read so far. |
| A filter matches nothing | No messages here have that reaction. |
| A search matches nothing | No reacted messages in this conversation match this search. · No reacted messages read so far match this search. |
| No workspace | The session browser's own unavailable line. This conversation's reactions still show. |

With nothing read, the Reaction filter shows only **All 0**.

### Preview

![Preview](assets/07-preview.png)

- **The Workshop's read-only sheet,** with who reacted under the heading.
- **A split reply shows whole,** each part labelled, the part reacted to marked with the accent and the words "the part reacted to".
- **Close** returns to the row.

### Open at message

![Open at message lands on the part](assets/08-open-at-message-lands-on-the-part.png)

- **Open at message** opens the session at the message, through Open's confirmation, as Open at bookmark does.
- **On a split reply it lands on the part** (R3): that part is scrolled to and takes focus, not the whole reply.
- **A session open in another tab** is shown there, as on the To-dos tab.
- **Show in thread** does the same for this conversation, loading earlier turns first when it must.

## Narrow widths

![The tab in a 760px tab](assets/narrow-02-reactions-tab-760.png)

The browser's own narrow rules apply at 760px: the row's buttons drop under its text and Group by takes its own line. In a 480px tab the reaction chips wrap to a second line:

![The tab in a 480px tab](assets/narrow-02-reactions-tab-480.png)

## The theme check

![The frame's tokens swapped for a light set](assets/light-02-reactions-tab.png)

The Workshop ships warm-dark only. This frame swaps the frame's tokens for a light set, to show the tab reads no color of its own.

## Accessibility

- **Keyboard.** The tabs (arrow keys move between them), search, Group by, the reaction chips, the By group (arrow keys, as a radio group), then each row's buttons in order. Escape closes an open preview first, then the screen.
- **Reaction chips are buttons with `aria-pressed`,** in a group named "Show reactions". By is a `radiogroup` named "Reacted by".
- **Announcements, each once:** "12 messages." after a filter or search, and the coverage line as pages load.
- **Not glyph alone.** Every glyph has its registry name for a screen reader, and every pill says who.
- **Focus.** Preview returns it to the row's Preview. Open at message moves it to the message, or the part.

## On the leans

| # | Lean | If Okey flips it |
|---|---|---|
| R2 | Personas' reactions count, labeled by who | The By filter goes (frames 2 to 6). No row shows a persona's pill, and the writer's own messages never appear. The description loses "yours or a persona's". |
| R3 | A split reply's parts show apart | No "Part 2 of 3" badge (frames 2 and 4), one row per reply, the preview marks no part (frame 7), and Open at message lands on the whole reply (frame 8). |
| R4 | The screen can ship before the persona's call | No screen changes. |

## Questions, decided

Okey, 2026-12-04: "these look good! approved!" The design is approved as drawn, so each lean below is the decision.

| # | Question | Decision, as drawn |
|---|---|---|
| Q1 | Are the reaction chips pick-several, or one at a time? | **Pick several.** "The replies I loved or found funny" is one look. If one at a time: the chips become a radio group like By. No frame changes shape. |
| Q2 | Does the filter show all 19 reactions, or only those that occur? | **Only those that occur.** If all: the Reaction filter takes three lines, most chips at zero. |
| Q3 | One row per message, or one per reaction? | **Per message** (per part on a split reply), with every reaction on it as a pill. Per reaction would list one reply three times. |
| Q4 | Does Open at message open here, or in a new tab as [#70](../feature-workshop-persona-opens-saved-session/design.md)'s control does? | **Here, behind Open's confirmation,** as Open at bookmark and the To-dos tab do. All three tabs should change together if this changes. |

## What the mockups are

- `assets/reactions-screen.css` holds #68's approved rules it reuses, the proposed rules, then the page around the frames.
- `assets/reactions-screen.html` links the product's stylesheets, then that file, and builds the frames.
- `assets/render.js` renders one PNG per state at 2x. `--sheet` adds a full-page sheet, which git ignores.
- Frames 3 to 6 show the tab without its head, which doesn't change.
- The PNGs were rendered against `release/v2.18.0`'s stylesheets. The messages are *Alice*, and every glyph is the registry's.
