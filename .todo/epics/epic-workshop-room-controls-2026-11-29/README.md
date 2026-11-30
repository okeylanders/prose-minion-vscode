# Epic: Workshop Room Controls

**Status:** Sprints 00–08 integrated in [PR #333](https://github.com/okeylanders/prose-minion-vscode/pull/333). [Room controls ADR](../../../docs/adr/2026-11-29-workshop-room-controls.md) · [Code and verification runway](runway.md).
**Priority:** High: #47 cuts what a turn costs, by up to half and more.
**Goal:** A room keeps the model, speed tier and reasoning level the writer chose. Each turn shows what it cost and whether it read the cache. The Workshop's header and footer have room to breathe. Then the bubble conveniences Okey grouped with them.

## What's in it, in order

| Order | Item | Note | Design |
|---|---|---|---|
| 1 | **The header and footer layout** | [#42](../../features/feature-workshop-pin-model-to-session/README.md) | [layout.md](../../features/feature-workshop-pin-model-to-session/layout.md), L1–L6 decided |
| 2 | **Pin a model to a session** | [#42](../../features/feature-workshop-pin-model-to-session/README.md) | [design.md](../../features/feature-workshop-pin-model-to-session/design.md), PM1–PM3 and Q1–Q8 decided |
| 3 | **Price, speed and cache, per model** (parts A, B, C) | [#47](../../features/feature-model-price-speed-and-cache/README.md) | [design.md](../../features/feature-model-price-speed-and-cache/design.md) (2026-11-29). Decided: the note's 1–7 and the design's D1–D7 (2026-11-29). |
| 4 | **The writer's name, and a timestamp, on bubbles** | [#40](../../features/feature-workshop-writer-name-on-bubbles/README.md), [#44](../../features/feature-workshop-bubble-timestamps/README.md) | W1–W2, T1–T2 decided |
| 5 | **Reactions in the transcript export** | [#43](../../features/feature-workshop-reactions-in-export/README.md) | R1–R2 decided |
| 6 | **A persona's reply as several bubbles** | [#41](../../features/feature-workshop-persona-split-replies/README.md) | S1–S3 decided |
| 7 | **Personas ask for a Category Search** | [#46](../../features/feature-workshop-persona-category-search/README.md) | C1–C3 decided |

## Sprint outline

| Sprint | Deliverable |
|---|---|
| [00 · Design](sprints/00-design.md) | One ADR for the room's model controls (#42 and #47): which model, tier and reasoning level a run uses and where each is saved; what follows the effective model (window measure, prices, the cache clock, labels); the Google cache policy and its clock. Also a runway, and the sprint documents. #41 and #46 add their own addenda at their sprints. |
| [01 · Layout](sprints/01-layout.md) | layout.md as decided: the header drops to four items; the cache clock, Tokens Processed and the balance move to the footer line; Include selected text moves beside +. Also the rename everywhere the counter shows (L1), its tooltip, and the 520px Send overflow as its own small fix (L5). Check `webviewCssFloor.test.ts` against container queries. |
| [02 · The pin](sprints/02-model-pin.md) | design.md as decided: `pinnedModel` on the session, sent through `AgentRunOptions.model` on every persona run; the effective model everywhere; the unavailable model's refusal and Unpin. |
| [03 · #47 part A](sprints/03-google-cache.md) | The Google cache policy and its clock, and the footer's "cache has likely expired" line. |
| [04 · #47 part B](sprints/04-speed-and-reasoning.md) | Speed & price and Reasoning in the model picker, saved with the scope's model, and carried by the pin ("this model, this tier, this level"). |
| [05 · #47 part C](sprints/05-turn-usage.md) | Each turn's cost and tier on the reply, the whole turn's rounds counted. |
| [06 · Bubble polish](sprints/06-bubble-polish.md) | #40, #44 and #43. The name and time share the bubble's header with part C's usage line; design them together. |
| [07 · #41](sprints/07-split-replies.md) | Split replies, with the reactions ADR's addendum. |
| [08 · #46](sprints/08-persona-category-search.md) | Category Search on the persona's paid-search card, with the Passage Search ADR's addendum. |

## Working rules

1. **Branch from `main`.** Cut `epic/workshop-room-controls`. Sprint branches (`sprint/workshop-room-controls-NN-…`) target the epic.
2. **A PR into `main` is Okey's release decision.** Steps 1 to 3 (sprints 01–05) can ship as one release, before 06–08, if Okey wants.
3. **Each item's help section is part of its sprint.**
4. **#46 and the Persona Measures epic** (`epic/persona-measures`) both touch Passage Search's scope type. If that epic's scope lift (its A1) has landed, #46 uses the lifted module. If not, #46 uses `PassageSearchScope` where it is and leaves the lift to A1.

## Kickoff

The prompt is in [kickoff-prompt.md](kickoff-prompt.md).

## Integration review follow-ups

- [Explain the speed used when endpoint discovery fails](../../tech-debt/2026-11-29-workshop-speed-endpoints-unavailable.md)
- [Explain missing Fresh input in turn usage](../../tech-debt/2026-11-29-workshop-fresh-input-unreported.md)
- [Preserve a literal reply marker in quoted writer text](../../tech-debt/2026-11-29-workshop-quoted-reply-split-marker.md)
- [Restore the OpenRouter client file header](../../tech-debt/2026-11-29-openrouter-client-file-docblock.md)

The release check still needs a recorded warm Neon Economy Workshop turn with its billed cost.
