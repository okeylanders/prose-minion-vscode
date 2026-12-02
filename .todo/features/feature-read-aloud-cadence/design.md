# Cadence in the Sidebar: On-screen Design (sprint C)

**Date:** 2026-12-01
**Status:** Okey approved Q1–Q10 on 2026-12-01 and revised the placement of the actions and results on 2026-12-02. The layout addendum below applies to the implemented sidebar.
**Feature:** [README](README.md) (#31), decisions R1–R7. Epic: [Persona Measures](../../epics/epic-persona-measures-2026-11-27/README.md).
**Mockups:** [`assets/`](assets/), built on the sidebar's own stylesheets. Each PNG shows one state at 300px and 440px, dark and light.
**Listen's prompt:** [`listen-prompt/`](listen-prompt/README.md).

## Layout addendum approved 2026-12-02

Okey’s sidebar sketch supersedes the placement of controls and results in the original frames below.

- Keep **Selection** and **Active File** in the source box. Place **Measure** and **Listen** side by side underneath. **Measure** freezes the chosen passage and computes its figures locally. **Listen** expands an inline quote in the same box. Opening it before a measurement prompts the writer to measure first.
- The quote identifies the model, the estimated price for one call (or that no price is listed), and the passage counts. Only **Start reading** authorizes sending the measured passage and its figures. Keep the changed-price confirmation and the charge notice when a sent reading is stopped.
- Give **Measured** and **Analysis** equal space in the result tab bar. **Measured** starts selected. A completed reading selects **Analysis**. A sentence chip switches to **Measured** and focuses the cited sentence ID. Its claim tag returns to the matching claim in **Analysis**. Earlier readings keep their cards with reciprocal links disabled.
- Support Left and Right, Home and End in the result tab bar. Keep the existing sentence and claim list navigation, visible focus, and Escape behavior. Opening the quote or switching results is free.

## Summary

- **Cadence is a fourth tool in the Metrics tab,** beside Prose Statistics,
  Style Flags and Word Frequency.
- **It reads the selection or the active file,** up to the engine's 64 KiB.
  Measuring is instant and free.
- **Each word stands over its own beats:** a large filled dot for a
  stressed syllable, a ring for a lighter stress, a small dot for a weak
  one, and a boxed `?` where the stress isn't known.
- **Twins, sags, breaths and pileups are four quiet overlays,** each with a
  switch in the key.
- **A word with unknown stress is a button.** It opens a small sheet where
  the writer presses syllables to set their stress, saved to the project's
  list.
- **Listen sits under the measures,** with its price shown before the
  press. Its claims cite sentence ids; pressing a claim lights its
  sentences.

![A reading: four claims, one lit](assets/09-reading.png)

## What the mockups are built from

- **The sidebar's real rules.** `cadence.html` links `index.css` and
  `styles/passageSearch.css`, so the tab bars, boxes, buttons, the estimate
  line and the progress bar are the product's. Only the rules under
  "PROPOSED" in that file are new (`pm-cad-*`).
- **The engine's real figures.** I ran `scanCadenceSource` from
  `epic/persona-measures-scansion` (`6cdd6fa9`) over the passage and
  embedded its output. Every dot, count, twin, sag, breath and pileup in
  the pictures is what the engine returned.
- **Follow-VS-Code is the sidebar's default,** so the frames set
  `[data-pm-theme="follow"]` over stand-ins for Dark Modern and Light
  Modern. New rules use the `--pm-*` tokens, which derive from the theme,
  and three `--vscode-*` colors directly (`testing-iconPassed`,
  `editorWarning-foreground`, `focusBorder`).
- **The passage is made up,** with *Alice*-style names.

## 1. Where Cadence lives

**A fourth tool in the Metrics tab.**

| Option | For | Against |
|---|---|---|
| **Metrics tool** (recommended) | Cadence is a measure: instant, free, deterministic, over a chosen text. That is the Metrics tab's contract. The Search tab already holds a paid model step inside a tab of free tools (Category and Passage Search), so Listen has a precedent. | Four tools don't fit one row at 300px (below). |
| A fifth main tab | Most visible. | The main navigation is a four-card grid, already tight at 300px. A fifth card for one tool costs every other tab. |
| Inside the Assistant tab | Listen is a reading. | The measured view is the tool; Listen is its second step. |

**One consequence.** The Metrics tool bar is a single-row segmented
control. With four tools at 300px, the last label is clipped. The design
adds one rule: at 380px and below, a four-tool bar wraps to two rows of two.

**Cadence doesn't use the Metrics tab's shared scope box.** That box offers
Manuscripts and Chapters, which Cadence can never read whole. When Cadence
is the active tool, the tab shows Cadence's own two-way choice instead, as
it already shows the publishing selector only for Prose Statistics. The
choice is Cadence's own state, never the other tools'.

## 2. What it reads

![Empty](assets/01-empty.png)

| Part | Visible words | Accessible name |
|---|---|---|
| Label | **Read:** | |
| Choice | **Selection** · **Active File** | Tab list `What Cadence reads`; tabs `Read the selection`, `Read the active file` |
| Button | **Measure**, then **Measure again** | Same |
| Hint, before the first measure | Measuring is instant and free. It never calls a model. | Describes the button |

- **Measure is a press, not a live follow.** The result is a snapshot: the
  host freezes the text at the press, and every sentence id belongs to that
  text. Listen's claims cite ids, so ids must not move while a reading is
  on screen (Q2).
- **The source is named in one line,** by file name only, as Selected Text
  names its own:
  - `tea-party.md · lines 41–47 · 58 words selected`
  - `tea-party.md · the whole file`
  - `Untitled · lines 3–9` for an unsaved file.
- **The same line heads the measured view,** so a result always says what
  it measured, even after the editor has moved on.

### Over the limit

![Over the limit](assets/06-over-the-limit.png)

> This file is too long to measure at once: about 14,200 words. Cadence
> reads up to about 11,000 words (64 KiB) at a time. Select one chapter or
> one passage, then Measure.

- `role="alert"`, in the source box, where the choice was made.
- Nothing is measured: no partial view. The area below says "Nothing
  measured. Nothing was read, and nothing was sent anywhere."
- "Selection" has the same words with "This selection".
- Both figures come from the host: the word count of what was chosen, and
  the limit from the measure's budget.

### Other refusals, in the same place

| When | Words |
|---|---|
| Selection chosen, nothing selected | Nothing is selected. Select a passage in the editor, then Measure. |
| No editor is open | No file is open. Open a file, then Measure. |
| The text has no sentences | There is nothing to measure here: no sentences were found. |
| The pronunciation table didn't load | Cadence couldn't load its pronunciation table. Try Measure again. |

## 3. The measured view

![Measured](assets/03-measured.png)

### Stress: each word over its own beats

| Mark | Meaning | Drawn as |
|---|---|---|
| ● | Stressed (`1`) | A large filled dot |
| ○ | Lighter stress (`2`) | A ring, the same size |
| · | Weak (`0`) | A small dot |
| `?` | Not known | A question mark in a dashed box, and the word is dotted-underlined |

**Why beats under each word, and not marks above syllables.** The engine
knows how many syllables a word has and how each is stressed. It doesn't
know where the syllables fall in the spelling, because a pronunciation
dictionary holds sounds, not hyphenation. A mark placed over particular
letters would be a guess. Beats under the word claim only what was
measured.

It also solves the narrow sidebar. Each word and its beats are one inline
block, so a line wraps as prose wraps, and the beats travel with their
words. Nothing scrolls sideways at 300px.

**Shape and size carry the meaning.** Colour only repeats it: the marks are
the theme's text color, and the weak dot is the theme's muted color.

**Unknown looks unknown.** `Quillaby’s` shows three boxed question marks,
never three weak dots. Its sentence still counts its syllables. A sentence
that ends on an unknown word says "ending ? not known".

### Each sentence

```
[S5]  6 syllables   ends · weak   (sag) (pileup)
It  was  addressed‿to  her.
·    ·     · ●      ·    ·
‾‾‾‾‾‾‾‾‾‾‾
```

- **The id** is a small button, `S5`. The engine's id is `F1:S5`; the view
  drops the `F1:`, since Cadence reads one source. Listen's claims show the
  same short id.
- **The count,** then **the ending**, with its mark and its word: "ends ●
  stressed", "ends · weak", "ending ? not known".
- **Tags** only for what the sentence has: "= twin of S1", "sag" or "3
  sags", "pileup" or "3 pileups".

### The four overlays

| Overlay | Drawn as | Why this |
|---|---|---|
| **Twin** | A double rule down the left edge of both sentences, which close up, and a tag on each: "= twin: S2", "= twin of S1". | A twin is a fact about two sentences, so it is drawn on the pair. |
| **Sag** | A rule under each beat of the run. | It sits under exactly the weak beats the engine counted, including half a word. |
| **Breath** | A short stroke after the last beat before a pause. Under a sentence with more than one breath, a bar drawn to scale: `[ 13 ][ 10 ][ 9 ]`. | Punctuation already shows where the pauses are. The bar shows their lengths as a shape. |
| **Pileup** | A small tie under the gap between the two words. A heavier tie at five consonants or more. | It joins the two words whose consonants meet. The count is in its tooltip and in the sentence's details. |

**Keeping the prose legible.** The words are in the reading font at full
contrast. Every overlay is drawn below the baseline, in the beat row or
under it, so nothing crosses the words. The four overlays each have a
switch in the key, on by default, kept per window.

### The key

A disclosure, open the first time, with every mark beside its word:

- stressed, lighter stress, weak, not known;
- four checkboxes: **Sags**, **Pileups**, **Breaths**, **Twins**, each with
  its mark;
- one line of limits: "Stress is how a word is said alone. Speech shifts
  it, and dialects differ."

### A sentence's details

Pressing a sentence's id opens its details under it: the pattern in words,
and each figure the overlays draw.

> **S5.** weak, weak, weak, stressed, weak, weak.
> Sag: 3 weak beats, over "It was addressed".
> Pileup: addressed + to, 3 consonants.
> Breath: 6 syllables.
> **Show in editor**

The details aren't drawn in the mockups; the words above are the whole of them.

"Show in editor" selects the sentence in the file, when the file still
holds the text that was measured. Otherwise it says "The file has changed
since this was measured."

### At 300px

The words wrap, and the head's tags wrap under the id. Nothing is hidden
and nothing is dropped. The long sentence (S4, 32 syllables) takes five
lines at 300px and three at 440px.

## 4. The pronunciation list (R3)

![Saying how a word is stressed](assets/04-pronunciation-sheet.png)

**Seeing it.** Three places say a word's stress is unknown:
- the word itself, dotted, over boxed question marks;
- a note at the top of the view: "1 word has no known stress:
  **Quillaby’s**. It is counted, and its beats show as `?`. **Say how it’s
  stressed**";
- the sentence's ending, when the word ends it.

**Fixing it.** The unknown word is a button, and so is the note's link.
Either opens a small sheet under the sentence:

| Part | Words | Accessible name |
|---|---|---|
| Title | How is Quillaby said? | Group `How Quillaby is stressed` |
| Line | Press a syllable to change its stress. This also covers Quillaby’s. | |
| Count | Syllables − **3** + | `One syllable fewer`, `One syllable more` |
| Syllables | One button each: ● stressed · weak · weak | `Syllable 1 of 3: stressed. Press to change.` |
| Buttons | **Save for this project** · **Cancel** | |
| Foot | Kept in this workspace’s settings, and used every time Cadence measures. | |

- A syllable button cycles weak, stressed, lighter stress.
- The count starts at the fallback counter's figure.
- Save writes the workspace's `proseMinion.cadence.pronunciations`,
  measures again at once (free), and returns focus to the word.
- Escape and Cancel close the sheet and return focus to the word.
- **A known word can be fixed the same way.** Every word is reachable from
  its sentence's details ("Change how a word is stressed"), and the sheet
  opens on its current pattern.
- **With no folder open,** the sheet's Save is `aria-disabled`: "Open a
  folder to keep a pronunciation list."

![A pronunciation saved](assets/05-pronunciation-saved.png)

**After saving,** the word takes real beats and a plain underline, which
marks a word said the project's way. A disclosure at the foot of the view
lists the entries: "Pronunciations in this project (1): **Quillaby** ●··
Edit · Remove". The 128-entry limit is the engine's; at the limit, Save
says "This project's list is full (128 words). Remove one to add another."

**Two things the engine needs for this** are in "What the engine doesn't
provide", below. The sheet sets stress and a syllable count; the setting
takes only full ARPABET today.

## 5. Listen

### The box

It sits under the measured view, because it is the second step: see the
measures, then ask what they do to the scene.

![Listen, priced](assets/07-listen-priced.png)

| Part | Words |
|---|---|
| Label | **Listen** |
| Hint | A model reads the passage beside these measures, and says where the rhythm serves the moment and where it works against it. |
| Model | The shared model selector, label **Listen Model**. It follows the Workshop model until picked (Q3). |
| Button | **Listen** |
| Price | **≈ $0.02 · 1 call** |
| Under it | Sends the passage and its measures: 7 sentences, 58 words. |

- **The price comes first, without a press.** Measuring fixes what Listen
  would send, so the host prices it as soon as the measures land, and again
  when the model changes. No model is called to price it.
- **The price is approximate, never a cap:** "≈ $…", or "< $0.01", through
  `formatApproximateUsd`.
- **While pricing,** the line reads "Pricing…" and Listen is
  `aria-disabled`, described by that line.
- **A model with no listed price:** "No price is listed for this model."
  Listen still works.
- **Listen sends exactly what was priced.** The press carries the
  estimate's key. If the model, the text or the pronunciation list moved,
  the host sends nothing, prices again, and says "The price changed. Check
  it, then Listen."
- **Accessible name:** `Listen. About 2 cents, one call to Claude Sonnet 5.`
  It starts with the visible label.
- **No API key:** Listen is `aria-disabled`: "Add an OpenRouter key in
  Settings to use Listen." The measures need no key.

### Running, and Stop

![Listening](assets/08-listening.png)

- The progress bar is Passage Search's, with no count to draw: "Listening…".
- **Stop** appears beside Listen. Pressed: "Stopping…", then "Stopped.
  Nothing was read. The call may still be charged."
- One polite live-region line per change: "Listening.", then the outcome.
- The measured view stays usable. **Measure again** is `aria-disabled`
  while a reading runs: "Wait for the reading, or Stop."

### The result

Each claim is a card:

| Part | Source | Example |
|---|---|---|
| Stance | The model's, shown in words | ◆ **Serves the moment** · ◇ **Works against the moment** |
| Sentence ids | The model's, checked | `S1` `S2` |
| The measure | **The host's line,** built from the table for the measure the model named | **Twin** · S2 matches S1 · 8 syllables each |
| Who, and the moment | The model's | **The Rabbit and the Hatter.** The Rabbit sets the saucer down, and the Hatter answers… |
| The reading | The model's | The second sentence repeats the first beat for beat, so the two gestures read as a move and its reply… |
| One way it could go | The model's, only on a works-against claim | The sentence could close on a stressed word that says whose letter it is. |
| A suggested line | The model's words, **the host's marks** | Her name was on the front. ·●●··● · 6 syllables · ends ● stressed · measured by Prose Minion |

- **Every number on a card is the host's.** The model names a measure; the
  host prints its figures. The model's prose holds no digit and no count
  (the prompt's fence).
- **A suggested line is measured before it is shown** (Q6). The writer sees
  what the wording does, in the same marks, without the model saying so.
- **The head line counts both kinds:** "4 claims · 3 serve · 1 works
  against · Claude Sonnet 5".
- **Stance is never colour alone.** The words say it. A filled diamond and
  a solid edge repeat "serves"; a hollow diamond and a dashed edge repeat
  "works against".

**Pressing a claim lights its sentences.**
- The claim's head is a toggle button. Pressed, its sentences in the
  measured view take the lit treatment, and the view scrolls to the first.
- A lit sentence has three signals: a tinted band, a solid edge, and its id
  chip filled.
- Each cited sentence also carries a small tag, "serves · claim 1" or
  "works against · claim 3". Pressing it goes to that claim and lights it.
  So the link works from either end.
- One claim is lit at a time. Pressing it again, or Escape, clears it.
- Announced once: "Claim 3. Showing sentence S5."

**Zero, a few, the most:**

| | |
|---|---|
| **None** | ![No claims](assets/10-no-claims.png) "No claims. The reading found no place in this passage where the rhythm stands out, for the moment or against it. That is a common answer: most sentences are simply sentences." It is a result, not a failure, and it is charged. |
| **A few** | The picture at the top: four claims. |
| **The most** | ![The most claims](assets/11-most-claims.png) Past five claims, a filter appears: **All 8 · Serves 5 · Works against 3**. The ceiling is 12 (`claimsCeiling`); claims past it are dropped and counted. |

**Claims the host left out.** One quiet line under the head: "1 claim was
left out: it didn't match the measures." It never shows the dropped text.

**A reading and a newer measurement** (Q2). Measuring the same text again
keeps the reading. Measuring changed text keeps the cards, marked "Read
from an earlier version of this text", with their chips and the lighting
off, because the ids may have moved.

### Failure, and a reply cut off

![Failed](assets/12-failed.png)

| When | Words | Role |
|---|---|---|
| The provider failed | The reading didn’t come back: the provider returned an error. Nothing is shown, and the call may still be charged. | `alert` |
| The reply couldn't be read | The reading came back in a form Cadence couldn’t read. Nothing is shown. The call was charged. | `alert` |
| Every claim failed its checks | The reading’s claims didn’t match the measures, so none is shown. The call was charged. | `alert` |
| The key changed mid-call | The API key changed while Listen was running. Nothing is shown. | `alert` |

**Listen again** takes the primary style, with the price under it.

![Cut off](assets/13-cut-off.png)

**Cut off at its limit.** The claims that finished are kept and checked as
usual. Above them: "The reply was cut off at its length limit. 2 claims
were read whole. Anything after them is missing." With none finished: "The
reply was cut off before any claim was complete. Nothing is shown. The call
was charged."

### Too long for Listen

![Too long for Listen](assets/14-too-long-for-listen.png)

Listen is the microscope; the chapter pass is D's (R7). So Listen has its
own, smaller bound (Q4):

> Listen reads a passage of up to about 1,500 words. This one is about
> 4,300. The measures above cover all of it. Select a shorter passage to
> hear a reading.

## 6. Every state

| # | State | Picture |
|---|---|---|
| 1 | Empty | [01-empty.png](assets/01-empty.png) |
| 2 | Measuring (the table's first load) | [02-measuring.png](assets/02-measuring.png) |
| 3 | Measured | [03-measured.png](assets/03-measured.png) |
| 4 | Saying how a word is stressed | [04-pronunciation-sheet.png](assets/04-pronunciation-sheet.png) |
| 5 | A pronunciation saved | [05-pronunciation-saved.png](assets/05-pronunciation-saved.png) |
| 6 | Over the limit | [06-over-the-limit.png](assets/06-over-the-limit.png) |
| 7 | Listen, priced | [07-listen-priced.png](assets/07-listen-priced.png) |
| 8 | Listening, with Stop | [08-listening.png](assets/08-listening.png) |
| 9 | A reading: a few claims, one lit | [09-reading.png](assets/09-reading.png) |
| 10 | No claims | [10-no-claims.png](assets/10-no-claims.png) |
| 11 | The most claims | [11-most-claims.png](assets/11-most-claims.png) |
| 12 | Failed | [12-failed.png](assets/12-failed.png) |
| 13 | Cut off | [13-cut-off.png](assets/13-cut-off.png) |
| 14 | Too long for Listen | [14-too-long-for-listen.png](assets/14-too-long-for-listen.png) |

**Measuring** is nearly always too brief to see. The state exists for the
first measure of a session, when the host loads the pronunciation table:
"Loading the pronunciation table…".

`node .todo/features/feature-read-aloud-cadence/assets/render.js` redraws
them all. `--sheet` adds one full-page sheet, which git ignores.

## 7. Accessibility

**A text alternative for the marks.** The beat row is `aria-hidden`. Each
sentence is a list item whose accessible description says the same thing
in words:

> Sentence S5. It was addressed to her. 6 syllables. It, weak. was, weak.
> addressed, weak, stressed. to, weak. her, weak. Ends weak. One sag: 3
> weak beats, over It was addressed. One pileup: addressed and to.

- An unknown word reads "Quillaby’s, 3 syllables, stress not known".
- A word from the project's list reads "…, from your pronunciation list".
- The same words are visible in the sentence's details, so the alternative
  isn't only for screen readers.
- **Copy the measures as text** (the icon in the view's head) copies the
  table as the persona tool writes it.

**Keyboard.**

| Where | Keys |
|---|---|
| The sentence list | One tab stop. Up and Down move between sentence ids; Home and End go to the first and last. Enter or Space opens a sentence's details. |
| Inside a sentence | Tab reaches an unknown word's button, the claim tags, then the details' own buttons. |
| The pronunciation sheet | Tab through count, syllables, Save, Cancel. Enter or Space cycles a syllable. Escape closes and returns focus to the word. |
| The claims list | One tab stop. Up and Down move between claims. Enter or Space lights a claim's sentences. Tab reaches its id chips, which go to that sentence. |
| From a lit sentence | Its claim tag returns focus to the claim. |
| Escape | Clears the lit claim; closes an open sheet first. |

**Colour is never the only signal.**

| Meaning | Colour | And also |
|---|---|---|
| Stress level | Text and muted | Size, and filled or ring |
| Unknown | None | `?`, a dashed box, a dotted underline, words |
| Sag, breath, pileup, twin | Text | A rule, a stroke, a tie, a double edge, each with a tag |
| Serves, works against | Green, amber | The words, a filled or hollow diamond, a solid or dashed edge |
| Lit | The accent tint | A solid edge, the filled id chip, `aria-pressed` on the claim |
| Refusal, failure | Amber, red edge | The words, `role="alert"` |

**Also:**
- Controls that can't act stay focusable with `aria-disabled` and say why,
  as Passage Search's do.
- Focus rings use the theme's `focusBorder`.
- The progress bar honors `prefers-reduced-motion`, as it does today.
- Nothing above the Chromium 114 floor: flex, grid, borders, `color-mix`.

## What the engine doesn't provide

The measured view needs nothing new from `CadenceSentence`. Four things
around it are missing:

1. **A possessive isn't covered by its name's entry.** I ran it: with
   `{"Quillaby": "K W IH1 L AH0 B IY0"}` in the list, `Quillaby’s` is still
   `???` (origin `fallback`). Only an entry spelled `Quillaby’s` fixes it.
   The sheet promises "This also covers Quillaby’s", so the lookup should
   try a word without its `’s` when the word itself isn't listed.
2. **The list takes only ARPABET.** A writer can't be asked for
   `K W IH1 L AH0 B IY0`. The sheet produces a syllable count and a stress
   per syllable. The setting needs a second accepted form for that, for
   example `"Quillaby": "1 0 0"`. Such a word has known stress and unknown
   consonant edges, so pileups break at it, as they do at a fallback word.
3. **Writing the list.** The engine reads the workspace setting. C adds
   the writer (one entry added, changed or removed, through
   `SettingsStore`), with the engine's limits said in words.
4. **No syllable breaks in the spelling.** Not a gap to fill: it is why
   the notation puts beats under the word, not over letters.

Two things C builds on the host, which aren't the engine's:
- **a frozen snapshot per measurement,** by host-minted id, as
  `EditorSelectionSnapshots` holds a selection. The webview draws from it,
  and Listen sends it;
- **scanning a suggested line,** which is one more call to
  `scanCadenceSource` on that sentence.

## Decisions (Q1–Q10)

Okey took every recommendation below on 2026-12-01. The right-hand column is the decision.

| # | Question | Decision |
|---|---|---|
| **Q1** | **Where does Cadence live?** | A fourth Metrics tool, with the tool bar wrapping to two rows at 380px and below. |
| **Q2** | **Does the view follow the selection, or wait for Measure?** And what happens to a reading when the text is measured again? | Wait for Measure: ids stay put while a reading is on screen. A reading over changed text stays, marked as earlier, with its lighting off. |
| **Q3** | **Which model does Listen use?** | A new `cadence` scope (`proseMinion.cadenceModel`), empty by default, following the Workshop's model until picked, as the Lightbox and Craft Flags do. |
| **Q4** | **Does Listen have its own length bound,** below the 64 KiB the measures read? | Yes, about 1,500 words (`cadence.listen.passageWords`). Listen is the microscope, and the chapter pass is D's. Without it, Listen on a chapter is D by another door. |
| **Q5** | **How does a writer enter a pronunciation?** | Press syllables to set stress, as drawn. That needs the stress-only form (gap 2). Leave ARPABET to the settings file. A "sounds like another word" field can come later. |
| **Q6** | **May a claim offer a line of wording, which the host measures and draws?** | Yes. It keeps "the model never states a number" and still lets the writer see what a change does. Only on a works-against claim, one line, optional. |
| **Q7** | **Does the view draw every pileup the engine reports?** Three consonants is common ("pushed the"). | Draw them all, small, with a heavier tie at five or more. The switch in the key turns them off. Revisit after use. |
| **Q8** | **Can the writer tell Listen what the moment is?** A one-line note ("she's just realized he lied") would steer the reading. | Not in C. The passage usually says it. Add it if readings miss the moment in practice. |
| **Q9** | **Does a reading show what it cost?** The Workshop shows no per-reply price today. | Not in C: the estimate before the press is the price shown. Revisit with Room Controls' billed-cost work. |
| **Q10** | **Is anything saved?** | No. A measurement and its reading live until the window reloads. Persist only the choice of source and the key's switches. Copy gives the writer the text. |
