# B · BYOK costs

**2.21 · Small to medium · Planned** · `epic/byok-cost-display` → `release/v2.21.0`

A call billed to the writer's own provider key through OpenRouter shows the provider's charge, or an estimate from its tokens marked "≈", labelled as billed to the writer's key: never "$0.00".

[#88 · B1–B8](../../features/feature-byok-cost-display/README.md) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 00 | `sprint/byok-cost-display-00-check` | A live BYOK response (Anthropic and OpenAI models, streamed and not) recorded with amounts and ids only; which fields are present; the design note it settles; the session-field addendum. |
| 01 | `sprint/byok-cost-display-01-reader` | `readInferenceUsage` reads the BYOK flag, upstream cost and cache-write tokens strictly; `inferenceCalls` fields optional and exact; before-the-field fixtures. |
| 02 | `sprint/byok-cost-display-02-words` | One words helper and the catalog-rate estimate; every cost surface renders through it; whole-turn rule (B7); tests per B8; help, AGENTS.md, evidence. |

## Live response

Checked 2026-12-16 against OpenRouter with the session's key; the account shows `byok_usage` above zero. Ten calls were made, each with `max_tokens` 8 (400 for the reasoning call). The request shapes match `OpenRouterClient`: non-streamed calls send `usage: { include: true }`, and streamed calls send `stream_options: { include_usage: true }`. Each call was also looked up on `/api/v1/generation?id=…`. Only field names, flags, counts and amounts were recorded.

| Call | Served by | Stream | `is_byok` | `cost` | `upstream_inference_cost` | prompt / cached / cache-write / completion / reasoning |
|---|---|---|---|---|---|---|
| claude-haiku-4.5 | Anthropic | no | true | 0 | 0.000034 | 14 / 0 / 0 / 4 / 0 |
| claude-haiku-4.5 | Anthropic | yes | true | 0 | 0.000034 | 14 / 0 / 0 / 4 / 0 |
| gpt-4.1-mini | OpenAI | no | true | 0 | 0.0000088 | 14 / 0 / 0 / 2 / 0 |
| gpt-4.1-mini | OpenAI | yes | true | 0 | 0.0000088 | 14 / 0 / 0 / 2 / 0 |
| claude-haiku-4.5, cache write (pinned `provider.only: anthropic`) | Anthropic | no | true | 0 | 0.00553425 | 4414 / 0 / 4401 / 4 / 0 |
| claude-haiku-4.5, cache read (pinned) | Anthropic | yes | true | 0 | 0.0004731 | 4414 / 4401 / 0 / 4 / 0 |
| gpt-5-mini, reasoning low | **Azure** | no | **false** | 0.00008525 | 0.00008525 | 13 / 0 / 0 / 41 / 99 |
| claude-sonnet-4.5, cache write | **Amazon Bedrock** | no | **false** | 0.02155275 | 0.02155275 | 5734 / 0 / 5721 / 4 / 0 |
| claude-sonnet-4.5, cache read | Amazon Bedrock | no | false | 0.0018153 | 0.0018153 | 5734 / 5721 / 0 / 4 / 0 |
| claude-sonnet-4.5, cache read | Amazon Bedrock | yes | false | 0.0018153 | 0.0018153 | 5734 / 5721 / 0 / 4 / 0 |

**Fields every response carried, streamed or not:**

- `usage.cost`, `usage.is_byok` (boolean), and `usage.cost_details`, which holds `upstream_inference_cost`, `upstream_inference_prompt_cost` and `upstream_inference_completions_cost`.
- `usage.prompt_tokens_details`, with `cached_tokens`, `cache_write_tokens`, `audio_tokens` and `video_tokens`.
- `usage.completion_tokens_details`, with `reasoning_tokens`, `image_tokens` and `audio_tokens`.
- A top-level `provider` (`"Anthropic"`, `"OpenAI"`, `"Azure"` or `"Amazon Bedrock"`).

Zero counts were written as 0, never left out. The streamed terminal chunk's `usage` matched the non-streamed one field for field.

**What the generation lookup adds:**

- `upstream_inference_request_cost` (null on every call), `cache_discount`, `total_cost` and `provider_name`;
- `native_tokens_*` counts, which equal the response's counts;
- a per-attempt `provider_responses[].is_byok`.

For a BYOK call it holds no figure the response lacks. On a non-BYOK call it reports `upstream_inference_cost: 0`, while the response repeats `cost`.

**Against the catalog rates** (`pricing.prompt`, `completion`, `input_cache_read`, `input_cache_write`), every upstream prompt and completion figure equals the B4 formula exactly:

- uncached tokens = `prompt_tokens − cached_tokens − cache_write_tokens`;
- cost = uncached × prompt rate + cached × cache-read rate + cache-write tokens × cache-write rate + `completion_tokens` × completion rate.

For example, Haiku's cache write: 13 × 1e-6 + 4401 × 1.25e-6 = 0.00551425, which is the reported prompt part.

**What this settles:**

1. **BYOK is what OpenRouter reports.** Anthropic and OpenAI both return `is_byok: true`, `cost: 0` and a non-zero upstream cost. That holds streamed and not, cache writes and reads included.
2. **`is_byok` decides, not whether an upstream figure is present.** On a non-BYOK call the response's upstream cost equals `cost`. Read upstream cost as the provider's charge only when `is_byok === true`.
3. **One room can mix BYOK and non-BYOK calls.** With Anthropic and OpenAI keys on the account, OpenRouter still served Sonnet 4.5 only from Bedrock and GPT-5-mini from Azure, and billed those calls itself. B7 handles a turn split between the writer's key and OpenRouter's.
4. **The provider's name is on the wire** (top-level `provider`). The words name the provider who billed, not the model's maker.
5. **The B4 estimate is a fallback.** It applies when `is_byok` is true and the upstream cost is absent or malformed, when a call was stopped before its usage arrived, and for turns saved before the fields existed. A stored `billedCostUsd: 0` from before the fields can't be told apart from a free call, so it keeps today's words.
6. **Estimates multiply `completion_tokens` alone, never adding `reasoning_tokens`.** Azure's GPT-5-mini reported 41 completion and 99 reasoning tokens and billed for 41. The orchestrator asked for this to be checked against the Workshop's own requests before it is locked.
7. **The cache-write rate depends on the cache's time to live** (`input_cache_write` vs `input_cache_write_1h`), and the response doesn't say which applied. An estimate of a write uses the request's TTL; when that is unknown, the estimate reads "unavailable".
8. **No positive BYOK fee was seen:** `cost` was 0, within OpenRouter's free BYOK allowance. Fixtures cover B5.

## Defaults taken

| Implementation choice | Reason |
|---|---|
| Probe calls use Node's `NODE_USE_ENV_PROXY=1` | Node's fetch ignores HTTPS_PROXY without it, so the proxy's key never reached OpenRouter (401). |
