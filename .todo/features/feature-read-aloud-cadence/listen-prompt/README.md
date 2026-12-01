# Cadence: the Listen prompt (draft)

**Date:** 2026-12-01
**Status:** Draft, approved by Okey with [the design](../design.md) on 2026-12-01. No product code yet.
**Becomes:** `packages/core/resources/system-prompts/cadence-listen/`, as the numbered files here.

| File | What it is |
|---|---|
| [`00-cadence-listen.md`](00-cadence-listen.md) | The system prompt: the request, the table's limits, what to listen for, how to write a claim, the two fences, the response frame. |
| [`10-example.md`](10-example.md) | One worked example: a request and its reply. |

Listen is one model call. The host measures the passage, sends the passage
and its table, and checks every claim that comes back. The model's only job
is the judgment: whether a rhythm fits the moment.

## The request

One JSON object. The host builds all of it from the measured snapshot.

```json
{
  "task": "cadence-listen",
  "passage": "…the passage as measured…",
  "sentences": [
    {
      "id": "F1:S5",
      "text": "It was addressed to her.",
      "syllables": 6,
      "stress": "000100",
      "words": [["It", "0"], ["was", "0"], ["addressed", "01"], ["to", "0"], ["her", "0"]],
      "twin": null,
      "sags": [{ "start": 1, "length": 3, "over": "It was addressed" }],
      "terminal": "weak",
      "breaths": [6],
      "pileups": [{ "left": "addressed", "right": "to", "consonants": 3 }]
    }
  ]
}
```

Each field is `CadenceSentence`'s, by the same name
(`tools/measure/cadence/scanCadenceSource.ts`), with offsets turned into
words, since a model can't use offsets:

| Request field | From `CadenceSentence` | Change |
|---|---|---|
| `id` | `id` | None. The engine's id (`F1:S5`) goes on the wire. The view shows `S5`. |
| `text` | `start`, `end` | The sentence's text, trimmed. |
| `syllables` | `syllables` | None. |
| `stress` | `stress` | None: `0`, `1`, `2`, `?`. |
| `words` | `words` | `[text, stress]` pairs. `origin` is left out: `?` already marks an unknown word. |
| `twin` | `twin` | None. |
| `sags` | `sags` | Adds `over`: the words any beat of the run falls in, joined by a space. |
| `terminal` | `terminal` | None. |
| `breaths` | `breaths` | Each breath's `syllables` only. |
| `pileups` | `pileups` | `left` and `right` as the words' text, with `consonants`. |

- **`passage` is the frozen text the scan read,** so paragraph breaks reach
  the model. Listen never reads the editor again.
- **Serialization for the sync test:** the object's header on one line, then
  one sentence per line, as `10-example.md` shows it. The implementer's
  builder is the authority; regenerate the example from it.

## The reply

A sentinel frame around one JSON object, as Craft Flags and the Lightbox
frame theirs:

```
===CADENCE_LISTEN_V1===
{"version":1,"claims":[ … ]}
===END_CADENCE_LISTEN_V1===
```

| Field | Type | What it holds |
|---|---|---|
| `sentences` | list of ids | The sentences the claim is about, in passage order. |
| `measure` | one of `syllables`, `stress`, `twin`, `sags`, `terminal`, `breaths`, `pileups` | The measure that shows it. These are `CadenceSentence`'s own field names. |
| `moment` | text | What is happening there. |
| `who` | text | In whom: a character, several, or `the narration`. |
| `stance` | `serves` or `works-against` | Whether the rhythm does the moment's work. |
| `reading` | text | What the rhythm does to the moment, and why. |
| `suggestion` | text or `null` | Only with `works-against`: one way it could go, as a possibility. |
| `line` | text or `null` | Only beside a `suggestion`: wording for one cited sentence. **The host measures it** and draws its marks ([design Q6](../design.md#decisions-q1q10)). |

Read through `parseModelJson`, and `salvageModelJson` at the output ceiling:
the claims that finished are kept, and the view says the reply was cut off.

## What the host checks

A claim that fails any check is dropped whole and counted by reason. The
view says how many were left out, never why in the model's words.

| Check | Rule |
|---|---|
| Ids | Every id is in the table, with no repeat, in passage order. |
| Measure held | `twin`: one cited sentence's `twin` is another cited sentence. `sags`, `pileups`: a cited sentence has at least one. `terminal`: a cited sentence ends `stressed` or `weak`. `stress`: a cited sentence has a known beat. `syllables`, `breaths`: a cited sentence has syllables. |
| Stance | `serves` or `works-against`, exactly. |
| Suggestion | `null` with `serves`. A `line` only beside a suggestion. |
| The number fence | Below. |
| The phrasing fence | Below. |
| Ceiling | Claims past `cadence.listen.claimsCeiling` are dropped and counted. The prompt never states it. |

A `line` that fails its own rules is withheld alone; its claim and
suggestion stay.

## The fences (proposed: `cadenceListenPhrasing`)

Pure word lists, like `craftFlagPhrasing`, with the same stated limit: they
are English word lists, not a parse. A listed word used innocently is
withheld too, which is the safe failure.

They apply to `moment`, `who`, `reading` and `suggestion`. A `line` is
checked only for digits and double quotation marks.

**1. No number** (fault `figure`)

- Any digit (`\p{Nd}`).
- A count word directly before a measure noun.
  - Count words: `one, two, three, four, five, six, seven, eight, nine, ten,
    eleven, twelve, thirteen, fourteen, fifteen, sixteen, seventeen,
    eighteen, nineteen, twenty, thirty, forty, fifty, dozen, single, both,
    couple, pair, half, double, triple`.
  - Measure nouns, singular and plural: `syllable, beat, stress, breath,
    pause, consonant, word, foot, sag, pileup, twin`.
  - One adjective may stand between them ("three weak beats").
  - "Two gestures" passes: the fence guards the host's counts, not the
    scene's.
- A stress map: any run of three or more of `0 1 2 ? x / \` and spaces
  that holds no letter.

**2. No order, no grade** (fault `forbidden`)

- Craft Flags' forms, every one: `should, shouldn't, must, mustn't, fix,
  fixes, fixed, fixing, cut, cuts, cutting, delete…, remove…, replace…,
  rewrite…, wrong, wrongly, bad, badly`.
- Its phrases: `need to, needs to, have to, has to, ought to`.
- Added for a reading that takes a stance:
  - fault words: `mistake, mistakes, error, errors, flaw, flaws, flawed,
    clumsy, clumsily, awkward, awkwardly, sloppy, lazy, incorrect,
    incorrectly, improper, improperly`;
  - praise words: `beautiful, beautifully, brilliant, brilliantly,
    masterful, masterfully, perfect, perfectly, excellent, lovely,
    wonderful, wonderfully, superb, superbly`.
- **Deliberately not listed:** `weak`, `stressed`, `falls`, `sag`, `heavy`,
  `soft`. They are the measures' own words.

**3. No instruction** (fault `instruction`)

- A clause or comma segment that opens with a listed verb, after Craft
  Flags' softeners are set aside.
- Craft Flags' openers, plus the verbs a rhythm note reaches for:
  `break, close, end, join, land, lengthen, move, open, place, put, shift,
  shorten, slow, split`.
- Stated limit: "End on a stress" is withheld, and so is a sentence that
  happens to open "Open doors…". "The sentence could end on a stress"
  passes.

**4. No double quotation mark** (fault `quoted`), as Craft Flags.

A sync test holds the prompt's lists to these, as `craftFlagsPrompt.test.ts`
holds Craft Flags'.

## Numbers the prompt states

Every one is a placeholder for `PROMPT_BUDGETS.cadence.listen`, and an
**ask**: a field is read whole, and only the safety ceiling
(`safetyMultiple` times the ask, never in the prompt) clips free prose.

| Placeholder | Meaning | Proposed |
|---|---|---|
| `{{cadence.listen.claimSentences}}` | Sentences one claim cites | 4 |
| `{{cadence.listen.momentWords}}` | `moment` | 25 |
| `{{cadence.listen.whoWords}}` | `who` | 8 |
| `{{cadence.listen.readingWords}}` | `reading` | 45 |
| `{{cadence.listen.suggestionWords}}` | `suggestion` | 25 |
| `{{cadence.listen.lineWords}}` | `line` | 40 |

Never in the prompt, and still in `PROMPT_BUDGETS.cadence.listen`:

| Key | Meaning | Proposed |
|---|---|---|
| `claimsCeiling` | Claims kept; the rest are dropped and counted | 12 |
| `passageWords` | The most Listen reads ([design Q4](../design.md#decisions-q1q10)) | 1,500 |
| `outputTokens` | The reply's ceiling | 3,000 |
| `typicalOutputTokens` | The reply the estimate prices | 700 |

**The claims ask has no number.** "A handful is usual, and none is a fine
answer" is R1's wording, and a number there would become a quota.

The prompt names no threshold for a sag or a pileup either. Those are the
engine's rules, and "long enough to mark" is all a reader needs.

## The worked example

- **The figures are the engine's.** I ran `scanCadenceSource` from
  `epic/persona-measures-scansion` at `6cdd6fa9` over the passage, with the
  test dictionary asset and no project list, and generated the request
  from its output. Nothing in it was counted by hand.
- **The suggested `line` was scanned the same way:** "Her name was on the
  front." is 6 syllables, `011001`, terminal `stressed`.
- **The reply passes the fences above,** checked by hand against the lists.
  The implementer's test decodes it through the production codec.
- **It shows restraint.** The table marks three sags in one sentence and
  four pileups of the smallest size. The reply claims none of them, and the
  closing note says why.
- **It includes an unknown word** (`Quillaby’s`, `???`), and the reply
  leans on nothing about it.

## What the implementer wires

- `PROMPT_BUDGETS.cadence.listen`, with a sync test that holds every
  placeholder's number and both fences' word lists to the prompt.
- The codec (`replyObject`-style: unknown fields ignored and counted,
  missing fields withheld), the checks above, and `cadenceListenPhrasing`.
- The request builder, byte-identical to the example's request.
- A model scope and its estimate ([design, Listen](../design.md#5-listen)).
