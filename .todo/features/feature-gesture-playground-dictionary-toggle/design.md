# Gesture Playground Can Skip the Gesture Dictionary: On-screen Design

**Date:** 2026-11-30
**Status:** Design proposed, for Okey's review. No product code.
**Feature:** [README](README.md) (#51), decisions GP1 and GP2.
**Mockups:** [`assets/`](assets/), built on the webview's own stylesheets.

## Summary

- **One checkbox, directly above the generate button:** "Write the Gesture
  Dictionary first". It is on by default and remembered per window.
- **Its note:** "Takes longer, but can be more helpful. It's a craft scan of
  the beat, written before the alternatives."
- **Off,** the run makes alternatives only. The progress skips the
  dictionary stage, and the result has no Gesture Dictionary block.
- **"Include the full Gesture Dictionary for the room" stays in place,
  unavailable,** and its reason is where the result says the run made
  alternatives only.
- **Commit and More gestures work without a dictionary.** Today both refuse
  one. That is the largest change to the note's plan; see
  [What the code does today](#what-the-code-does-today).

![Before a run, off](assets/2-off-before-run.png)

## What the code does today

I read the modal, its stylesheet, the message contract and the host's commit
path. Six things differ from the note.

| # | The note says | The code says |
|---|---|---|
| 1 | The button is **Generate**. | It reads **Generate alternatives**. After a result it becomes **More gestures** and **Regenerate all**. |
| 2 | The option is "Include the dictionary in the commit". | It reads **Include the full Gesture Dictionary for the room**. Today it is hidden when there is no dictionary, not disabled. |
| 3 | With the toggle off, the draft stores an empty dictionary. | **Nothing can be committed without a dictionary.** The Commit button is disabled, `validateGesturePlaygroundDraft` (`GesturePlaygroundOneShotCommit`) answers "Generate a Gesture Dictionary and alternatives before committing.", and `GesturePlaygroundConfigCodec` rejects a blank `dictionaryMarkdown`. |
| 4 | More gestures follows the toggle. | **More gestures needs a dictionary.** The button is disabled without one, the `more` payload requires `dictionaryMarkdown`, and `GesturePlaygroundService` refuses a blank one. |
| 5 | The progress skips the `dictionary` stage. | The last stage reads "Validating the craft scan", and the line under the button reads "craft scan + alternatives". Both name the scan. |
| 6 | (Not mentioned.) | The progress text and its token count share one live region, so a screen reader hears every count update. |

What this means for the build:

- **The commit path must accept a blank dictionary** in three places: the
  modal's Commit gate, the host's draft validation and the config codec.
- **The config codec change is forward-only.** A session holding an
  alternatives-only commit has a blank `dictionaryMarkdown`, which the
  released reader rejects. I have not checked whether it refuses the whole
  session or only that config. The ADR addendum should settle it under
  [ADR 2026-07-30](../../../docs/adr/2026-07-30-workshop-session-codec-evolution.md).
- **The host should refuse** a draft with `includeDictionaryInCommit: true`
  and a blank dictionary.
- **More gestures needs a variant with no dictionary** in its request (Q3).

Two smaller findings, outside this feature:

- **The footer's Cancel and Commit styles** live in
  `components/workshop/standingDirectiveRail.css`, not in the modal's sheet.
- **The footer collides below about 430px.** At a 380px tab the model
  chip, the count and Cancel overlap. It is there today and this design
  doesn't change it. It shows in the narrow mockups.

## The control

A checkbox row in the shape of the modal's existing "Include the full
Gesture Dictionary" row: checkbox, a bold label, a small note under it.

| Part | Words |
|---|---|
| Label | **Write the Gesture Dictionary first** |
| Note | Takes longer, but can be more helpful. It's a craft scan of the beat, written before the alternatives. |

**Where it sits.** Directly above the generate button, always:

- before a run, above **Generate alternatives**;
- during a run, above the progress panel;
- after a result, above **More gestures** and **Regenerate all**.

It is one element in one place in the body's order. It never moves to the
footer, which holds the model and the commit.

**What it changes at once.** Only itself, and one line of existing copy
under the button:

| Toggle | The line under Generate alternatives |
|---|---|
| On | one deliberate model call · craft scan + alternatives · commit never re-runs it |
| Off | one deliberate model call · alternatives only · commit never re-runs it |

**It is a preference, not a draft field.** Editing a draft field discards
the result on screen (`invalidateGeneratedArtifacts`). Changing the toggle
doesn't. It decides what the next run asks for.

**Remembered per window (GP1).** `useGesturePlayground`'s `persistedState`
is empty today. It gains one boolean, as `useWorkshopSelectedText` holds
`includeSelectedText`. Absent means on. The modal takes the value and a
change callback as props. It is not part of the draft and not in the
session.

**On-screen words.** The modal calls the menu "alternatives", so the copy
says "alternatives only". "Menu-only" stays a word for the code.

### Accessible name and keyboard

- **Role and name.** A native checkbox. Its name is the label alone:
  "Write the Gesture Dictionary first" (`aria-labelledby` the bold text).
- **Description.** The note (`aria-describedby`). The existing include row
  wraps both in one `<label>`, which makes the note part of the name. This
  row should not copy that.
- **Tab order.** After the last source checkbox, before the generate
  button.
- **Keys.** Space toggles it. Enter does nothing.
- **During a run** it is `disabled`, as every field in the modal is. The
  run already has its answer.
- **Focus ring.** The accent outline the modal's other controls use.

## States

### 1. Before a run, on (the default)

![Before a run, on](assets/1-on-before-run.png)

Today's behavior, with the row added.

### 2. Before a run, off

![Before a run, off](assets/2-off-before-run.png)

The checkbox is clear and the line under the button says "alternatives
only". Nothing else changes.

### 3. Running, with the dictionary

![Running, with the dictionary](assets/3-running-with-dictionary.png)

The row stays above the progress, locked. Stages, as today:

1. Preparing the request…
2. Building the gesture dictionary…
3. Building creative alternatives…
4. Validating the craft scan…

### 4. Running, alternatives only

![Running, alternatives only](assets/4-running-alternatives-only.png)

Three stages. The `dictionary` stage is never sent:

1. Preparing the request…
2. Building creative alternatives…
3. Checking the alternatives…

"Validating the craft scan" would be untrue here, so the last stage gets
its own words (Q5).

### 5. Result with a dictionary

![Result with a dictionary](assets/5-result-with-dictionary.png)

As today. The row sits above More gestures and Regenerate all.

### 6. Result, alternatives only

![Result, alternatives only](assets/6-result-alternatives-only.png)

- **No Gesture Dictionary block,** so no Copy or Save for it.
- **The include option stays in place, unavailable,** with its reason
  (next state).
- **More gestures and Regenerate all are available.**
- **Commit is available** once a direction is selected.
- **A failed call fails as one call.** The existing error line shows
  (`role="alert"`), no dictionary is kept, and the toggle is unchanged.

### 7. "Include the full Gesture Dictionary for the room", unavailable

![The include option, unavailable, with focus](assets/7-include-unavailable.png)

| Part | Words |
|---|---|
| Label | Include the full Gesture Dictionary for the room |
| Reason | Not available: this run made alternatives only. To get a Gesture Dictionary, turn on "Write the Gesture Dictionary first" and choose Regenerate all. |

- **When it shows.** Once there is a result with no dictionary. Before any
  run the row stays hidden, as today.
- **It is `aria-disabled="true"`, not `disabled`,** so it takes focus and a
  screen reader reads it.
- **Its reason is its description** (`aria-describedby`), and replaces the
  usual small text.
- **Space and a click do nothing.** It is always unchecked. A draft with no
  dictionary commits `includeDictionaryInCommit: false`, whatever an
  earlier run left ticked.
- **Its look:** a dashed border, a dimmed label and box, and the reason at
  full reading contrast.

### 8. Alternatives-only result, toggle turned back on

![Alternatives-only result, toggle turned back on](assets/8-toggle-back-on.png)

The result stays. One line under the buttons says what will now happen:
"Regenerate all will write the Gesture Dictionary too." It shows only in
this state: a result with no dictionary, and the toggle on.

### More gestures and Regenerate all

| Button | Toggle on | Toggle off |
|---|---|---|
| Regenerate all | Writes a new dictionary and a new set of alternatives. | Writes alternatives only. A dictionary on screen is discarded with the old result, as today. |
| More gestures | Adds alternatives. It never writes a dictionary. It sends the dictionary on screen, if there is one. | The same. |

More gestures has never written a dictionary. So "follows the toggle" can
only mean it works when there is none (Q3).

### Reopened and recommended drafts

- **A draft reopened from a chip** shows what it holds. With a dictionary,
  state 5. Without one, state 6. The toggle shows the window's preference,
  not how that draft was made (Q2).
- **A draft a persona recommended** opens with the window's preference.

## Narrow widths

The modal is `min(600px, 100vw - 48px)` wide and has no rules of its own
for narrow tabs. The row needs none: it is a flex row whose text wraps.

![Before a run, off, at a 380px tab](assets/narrow-2-off-before-run.png)

![Alternatives-only result at a 380px tab](assets/narrow-6-result-alternatives-only.png)

- At a 380px tab the modal is 332px wide. The note takes three lines and
  the unavailable reason four.
- The footer's collision in these images is today's, noted above.

## Accessibility

- **The toggle:** name, description, order and keys are under
  [The control](#accessible-name-and-keyboard).
- **The unavailable option:** focusable, `aria-disabled`, reason as its
  description (state 7).
- **Progress, announced once per stage.** The stage text is the live region
  (`role="status"`, polite). The token count moves outside it, so a count
  update is not read (Q4). With the dictionary a run announces four lines;
  without it, three.
- **The progress bar** keeps its name, "Gesture generation in progress",
  and its `aria-valuetext` reads the stage and the count, as today.
- **No color alone.** On and off differ by the checkmark, and by the words
  in the line under the button.
- **Contrast.** The note uses `--pm-muted`, a step brighter than the
  `--pm-faint` the modal's other small text uses, because it carries the
  trade-off.

## Theme

The Workshop is warm-dark only. The mockups are dark. I drew no light
variant: the row uses the modal's own tokens and adds no color.

## Open questions

Each has my recommendation. Take it or change it.

| # | Question | Recommendation |
|---|---|---|
| Q1 | Does the result say a run made alternatives only? | **Yes, once,** in the unavailable include option's reason. No badge or banner. |
| Q2 | Does a draft made with the toggle off remember that when reopened? | **No new field.** It reopens with no dictionary, which says it. The toggle stays the window's preference. |
| Q3 | What does "More gestures follows the toggle" mean? | **It works without a dictionary and never writes one.** It sends the dictionary on screen when there is one, whatever the toggle says. Only Regenerate all reads the toggle. |
| Q4 | Should the token count leave the live region, so each stage is announced once? | **Yes, for both kinds of run.** It is a small fix to today's behavior, and the announcement is otherwise the same noise with or without the dictionary. |
| Q5 | What does the last stage say on an alternatives-only run? | **"Checking the alternatives".** Leave "Validating the craft scan" on a run with the dictionary. |
| Q6 | Does changing the toggle discard the result on screen? | **No.** It is a preference for the next run. State 8's one line covers the case that needs saying. |
| Q7 | Do the note's words wait for the live comparison? | **Ship these words.** If the comparison shows thinner alternatives without the dictionary, change the second sentence to "Without it, the alternatives may be thinner." |
| Q8 | Does the header's line change ("A craft scan and creative menu for one beat")? | **No.** It describes the widget, not this run. |
| Q9 | Is the toggle locked during a run? | **Yes,** as every field in the modal is. |

## What the mockups are

- `assets/dictionary-toggle.html` links the product's stylesheets. Only
  the rules under "PROPOSED" are new: the toggle row, its spacing above
  the button, the left-aligned hint line, and the unavailable look for the
  include option.
- `assets/render.js` renders one PNG per state at 2x, cropped to the
  modal, and two states again at a 380px tab. `--sheet` adds full-page
  sheets, which git ignores.
- Each frame shows the modal scrolled to its end, at a shorter height than
  the product's, to keep the images small.
- The text is *Alice*. The gesture options are made up.
