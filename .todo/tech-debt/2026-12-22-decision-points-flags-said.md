# Decision Points flags *said*, *told* and *asked* as verbs to push

**Date:** 2026-12-22
**Status:** **Building in 2.21** as [lane G](../epics/epic-decision-points-said-2026-12-22/README.md) (Okey, 2026-12-22: "do the Decision Points said/told/asked fix too"). Kept out of #89 by Okey's approval of its design (D6, 2026-12-22).
**Priority:** Low to medium. It can push a writer away from invisible tags, against two other reports.
**Found in:** the #89 design, §7.2 (`.todo/features/feature-restraint-and-verbs-reports/design.md`)

## Problem

`packages/core/resources/system-prompts/writing-tools-assistant/focus/decision-points.md` lists "**Speech:** said, told, asked, answered" among the middle-gradient verbs to flag, and its fallback in the writing-tool registry repeats it. So a Decision Points report can push "Alice said" toward a louder tag. That contradicts:

- Dialogue & Beats, whose prompt says "*said* is invisible";
- #89's new Restraint & Resonance, whose attribution lens asks whether *said* or no tag would serve better.

## Fix

Pick one:

- remove the Speech line from the verb list; or
- add under "When Middle-Gradient IS Appropriate": "Speech tags: *said* and *asked* are meant to be invisible. Do not flag them."

Make the same change in the prompt and in the registry entry's fallback text.

## Completion criteria

- Decision Points no longer recommends replacing a plain speech tag.
- A prompt test pins the carve-out in both the prompt and the fallback.
- Any example is made up.
