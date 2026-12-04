# A Voice Model Reads the Passage Aloud: On-screen Design

**Date:** 2026-12-03
**Status:** Design approved by Okey on 2026-12-03, with every recommendation in its questions table. No product code.
**Feature:** [README](README.md) (#61). V1–V5 are open; this design recommends on V2–V5 and leaves V1's provider check to the note.
**Mockups:** [`assets/`](assets/), built on the webview's own stylesheets.

## Summary

- **A fourth button in the Cadence tool, "Read aloud",** beside Measure,
  Listen and Scansion Report. It opens a panel, as Listen does.
- **The panel shows the price before anything is sent:** the voice model,
  the voice, the "Read with the measured rhythm" checkbox, "≈ $0.04 · 1
  call", then **Generate audio**.
- **Then a player:** Play or Pause, a seek slider and the time. It is one
  component, used in the sidebar and on the Workshop card.
- **A persona asks with a card** shaped like the paid-search card: what will
  be read, the voice, the price and **Generate**, then the same player.
  Nothing is spent until the press, and the persona never hears the audio.
- **The voice is chosen in the panel and on the card.** The voice *model* is
  a setting, picked in the panel like Listen's model.
- **The audio stays on the writer's computer,** outside the project and the
  session file. Each surface says so, and says so again when the file is
  gone.

![Read aloud, priced](assets/01-priced.png)

## What the code does today

I read the Cadence tool and the paid-search card on `release/v2.18.0`.
Cadence isn't on `main` yet, so the mockup carries a copy of its stylesheet
(`assets/cadence-as-built.css`).

| # | The note says | The code says |
|---|---|---|
| 1 | "A Read aloud button beside Measure and Listen." | There are three buttons in a two-column grid: **Measure**, **Listen** and **Scansion Report** (which shows only after a measure). A fourth completes the second row. |
| 2 | (Not mentioned.) | **"Listen" doesn't play sound.** It is a paid model's written analysis of the rhythm. Its action button is **Start reading**, the source box is labelled **Read:**, and its result is a "reading". "Read aloud" lands in the middle of those words (Q1). |
| 3 | The price comes first. | Listen already does this in a panel under the source: a model picker, an estimate line ("≈ $0.03 · 1 call"), what is sent, and the measured source. Read aloud uses the same panel and the same classes. |
| 4 | "One chapter at most (64 KiB)." | Listen's own bound is far lower, about `PROMPT_BUDGETS.cadence.listen.passageWords` words, and it says so in words when a passage is over. Measure covers the chapter; the paid step doesn't (Q5). |
| 5 | The persona's card resembles the paid-search card. | That card is `pm-cps-sheet`: a bold first line, "Where:", the price lines, then buttons. Its pending verbs are **Run** and **Cancel**, running is a bar with **Stop**, and a status line beside it is announced once. |
| 6 | (Not mentioned.) | **The card's buttons have no fill in the Workshop.** They use `.settings-button`, whose colors (`--pm-primary`) are defined only on the sidebar's root. In a full tab they fall back to plain text, as the card mockups show. I read this from the stylesheets and did not run the product. It applies to the paid-search card today. |
| 7 | (Not mentioned.) | The sidebar follows VS Code's theme, dark and light. The Workshop is warm-dark only. |

## In the Cadence tool

### The button

| Part | Words |
|---|---|
| Label | **Read aloud** |
| Role | A disclosure button (`aria-expanded`, `aria-controls` the panel), exactly as Listen is |
| While audio is generating | `aria-disabled`, described by "Wait for the audio, or Stop." |

- It sits fourth: Measure, Listen, Scansion Report, Read aloud. At 300px
  that is two rows of two.
- It shows whenever Listen shows. Before a measure, the open panel reads
  "Measure a passage first to see the price.", as Listen's does.
- Opening Read aloud closes Listen's panel, and the other way round. One
  priced panel is open at a time.
- Measure, Listen and Scansion Report stay available while audio plays. They
  are unavailable only while it generates, as they are during a Listen.

### The panel, top to bottom

| Part | Words |
|---|---|
| Hint | A voice model reads the measured passage aloud. The audio is kept on this computer, outside your project. |
| Model picker label | Voice model (Read aloud) |
| Voice label | Voice |
| Checkbox label | **Read with the measured rhythm** |
| Checkbox note | Tells the voice model where the breaths fall and which words carry the stress. It may not follow them. |
| Price line | ≈ $0.04 · 1 call |
| What is sent | Reads the passage as measured: 7 sentences, 58 words, about 25 seconds of audio. |
| Source | Measured source: **alice-ch3.md · lines 12–18** |
| Button | **Generate audio** |
| Its accessible name | Generate audio. About 4 cents, one call to GPT Audio Mini. |

- **The model picker** is the shared `ModelSelector`, for a new `voice`
  scope. It lists only models that return audio.
- **The voice** is a native select. Its options are the chosen model's own
  voices, and it is remembered per window. A model with one voice shows it
  as text, with no select.
- **The checkbox is off by default** (V4) and remembered per window.
- **The price follows every choice.** Changing the model, the voice or the
  checkbox shows "Pricing…" and then the new line.
- **"About 25 seconds"** is an estimate from the word count, said as
  "about".
- **A model with no listed price** reads "No price is listed for this
  model.", as Listen's does.

## States in the sidebar

Each image holds four frames: 300px and 440px wide, dark and light.

### 1. Priced

![Priced](assets/01-priced.png)

### 2. Generating

![Generating](assets/02-generating.png)

| Part | Words |
|---|---|
| Progress line | Generating audio… |
| Hint under the source buttons | Wait for the audio, or Stop. |
| Buttons | **Generate audio** (`aria-disabled`, described by the progress line) and **Stop** |
| After Stop is pressed | Stopping… |
| Stopped | Stopped. No audio was kept. The call may still be charged. |

The model, voice and checkbox are locked while it runs.

### 3. The player

![The player](assets/03-player.png)

| Part | Words and names |
|---|---|
| Group name | Read-aloud audio |
| Button | **Play** / **Pause** (its name changes with its state) |
| Slider | "Position", with a value text of "7 seconds of 25" |
| Time | 0:07 / 0:25 |
| Facts, line one | **alice-ch3.md · lines 12–18** |
| Facts, line two | Sage · GPT Audio Mini · with the measured rhythm |
| Buttons | **Generate again…** and **Delete audio** |

- **When the audio arrives** the panel swaps the form for the player, and
  focus moves to Play. It does not start by itself (Q7).
- **Generate again…** brings the form back with its price. The audio on
  screen stays until a new one replaces it.
- **Delete audio** removes the file at once and returns to state 1. It asks
  nothing: the audio can be made again.
- **One audio per measured passage.** After Measure again on a changed
  text, the player stays with a line above it, "Read from an earlier version
  of this text", in the words Listen uses for an earlier reading.
- **Keys:** Space or Enter on the button plays and pauses. On the slider,
  Left and Right move 5 seconds, Home and End go to the ends.
- **The audio stops** when the Cadence tool is left for another tool or
  tab, and when the editor is closed.

### 4. The rhythm checkbox, unavailable

![The rhythm checkbox, unavailable](assets/04-rhythm-unavailable.png)

| Part | Words |
|---|---|
| Label | Read with the measured rhythm |
| Reason | Not available: this voice model doesn't take reading instructions. Choose another voice model to try it. |

- It is `aria-disabled`, not `disabled`: it takes focus and a screen reader
  reads it. The reason replaces the note and is its description.
- Space and a click do nothing. It shows unchecked, and the stored
  preference is kept for a model that can use it.
- Its look: a dashed border, a dimmed label and the reason at reading
  contrast.

### 5. Over the limit

![Over the limit](assets/05-over-the-limit.png)

> Read aloud reads a passage of up to about 1,500 words. This one is about
> 4,812. Measured covers the whole passage. Select a shorter passage to hear
> it.

The line is an alert. **Generate audio** stays focusable, `aria-disabled`,
described by the line. No price is shown, since nothing can be sent.

When the model's own limit is the lower one, the line names it: "This voice
model reads up to about 600 words at a time."

### 6. No voice model available

![No voice model](assets/06-no-voice-model.png)

> No voice model is available with your OpenRouter key, so there is nothing
> to read with. Measure, Listen and Scansion Report work as they did.

- **Check again** reads the model catalog once more.
- No picker, voice or checkbox is drawn: there is nothing to pick.
- **No key at all** reads "Add an OpenRouter key in Settings to use Read
  aloud.", as Listen's line does.

### 7. The audio file is no longer available

![The audio is gone](assets/07-audio-gone.png)

> **This audio is no longer available.** It was kept on this computer and
> has been removed. Generate it again to listen.

The price and **Generate audio** follow directly, with the voice and
checkbox the audio was made with. The line is a status, announced once when
the panel finds the file missing: on opening, or on a press of Play.

### 8. Failed

![Failed](assets/08-failed.png)

| Cause | Words |
|---|---|
| Provider error | The audio didn't come back: the provider returned an error. Nothing was kept, and the call may still be charged. |
| The reply held no audio | The reply held no audio Cadence could play. Nothing was kept. The provider may charge for this call. |
| The key changed | The API key changed while the audio was being generated. Nothing was kept. |
| The price changed between the estimate and the press | The price changed. Check it, then generate the audio. |
| The measurement is gone | This measurement is unavailable. Measure again. |
| The audio couldn't be saved | The audio came back but couldn't be saved on this computer. Nothing was kept. The provider may charge for this call. |

Each is an alert above the price, and the form stays ready for another
press.

## A persona's card in the Workshop

The card is the paid-search card's shape with a player in place of the
results. Each image holds a 380px and a 680px thread, dark.

### 9. The request

![The request](assets/09-card-request.png)

| Part | Words |
|---|---|
| Card's name | Read aloud {persona} asked for |
| First line | **Read aloud: the excerpt, 7 sentences** |
| The passage | Its first sentences and its last, with an ellipsis between |
| Where | Where: alice-ch3.md, lines 12–18 · 58 words |
| Voice | A select, as in the sidebar |
| Checkbox | Read with the measured rhythm, with its note |
| Price | 1 call · ≈ $0.04 on GPT Audio Mini · about 25 seconds of audio |
| Under it | The price covers the audio. Jill doesn't hear it, and nothing is sent until you press Generate. |
| Under that | The audio is kept on this computer, outside your project and this session's file. |
| Buttons | **Generate** and **Cancel** |

- **The persona says what to read, never how.** The trailer names the
  excerpt (whole, or a passage quoted from it) or a configured file's lines.
  It can't name a voice, a model or the rhythm option (Q9).
- **The voice and the checkbox start from the window's own choices,** the
  ones the sidebar remembers.
- **While the price is worked out** the price lines read "Working out the
  price…", as the search card's do.
- **Cancel** leaves "Cancelled.", as the search card does.
- **The persona hears back** through trailer outcomes that a card was
  shown, never whether the writer generated it.

### 10. Generating

![Generating](assets/10-card-generating.png)

"Generating audio…" over the bar, and **Stop**. A stop leaves "Stopped. No
audio was kept. The call may still be charged." and the request's buttons
again.

### 11. The player

![The player](assets/11-card-player.png)

The same player, with one line of facts: "Sage · GPT Audio Mini · kept on
this computer". **Generate again…** returns to state 9 with the audio kept
until replaced. **Delete audio** returns to state 9.

Only one player sounds at a time in a window: pressing Play on one pauses
any other.

### 12. The audio is no longer available

![The audio is gone](assets/12-card-audio-gone.png)

> **This audio is no longer available.** It was kept on this computer and
> has been removed, or this session was opened on another one.

The price, then **Generate again**. The turn keeps only a reference (a file
key, the duration, the model and the voice), so a session opened elsewhere
shows this state rather than an error.

### 13. A request that can't be read

![Can't be read](assets/13-card-cannot-read.png)

| Cause | Words | Buttons |
|---|---|---|
| No voice model | No voice model is available with your OpenRouter key, so this can't be read aloud. | Check again, Cancel |
| Over the limit | This passage is about 4,812 words. Read aloud reads up to about 1,500. | Cancel |
| The file changed or is gone | The file this would read has changed since {persona} asked. Ask again to hear it as it stands. | Cancel |
| {persona} has left the room | The card stays and can still be generated: the audio is the writer's, not the persona's. | Generate, Cancel |

A trailer that is malformed, names a file outside the configured groups, or
is a second read-aloud in one reply is dropped and counted, never shown.

## Where a voice is chosen

| What | Where | Kept |
|---|---|---|
| The voice model | The panel's picker, and a row in the Settings overlay's models (`proseMinion.voiceModel`) | A setting |
| The voice | The select in the panel and on a pending card | Per window, with the panel's other preferences |
| The measured rhythm | The checkbox in the panel and on a pending card | Per window, off by default |

A card never changes the model. Its price line names the model, and the
sidebar or Settings is where to change it.

## Narrow and wide

- **Sidebar, 300px:** the four source buttons make two rows of two, and
  "Scansion Report" wraps to two lines as it does today. The estimate's text
  wraps. The player keeps one row: button, slider, time.
- **Sidebar, 440px:** one line each for the source and the estimate's first
  sentence.
- **Workshop, 380px thread:** the card's lines wrap, the voice select keeps
  its own row and the buttons wrap as the search card's do.

## Dark and light

- **The sidebar follows VS Code's theme.** Every frame is drawn in Dark
  Modern and Light Modern stand-ins, as Cadence's design was. The player
  uses the sidebar's own tokens (`--pm-primary`, `--pm-inset`,
  `--pm-border-2`) and adds no color of its own.
- **The Workshop is warm-dark only.** I drew no light card.

## Accessibility

- **Announcements, each once,** through the tool's existing live region:
  "Generating audio.", "Stopping.", "Audio ready. 25 seconds.", the stopped
  line. Failures and refusals are visible alerts and aren't repeated by the
  live region. The card uses its own status line the same way.
- **Playback announces nothing.** The time is not a live region. The
  slider's value text gives the position when asked.
- **Disabled controls stay focusable,** each with its reason as its
  description: Generate audio (over the limit, no model, pricing), the
  rhythm checkbox, and Read aloud while generating.
- **Not color alone:** Play and Pause differ by icon and name; the
  unavailable checkbox has a dashed border and words; failure has its words.
- **Focus:** to Play when audio arrives; to Generate audio after Delete
  audio; kept on Stop's place when a run settles (to Generate audio).
- **Reduced motion:** the progress bar doesn't travel.
- **Nothing plays by itself,** so a screen reader is never talked over.

## Questions, decided

Okey, 2026-12-03: "You answered your questions (or at least gave leans on them); those sounded right." Each recommendation below is the decision. V1 (which model, through which provider) is an engineering check and stays open with the note; everything below assumes it finds one.

| # | Question | Decision |
|---|---|---|
| Q1 | "Listen" writes an analysis and "Read aloud" plays sound. Is that pair clear enough? | **Keep "Read aloud" for audio, and rename Listen before 2.18 ships if you can:** "Rhythm reading" would free the listening word for the thing you hear. If Listen stays, each panel's first line carries the difference, as drawn. |
| Q2 (V2) | Where does the audio live? | **The extension's workspace storage,** as the note leans. Each surface says "kept on this computer, outside your project". |
| Q3 | How long is audio kept? | **Until the writer deletes it, with a cap:** keep the newest 20 files per workspace and remove the oldest past that. The "no longer available" state already covers a removed file. |
| Q4 (V4) | Is the rhythm checkbox on by default? | **Off,** remembered per window. |
| Q5 (V3) | How long can a reading be? | **About 1,500 words (roughly ten minutes), or the model's own limit when lower.** A whole chapter is 25 minutes or more of audio and a real charge for a first build. This differs from the note's lean. |
| Q6 (V5) | Does a persona's request need the writer's press? | **Yes, always.** |
| Q7 | Does the audio play as soon as it arrives? | **No.** Focus goes to Play. Sound that starts by itself talks over a screen reader and surprises anyone in a quiet room. |
| Q8 | A native `<audio controls>` or our own player? | **Our own three controls over an `<audio>` element.** The native bar is about 300px wide at its smallest, which fills a 300px sidebar, and it doesn't follow the sidebar's theme. |
| Q9 | Can a persona choose the voice or the rhythm option? | **No. It says what to read.** The voice and the option are the writer's, on the card. |
| Q10 | Can a persona ask for a file other than the excerpt? | **Yes: the excerpt, a passage quoted from it, or a configured file's lines,** resolved as `resource.read` resolves a pair. Never a free path. |
| Q11 | Is there a browser-voice fallback (the note's V1)? | **Not in this build.** A second, free voice with different quality would need its own label and its own R6 check. |
| Q12 | Do playback speed and a download belong here? | **Not yet.** Speed is a small later addition. Saving the file into the project is a deliberate act that deserves its own decision, since the note keeps audio out of the repository. |
| Q13 | Does the player follow the sentences as it plays? | **Later.** It needs timestamps the model may not return. It is the natural step before a persona listens back. |
| Q14 | Should the Workshop card's buttons get a fill? | **Yes, for every card that uses `.settings-button` in a full tab,** as a small fix of its own. See finding 6. |

## What the mockups are

- `assets/read-aloud.html` links the product's stylesheets and
  `assets/cadence-as-built.css`, a copy of Cadence's sheet from
  `release/v2.18.0`. Only the rules under "PROPOSED" are new: the voice
  select, the rhythm row, the player and the "no longer available" box.
- `assets/render.js` renders one PNG per state at 2x. `--sheet` adds a
  full-page sheet, which git ignores.
- The sidebar frames show the Cadence tool's source box and result tabs,
  not the Metrics header or the measured sentences, which don't change.
- The Workshop frames are a stub of a reply bubble with the real card
  classes under it.
- The model and voice names are made up. The passage is *Alice*-style.
