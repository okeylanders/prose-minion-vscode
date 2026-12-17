# Show what a call through your own provider key cost, not "$0.00"

**Status:** **Merged into `release/v2.21.0`** ([#510](https://github.com/okeylanders/prose-minion-vscode/pull/510), `ccdcd90`, 2026-12-17). [Epic](../../epics/epic-byok-cost-display-2026-12-16/README.md) · [live pass](../../epics/epic-byok-cost-display-2026-12-16/live-pass.md). Planned for 2.21 (Okey, 2026-12-16: "yes, put #88 in 2.21").
**Priority:** Medium (every cost Prose Minion shows is wrong for a BYOK writer)
**Size:** Small to medium. One usage reader, the shared cost words, and a pricing helper over the existing catalog. No ADR, unless the session codec gains a field (B6).
**Index row:** 88

## The idea

The 2.20.0 smoke test saw every cost read **$0.00**. Okey explained why (2026-12-16): "I bring my own keys for both anthropic and openai in openrouter so it bills to my organization accounts instead of openrouter and shows $0.00 in the response." Ada suggested saying "billed to your provider key" rather than $0.00. Okey: "yes! great idea 🙂 We could also estimate the cost too based on the cached, read, out tokens."

## What exists

- **One place reads the bill.** `OpenRouterClient.readInferenceUsage` reads `usage.cost` into `billedCostUsd` (`InferenceCallEvidence`), plus the prompt, cached-prompt, output and reasoning token counts. A BYOK request's `usage.cost` is what OpenRouter charged, which can be zero.
- **OpenRouter's response carries more than it reads.** The client's response type already declares `usage.cost_details.upstream_inference_cost`, but `readInferenceUsage` ignores it. For BYOK, OpenRouter reports the upstream provider's charge there, and a BYOK flag (`is_byok`) in the usage object. **Confirm both fields against a live BYOK response before relying on them.**
- **Where costs show, all through `billedCostUsd`:**
  - a Workshop turn's usage summary (`workshopTurnUsageSummary.ts`) and whole-turn bill (Room Controls: shown only when every call reports a bill);
  - saved reports (`SavedReports.ts`);
  - the batch receipt (`ReportBatchCall.ts`);
  - Category Search (`CategorySearchService.ts`);
  - the receipts that Passage Search, Craft Flags and the Lightbox show;
  - the token widget.

  The OpenRouter **balance** in the status line is a separate figure and stays as it is.
- **Pricing is already in the catalog.** Estimates before a run (Craft Flags, Category Search, Passage Search, the Lightbox) read `pricing.prompt` and `pricing.completion` from the OpenRouter model catalog (`OpenRouterModels.ts`). The catalog also lists cache-read and cache-write rates for models that have them.

## Leans

**B1. Read the BYOK facts once,** in `readInferenceUsage`: whether the call was BYOK (OpenRouter's flag), the upstream provider's reported cost (`cost_details.upstream_inference_cost`) and the cache-write tokens (`prompt_tokens_details.cache_write_tokens`). Read them strictly, as the other fields are; absent means unknown.

**B2. Say whose bill it is.** A BYOK call never shows "$0.00" as its cost. It shows the provider's charge, labelled as billed to the writer's own key. Anywhere a cost shows, the words make clear the money went to Anthropic or OpenAI (or another provider), not OpenRouter.

**B3. Prefer the provider's reported cost.** When OpenRouter returns `upstream_inference_cost`, show it as the cost, plainly: "$0.04, billed to your OpenAI key".

**B4. Otherwise, estimate from the tokens,** as Okey suggests. Use the model's catalog rates:
- uncached prompt tokens at the prompt rate;
- cache-read tokens at the cache-read rate;
- cache-write tokens at the cache-write rate;
- output tokens, reasoning included, at the completion rate.

Mark it as an estimate ("≈ $0.04, estimated, billed to your Anthropic key"). A missing rate makes the estimate "unavailable", never a guess.

**B5. OpenRouter's own fee stays visible.** If OpenRouter charged a BYOK fee (`usage.cost` above zero), show it beside the provider's cost as OpenRouter's part, so the total isn't understated.

**B6. One shared helper for the words.** Every surface in "What exists" renders through one function, so the turn summary, receipts and reports agree. The session records (`inferenceCalls`) gain optional, exact, forward-only fields for the BYOK flag and upstream cost; there's no `schemaVersion` bump, and a before-the-field fixture still reads. An estimate isn't stored; it's computed when shown from the stored tokens and today's rates.

**B7. Whole-turn bills.** Room Controls shows a turn's bill only when every call reports one. Keep that rule:
- a turn whose calls all have a provider-reported cost gets a total;
- a turn that mixes in estimates gets "≈", with the estimated part named;
- a turn with an unavailable estimate says so.

**B8. Tests:**
- a BYOK response with an upstream cost;
- one without, estimated from tokens, cache reads and writes included;
- a non-BYOK response, unchanged;
- a missing rate.

Logs carry flags and counts, never amounts tied to text.

## Question for Okey

- **Q1. Which release?** **Settled: 2.21** (Okey, 2026-12-16).

## Related

- `packages/core/src/infrastructure/api/providers/OpenRouterClient.ts` (`readInferenceUsage`, the usage type), `OpenRouterModels.ts` (catalog pricing)
- `packages/core/src/presentation/webview/components/workshop/workshopTurnUsageSummary.ts`, `application/services/workshop/session/WorkshopInferenceCallRecords.ts`, `application/services/savedReports/SavedReports.ts`, `infrastructure/api/services/analysis/ReportBatchCall.ts`
- AGENTS.md: Workshop room model controls (`inferenceCalls`; whole-turn bills only when every call reports `usage.cost`)
