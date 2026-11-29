# Feature #47: Price, Speed and Cache, per Model

**Status:** Proposed. Research and live checks done 2026-11-28; no product
code changed. The on-screen design is drawn and approved ([design.md](design.md),
2026-11-29). Okey decided 1–7 and the design's D1–D7 on 2026-11-29. Merged with what was going to be #48 (price and speed in the
model picker) on 2026-11-29.
**Priority:** High
**Origin:** Okey, 2026-11-28 and 2026-11-29

## In Okey's words

> We have got to find a way for Neon to use caching. It's a great model but I
> can spend up to a dollar per turn, which is awful. I think Google has
> recently updated its policy on the cache, like for specific providers in
> OpenRouter the cache may start working.

> What other options are available other than using flex tier? I wonder if
> we should expand the scope to include the other flags like flex, fast,
> etc. Right now, I know I have one model that sends to fast model - nitro I
> think. Maybe we should just surface nitro, flex, reasoning at the top of
> this model picker... Do they all make sense together.

> Can we just merge 48 into 47 and re-name 47. It can include the cache
> policy for google models.

## The short answer

- **Neon already caches through OpenRouter,** with nothing added to the
  request. In a live check, a repeated request read 16,225 of 18,282 prompt
  tokens from cache, on both Vertex and AI Studio. A turn costs a dollar
  when the cache is **cold**:
  - the writer replies after it has expired (3–5 minutes on average);
  - a turn makes several calls (capability rounds) and some miss;
  - or the room is very large.
- **Explicit `cache_control` breakpoints add nothing** for Neon.
- **Flex is half price and was as fast as standard** in an off-peak check.
  Flex isn't Google-only: OpenAI and several open-weight hosts offer it too.
- **This feature does three things:**
  1. **A cache policy for Google models**, with a cache clock and a line when
     it has likely run out (part A).
  2. **Price and speed per model, with its reasoning level, in the model
     picker** (part B):
     - **Economy · Standard · Fast,** built on OpenRouter's service tier.
       It's not built on the `:nitro`/`:floor` suffixes, which break the
       cache.
     - **Reasoning,** from the model's own levels.
  3. **Each turn's cost and tier, shown on the reply** (part C).

## What exists today (checked in code, 2026-11-28)

- **No Google cache policy.** `OpenRouterPromptCachePolicy.ts` has policies
  for Anthropic, a list of Alibaba models, OpenAI GPT-5.6+ and Meta Muse.
  Every Gemini falls to `native`, which sends the messages unchanged with no
  cache clock (`ttlSeconds` → `undefined`, `startsEstimate` → `false`).
- **Every retained conversation sends `session_id`**
  (`prose-minion:<sha256(routingKey)>`), and from 2.17 the key survives a
  reload (#37, `ConversationCacheMetadata.ts`). We send no `provider` object,
  so OpenRouter's sticky routing applies.
- **Usage parsing already reads Google's numbers.** `OpenRouterClient.toTokenUsage`
  reads `prompt_tokens_details.cached_tokens` and `cache_write_tokens`.
  OpenRouter reported `cached_tokens` for every hit below.
- **The bubble already shows cache reads.** `WorkshopTurnBubble.tsx` draws
  "N cached" beside "N processed". It shows no cost and no tier, and nothing
  separates fresh from cached. The older note
  [context cache token visibility](../feature-context-cache-token-visibility/README.md)
  (Proposed, Low) covers the context bar.
- **Workshop persona runs send no reasoning setting.** `AssistantToolService`'s
  `runInitial` and `continueConversation` pass no `reasoning`, so
  `AgentRunEngine.executeTurn` sends none and the model reasons at its
  default. Draft Edit, Craft Flags, the helper and Lexical Gravity send one
  (`orchestration/ReasoningRequest.ts`, `ReasoningCatalog.ts`).
- **No service tier is sent anywhere.** Nothing in `packages/core/src`
  writes `service_tier`.
- **One model id carries a routing suffix:** Category Search's default,
  `openai/gpt-oss-120b:nitro` (`shared/constants/defaultModelSelections.ts`;
  curated in `OpenRouterModels.ts`). `ConfigurationHandler` strips `:nitro`,
  `:floor` and `:exacto` to find a base model.
- **Every capability round resends the whole conversation.** A turn with
  one `resource.read` makes two calls of the full context.
- **The model picker** (`components/shared/ModelBrowserModal.tsx`, "Choose a
  Model") lists live OpenRouter prices and context, by provider, family or
  release date, for one scope at a time. It shows nothing about tiers or
  reasoning.

## Findings

### 1. What Google and OpenRouter say

**Docs (as read, with dates):**

- **OpenRouter's prompt-caching guide** (no date on page, read 2026-11-28).
  "Gemini 2.5 series models and newer support implicit caching", which needs
  no `cache_control`. It also describes explicit `cache_control` for Gemini,
  where "OpenRouter will use only the last breakpoint". Cache writes cost
  "the input token cost plus 5 minutes of cache storage". The page also says
  "No cache write or storage costs", so it contradicts itself. TTL "is on
  average 3-5 minutes, but will vary". Minimums are given only for 2.5
  models (1,024 for Flash, 4,096 for Pro). Neon and Gemini 4 aren't named.
  [OpenRouter: prompt caching](https://openrouter.ai/docs/guides/best-practices/prompt-caching)
- **OpenRouter's sticky-routing post** (dated 2026-07-21, updated 2026-09-24).
  - `session_id` activates sticky routing "on any successful request".
  - Stickiness expires after 60 minutes idle.
  - It applies only where cached reads are cheaper.
  - It's skipped under `provider.order`, provider sort, the `:nitro` and
    `:floor` shortcuts, and BYOK.
  - The post says Gemini's cache "doesn't reset when you read from it."

  [OpenRouter: caching and sticky routing](https://openrouter.ai/blog/tutorials/prompt-caching-sticky-routing/),
  [provider routing](https://openrouter.ai/docs/features/provider-routing)
- **OpenRouter service tiers** (no date): `service_tier` is a top-level field:
  `default`, `flex`, `priority` (alias `fast`) and `ultrafast` (OpenAI only).
  Default routing never reaches a flex endpoint. `:floor` admits flex
  endpoints into a price sort, and `:nitro` admits priority endpoints into a
  throughput sort. Billing follows the tier that served the request, and the
  response's `service_tier` names it.
  [OpenRouter: service tiers](https://openrouter.ai/docs/guides/features/service-tiers.md)
- **Google's Neon pages** couldn't be fetched from this container
  (`docs.cloud.google.com` isn't on the network allowlist). Search results
  quote them as follows. These are **unverified**: confirm on the pages.
  - Neon supports **implicit caching only**, with a **4,096-token minimum**.
  - "Durable caching enabled by default."
  - Explicit caching is not supported.

  [Neon model page](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/4-neon),
  [Neon developer guide](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-neon)

**OpenRouter's live metadata for Neon** (`/api/v1/models/google/gemini-4-neon/endpoints`,
2026-11-28):

| Endpoint | Input / output per M | Cached read per M | "Cache write" per M | Max output |
|---|---|---|---|---|
| `google-ai-studio` | $3 / $15 | $0.15 | $0.083 | 65,536 |
| `google-vertex/global` | $3 / $15 | $0.15 | $0.083 | 943,718 |
| `google-ai-studio/flex` | $1.50 / $7.50 | $0.075 | $0.042 | 943,718 |
| `google-ai-studio/priority` | $5.40 / $27 | $0.27 | $0.15 | 943,718 |
| `google-vertex/global/priority` | $5.40 / $27 | $0.27 | $0.15 | 943,718 |

- **All five list `supports_implicit_caching: false`,** which the live check
  contradicts. Don't gate anything on that field.
- **Reasoning** bills at the output rate (`internal_reasoning`).
- **Inferred:** the $0.083 "write" looks like an explicit-cache storage
  price that Neon doesn't use. No request below reported a write. "Google
  recently updated its policy" most likely means Neon's implicit-only cache
  with its lower minimum, plus "durable caching". I found no OpenRouter
  changelog entry about it.

### 2. Live cache check (2026-11-28; 14 requests, $0.63)

The prefix was about 18K tokens of seeded random text in the system message,
with a one-line question. Each test used a fresh prefix, `session_id` set,
`reasoning.effort: low` and `temperature: 0.7`. The script stayed in the
session's scratchpad; it isn't committed.

| Test | Endpoint | Call 1: cached / cost | Call 2: cached of prompt / cost |
|---|---|---|---|
| Implicit, same request, 8 s apart | Vertex | 0 / $0.069 | 16,225 of 18,282 / $0.030 |
| `cache_control` on the system text, 8 s apart | Vertex | 0, write 0 / $0.068 | 16,260 of 18,317, write 0 / $0.036 |
| Growing conversation (reply plus a short new message) | Vertex | 0 / $0.075 | 16,334 of 18,423 / $0.022 |
| AI Studio only, 8 s apart | AI Studio | 0 / $0.075 | **0** / $0.072 |
| AI Studio only, 40 s apart | AI Studio | 0 / $0.072 | 16,282 of 18,339 / $0.020 |

- **Implicit caching works on both providers,** with no markers. The
  growing-conversation case, which is the Workshop's case, hits.
- **`cache_control` changes nothing:** no write, and no more read from cache.
- **The last ~2,050 tokens are never cached** (2,057–2,089 every time). In a
  large room that's noise.
- **AI Studio missed a repeat 8 s later and hit one 40 s later.** A new entry
  probably takes a few seconds to become readable, which matters for
  capability rounds. That's one sample.
- **Reasoning:** with no setting (what the Workshop sends), Neon reasoned
  2,258 and 1,220 tokens on a short craft question. At `low`, it reasoned
  952 and 779. Two samples each, so it's a hint: roughly twice as much at
  the default.
- **Only Neon was checked.** Other Gemini models rely on OpenRouter's "2.5
  and newer" statement until each is checked (part A).

### 2a. Flex latency check (2026-11-28, a Saturday; 6 requests, $0.18)

- **Setup:** streamed requests with the same ~18K-token prompt and question
  and `reasoning.effort: low`. Each tier had its own prefix and
  `session_id`, with three calls 30 s apart.
- **Standard:** `provider.only: ['google-ai-studio']`.
- **Flex:** only `service_tier: 'flex'`, with no provider field. OpenRouter
  routed it to AI Studio flex, and the stream reported
  `service_tier: "flex"`.

| Call | Tier | First chunk | First visible text | Total | Reasoning / completion tokens | Cached | Cost |
|---|---|---|---|---|---|---|---|
| 1 | standard | 3.6 s | 10.0 s | 11.1 s | 778 / 951 | 0 | $0.069 |
| 2 | standard | 3.2 s | 9.0 s | 10.1 s | 723 / 878 | 16,319 | $0.022 |
| 3 | standard | 4.9 s | 12.2 s | 13.5 s | 973 / 1,156 | 16,319 | $0.026 |
| 1 | flex | 4.1 s | 15.0 s | 16.0 s | 1,326 / 1,499 | 0 | $0.039 |
| 2 | flex | 3.7 s | 10.7 s | 11.7 s | 773 / 945 | 16,319 | $0.011 |
| 3 | flex | 3.5 s | 14.9 s | 15.9 s | 1,369 / 1,539 | 16,319 | $0.016 |

- **No queueing seen.** First chunk in 3.5–4.1 s on flex and 3.2–4.9 s on
  standard; the same throughput (81–97 tokens/s against 85–87).
- **Total time follows reasoning length, not the tier.**
- **Flex caches, keeps sticky routing (`session_id` alone), and costs half:**
  a warm call was $0.011 on flex against $0.022 on standard.
- **The limit:** one quiet weekend hour. Busy hours may queue or refuse
  flex. Untested, as is what OpenRouter does when flex is full.
- **Fast (priority) wasn't timed.**

### 2b. Which models have which tiers (2026-11-29)

I queried OpenRouter's endpoint API for every model in Prose Minion's
curated lists (133 ids, one without data). A tier is its own endpoint, with
a tag ending in `/flex`, `/priority`, `/fast`, `/ultrafast` and so on.

| Provider | Economy (flex) | Fast (priority) | Notes |
|---|---|---|---|
| Google | Nearly every Gemini: 2.5 Flash and Pro, the 3.x Flash models, 3.1 Pro preview, the Gemini 4 family | The same models | 3.x on AI Studio and Vertex; Gemini 4 flex on AI Studio only. Neon: flex −50%, priority +80%. |
| OpenAI | Most GPT-5.x and GPT-6.x | Most, as `openai/fast`; Astra and 6.1/6.2 Sol also `ultrafast` | **GPT-6.2 Sol, Astra and their Pros have no flex.** |
| Anthropic | None | `anthropic/fast` on Fable 5.2, Opus 4.8, 5 and 5.5 | Fast only, at a higher price. |
| xAI | None | Every listed Grok | |
| Open-weight (DeepSeek V4/V4.1, Kimi K2.6, GLM 4.6–5.3) | One host's discounted endpoint: DeepInfra (`fp4`/`fp8`), Fireworks, Particle AI | Several hosts (Parasail, Together, BaseTen, Fireworks) | **Flex goes to reduced-precision builds** on DeepInfra. Kimi K3 and K3.1 Pro: Fast only. |

- **I compared prices only for Neon.** OpenAI's flex is usually described
  as half price, but I didn't compare its standard prices.
- **The `/api/v1/models` list carries no endpoints.** A model's tiers come
  only from its own endpoints call.

### 2c. The routing suffixes

- **`:nitro`** sorts providers by throughput.
- **`:floor`** sorts them by price, flex included.
- **`:exacto`** keeps to providers OpenRouter rates best at tool calls.

All three pick **which provider** serves a call, not a lane on one provider.
`:nitro` and `:floor` switch sticky routing off, so a retained conversation
can move between providers and lose its cache. They're fine for a call with
no retained conversation (Category Search's `:nitro` default), and wrong for
the Workshop. The service tier does the same job, keeps the cache, and was
checked live.

### 3. What our requests do to the cache

I traced the path: `WorkshopRoomHandler` → `AssistantToolService.continueConversation`
→ `AgentRunEngine.executeTurn` → `OpenRouterClient.createStreamingChatCompletion`
→ `prepareOpenRouterPromptCacheRequest`.

- **The prefix stays stable turn to turn.**
  - The system message is built once a conversation.
  - Retained messages stay byte for byte. Per-turn frames ride on the newest
    user message only (AGENTS.md and its pinning tests).
  - Nothing compacts or trims history (#17 is not started).
  - The system prompt holds no clock or per-turn value.
- **Routing is fine.** `session_id` keeps a conversation on one endpoint for
  60 idle minutes, and both default Neon endpoints cache. Don't pin.
- **What does break the cache** (all expected):
  - `replaceSystemMessagesBetweenRuns`: changing behavior, About you or a
    standing directive rebuilds the system message;
  - toggling web research adds or drops the `tools` array;
  - switching models, **or switching tier** (another endpoint);
  - replying after the cache expires. This is the big one.

### 4. Where a dollar goes

**Assumptions, per call:**

- 1,500 visible output tokens and 2K reasoning (near the measured default).
- About 5K fresh input tokens when cached: the ~2K uncached tail plus ~3K
  new.
- Neon's standard prices: $3 fresh, $0.15 cached, $15 output, all per M.

| Context | Input, cold | Input, warm | Output + reasoning | **Call, cold** | **Call, warm** |
|---|---|---|---|---|---|
| 50K | 50K × $3 = $0.150 | 45K × $0.15 + 5K × $3 = $0.022 | 3.5K × $15 = $0.053 | **$0.20** | **$0.07** |
| 150K | $0.450 | 145K × $0.15 + $0.015 = $0.037 | $0.053 | **$0.50** | **$0.09** |
| 400K | $1.200 | 395K × $0.15 + $0.015 = $0.074 | $0.053 | **$1.25** | **$0.13** |

- **Each 1K reasoning tokens** costs $0.015.
- **A turn is one call per capability round, plus one.** A cold 150K turn
  with one `resource.read` costs 2 × $0.45 + ≈ $0.08 ≈ **$0.98**: Okey's
  dollar. Warm, the same turn costs ≈ $0.15.
- **Economy halves every row:** a cold 150K call is ≈ $0.25, a warm one
  ≈ $0.045.
- **Fast** multiplies every row by 1.8 on Neon.

## The design

Three parts, each shippable alone, in this order.

### Part A: a cache policy for Google models

Add a `googleImplicit` policy to `OpenRouterPromptCachePolicy`:

- **`supports`:** a list of Google model ids, each verified with one live
  repeat request before it's listed, as the Alibaba list is. Neon is
  verified. OpenRouter says "Gemini 2.5 and newer", but Neon's endpoint
  metadata says it doesn't cache when it does, so check rather than infer.
  Checking each listed Gemini costs about $0.05–0.10 a model.
- **`prepare`:** messages unchanged, with no `cache_control`. A test pins it.
- **`startsEstimate`:** `cachedTokens > 0` only. A read proves the cache,
  unlike Muse's assumption.
- **`ttlSeconds`:** a disclosed guideline, not a promise, as Muse's is: 180
  seconds, the low end of "3–5 minutes".
  - The blog says reads don't extend Gemini's cache, so the clock starts at
    the first hit and later hits don't restart it. That's a small change to
    how `estimateCacheExpiry` treats this policy.
- **The line that saves money:** near the composer when the clock has run
  out: "The cache has likely expired; this turn reads the room at full
  price, ≈ $0.45." It turns a habit into a choice.
- **Saves:** about $0.41 a call on a 150K Neon room, for each turn the
  writer sends while the cache is warm ($0.50 → $0.09).

### Part B: price, speed and reasoning, per model, in the model picker

Two settings saved with a scope's model, so the Workshop's Neon can run on
Economy while Proofread stays Standard.

1. **Speed & price: Economy · Standard · Fast.**
   - **What it sends:** the top-level `service_tier` (`flex`, omitted for
     Standard, `priority`). There's no `provider` object, so sticky routing
     and the cache hold.
   - **Where it's offered:** only where the model has that endpoint (2b). The
     choice is read from the model's endpoints call, not a hand-kept list. A
     model without the chosen tier sends Standard and says so.
   - **Open-weight Economy** goes to reduced-precision builds. Leave it out,
     or show it with that note (decision 4).
   - **Not offered:** `ultrafast`, `:floor` and `:exacto`. Category Search's
     `:nitro` default stays a curated model id, outside this control.
2. **Reasoning,** only for a reasoning model, with only its own levels
   (Neon: Low to Extra high; no Off). The Workshop starts sending it,
   through the same run options and `completionOptions` as Draft Edit.
   Default for an always-reasoning model: its lowest level.

**When it applies:** read at the start of each run and carried on the run
options, so one turn never mixes tiers or levels. Changing the tier
mid-room means the next turn reads without the cache once; the row says so.

**If Economy is busy:** if OpenRouter falls back to Standard, the turn
succeeds and its bubble says "standard". If it refuses, retry once at
Standard and say so ("Economy was busy; sent at the standard price"). The
writer never loses a turn to Economy. One weekday session with Economy on
will show which of the two OpenRouter does.

**In the picker** (`ModelBrowserModal`):

- **Not at the top.** The picker chooses a model, and these options depend
  on the model.
- **For the chosen model:** a row under the selected card (or above the
  footer), from that model's endpoints call:

  ```
  Gemini 4 Neon   Speed & price: [Economy −50%] Standard  Fast +80%    Reasoning: [Low] Medium High Extra high
  ```

- **On every card,** later: small chips ("Economy", "Fast") beside "262K
  ctx", and a filter "has Economy". This needs every model's endpoints call
  (about 130), so it's a background pass cached per window, not something
  the picker waits for.

**It fits the model pin (#42):** a pin becomes "this model, this tier, this
reasoning level".

**Saves:** Economy halves every call: a cold 150K Neon call ≈ $0.50 →
$0.25, a warm one ≈ $0.09 → $0.045. A lower reasoning level saves ≈ $0.015
per 1K reasoning tokens.

### Part C: each turn's cost and tier, on the reply

- **The tier:** `OpenRouterClient` reads the response's `service_tier`; the
  stream already reports it. It goes into the turn's usage.
- **The cost:** the bubble's "N cached" gains the turn's cost and splits
  fresh from cached ("economy · $0.011 · 16,319 cached"). The cost is
  OpenRouter's billed `usage.cost`, so it's the tier's real price.
- **The whole turn:** the bubble counts every capability round, not only
  the last call. Check whether `turn.usage` sums rounds today; I didn't
  trace that.
- This folds the older context-bar note into the bubble.

### Not proposed

- **`cache_control` for Google models:** no write and no more read from
  cache in the live check.
- **Pinning a provider:** `provider.order` switches sticky routing off and
  gains nothing, since both of Neon's default providers cache.
- **Keep-warm pings:** the blog says reads don't extend Gemini's cache, and
  whether a ping writes a new entry is untested. Revisit only with a live
  test.

## On-screen design

[design.md](design.md) (2026-11-29) draws the three parts on the Workshop's
decluttered header and footer. It follows each open decision's lean and
marks what depends on it. It proposes no product code.

- **Part B:** a bar above the model picker's foot, for the chosen model,
  with **Speed & price** and **Reasoning**. Picking a card no longer closes
  the picker; **Done** does.
- **With the pin (#42):** the tier is a small tag on the header's model
  chip when it isn't Standard; the reasoning level is in its tooltip.
- **Part A:** the cold-read line takes the cache clock's place at the
  footer's left.
- **Part C:** one usage line on the reply: tier, cost, fresh, cached, for
  the whole turn.

![The picker](assets/b1-picker-1280.png)

![The cold line](assets/a2-cold-line-1280.png)

![The usage line](assets/c-usage-line-1280.png)

The mockups' source is [`assets/price-speed-cache.html`](assets/price-speed-cache.html).

## Decisions (Okey, 2026-11-29)

| # | Decision | Notes |
|---|---|---|
| 1 | **A cache clock for Google models from a 180 s guideline,** started only by an observed read, and disclosed as an estimate, as Muse's is. | The lean, taken. |
| 2 | **A verified list of Google models,** not every Gemini 2.5+. | The lean, taken. Checking each costs cents. |
| 3 | **Speed & price and reasoning are saved per scope's model:** they belong to the scope's choice of that model, so switching away and back restores them. They fold into the pin (#42): a pin holds model, tier and level. | The lean, taken, in the reading the design assumed ([design.md](design.md), "Harder than its lean suggests" 2). |
| 4 | **No Economy where the discounted endpoint is a reduced-precision build,** read from the endpoint data's quantization field (`fp4`, `fp8`), not a hand-kept list of open-weight models. | The lean, taken, with the design's rule (item 4 there). |
| 5 | **Offer Fast without timing it first.** | Okey: "don't worry about 5." No timing check gates Fast. |
| 6 | **If Economy is busy, retry once at Standard and say so.** A turn's price is therefore uncertain at send: the cold line's ≈ price can be exceeded, and the reply says so afterwards. | The lean, taken, with the stated trade-off (design item 3). |
| 7 | **A cold turn gets a passive line near the composer,** never a confirmation. | The lean, taken. |

The design's own decisions D1–D7 are in [design.md](design.md).

## Completion criteria

**Part A:**

- Every listed Google model has a recorded live hit.
- A listed model's turns show a cache clock that starts only on a real
  read, labeled as an estimate.
- The composer says when the clock has run out.
- Google requests carry no `cache_control`, and a test pins it.

**Part B:**

- The picker shows, for the chosen model, only the tiers and reasoning
  levels its endpoints offer, saved with that scope's model.
- Requests send `service_tier` only for a tier the model has, with no
  `provider` object.
- A tier or level change applies from the next run, never mid-turn.
- A refused Economy request is retried once at Standard and said.
- Workshop runs send the chosen reasoning level, and an always-reasoning
  model never receives `none`.
- A help section explains the options; AGENTS.md requires one for a new
  feature.

**Part C:**

- A turn's bubble shows its tier and cost, fresh versus cached, across all
  its calls.

**All:** a recorded live run in a real Neon room at Economy, with a warm
turn's cost.

## Related files

- `packages/core/src/infrastructure/api/providers/OpenRouterPromptCachePolicy.ts`
- `packages/core/src/infrastructure/api/providers/OpenRouterClient.ts`
  (`toTokenUsage`, `estimateCacheExpiry`, the request bodies)
- `packages/core/src/infrastructure/api/orchestration/AgentRunEngine.ts`
  (`executeTurn`)
- `packages/core/src/infrastructure/api/orchestration/ConversationManager.ts`
  (`routingKey`, `replaceSystemMessages`)
- `packages/core/src/infrastructure/api/services/analysis/AssistantToolService.ts`
  (Workshop run options; `workshopWebSearchTools`)
- `packages/core/src/infrastructure/api/orchestration/ReasoningCatalog.ts`,
  `ReasoningRequest.ts`
- `packages/core/src/infrastructure/api/providers/OpenRouterModels.ts`,
  `packages/core/src/shared/constants/defaultModelSelections.ts` (the
  `:nitro` default)
- `packages/core/src/application/handlers/domain/ConfigurationHandler.ts`
  (suffix stripping, model settings)
- `packages/core/src/presentation/webview/components/shared/ModelBrowserModal.tsx`
- `packages/core/src/presentation/webview/hooks/domain/useModelsSettings.ts`
- `packages/core/src/shared/constants/promptCacheEstimates.ts` (the Muse
  precedent)
- `packages/core/src/presentation/webview/components/workshop/WorkshopTurnBubble.tsx`
- `docs/model-audit-2026-11-19.md`
- [#37 session cache key](../feature-workshop-session-cache-key/README.md),
  [provider conversation prompt cache](../feature-provider-conversation-prompt-cache/README.md),
  [context cache token visibility](../feature-context-cache-token-visibility/README.md),
  [#42 pin a model](../feature-workshop-pin-model-to-session/README.md),
  [header model browser](../feature-workshop-header-model-browser/README.md)
