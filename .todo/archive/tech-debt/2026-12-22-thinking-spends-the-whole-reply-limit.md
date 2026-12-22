# With the default settings, thinking can spend an Assistant tool's whole reply limit

**Date:** 2026-12-22
**Status:** Resolved. [#517](https://github.com/okeylanders/prose-minion-vscode/pull/517) merged into `release/v2.21.0` as `0fc7a02` (2026-12-22) after release review: thinking gets its own allowance, an effort is sent where the model lists one, and an all-thinking reply is never saved as a report. It ships in 2.21.0. Three P3s became their own notes (#517 release review). Archived 2026-12-22.
**Priority:** High. The shipped defaults can return an empty report that the writer pays for.
**Found in:** lane F's live check for #89 (2.21).

## Problem

The default assistant model is `anthropic/claude-sonnet-5.5`, and `proseMinion.maxTokens` defaults to 10,000. The live catalog marks that model's reasoning as mandatory, with a default effort of `high` (checked 2026-12-22). The Assistant's writing tools send the 10,000 as the ceiling for thinking and reply together.

**Observed,** four runs on a made-up scene of about 240 words, one run each:

| Tool | Effort | Result |
|---|---|---|
| Restraint & Resonance (#89) | model default | empty; finish reason `length`; 10,000 of 10,000 output tokens were thinking |
| Verbs & Vitality (#89) | model default | the same |
| Craft Steering (already on release) | model default | the same |
| Verbs & Vitality | `low` | the same |

**Limits of the evidence:** these were direct OpenRouter requests using the messages our runner builds, not runs in the installed extension. Other tools, the Workshop's persona replies and higher limits weren't tested. Claude Haiku 5.5 at low effort finished both new reports in about 5,000 tokens each.

Both `release/v2.20.0` and `release/v2.21.0` have these defaults.

## What lane H found (2026-12-22, 27 live runs through production code, invented text)

This corrects the evidence above. The map and run table are in the addendum to ADR 2026-07-10, on `fix/thinking-allowance` (`b2f67ea`).

1. **It's intermittent, not every run.** The empty report comes when a run starts before the model catalog is read, or when that read fails: nothing is sent about reasoning, and Sonnet 5.5 uses all 10,000 tokens. Once the catalog is read, the app sends effort `low`, and 8 of 8 tool and sidecar runs returned full reports with no thinking. Lane F's one empty run at `low` shows it can still happen, but it wasn't reproduced.
2. **Models that can turn thinking off are affected even with the catalog read,** because the app sends them nothing. Haiku 5.5, the Dictionary's default, spent 6,784 tokens thinking and its Craft Steering report was cut off. Opus 5's was cut off too.
3. **A token budget doesn't hold on the Claude 5.5 models.** A 4,000 budget under a 14,000 ceiling gave 14,000 tokens of thinking and an empty report. So option 1 can't simply reuse Draft Edit's `reasoningRequest`; the fix sends an effort where the model lists them. Proofread and Craft Flags send that budget by default, so they may be exposed too.

Two Workshop persona replies, tested live, finished.

## Options

1. **Give thinking its own room (recommended).** When the catalog says the model reasons, add a thinking budget on top of the reply ceiling, as Draft Edit's `reasoningRequest` does. Fixes any always-reasoning model and keeps "Max tokens" meaning the length of the reply. Costs stay visible, but a run can bill more output than the setting suggests.
2. **Raise the default limit.** One line, but writers who set their own limit keep the problem, and a hard passage can still spend it all.
3. **Say so.** At the least, an empty reply that hit the ceiling should say thinking used the limit and name the setting, as `draftEditCeilingRejection` does. Worth doing with either option.

## Completion criteria

- With the shipped defaults, each writing tool returns a report on a short passage. Check it live, in the extension.
- A test pins the request's ceiling for a model whose reasoning is mandatory, one that can turn it off, and one the catalog doesn't know.
- A reply that is still all thinking is explained to the writer.
