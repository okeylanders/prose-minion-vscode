# #89 Two new writing-tool reports: Restraint & Resonance, and Verbs & Vitality

**Status:** **Design approved** (Okey, 2026-12-22: "Approve design as is": [design.md](design.md) D1–D9 and its three defaults; D6's Decision Points carve-out stays a separate change, outside #89). Building in 2.21 as [lane F](../../epics/epic-restraint-and-verbs-reports-2026-12-22/README.md). Planned for 2.21 (Okey, 2026-12-19: "I want to add 2 more reports after that is completed"). Design can start now. The build waits for lane E (the [writing-tool registry](../../archive/tech-debt/2026-12-19-writing-tool-registry.md)) to merge, so each report becomes one registry entry and one prompt file.
**Priority:** Medium
**Design:** [design.md](design.md), drafted 2026-12-19 and awaiting Okey's approval. It records the defaults taken for the three questions below and the decisions still open.
**Origin:** a Workshop persona's proposal, which Okey pasted on 2026-12-19. The persona built it from the bundled 2.20.0 help, applying six rules of good writing (strong verbs; question being and having; keep it active; stick with *said*; don't show off; arrange humble words beautifully) to the 16 existing reports.

> **Writer-data rule:** Okey's proposal quoted his manuscript. None of it belongs in this public repository. Every example here, and in the design, prompts, tests and screenshots, uses *Alice* or made-up text.

## Problem

Most existing reports identify craft phenomena. These two judge whether a phenomenon is **needed**: where a sentence's energy sits, and when the writing has said enough. Both must recognize successful rule-breaking with the same specificity as unsuccessful rule-breaking. Otherwise, the more distinctive a writer's style becomes, the more the tools recommend dismantling it.

## The two reports

### Restraint & Resonance (rules 4–6; first in priority)

It asks what should become quieter so something else can be heard. **The unit is the passage, not the sentence:** several lines can each be fine and still compete.

- **Dimensions:** competing imagery; redundant beauty; interpretive surplus (narration explaining an effect the reader already felt); diction inflation; character-native sophistication (an elevated word that is ordinary for this character); gesture expenditure (does each beat earn its interruption of dialogue?); attribution visibility (would *said*, or nothing, serve better?); emotional overstatement (the prose keeps going after the arrival); lyrical contrast (enough plain language around a swell); simplicity opportunity (arrangement rather than ornament).
- **It sorts prose into four kinds:** earned resonance (preserve); productive excess (abundance serving voice, character or atmosphere); competing resonance (successful lines weakening one another); decorative excess (asking for attention without adding meaning).

### Verbs & Vitality (rules 1–3)

It isn't another weak-verb detector, since Style Flags already finds the candidates. It asks **where a sentence's energy resides**.

- **Dimensions:** verb specificity (could a sharper verb absorb the explanation around it?); verb agency (who acts on whom, and does that assignment mean something?); static construction (a state standing in for an event the reader should experience); auxiliary burden; participial accumulation; nominalization; verb redundancy; creative transitivity (an unusual verb–object pairing, productive or merely awkward); intentional stillness (a static line that makes a needed pause, revelation or recognition).
- **Three levels of intervention for each meaningful candidate:** minimal (strengthen what's there); structural (reassign the subject or reorder the action); discovery (what a different verb might reveal about the character or scene).

### Shared by both

- **A preservation section:** an evidence-based inventory of constructions that look like violations of the report's criteria but should stay, each with what it accomplishes. Not a generic opening compliment. *Made-up example:* in "Alice frowned the invitation back across the table," an intransitive verb takes an object. The frown itself refuses the invitation, at the cost of brief grammatical friction. Preserve it if intended.
- **Never recommend changing preserved lines.** Rule-breaking that works is named as specifically as rule-breaking that doesn't.

## Overlap with what the existing prompts actually do

The persona's coverage map came from the help's tool list, which repeats the Workshop palette's wrong descriptions (see the registry note; for example, "Decision Points for stakes" and "Placeholders for unfinished seams"). So its gaps were only hypotheses. Against the real `focus/*.md` prompts:

| New dimension | Already partly covered by |
|---|---|
| Verb specificity, weak verb + adverb | **Decision Points** (middle-gradient defaults, semantic airlocks, weak verb + adverb) and Style Flags |
| Static construction (a state instead of an event) | **Gestures** (turns static states into live events) and Show & Tell |
| Diction inflation, simplicity | **Placeholders**' Soften direction (over-precise language in background moments) |
| Competing resonance, closure that competes with the scene | **Stock & Signature** (closure-complete passages that compete with scene flow) and Show & Tell (over-dramatized moments) |
| Preserving voice, intentional pauses and swells | **Craft Steering** (preserve intent, earned lyricism) |

The new reports must state their territory and point to these tools for what they don't own, rather than duplicating them. What stays genuinely theirs: passage-level competition and the four-way sort; agency and transitivity; nominalization and auxiliary burden; the preservation inventory; the three intervention levels.

## Questions for Okey

1. **Dialogue & Beats enhancement.** The persona's third priority: have Dialogue & Beats weigh whether each gesture and attribution is needed, not mostly generate beat opportunities. It noted a Dialogue & Beats revision that added many plausible details which together overburdened the scene. Include it in #89, or later?
2. **A coverage audit first?** The persona suggested running the existing reports on one representative chapter (one whose intentions are known) to see what each catches, misses, misdiagnoses and duplicates, before building. That has to happen privately in Okey's own Workshop, since the chapter can't enter the repository. The designer can do the same exercise on made-up text.
3. **Names and placement:** both in Craft & Voice?

## Design (Fable)

For each report, the designer produces:
- **Territory:** what it owns, and which existing tools it defers to, read from the real `focus/*.md` files.
- **The report template:** sections, the classification vocabulary, the preservation inventory and the intervention levels.
- **The prompt text:** a draft `writing-tools-assistant/focus/<id>.md`, plus the role, task instruction and fallback the registry entry needs.
- **Descriptions:** the palette description (one line, matching what the prompt does) and the sidebar's longer one.
- **Help:** the help text, covering the tool list and any new section.
- **A worked example on made-up text,** showing one preserved rule-break and one flagged construction per report.
- **Quick-action chips,** if any.

Okey approves the design before the build.

## Build (after lane E merges)

- Add two registry entries, two focus prompts, icons, help and a changelog line.
- Add a sync test that each prompt names its own sections.
- Run the existing writing-tools tests; the registry's sync test covers the persona prompt's tool list.
- Saved reports and batches pick the tools up through the registry.

## Completion criteria

- Both tools appear in the sidebar and the Workshop, and run through saved reports and batches.
- Each report contains a preservation section and says what it leaves to other tools.
- Every example in the code and docs is made up.
