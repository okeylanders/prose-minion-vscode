# Session Name Draft and Session Summary: On-screen Design

**Date:** 2026-12-03
**Status:** Design approved by Okey on 2026-12-03, with every recommendation in its questions table. No product code.
**Features:** [#3 Session name draft](../feature-workshop-session-name-draft/README.md) (N1–N4 decided) and [#18 Session summary](README.md), designed as one surface.
**Mockups:** [`assets/`](assets/), built on the webview's own stylesheets.

## Summary

- **One helper call, two results.** While Save session is open on an unnamed
  room, the helper drafts the name's middle (1–10 words) and the summary's
  **Topics discussed**.
- **The name field opens with the default,** in the new format:
  `alice-ch3.md - Jill - Nov 4, 2026`. A line under it reads
  "Suggesting a name…". The draft replaces a field the writer hasn't touched.
  A field they have touched is left alone, and the suggestion waits beside it
  with **Use it**.
- **A new Summary section** sits under the name, with two parts:
  - **Topics discussed:** a text box the writer can edit, 600 characters at
    most. Its provenance line says who wrote it.
  - **Changes performed:** read-only lines the host lists from the session's
    records. No model words them (Q1).
- **The session browser shows the summary** on each row in place of the
  preview line, and its search reads it.
- **Export drafts the name the same way.** It has no summary.
- **A named room drafts nothing by itself.** Its topics say how old they are,
  and **Draft again** is there to press.

![Save session, drafted](assets/02-save-drafted.png)

## What the code does today

I read the Save and Export sheets, the session browser and its shared row,
the sessions menu and the memory sheet's helper draft, on `release/v2.18.0`.
Round three (`epic/everyday-conveniences-round-three`) adds an "Unsaved"
status to the sessions menu's trigger and a `headerAction` slot to the shared
browser. Neither changes what is drawn here.

| # | The notes say | The code says |
|---|---|---|
| 1 | The default is `excerpt — persona — Nov 6`. | Right. With no source file the first part is the literal **"Untitled session"**, so an open conversation is named `Untitled session — Jill — Nov 6`. N1 and N2 should drop that part instead (Q9). |
| 2 | Save opens with the title filled in. | It also **focuses the field and selects all of it,** so typing replaces the name. A draft that lands must keep that selection, or the writer's first keystroke lands in the middle of a new name. |
| 3 | The path line under the field shows the file name. | It is built from the title as typed (`titleSlug`, 64 characters). It will change when the draft lands. That is correct, and needs no announcement. |
| 4 | The row has a `preview`. | One line, cut with an ellipsis, under the meta line. The summary takes that place. |
| 5 | "Save again" changes a named room's title. | Yes: a named room's sheet reads **Update session** and **Save as new**, and says the room "already autosaves after each committed turn". So a named room's summary can go stale with no sheet ever opened (Q5). |
| 6 | The memory sheet's draft is the template. | Its copy is "Drafting…" as a placeholder and one failure line, "Couldn't draft a title and summary." This design uses the same shape. |
| 7 | (Not mentioned.) | The browser's search field says "Search names and session content…" and carries a "greps content" tag. Nothing on a row says where a match was found. |
| 8 | (Not mentioned.) | Full tabs and their modals are pinned warm-dark (`styles/fulltab/tokens.css`). There is no light theme to draw. |

## The Save session sheet

Order in the body, top to bottom. Only the second and fourth are new.

1. Session name (the existing field).
2. **The name line** (new): one line under the field.
3. The path line and the identity note (existing).
4. **Summary** (new): Topics discussed, then Changes performed.
5. Included in this snapshot (existing).

### The default name (N1, N2; no model)

| Room | Default |
|---|---|
| An excerpt with a source file | `alice-ch3.md - Jill - Nov 4, 2026` |
| No source file, or an open conversation | `Jill - Nov 4, 2026` |

The date is the room's start in the room's time zone, in the fixed form
`Nov 4, 2026`.

### The name line

| State | Words | Control |
|---|---|---|
| Drafting | Suggesting a name… | none |
| Landed in an untouched field | Name suggested by the helper. | **Undo** (name: "Undo the suggested name") |
| Landed after the writer touched the field | Suggested: **alice-ch3.md - The Rabbit's watch runs backward - Nov 4, 2026** | **Use it** (name: "Use the suggested name") |
| Failed, timed out, no key, or a faulty answer | (no line) | none |
| Helper drafts off, a named room, or no exchange yet | (no line) | none |

- **Touched** means any key other than Tab, Enter or Escape, a paste, a cut
  or a pointer press inside the field since the sheet opened (Q2).
- **Undo** puts the default back and keeps the line as "Suggested: … **Use
  it**", so nothing is lost either way.
- **Use it** replaces the field's text and moves the line to "Name suggested
  by the helper. **Undo**".
- **When the draft lands in an untouched field** the whole name stays
  selected, as it was at opening.
- **Save is available throughout.** Pressing it while the draft is still
  running saves the name on screen, and the late answer is dropped (Q4).

### Summary

| Part | Words |
|---|---|
| Heading | **Summary** |
| Note beside it | Searchable in the session browser. Personas see it when they look through past sessions. |
| First label | **Topics discussed** |
| Its placeholder | What was this session about? Optional. |
| Its counter | `213 / 600` |
| Second label | **Changes performed** |
| Note beside it | listed from this session's records |

**Topics discussed** is a text box, three lines tall, that the writer can
resize. Its provenance line sits directly under it:

| State | Provenance line | Control on the line |
|---|---|---|
| Drafting | The helper is drafting the topics from a few of this session's messages. (placeholder: "Drafting topics…") | none |
| Drafted, as the helper wrote it | Drafted by the helper. | **Draft again** |
| Drafted, and the room has moved on (named rooms) | Drafted by the helper at 14 turns. 9 turns since. | **Draft again** |
| The writer typed or edited it | Written by you. | **Suggest a draft** |
| Written by compaction (when that ships) | Written when this session was compacted, at 40 turns. | **Draft again** |
| Failed | Couldn't draft the topics. | **Try again** |
| No exchange yet | Nothing to draft from yet: the helper drafts once you and a persona have each said something. | none |
| Empty, helper drafts off | (no line) | **Suggest a draft** |

- **The writer's words are never written over.** Once the box holds text the
  writer typed, a draft is shown under it as **The helper's draft**, with
  **Use this draft** and **Keep mine** (state 5). Editing a helper's draft
  by even one character makes it the writer's.
- **Draft again** on a helper's own text replaces it in place. The text box
  shows "Drafting topics…" as its placeholder while it runs, and the old text
  comes back if the call fails.
- **The buttons are presses, so the setting doesn't cover them** (Q6).
  `helperDrafts` off stops the automatic draft on opening. Draft again,
  Suggest a draft and Try again still work, as "Suggest from my folders"
  does.
- **Over the limit:** the counter turns to `662 / 600` in the error color
  and bold, the box gets a dashed border, and a line under it reads "Topics
  discussed holds at most 600 characters. This is 62 over." The helper's own
  drafts are held to 600 by its decoder, so only the writer's typing can get
  here.

**Changes performed** is a read-only list. The host writes each line from
the session's records, in this order, and leaves a kind out when its count
is zero:

| Record | Line |
|---|---|
| File edits in `applied` or `partial` | 2 file edits applied to `alice-ch3.md` · with several files: 5 file edits applied to `alice-ch3.md`, `alice-ch4.md` and 2 more |
| To-dos | To-dos: 2 added, 1 completed, 1 dismissed |
| Project memory | Project memory: 1 note saved, 1 updated |
| Searches | 1 passage search run · 2 category searches run |
| None of the above | No changes yet. This session hasn't applied an edit, changed a to-do, saved a note or run a search. |

- At most three file names, by workspace-relative path, then "and N more".
- It is recomputed at every save, autosaves included, so it is never stale
  and needs no provenance.
- The list is not a control. It has no focus stop.

## States

### 1. Save opens on an unnamed room with an exchange

![Save opens](assets/01-save-drafting.png)

The default name, selected. "Suggesting a name…" under it. The topics box is
empty with "Drafting topics…". Changes performed is already complete: it
needs no model.

### 2. The draft landed

![The draft landed](assets/02-save-drafted.png)

Both fields were untouched, so both took the draft. The path line follows
the new name.

### 3. The writer typed a name first

![The writer typed a name first](assets/03-save-writer-typed-a-name.png)

The typed name stays. The suggestion waits on the name line with **Use it**.
The topics box was untouched, so it took its draft. The two fields are
judged separately.

### 4. The draft failed

![The draft failed](assets/04-save-draft-failed.png)

- **The name:** nothing. The default is a usable name (the note's point 7).
- **The topics:** one quiet line, "Couldn't draft the topics.", with **Try
  again**. An empty summary isn't self-explanatory the way a default name
  is, and the memory sheet already says its own failure this way.
- The same state covers no API key, a timeout, a faulty answer and a cut-off
  reply. The line never names the cause. The Output channel has it.

### 5. The writer's own topics, and a draft asked for

![The writer's topics and a draft](assets/05-save-writer-topics-and-a-draft.png)

The writer pressed **Suggest a draft**. Their text is untouched. The draft
sits under it in a dashed box. **Use this draft** replaces the box's text
and the provenance becomes "Drafted by the helper." **Keep mine** removes
the dashed box.

### 6. Topics over the limit

![Topics over the limit](assets/06-save-topics-over-the-limit.png)

**Save session** is `aria-disabled`, still focusable, and described by the
footer's line: "Topics discussed is 62 characters over its 600. Shorten it
to save."

### 7. A named room

![A named room](assets/07-save-named-room.png)

- **Nothing is drafted on opening:** no name line, no call (N4).
- The summary is what the session holds. A helper's draft says the turn
  count it was drafted at and how many turns have passed.
- **Draft again** is the refresh. It replaces a helper's or compaction's
  text; beside the writer's own it offers the draft (state 5).
- A named room saved before this feature has an empty topics box with
  **Suggest a draft**.

### 8. No exchange yet

![Nothing to draft from](assets/08-save-nothing-to-draft-from.png)

The default name, no call, the reason on the provenance line, and "No
changes yet."

### Not drawn

- **Helper drafts off:** state 8's layout with no provenance line and a
  **Suggest a draft** control, and no name line.
- **No workspace or several roots:** the sheet's existing amber notice. The
  name and topics fields are disabled as the name field is today, and no
  draft is asked for.
- **Saving:** the fields lock and the button reads "Saving…", as today.

## The session browser

![Browser rows](assets/09-browser-rows.png)

A row with a summary shows it where the preview line was:

| Line | Words |
|---|---|
| Topics | `TOPICS` then the text, two lines at most, then an ellipsis |
| Changes | `CHANGES` then the same counts on one line, joined by " · ", with no file names |
| Provenance | Topics drafted by the helper at 23 turns · Topics written by you · Topics written when this session was compacted · No topics yet |

- **A session saved before this feature** keeps its preview line, as the
  fourth row shows.
- **A session with no changes** reads "No changes".
- **The Current session row** shows its summary once it has one. Nothing
  drafts one for it (Q8).
- **The row's full topics** are in its `title`, as the preview's are today.

### Search

![Search matching a summary](assets/10-browser-search-match.png)

| Part | Before | After |
|---|---|---|
| Field name | Search session names and content | Search session names, summaries and content |
| Placeholder | Search names and session content… | Search names, summaries and session content… |

- A row matched in its summary gets a **Matched in summary** tag after its
  title. The matched words are marked: a tinted background, bold and
  underlined, so the mark doesn't rest on color.
- A matched topics line is shown whole, not cut at two lines.
- A row matched by name or content looks as it does today.

### Editing a summary from its row

![Editing from the row](assets/11-browser-edit-summary.png)

- **A new utility button,** between Rename and Duplicate. Its name is "Edit
  the summary of {title}".
- It opens the Summary section inside the row, with **Save summary**,
  **Cancel** and **Draft again** (or **Suggest a draft**).
- **Save summary** writes only the summary, through the named-session lock,
  as Rename does. A session that is busy or needs recovery answers in the
  browser's existing words.
- **Draft again** here reads the saved session on the host. The webview
  sends the session id only.
- Escape cancels the edit and returns focus to the utility button. It does
  not close the browser, as Rename's Escape doesn't.
- Leaving the text box does **not** save, unlike Rename. A paragraph is too
  much to commit by accident.

### The sessions menu

No change. A Recent item's `title` gains the topics, cut at 200 characters.

## The Export sheet

![Export, drafting](assets/12-export-drafting.png)

![Export, drafted](assets/13-export-drafted.png)

- The **Export name** field gets the same name line, with the same words and
  rules.
- **One draft serves the room as it stands.** Opening Export after Save
  (with no new turn between) shows the name at once, with no second call.
- A named room exports under its title and drafts nothing.
- Export shows no Summary section. The transcript doesn't carry the summary
  (Q10).

## Narrow widths

The sheet is `min(860px, 100%)` and takes its narrow rules at 520px.

![The Save sheet in a 480px tab](assets/narrow-02-save-drafted.png)

- The name line and the provenance line wrap. Their controls drop to a
  second line when they must.
- "listed from this session's records" wraps under its label below about
  400px.

![Browser rows in a 480px tab](assets/narrow-09-browser-rows.png)

- The row's summary keeps its three lines. Open drops under the text, as
  today.
- The summary editor takes the row's full width.

## Accessibility

- **The name line is a live region** (`role="status"`, polite). It announces
  "Suggesting a name…" once, then its landing line once. A failure announces
  nothing.
- **The topics' provenance line is a live region** only while a draft is
  running or has just settled. "Written by you." after typing is not
  announced.
- **The two regions never speak together for one draft.** When both land
  from the one call, the name line speaks and the provenance line updates
  silently. The topics' failure line is the exception, since the name has
  nothing to say then.
- **The name field is described by** the sheet's description, the path note
  and the name line.
- **The topics box is labelled** "Topics discussed" and described by its
  provenance line, its counter and, when over, its error (`role="alert"`,
  `aria-invalid`).
- **Changes performed** is a group named by its label, holding a plain list.
- **A disabled Save stays focusable,** with its reason as its description.
- **Keyboard order:** name, the name line's control, topics, the provenance
  line's control, (the offered draft's two buttons), Cancel, Save. Enter in
  the name field saves, as today. Enter in the topics box is a new line.
- **Not color alone:** the over-limit state has a dashed border and words;
  a search match is bold and underlined; provenance is always words.
- **Reduced motion:** the small ring beside "Suggesting a name…" doesn't
  spin.

## Questions, decided

Okey, 2026-12-03: "You answered your questions (or at least gave leans on them); those sounded right." Each recommendation below is the decision. The notes' own open questions are folded in.

| # | Question | Decision |
|---|---|---|
| Q1 | Does a model word the changes, as #18's note says ("the helper only words them")? | **No. Show the host's own lines.** They are counts and file names the host already holds, and #3 made the same call for the excerpt name and the date. The helper still receives the list, so the topics don't repeat it. This changes the note's plan. |
| Q2 | What counts as "touched"? | **Any typing key, paste, cut or pointer press in the field.** Placing the caret is a sign the writer is about to edit. Tab through the field doesn't count. |
| Q3 | Does a landed suggestion need Undo? | **Yes, one word.** A swap the writer didn't ask for should be one press to reverse, and it costs one link. |
| Q4 | Save pressed while the draft runs? | **Save what's on screen and drop the late answer.** The row says "No topics yet", and the row's editor can draft later. No write happens after the sheet closes. |
| Q5 | When does the helper run? (#18's first question) | **On Save and Export opening on an unnamed room, and on a press.** Never on autosave. A named room's topics show their age ("9 turns since") rather than refresh themselves. |
| Q6 | Does `helperDrafts` off also turn off the buttons? | **No.** It stops automatic drafts. A press is its own consent, as with "Suggest from my folders". The setting's description should say so when N3 renames it. |
| Q7 | How long is the topics text? (#18's "the bound") | **600 characters, about four sentences.** The row shows two lines, and recall's catalog shows it whole. The helper is asked for one to three sentences. |
| Q8 | Do unsaved rooms get a summary? (#18's second question) | **Changes yes, topics only once drafted for a sheet.** The changes list is free, so the rolling checkpoint can carry it. Topics are drafted only when a sheet opens, and that draft is kept with the room. |
| Q9 | What is the default name with no source file? | **`Jill - Nov 4, 2026`.** Drop "Untitled session" as a first part. It says nothing, and the date and persona already tell rows apart. |
| Q10 | Does Export carry the summary? | **Not in this build.** The transcript projection has its own include and omit decisions, and this would be a new one. Worth its own small decision later. |
| Q11 | Is the summary shown to the room's own personas? (#18's last question) | **No. It is a finding aid:** the browser, `transcript.catalog` and `transcript.search`. The room's personas already hold the conversation. |
| Q12 | Which turns does the helper read? (#3's open question) | **The first two writer messages with the first reply, and the latest exchange.** Count a guest's reply as a reply. For topics on a long room, also send the latest three writer messages, cut short, so the middle isn't lost. |
| Q13 | Does the row show file names in its Changes line? | **No, counts only.** The row is one line. The Save sheet and the row's editor show the names. |
| Q14 | Does editing a summary from the row save on blur, as Rename does? | **No. Save summary and Cancel.** |
| Q15 | What is the field called in code? | **`description`,** as #18's note proposes, holding `topics` and its provenance. "Summary" stays the on-screen word. A project memory note already has a `summary` too, which is one more reason to keep the code name apart. |

## What the mockups are

- `assets/session-name-and-summary.html` links the product's stylesheets.
  Only the rules under "PROPOSED" are new: the name line, the Summary
  section, the row's summary and its match mark.
- `assets/render.js` renders one PNG per state at 2x, cropped to the sheet
  or the browser, and two states again as they sit in a 480px tab.
  `--sheet` adds a full-page sheet, which git ignores.
- Frames 2 to 8 leave out "Included in this snapshot" to keep the images
  small. It is unchanged.
- The browser frames show the toolbar and rows without the modal's head and
  foot, which don't change.
- The narrow frames are 432px wide with the sheet's own 520px rules applied
  by hand, since a frame isn't a viewport.
- The text is *Alice*.
