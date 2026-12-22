# With the default settings, thinking can spend an Assistant tool's whole reply limit

**Date:** 2026-12-22
**Status:** **Planned for 2.21** (Okey, 2026-12-22: "Fold into 2.21", chosen over a 2.20.1 patch). Options 1 and 3 are recommended together.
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

## Options

1. **Give thinking its own room (recommended).** When the catalog says the model reasons, add a thinking budget on top of the reply ceiling, as Draft Edit's `reasoningRequest` does. Fixes any always-reasoning model and keeps "Max tokens" meaning the length of the reply. Costs stay visible, but a run can bill more output than the setting suggests.
2. **Raise the default limit.** One line, but writers who set their own limit keep the problem, and a hard passage can still spend it all.
3. **Say so.** At the least, an empty reply that hit the ceiling should say thinking used the limit and name the setting, as `draftEditCeilingRejection` does. Worth doing with either option.

## Completion criteria

- With the shipped defaults, each writing tool returns a report on a short passage. Check it live, in the extension.
- A test pins the request's ceiling for a model whose reasoning is mandatory, one that can turn it off, and one the catalog doesn't know.
- A reply that is still all thinking is explained to the writer.
