# Build kickoff · B · BYOK costs (#88)

You build lane B of 2.21. You are a Claude session (Opus). Read: the [2.21 ground rules](../../releases/v2.21.0-bundle-ground-rules.md), this epic's [README](README.md), the [feature note](../../features/feature-byok-cost-display/README.md) (B1–B8) and `AGENTS.md` on `release/v2.21.0` (Workshop room model controls: `inferenceCalls`, whole-turn bills; Workshop Session Codec Evolution).

Branches: the orchestrator cuts `epic/byok-cost-display` from `release/v2.21.0`; if it doesn't exist yet, cut it yourself from the latest `release/v2.21.0` and push it.

## 00 · Check a live BYOK response first

This decides the design. Okey brings his own Anthropic and OpenAI keys through OpenRouter. This session's network proxy authenticates `openrouter.ai` for you (no key needed; give a CLI a dummy key if it insists).

- Make the smallest possible chat completions: one Anthropic model and one OpenAI model, each non-streamed and streamed (with `usage: { include: true }`, as `OpenRouterClient` sends), and one Anthropic call with a cache mark twice so a cache write and a cache read show. A few tokens each.
- Record what `usage` holds for each: `cost`, `is_byok`, `cost_details.upstream_inference_cost` (and any sibling fields), `prompt_tokens_details.cached_tokens` and `cache_write_tokens`, `completion_tokens_details.reasoning_tokens`. Also look up the generation by id (`/api/v1/generation?id=…`) and record whether it reports more than the response does.
- Write the findings (field names, presence, amounts; never prompt or reply text) into this epic's README under "Live response", and tell the orchestrator in a few lines what they settle: is the upstream cost present on both providers, streamed and not? Is a fallback estimate (B4) still needed, and when?
- If BYOK isn't what OpenRouter reports for these calls (no `is_byok`, or a non-zero `cost` with no upstream cost), stop and tell the orchestrator before designing.

Then a short addendum to the Room Controls ADR (`docs/adr/2026-11-29-workshop-room-controls.md`) for the new `inferenceCalls` fields: optional, exact, forward-only, no `schemaVersion` bump, tested against authentic named and rolling fixtures from before them (ADR 2026-07-30). An estimate is never stored (B6).

## 01 · The reader and the record

One reader (`OpenRouterClient.readInferenceUsage`), strict like its other fields, absent means unknown. Carry the facts on `InferenceCallEvidence`, record them in `WorkshopInferenceCallRecords`, and read them back.

## 02 · One helper for the words

List every surface that shows a cost (the note's "What exists": the turn summary and whole-turn bill, saved reports and their rows, the batch receipt, Category Search, Passage Search, Craft Flags and Lightbox receipts, the token widget; find any others with a search for `billedCostUsd` and `$`) in this README, then make each render through one helper: provider cost "billed to your Anthropic key"; estimate "≈ $…, estimated, billed to your … key" from catalog rates (`OpenRouterModels.ts`; cache read and write rates where listed); "unavailable" when a rate is missing, never a guess; OpenRouter's own fee beside it (B5); the whole-turn rule (B7). Keep the words in one table. The OpenRouter balance stays as it is.

**Lane A** draws a saved report's cost on its new Reports tab. Tell the orchestrator when the helper is merged into release, and swap A's one call site if A landed first.

Tests per B8; logs carry flags and counts, never amounts tied to text. Help (where costs are explained), AGENTS.md (the `inferenceCalls` and cost-words rules), Playwright evidence of a BYOK cost line in the sidebar (300, 440 px) and the Workshop (760, 1240 px), dark, light and High Contrast, and the live pass.

## Before release

Merge the latest release into the epic, run the full checks, `/code-review high` on the epic's diff, then open the release PR and send the orchestrator its URL and full head SHA. Repeat on every new head.
