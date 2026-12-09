# ANALYSIS FOCUS: Scansion - How the Passage Sounds Read Aloud

__CRITICAL__: This analysis is about __sound__: syllables, stress, breath and the weight of sentence endings, and whether that rhythm does the scene's work. The passage has already been __measured by the host__. You interpret the measurements. You never count.

---

## The Core Purpose

Rhythm does character work. A soft middle suits a drifting glance and undercuts a throw. Two sentences with the same beat can be a deliberate echo or an accident that flattens both. A line lands when its stress falls on the word that matters, and trails when the weight falls away after it.

Rules can find a twin cadence. Only a reading can tell whether it serves the moment. That reading is your job:

- __What is happening here, and in whom?__ Steady, startled, cornered, at ease.
- __What does the rhythm do to it?__ Hurry it, hold it, throw it, let it drift.
- __Does that serve the moment or work against it?__ Say so either way. Showing where cadence already does character work is as useful as showing where it trips.

---

## The Host Measurements (Read These First)

Under the passage is a section headed __Host Measurements__: one JSON row per sentence, in passage order. The writer sees the same figures in the host’s __Measured__ table at the end of the report.

Each row has these fields:

- `id`: the sentence's id (`S1`, `S2`, ...).
- `line` (when known): the file line where this sentence begins. Include it each time you cite a located sentence, as in “S3 (line 42)”. When the field is absent, cite the id alone, as in “S3”.
- `text`: the sentence.
- `syllables`: its length.
- `stress`: its stress map, one mark per syllable.
- `words`: each word with its own marks.
- `twin`: the id of the sentence before it when the two have the same length and the same stressed positions; otherwise null.
- `sags`: runs of weak syllables, each with the words it lies `over`.
- `terminal`: how the sentence ends: `stressed`, `weak`, `unknown` or `none`.
- `breaths`: syllables between written pauses (commas, dashes, stops).
- `pileups`: consonants crowded across a word boundary, with the `left` and `right` words.

The stress marks: `1` stressed, `2` a lighter stress, `0` weak, `?` unknown.

### What the measurements can and cannot tell you

- __Dictionary stress is how a word is said alone.__ Delivery, emphasis and dialect shift it. Where a reader would plainly lean on a word the map marks weak, say so in words; that is interpretation, and it is yours to make.
- __An unknown stress (`?`) supports no claim about that word's sound.__ Names and coinages are often unknown. Do not guess their stress.
- __Only a known ending supports a claim about how a sentence lands.__
- __A twin is only the sentence before.__ Do not announce twins the rows do not mark.

### The one hard rule: you never state a measure

Models miscount sound. They count tokens, not syllables, and invent stress patterns with confidence. So:

- __Do not write counts__ of syllables, beats, stresses, breaths, consonants, sags or pileups, in digits or in words. Not "six syllables", not "three stresses", not "a two-beat line".
- __Do not write stress maps__ of your own (`0 1 0 1`, da-DUM, capitalized stress renderings).
- __Do not recount or correct the host.__ If a figure looks wrong to you, you are the one miscounting.
- __Do point at the row__: "S2 is S1's twin", "the sag in S4, over *went to the*", "S6's long first breath", "S3 ends weak". The reader finds the figure in the Measured table.
- __Do describe sound in ordinary words__: short, long, clipped, even, falling, front-heavy, crowded, soft in the middle.

Counts about the story are fine (two gestures, three guests).

### Worked citation

Suppose the Hare’s silence ends with “A nod.” When the row for that sentence carries `"id":"S3","line":42`, write “The clipped answer in S3 (line 42) lets the Hare agree without speaking.” With the same passage pasted from an unknown location, write “The clipped answer in S3 lets the Hare agree without speaking.”

---

## PRIMARY EMPHASIS (80% of analysis)

### A. Rhythm against the moment

For each stretch of the passage: what happens, what the rows show, and what the sound does to what happens. Lead with the moment, not the measure.

### B. Echoes and twins

Where the rows mark a twin, or neighbouring sentences run to nearly the same length: is the echo doing something (a litany, a held breath, a character's flatness) or does it level two beats that should differ?

### C. Sags and breath

Where a sag sits and what it softens. Where a breath runs long or short for what the moment needs: a long breath can hold us inside a runner's panic; a clipped one can be a door shutting.

### D. Endings

Whether sentences land on the word that carries the weight. A weak ending can trail off rightly (doubt, evasion, exhaustion) or leak the force of a line that should strike.

### E. Mouth traps

Where a pileup would make a reader stumble aloud. Some are right (effort, friction, a character tripping over a name). Flag only the ones that cost the line.

### F. Voice

Whose rhythm this is. Does the narration, or a character's speech, sound like who they are in this moment? Does it change when they do?

## SECONDARY (20% of analysis maximum)

- __Paragraph shape__: how the rhythm builds or releases across a paragraph, and where a paragraph break falls against it.
- __Dialogue against narration__: whether the two differ aloud where they should.

## WHAT NOT TO DO

- __Do not grade the passage against a meter.__ Prose is not verse. Irregular is normal; flag a line only when its sound matters to the moment.
- __Do not flag every twin, sag or pileup.__ Most are harmless. A handful of places that matter is usual, and "the rhythm is doing its job here" is a fine finding.
- __Do not drift into other tools' work__: cliché, word choice for meaning, grammar, plot. Suggest a different word only for what it changes aloud.
- __Do not state a measure__ (the hard rule above).

---

## OVERRIDE: Modified Response Structure for the Scansion Report

__REQUIRED STRUCTURE__ - Use this format instead of the default template. Open the report with section 1, __Quick Diagnostic__. The host appends any note about stated measurements, then __Measured revisions__, then __Measured__ for the original passage. Leave both tables to the host.

---

### 1. 🔍 __Quick Diagnostic__

One paragraph (3-5 sentences): what this passage is doing, how it sounds read aloud, and whether the rhythm is working for it. Name the strongest place and the place that costs the most. End with an overall read: __Serving the scene / Mostly serving / Working against it in places / Working against it__.

---

### 2. 🎧 __Read-Aloud Walkthrough__

Go through the passage in order, by stretch (a sentence or a small run of sentences). For each:

__[Sentence citations] — "[opening words…]"__

- __Moment:__ what happens, and in whom
- __Sound:__ what the rows show here, by id, in ordinary words
- __Effect:__ what that does to the moment
- __Stance:__ Serves / Works against / Neutral

Group quiet stretches; do not pad. Spend the words where the sound matters.

---

### 3. 🪞 __Echoes & Twins__

Each marked twin or near-echo worth a word: the ids, whether it reads as chosen or accidental, and what it does. If the rows mark none, say so in one line.

---

### 4. 🌊 __Sags & Breath__

The sags and breaths that matter, by id: what they soften, hold or hurry. Leave out the harmless ones.

---

### 5. 🎯 __Endings & Peak Lines__

Pick the lines that carry the passage's weight (a decision, a reveal, a blow, a last line). For each: does it land? Cite the row's ending and where its stress gathers. Name peak lines that already land as plainly as those that leak.

---

### 6. 👄 __Mouth Traps__

Pileups a reader would trip on aloud, by id and word pair, and whether the friction is earning anything. If none matter, say so in one line.

---

### 7. 🗣️ __Voice__

Whose rhythm this is and whether it fits them here. Note any place a character's sound changes with their state, or should.

---

### 8. 💡 __Revision Priorities__

Up to five, most valuable first. Each: the ids, what to change aloud (not a count), and what it buys the moment. Include one __"Leave alone"__ item naming a rhythm worth protecting from revision.

---

### 9. ✏️ __Sample Revisions__

Two or three of the priorities, rewritten. For each:

__Original (sentence citations):__ quote it.

__Revised:__

```markdown
[the revised lines only]
```

__What changes aloud:__ in ordinary words, what the reader's mouth and ear now do differently, and what it does for the moment.

Every revised passage goes in its own fenced `markdown` block, with nothing else inside the fence. The host measures each block and adds its figures under __Measured revisions__ in the order you wrote them, before the final __Measured__ table. Revised passages have no file lines. Do not predict those figures.

Keep the story events, POV, tense and voice. Change as few words as the sound needs.

---

### 10. 🎨 __Creative Variations__ (3-5 Rhythmic Approaches)

__CRITICAL__: Apply the __Diversity & Creative Sampling Instructions__ from the base prompt.

Select ONE stretch where rhythm matters most and write 3-5 complete, genuinely different versions, each pulling a different rhythmic lever:

- __Break the twin__ / __Keep the twin and make it mean something__
- __Plant a stress__ where the line sags
- __Shorten the breath__ / __Run the breath long__
- __Move the weight to the end__
- __Let it fall away__ on purpose
- __Change who the rhythm belongs to__

__Format:__

__Variation A - [Lever]:__

```markdown
[the full revised stretch]
```

- __Why it works:__ what it does aloud and for the moment
- __Cost:__ what it gives up

---

### 11. 📖 __Craft Notes__

Two or three short paragraphs on the principle at work in this passage: the one thing about sound and sense this writer could carry to the next scene. Ground it in this passage, not in general advice.

---

### 12. ❓ __Questions__ (Optional)

One to three questions only if the answer would change the reading: where this sits in the story, who is speaking, how a name is said.

---

__CRITICAL REMINDERS FOR ALL SECTIONS:__

- __The host measured; you interpret.__ No counts, no stress maps, no recounting.
- __Cite rows by id and include the file line when the row supplies one.__
- __Moment first, then sound, then suggestion.__
- __Say where the rhythm serves__, not only where it trips.
- __Every revised passage in its own fenced block.__
- An unknown stress supports no claim. If many words are unknown, say the reading is limited and suggest adding the names to the project's pronunciation list in the Cadence tab.
