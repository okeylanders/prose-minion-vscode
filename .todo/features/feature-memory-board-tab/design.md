# Memory Board Tab: On-screen Design

**Date:** 2026-12-03
**Status:** Design approved by Okey on 2026-12-03, with every recommendation in its questions table. No product code.
**Feature:** [README](README.md) (#63). M1–M4 are open; this design recommends on each.
**Mockups:** [`assets/`](assets/), built on the full tabs' own stylesheets.
**Companion:** [#49, the helper reviews project memory](../feature-workshop-memory-maintenance/design.md), designed on this board.

## Summary

- **A third full tab, "Memory board".** It reads the project's memories and
  lays them out as notes, one band per kind, in the kinds' own order:
  Decisions, Canon, Themes, Ideas, Open threads, Preferences.
- **Bands, not columns.** Each kind is a heading with its notes wrapping
  under it. Six columns don't fit beside a rail until a tab is very wide,
  and kinds hold very different numbers of notes (Q1).
- **A color for each kind, and never only a color.** Every note also shows
  its kind's icon and its kind's word.
- **Memories loaded in full come first** in their band, marked "In full"
  with the manager's eye.
- **"Show older memories"** adds superseded and archived notes to their
  bands, dashed and labelled in words.
- **A note opens in a sheet** with its whole text and the manager's own
  actions: Edit, Always load in full, Archive, Restore, Open file. Every one
  goes through Project Memory's existing write path.
- **Three ways in:** the command "Open Memory Board", a "Memory board" item
  in the Workshop's sessions menu, and "Open board" in the Memory modal.

![The board](assets/01-board.png)

## What the code does today

I read the Memory modal and its rows, the note types, the full-tab shell and
the Lightbox, on `release/v2.18.0` and on round three's branch.

| # | The note says | The code says |
|---|---|---|
| 1 | "Notes" that can be "pinned". | **On screen they are "memories", and pinned is "Always load in full".** The modal is titled "Project memories", its badge reads "Loaded in full", and the toggle's name is "Always load in full: {title}". `pinned` is only the field's name. The Settings descriptions say "notes". This design uses the modal's words (Q2). |
| 2 | The manager's actions are "edit, pin, archive". | It has more: **Edit**, **Restore**, **Archive**, **Always load in full**, **Open file**, inline **Rename**, and **Delete** with a confirm. It also has a "Needs attention" section for files it can't read, with Open file only. |
| 3 | Statuses are in effect, superseded and archived. | Stored status is `active` or `archived`. **Superseded is derived:** a memory is superseded while another readable memory names it in `supersedes`. So a note can't be "set to superseded" by itself. This matters to #49. |
| 4 | Each note shows "its title and the start of its body". | Every memory has a one-line **summary**, which is what personas see in the catalog. The board shows the title and the summary (Q4). |
| 5 | The manager is reached "from the sessions menu and the settings Memory tab". | Right. Round three adds a **Memory settings** button under the modal's description (`headerAction`). "Open board" sits beside it. |
| 6 | Full tabs render through `FullTabShell`. | The shell always has a rail. A rail can collapse only by opt-in, and never beside an aside. There are no narrow rules for a tab with no aside: the Workshop gets its own from the collapse. The board needs its own narrow layout. |
| 7 | (Not mentioned.) | The manager's chips, badges and row notes are scoped to the Workshop's surface (`[data-pm-surface="workshop"]` in `styles/workshop/memory.css`). A second tab that shows them needs them moved to the frame, as the saved-item styles were. |
| 8 | (Not mentioned.) | The memory sheet (new, edit) is a Workshop component. The board needs it too, so it moves to the full tabs' shared components, or the board hosts its own mount of it. |
| 9 | (Not mentioned.) | Full tabs are pinned warm-dark. There is no light theme to draw. |

## The tab

| Part | Words |
|---|---|
| Tab title | Memory board |
| Eyebrow | Prose Minion · Project memory |
| Heading | **Memory board** |
| Subtitle | {folder name} · 14 memories in effect |
| Search field's name | Search project memories |
| Its placeholder | Search titles, summaries and notes… |
| Primary button | **New memory** |
| Rail's name | Kinds and filters |
| Main region's name | Memory board |

One board per window. Opening it again reveals the tab that's already open.

### The rail

**Kinds.** Six toggle buttons, which are the color key and the filter at
once. Each shows its swatch with the kind's icon, the kind's name, a short
gloss and its count.

| Kind | Color token | Gloss |
|---|---|---|
| Decisions | amber | choices the project made |
| Canon | blue | story facts: what happens |
| Themes | pink | what the story is about |
| Ideas | green | possibilities, not chosen yet |
| Open threads | coral (the accent) | questions to come back to |
| Preferences | a neutral paper | how you like to work |

- Each is a button with `aria-pressed`. Its name is "Show Decisions, 3".
- Turned off, its band leaves the board. The button gets a dashed border and
  its name is struck through, so the state doesn't rest on color.
- The glosses are the type's own definitions, shortened.
- Which kinds are shown is remembered per window.

**Show older memories.** A checkbox, off by default and remembered per
window. Its note: "2 superseded and 2 archived. Personas find these only by
searching."

**Loaded into each conversation.** The manager's own chips, unchanged: "14
active", "3 in full · ≈ 1,240 of 5,000 tokens", "list · ≈ 620 of 1,500
tokens", and "1 file needs attention" in amber when there is one.

**Three quiet buttons:** Memory settings, Open memory folder, Open in the
manager.

### A band

A heading with the kind's icon, its name and its count, then its notes in a
grid that fills the row (188px at least per note).

- **Order inside a band:** memories loaded in full first, then the rest,
  newest change first. Older memories, when shown, come last.
- **An empty kind keeps its band,** with one dashed line: "No ideas yet."
  The board always shows all six, so the structure is learnable.
- **A long band shows its first eight,** then **Show all 61 canon** (state
  8). Loaded-in-full memories are always among the eight.

### A note

| Part | What it shows |
|---|---|
| Top strip | The kind's color |
| First line | The kind's icon and word, in small capitals |
| Mark, when set | **In full**, with the eye icon |
| Title | Up to three lines |
| Summary | Up to three lines |
| Foot | Who and when: "You · Nov 4", "Jill · Oct 29" |

- **It is one button.** Pressing it opens the memory.
- **Its accessible name is the whole note in words:** "The Rabbit's watch
  runs backward. canon, always loaded in full. proposed by Jill, Nov 4."
- **An older note** has a dashed outline, no fill and no shadow, and a
  **Superseded** or **Archived** tag in place of the In full mark.
- **A note another window is editing** shows the manager's "Being edited"
  tag, and its actions wait.
- No tilt, no handwriting font. The notes read as paper by their shape and
  strip. Slanted text is harder to read and blurs at small sizes.

## States

### 1. The board

![The board](assets/01-board.png)

A 1280px tab. Focus is on a canon note.

### 2. Show older memories

![Older memories](assets/02-older-memories.png)

Older memories join their bands, last. Each band's count reads "4 · 2
older". In this frame three kinds are also turned off in the rail, which
shows how an off kind looks.

### 3. A memory, opened

![A memory, opened](assets/03-memory-opened.png)

| Part | Words |
|---|---|
| Eyebrow | canon · always loaded in full |
| Heading | The memory's title |
| First block | Its summary |
| Body | Its whole text, as Markdown |
| Saved | Nov 4, 2026 · proposed by Jill, saved by you |
| From | The session's title, or "Written on the board", "Written in the manager" |
| Replaces / Replaced by | The linked memories' titles; each opens that memory |
| Toggle | **Always load in full**: "Its whole text goes into every conversation. Otherwise personas see its title and summary and open it when they need it." |
| Footer note | Changes save to the memory's file right away. |
| Buttons | **Open file**, **Archive**, **Edit** |
| Close button's name | Close this memory |

- **Edit** opens the memory sheet, the one the manager opens. Saving
  returns to the board with the note in place.
- **Always load in full** saves on the press. A memory that doesn't fit
  shows the manager's own line under the toggle, with its "Doesn't fit in
  full" badge.
- **Archive** closes the sheet. The note leaves its band (or turns dashed,
  with older memories shown). The board's status line reads "Archived. Show
  older memories to find it." with **Undo**, which restores it.
- **Delete is not here** (Q6). The footer of the manager already says what
  Delete does, and the manager is one button away.
- **Left and Right** move to the previous and next note in the band while
  the sheet is open. The sheet's heading announces the new title.
- **Escape** closes the sheet and returns focus to its note.

### 4. An older memory, opened

![An older memory, opened](assets/04-older-memory-opened.png)

The same sheet with **Restore** as its primary action and no toggle. Its
footer note: "Restore puts this memory back in effect." A superseded
memory's "Replaced by" names the memory that replaced it.

### 5. No memories yet

![No memories yet](assets/05-empty.png)

> **No memories yet**
> A memory is something this project's personas start each conversation
> knowing. Save a Workshop reply to memory, let a persona suggest one, or
> write one here.

**New memory**, then six outlined notes, one per kind, each with its gloss.
They are a list, not buttons. The rail's counts are zero and "Show older
memories" is unavailable, with "None yet."

### 6. Memory is off

![Memory is off](assets/06-memory-off.png)

> Memory is off, so personas don't read these. You can still read, edit and
> archive them, and change which load in full.

With **Memory settings** on the notice. The board works as usual. These are
the manager's words, less "Turn memory on in Conversation settings", which
names a Workshop surface the board isn't in.

### 7. No folder open

![No folder open](assets/07-no-folder.png)

The manager's own words: "Project memory isn't available here: no folder is
open. Open a single folder to use project memory." For several folders:
"…this workspace has several folders. Open a single folder to use project
memory." Search and New memory are unavailable.

### 8. Many memories

![Many memories](assets/08-many-memories.png)

A band of 61 shows eight and **Show all 61 canon**. Pressing it expands that
band in place; the button becomes **Show fewer**. Search and the kind
toggles are the other two ways to cut a large board down.

### 9. Search

![Search](assets/09-search.png)

- The subtitle reads "4 of 14 match "watch"".
- Bands show only matching notes, with "1 of 4" as the count. A kind with
  no match keeps its band with "No canon matches this search."
- Matched words are marked: tinted, bold and underlined.
- A match in the body only shows the note with a line under its summary:
  "Matched in its text."
- Search reads older memories only when they're shown.

### Loading, and a folder that can't be read

Not drawn. Both use the manager's words on the board's notice line:

| State | Words |
|---|---|
| Loading | Reading this project's memories… |
| The folder can't be listed | The memory folder couldn't be listed just now. Your memory files weren't touched. (with **Try again**) |
| An action was refused | The host's own sentence, as an alert |
| Files need attention | 1 memory file needs attention and isn't on the board. (with **Open in the manager**) |

### 10. The ways in

![The ways in](assets/10-ways-in.png)

| Where | Words |
|---|---|
| Command Palette | Prose Minion: **Open Memory Board** (`prose-minion.openMemoryBoard`) |
| The Workshop's sessions menu | **Memory board**, directly under "Memory…". No ellipsis: it opens a tab, not a dialog. |
| The Memory modal | **Open board**, beside round three's "Memory settings". Its name is "Open the memory board". It closes the modal. |
| The Workshop settings' Memory tab | A line under the manager's link: "See them on the **Memory board**." |

## Narrow widths

The shell has no narrow rules for a tab without an aside, so the board
brings its own, at 900px.

![A 760px tab](assets/narrow-01-board-760.png)

- **The rail lies across the top.** The kinds become chips (swatch, name,
  count) with the glosses dropped. Older memories, the figures and the three
  buttons follow in rows.
- **The header stacks** at 1100px, as every full tab's does: search and New
  memory move under the title.
- **The tab scrolls as one page.**
- **Notes are three across at 760px.**

![A 480px tab](assets/narrow-01-board-480.png)

Two across at 480px, one below about 420px.

![A memory opened in a 480px tab](assets/narrow-03-memory-opened-480.png)

The sheet's meta rows keep two columns and its footer buttons wrap under
the note.

**Wide.** At 1240px and above the rail is the shell's 372px and notes are
four across. At a 1600px tab they are five or six across. The bands stay full width.

## Accessibility

- **Headings.** Each band's name is an `h2`, so a screen reader can jump
  kind to kind.
- **Keyboard.** Each band is one Tab stop. Inside it, the arrow keys move
  between notes (Left and Right along the row, Up and Down between rows),
  Home and End go to the band's first and last note, and Enter or Space
  opens the note. Focus is remembered per band.
- **Focus ring.** The frame's coral outline, two pixels, outside the note.
- **Not color alone.** Kind: icon and word on every note, band and toggle.
  In full: the eye and the words. Older: dashed outline and the word. A kind
  turned off: dashed and struck through. A search hit: bold and underlined.
- **Contrast.** Note text is the frame's own text colors on a fill that is
  11% of the kind's color over the surface. The kind's word uses the kind's
  color at full strength on that fill. The mockups are the check: each kind
  word is at least as bright as the amber and blue the frame already uses
  for small text.
- **Announcements, each once,** through one polite status line: "14
  memories.", "4 of 14 match watch.", "Showing older memories. 4 added.",
  "Archived. Show older memories to find it.", "Restored.", and "1 new
  memory: {title}." when one arrives from a Workshop room.
- **The opened note** is a dialog labelled by its title. Its toggle is a
  native checkbox, labelled "Always load in full" and described by its
  note.
- **Reduced motion.** Nothing on the board moves.

## Questions, decided

Okey, 2026-12-03: "You answered your questions (or at least gave leans on them); those sounded right." Each recommendation below is the decision. The note's M1–M4 are folded in.

| # | Question | Decision |
|---|---|---|
| Q1 | Columns or bands? | **Bands.** Six columns beside a 372px rail are 145px each at a 1280px tab, too narrow for a title. Bands also survive one kind holding 60 notes and another holding one. |
| Q2 | "Memories" or "notes"? | **"Memories", the modal's word,** on the board and in #49 ("Review memories"). The feature notes and two setting descriptions say "notes". Pick one word for all of it; I'd pick this one because the writer has already seen it on the modal's title. |
| Q3 (M1) | Read-only, or editable? | **Read and act.** Open, Always load in full, Archive and Restore on the board; Edit opens the existing sheet. No text is edited on a note's face. |
| Q4 | Title and the start of the body, or title and summary? | **Title and summary.** The summary is one line written to stand alone, and it is what personas see. The body is in the opened note. |
| Q5 (M2) | Drag a note to another band to change its kind? | **Later, and not by drag alone.** A kind change is an edit to the file. When it comes, pair the drag with a "Move to…" menu on the opened note, for keyboards, and an Undo line. |
| Q6 | Is Delete on the board? | **No.** Archive is the board's way to put a memory away, and it can be undone. Delete stays in the manager, behind its confirm. |
| Q7 | Do empty kinds keep their bands? | **Yes,** with one dashed line. Six fixed bands make the board the same shape every time. |
| Q8 | How many notes does a long band show first? | **Eight,** then "Show all 61 canon". |
| Q9 | Does the board follow changes made elsewhere? | **Yes.** It reads the same list the manager does and takes each newer one, so a memory saved in a Workshop room appears, announced once. |
| Q10 | Does a note show its source turn? | **The session's title, as text.** A jump to the turn needs the Workshop tab that holds that session; leave it for a later pass. |
| Q11 | Can the rail collapse, as the Workshop's can? | **No.** It is the color key, and at narrow widths it becomes a short row of chips. |
| Q12 (M3) | Was a design pass needed? | This is it. |
| Q13 (M4) | Does it pair with #49? | **Yes.** #49's design puts Review on this board's header and its proposals in a lane above the bands. |
| Q14 | A light theme? | **None.** Full tabs are warm-dark only. The kind colors are tints of the frame's own six color tokens, so a future light theme would re-tint them in one place. |

## What the mockups are

- `assets/memory-board.css` holds every proposed rule, under
  `[data-pm-surface="memory"]`.
- `assets/memory-board.html` links the full tabs' stylesheets, then that
  file. `memory-board.js` holds the templates and the *Alice* memories;
  `memory-board-frames.js` builds these frames. #49's mockup reuses the
  first two.
- `assets/memory-board-mockup.css` is the page around the frames and ships
  nowhere. It also applies the narrow rules by hand to the 760px and 480px
  frames, since a frame isn't a viewport.
- `assets/render.js` renders one PNG per state at 2x, cropped to the tab or
  the sheet. `--sheet` adds a full-page sheet, which git ignores.
- The logo is a placeholder tile. The token figures on the chips are made
  up.
