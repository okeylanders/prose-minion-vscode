# A Voice Model Reads the Passage Aloud: On-screen Design

**Date:** 2026-12-03
**Updated:** 2026-12-28, for OpenRouter's voice models and today's product ([what changed](#what-changed-on-2026-12-28))
**Status:** Approved by Okey on 2026-12-03, with every recommendation in its questions table. On 2026-12-29 Okey chose the starting voice and the rhythm switch. Okey also agreed to the rename and to listing the models that may keep text. No product code.
**Feature:** [README](README.md) (#61). [Investigation](investigation.md), [draft ADR](adr-draft.md), [plan](plan.md).
**Mockups:** [`assets/`](assets/), built on the webview's own stylesheets.

## What changed on 2026-12-28

| Was | Now | Why |
|---|---|---|
| The voice is a native select | **A button that opens a voice list:** search, favourites, recent, a sample of each voice | 14 of the 41 models offered have more than 30 voices, and two have about 500 |
| The rhythm checkbox sits under the voice | **It sits right above Generate,** in the panel and on the card, and is a setting | Okey, 2026-12-29, after hearing the test calls: "The rhythm makes a big difference and sounds nice (surface the setting where the generate button is)" |
| A button called Listen | **Rhythm reading.** Where this page says Listen, it means that tool by its old name | Okey, 2026-12-29 |
| No starting voice | **Eleven v4 Turbo, George** | Okey, 2026-12-29: "it sounds very good right out of the gate" |
| "No voice model is available with your OpenRouter key" | "The list of voice models couldn't be loaded from OpenRouter" | The list is public, so the only thing that can go wrong is reading it |
| One price line | One for each kind of price ([state 14](#14-the-price-line-for-each-kind-of-price)) | Some models charge by the character, some by the length of the audio |
| No real cost shown | The player says what it cost | #88, and OpenRouter can be asked afterwards |
| The model's limit named in words | The limit in characters, and **Choose another model** ([state 18](#18-the-models-own-limit)) | That is the unit OpenRouter lists |
| (Not drawn) | Audio that ends early ([state 19](#19-audio-that-ends-early)) | Some models stop at a length without an error |
| Audio stops when the tool is left | The same, and it **keeps playing when the sidebar is hidden** | A writer can follow along in the editor. VS Code already behaves this way |
| "Kept on this computer" | "Kept on the remote machine" in a Remote or WSL window | That is where the extension's storage is |
| The Workshop card, dark only | Dark and light | The Workshop follows VS Code's theme since #80 |

Q1 to Q3 and Q5 to Q14 stand.

## Summary

- **A fourth button in the Cadence tool, "Read aloud",** beside Measure,
  Listen and Scansion Report. It opens a panel, as Listen does.
- **The panel shows the price before anything is sent:** the voice model,
  the voice, "≈ $0.01 · 1 call", then **Generate audio**.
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

I first read the Cadence tool and the paid-search card on `release/v2.18.0`, and
checked this table again on `main` on 2026-12-28.

| # | The note says | The code says |
|---|---|---|
| 1 | "A Read aloud button beside Measure and Listen." | There are three buttons: **Measure**, **Listen** and **Scansion Report** (which shows only after a measure). They sit two and one at 300px, and in one row when wide. Four sit two by two at every width, which is one new rule. |
| 2 | (Not mentioned.) | **"Listen" doesn't play sound.** It is a paid model's written analysis of the rhythm. Its action button is **Start reading**, the source box is labelled **Read:**, and its result is a "reading". "Read aloud" lands in the middle of those words (Q1). It shipped as Listen. |
| 3 | The price comes first. | Listen already does this in a panel under the source: a model picker, an estimate line ("≈ $0.03 · 1 call"), what is sent, and the measured source. Read aloud uses the same panel and the same classes. |
| 4 | "One chapter at most (64 KiB)." | Listen's own bound is far lower, about `PROMPT_BUDGETS.cadence.listen.passageWords` words, and it says so in words when a passage is over. Measure covers the chapter; the paid step doesn't (Q5). |
| 5 | The persona's card resembles the paid-search card. | That card is `pm-cps-sheet`: a bold first line, "Where:", the price lines, then buttons. Its pending verbs are **Run** and **Cancel**, running is a bar with **Stop**, and a status line beside it is announced once. |
| 6 | (Not mentioned.) | The card's buttons had no fill in the Workshop when this was drawn. **Fixed since** (Q14 is done). |
| 7 | (Not mentioned.) | The sidebar and the Workshop both follow VS Code's theme, dark and light (#80). |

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
| Price line | ≈ $0.01 · 1 call |
| What is sent | Reads the passage as measured: 7 sentences, 58 words, about 18 seconds of audio. |
| Source | Measured source: **alice-ch3.md · lines 12–18** |
| Right above the button | **Read italics as thoughts,** then **Rhythm:** Off, Measured rhythm, or Measured rhythm and Scansion Report ([state 4](#4-thoughts-and-rhythm)) |
| Button | **Generate audio** |
| Its accessible name | Generate audio. About 1 cent, one call to Eleven v4 Turbo. |

- **The model picker** opens the shared model browser with voice models in it
  ([state 15](#15-choosing-a-voice-model)). The choice is a setting,
  `proseMinion.readAloud.model`.
- **The voice** is a button with the voice's name and how many there are. It
  opens the voice list ([state 16](#16-choosing-a-voice-and-hearing-one)). The
  last voice used with each model is remembered. A model with one voice shows
  it as text.
- **The price follows every choice.** Changing the model or the voice
  shows "Pricing…" and then the new line.
- **"About 18 seconds"** is an estimate at 190 words a minute, said as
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
| Stopped | Stopped. No audio was kept. The call may still be charged in full. |
| Once OpenRouter reports it | Stopped. No audio was kept. It cost $0.0980. |

The model, voice and direction controls are locked while it runs.

### 3. The player

![The player](assets/03-player.png)

| Part | Words and names |
|---|---|
| Group name | Read-aloud audio |
| Button | **Play** / **Pause** (its name changes with its state) |
| Slider | "Position", with a value text of "7 seconds of 18" |
| Time | 0:07 / 0:18 |
| Facts, line one | **alice-ch3.md · lines 12–18** |
| Facts, line two | George · Eleven v4 Turbo · measured rhythm · cost $0.0129 |
| While the cost is awaited | George · Eleven v4 Turbo |
| If OpenRouter doesn't report it | … · cost not reported |
| On the writer's own provider key | … · then #88's words for who billed it |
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
- **The audio pauses** when the Cadence tool is left for another tool or
  tab. It keeps playing when the whole sidebar is hidden. Closing or reloading
  the window ends it.

### 4. Thoughts and rhythm

![Thoughts and rhythm](assets/04-rhythm.png)

Two controls sit right above Generate audio, in the panel and on the card.

| Control | Words | At first |
|---|---|---|
| Checkbox | **Read italics as thoughts.** Whole sentences in italics are read quietly, as thoughts. Titles and single words aren't. | On |
| Rhythm | **Off** | Chosen |
| | **Measured rhythm.** Pauses at the measured breaths, and weight on the stressed words. | |
| | **Measured rhythm and Scansion Report.** Also uses your report's comments. A bigger request. | |

- **Both are settings,** `proseMinion.readAloud.thoughts` and
  `proseMinion.readAloud.rhythm`, remembered everywhere.
- **With no report for this passage,** the third choice is unavailable:
  "There's no Scansion Report for this passage yet."
- **Choosing a rhythm prices again,** and says "2 calls" when a small model
  first picks the words to weight. While it runs, the line reads "Finding the
  stresses…", then "Generating audio…".
- **The writer's text never changes.** Marks go only into the copy that is
  sent.
- **The player says what was used:** "measured rhythm", "rhythm and report",
  or "pauses only" if the words couldn't be picked.
- **Eleven v4 Turbo can carry all of it** by marks
  ([figures](evidence/listening-calls.md)).

For a model that can't be directed:

| Part | Words |
|---|---|
| Label | Thoughts and rhythm |
| Reason | Not available: this voice model can't be directed. It reads your words as they are. Eleven v4 Turbo and Gemini can. |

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

When the model's own limit is the lower one, see
[state 18](#18-the-models-own-limit).

### 6. The list of voice models can't be loaded

![The list can't be loaded](assets/06-no-model-list.png)

> The list of voice models couldn't be loaded from OpenRouter, so there is
> nothing to read with yet. Measure, Rhythm reading and Scansion Report work as
> they did.

- **Check again** reads the list once more.
- No picker or voice is drawn: there is nothing to pick.
- **No key at all** reads "Add an OpenRouter key in Settings to use Read
  aloud.", as Listen's line does.

### 7. The audio file is no longer available

![The audio is gone](assets/07-audio-gone.png)

> **This audio is no longer available.** It was kept on this computer and
> has been removed. Generate it again to listen.

The price and **Generate audio** follow directly, with the voice
the audio was made with. The line is a status, announced once when
the panel finds the file missing: on opening, or on a press of Play.

### 8. Failed

![Failed](assets/08-failed.png)

| Cause | Words |
|---|---|
| Provider error | The audio didn't come back: the provider returned an error. Nothing was kept, and the call may still be charged. |
| The reply held no audio | The reply held no audio Cadence could play. Nothing was kept. The provider may charge for this call. |
| Out of credit | Your OpenRouter account is out of credit, so nothing was sent. |
| Rate limited | The voice model is busy. Try again in a moment. |
| The key changed | The API key changed while the audio was being generated. Nothing was kept. |
| The price changed between the estimate and the press | The price changed. Check it, then generate the audio. |
| The measurement is gone | This measurement is unavailable. Measure again. |
| The audio couldn't be saved | The audio came back but couldn't be saved on this computer. Nothing was kept. The provider may charge for this call. |

Each is an alert above the price, and the form stays ready for another
press.

### 14. The price line, for each kind of price

![The price lines](assets/14-price-lines.png)

| Kind | First line | Then |
|---|---|---|
| By the character | ≈ $0.33 · 1 call | By the character: 8,204 characters on Eleven v4 Turbo. |
| By the length of the audio | ≈ $0.11 · 1 call | By the length of the audio, on Gemini 3.8 Flash TTS. A slower reading costs more. |
| Free | Free · 1 call | Listed at no charge: HeyGen Voice 1 Turbo. |
| Can't be worked out | No price is listed for this model. | Qwen-Audio-3.1-TTS Flash. What it cost shows with the audio. |

A free model shows only if one joins the list: none passes today's rule (draft
ADR, D3).

### 15. Choosing a voice model

![Choosing a voice model](assets/15-choose-model.png)

- The shared model browser, with voice models in it and nothing else.
- **Each price is for this passage,** so models compare directly. The rate is
  the small line under it. Before a measure, only the rate shows.
- **It opens on "Reads this passage".** Models whose limit is too low are
  under "All".
- **"Zero retention"** and **"may keep the text"** come from OpenRouter's own
  list.
- **"May keep the text" uses `--pm-warning`:** `#7f5c00` on a light theme
  (5.7:1 as drawn) and `#d7a84a` on a dark one (6.5:1). The full tabs already
  have both shades. The sidebar has no such token and falls back to coral, so
  slice 3 adds it there and to `followModeContrast.test.ts`. The favourite
  star uses the same token.

### 16. Choosing a voice, and hearing one

![Choosing a voice](assets/16-choose-voice.png)

- **A sample reads the passage's first sentence,** cut at about 200
  characters. That is the honest test: this voice, these words.
- **The button carries its price,** since pressing it spends money. Once made,
  a sample plays again for free: **Play sample**.
- **OpenRouter's page for the model** has free recordings of other text. The
  link says so.
- The star keeps a favourite. **Recent** holds the last five.

### 17. A model with hundreds of voices

![A model with hundreds of voices](assets/17-many-voices.png)

- **OpenRouter lists ids and nothing else:** no description, accent or age.
  Where an id plainly holds a name and a language, both show, with the id
  under them. Otherwise the id is the name. Nothing is guessed.
- Languages appear as filters only when the ids carry them.
- Fifty rows at a time. The search covers all of them.

### 18. The model's own limit

![The model's own limit](assets/18-model-limit.png)

> This voice model reads up to 2,000 characters at a time. This passage is
> 8,204. Choose another voice model, or select a shorter passage.

**Choose another model** opens the browser on "Reads this passage".

### 19. Audio that ends early

![Audio that ends early](assets/19-ended-early.png)

> **This may stop before the end.** The passage should take about 8 minutes,
> and this audio is about 4. The voice model may have stopped early.

It shows when the audio is under 60% of the expected length. The audio plays
as usual: it may simply be a fast reader.

## A persona's card in the Workshop

The card is the paid-search card's shape with a player in place of the
results. Each image holds a 380px and a 620px thread, dark and light.

### 9. The request

![The request](assets/09-card-request.png)

| Part | Words |
|---|---|
| Card's name | Read aloud {persona} asked for |
| First line | **Read aloud: the excerpt, 7 sentences** |
| The passage | Its first sentences and its last, with an ellipsis between |
| Where | Where: alice-ch3.md, lines 12–18 · 58 words |
| Voice | The same button and voice list as the sidebar's |
| Direction | The same two controls, right above Generate |
| Price | 1 call · ≈ $0.01 on Eleven v4 Turbo · about 18 seconds of audio |
| Under it | The price covers the audio. Jill doesn't hear it, and nothing is sent until you press Generate. |
| Under that | The audio is kept on this computer, outside your project and this session's file. |
| Buttons | **Generate** and **Cancel** |

- **The persona says what to read, never how.** The trailer names the
  excerpt (whole, or a passage quoted from it) or a configured file's lines.
  It can't name a voice, a model or the rhythm (Q9).
- **The voice, thoughts and rhythm start from the writer's own choices,** the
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

The same player, with one line of facts: "George · Eleven v4 Turbo · cost
$0.0129 · kept on this computer". **Generate again…** returns to state 9 with the audio kept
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
| No list | The list of voice models couldn't be loaded from OpenRouter, so this can't be read aloud yet. | Check again, Cancel |
| Over the limit | This passage is about 4,812 words. Read aloud reads up to about 1,500. | Cancel |
| The file changed or is gone | The file this would read has changed since {persona} asked. Ask again to hear it as it stands. | Cancel |
| {persona} has left the room | The card stays and can still be generated: the audio is the writer's, not the persona's. | Generate, Cancel |

A trailer that is malformed, names a file outside the configured groups, or
is a second read-aloud in one reply is dropped and counted, never shown.

## Where a voice is chosen

| What | Where | Kept |
|---|---|---|
| The voice model | The panel's picker, and a row in the Settings overlay's models (`proseMinion.readAloud.model`) | A setting |
| Thoughts and rhythm | Above Generate, on the panel and a pending card, and two Settings rows | Settings: thoughts on, rhythm off |
| The voice | The voice list, from the panel or a pending card | Per model, across windows, with favourites and recent |

A card never changes the model. Its price line names the model, and the
sidebar or Settings is where to change it.

## Narrow and wide

- **Sidebar, 300px:** the four source buttons make two rows of two, and
  "Scansion Report" wraps to two lines as it does today. The estimate's text
  wraps. The player keeps one row: button, slider, time.
- **The voice list, 300px:** where a voice shows its id, the sample button
  drops under it.
- **Sidebar, 440px:** one line each for the source and the estimate's first
  sentence.
- **Workshop, 380px thread:** the card's lines wrap, the voice button keeps
  its own row and the buttons wrap as the search card's do.

## Dark and light

- **The sidebar follows VS Code's theme.** Every frame is drawn in Dark
  Modern and Light Modern stand-ins, as Cadence's design was. The player
  uses the sidebar's own tokens (`--pm-primary`, `--pm-inset`,
  `--pm-border-2`) and adds no color of its own.
- **The Workshop follows it too,** since #80. The cards are drawn in the same
  two stand-ins. The writer's other choice, warm-dark, uses the same tokens and
  isn't drawn.

## Accessibility

- **Announcements, each once,** through the tool's existing live region:
  "Generating audio.", "Stopping.", "Audio ready. 18 seconds.", the stopped
  line. Failures and refusals are visible alerts and aren't repeated by the
  live region. The card uses its own status line the same way.
- **Playback announces nothing.** The time is not a live region. The
  slider's value text gives the position when asked.
- **Disabled controls stay focusable,** each with its reason as its
  description: Generate audio (over the limit, no list, pricing), the
  direction controls, and Read aloud while generating.
- **Not color alone:** Play and Pause differ by icon and name; a favourite is
  a filled star with a pressed state; failure has its words.
- **The voice list** is a dialog that takes and returns focus. A sample button
  is named in full: "Hear Adam. Less than one cent."
- **Focus:** to Play when audio arrives; to Generate audio after Delete
  audio; kept on Stop's place when a run settles (to Generate audio).
- **Reduced motion:** the progress bar doesn't travel.
- **Nothing plays by itself,** so a screen reader is never talked over.

## Questions, decided

Okey, 2026-12-03: "You answered your questions (or at least gave leans on them); those sounded right." Each recommendation below is the decision. V1 was answered on 2026-12-28: OpenRouter.

| # | Question | Decision |
|---|---|---|
| Q1 | "Listen" writes an analysis and "Read aloud" plays sound. Is that pair clear enough? | **Listen becomes "Rhythm reading"** (Okey, 2026-12-29). It shipped as Listen; the pictures show the new name. |
| Q2 (V2) | Where does the audio live? | **The extension's workspace storage,** as the note leans. Each surface says "kept on this computer, outside your project". |
| Q3 | How long is audio kept? | **Until the writer deletes it, with a cap:** keep the newest 20 files per workspace and remove the oldest past that. The "no longer available" state already covers a removed file. |
| Q4 (V4) | Is the rhythm on by default? | **Off,** one of three choices. **Reading italics as thoughts is on** (Okey, 2026-12-29: "Thoughts only is best. But, I still want the option to send measurements or measurements+scansion. Though default those to off."). |
| Q5 (V3) | How long can a reading be? | **About 1,500 words (roughly ten minutes), or the model's own limit when lower.** A whole chapter is 25 minutes or more of audio and a real charge for a first build. This differs from the note's lean. |
| Q6 (V5) | Does a persona's request need the writer's press? | **Yes, always.** |
| Q7 | Does the audio play as soon as it arrives? | **No.** Focus goes to Play. Sound that starts by itself talks over a screen reader and surprises anyone in a quiet room. |
| Q8 | A native `<audio controls>` or our own player? | **Our own three controls over an `<audio>` element.** The native bar is about 300px wide at its smallest, which fills a 300px sidebar, and it doesn't follow the sidebar's theme. |
| Q9 | Can a persona choose the voice or the rhythm option? | **No. It says what to read.** The voice and the option are the writer's, on the card. |
| Q10 | Can a persona ask for a file other than the excerpt? | **Yes: the excerpt, a passage quoted from it, or a configured file's lines,** resolved as `resource.read` resolves a pair. Never a free path. |
| Q11 | Is there a browser-voice fallback (the note's V1)? | **Not in this build.** A second, free voice with different quality would need its own label and its own R6 check. |
| Q12 | Do playback speed and a download belong here? | **Not yet.** Speed is a small later addition. Saving the file into the project is a deliberate act that deserves its own decision, since the note keeps audio out of the repository. |
| Q13 | Does the player follow the sentences as it plays? | **Later.** 17 of the 41 models now return them; the [plan](plan.md#what-waits-and-why) puts it first after 2.22. It is the natural step before a persona listens back. |
| Q14 | Should the Workshop card's buttons get a fill? | **Yes, for every card that uses `.settings-button` in a full tab,** as a small fix of its own. See finding 6. |

## What the mockups are

- `assets/read-aloud.html` links the product's stylesheets and
  `assets/cadence-as-built.css`, a copy of Cadence's sheet from `main` on
  2026-12-28. Only the rules under "PROPOSED" are new: the voice button and
  list, the four-button grid, the player, its note and the "no longer
  available" box. The direction controls are new too.
- `assets/render.js` renders one PNG per state at 2x, or only the
  states named after it. `--sheet` adds a
  full-page sheet, which git ignores.
- The sidebar frames show the Cadence tool's source box and result tabs,
  not the Metrics header or the measured sentences, which don't change.
- The Workshop frames are a stub of a reply bubble with the real card
  classes under it.
- The models, voices, limits and rates are OpenRouter's of 2026-12-28. The
  passage is *Alice*-style. The costs on the player are examples, not bills.
