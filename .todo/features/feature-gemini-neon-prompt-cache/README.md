# Feature #47: Gemini 4 Neon Uses Its Prompt Cache

**Status:** Proposed. Research done 2026-11-28, with a live check; no product code changed.
**Priority:** High
**Origin:** Okey, 2026-11-28

## In Okey's words

> We have got to find a way for Neon to use caching. It's a great model but I
> can spend up to a dollar per turn, which is awful. I think Google has
> recently updated its policy on the cache, like for specific providers in
> OpenRouter the cache may start working.

## The short answer

**Neon already caches through OpenRouter, with nothing added to the request.**
In the live check, a second identical request read 16,225 of 18,282 prompt
tokens from cache, on Google Vertex and on Google AI Studio. Our requests
already have the shape that caching needs.

A turn costs a dollar when the cache is **cold**:

- the writer replies after the cache has expired (3–5 minutes on average);
- or a turn makes several calls (capability rounds) and some miss;
- or the room is very large.

Explicit `cache_control` breakpoints add nothing. Prose Minion can't make
the cache last longer. It can show when the cache is warm, cut reasoning,
and offer Google's half-price flex tier.

## What exists today (checked in code, 2026-11-28)

- **No Google cache policy.** `OpenRouterPromptCachePolicy.ts` has policies
  for Anthropic, a list of Alibaba models, OpenAI GPT-5.6+ and Meta Muse.
  Neon falls to `native`, which sends the messages unchanged with no
  `cache_control`, and shows no cache clock (`ttlSeconds` → `undefined`,
  `startsEstimate` → `false`).
- **Every retained conversation sends `session_id`**
  (`prose-minion:<sha256(routingKey)>`), and from 2.17 the key survives a
  reload (#37, `ConversationCacheMetadata.ts`). OpenRouter uses it as the
  sticky-routing key. We send no `provider` object, so sticky routing applies.
- **Usage parsing already reads Google's numbers.** `OpenRouterClient.toTokenUsage`
  reads `prompt_tokens_details.cached_tokens` and `cache_write_tokens`.
  OpenRouter reported `cached_tokens` for Neon in every hit below.
- **The bubble already shows cache reads.** `WorkshopTurnBubble.tsx` draws
  "N cached" beside "N processed", with a tooltip giving N of the prompt
  tokens. No cost is shown, and nothing separates fresh from cached.
  The older note [context cache token visibility](../feature-context-cache-token-visibility/README.md)
  (Proposed, Low) covers the context bar.
- **Workshop persona runs send no reasoning setting.** `AssistantToolService`'s
  `runInitial` and `continueConversation` options carry `temperature`,
  `maxTokens`, `tools`, the signal and callbacks, with no `reasoning`. So
  `AgentRunEngine.executeTurn` passes `reasoning: undefined`, and
  `OpenRouterClient` omits the field. Neon reasons at its default level.
  Draft Edit, Craft Flags, the helper and Lexical Gravity send one
  (`orchestration/ReasoningRequest.ts`, `ReasoningCatalog.ts`).
- **Every capability round resends the whole conversation.** A turn with
  one `resource.read` makes two calls of the full context, and a turn with
  two makes three. Each call is priced on its own.

## Findings

### 1. What Google and OpenRouter say

**Docs (as read, with dates):**

- **OpenRouter's prompt-caching guide** (no date on page, read 2026-11-28).
  "Gemini 2.5 series models and newer support implicit caching", which needs
  no `cache_control`. It also describes explicit `cache_control` for Gemini,
  where "OpenRouter will use only the last breakpoint". Cache writes cost
  "the input token cost plus 5 minutes of cache storage". The page also says
  "No cache write or storage costs", so it contradicts itself. TTL "is on
  average 3-5 minutes, but will vary". Minimums are given only for 2.5 models.
  Neon and Gemini 4 aren't named.
  [OpenRouter: prompt caching](https://openrouter.ai/docs/guides/best-practices/prompt-caching)
- **OpenRouter's sticky-routing post** (dated 2026-07-21, updated 2026-09-24).
  - `session_id` activates sticky routing "on any successful request".
  - Without it, OpenRouter hashes the first system message and the first
    non-system message.
  - Stickiness expires after 60 minutes idle.
  - It applies only where cached reads are cheaper.
  - It's skipped under `provider.order`, provider sort, `:nitro`/`:floor`
    and BYOK.
  - The post says Gemini's cache "doesn't reset when you read from it."

  [OpenRouter: caching and sticky routing](https://openrouter.ai/blog/tutorials/prompt-caching-sticky-routing/),
  [provider routing](https://openrouter.ai/docs/features/provider-routing)
- **OpenRouter service tiers** (no date): `service_tier` is a top-level field:
  `default`, `flex`, `priority`. Default routing never reaches a flex
  endpoint, and billing follows the tier that served the request.
  [OpenRouter: service tiers](https://openrouter.ai/docs/guides/features/service-tiers.md)
- **Google's Neon pages** couldn't be fetched from this container
  (`docs.cloud.google.com` isn't on the network allowlist). Search results
  quote them as follows. These are **unverified**: confirm on the pages.
  - Neon supports **implicit caching only**, with a **4,096-token minimum**,
    down from 6,144 on gemini-3.8-flash.
  - "Durable caching enabled by default."
  - Explicit caching is not supported.
  - Static content should go first.

  A blog's "2,050 tokens added" rule appeared only in secondary sources.
  [Neon model page](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/4-neon),
  [Neon developer guide](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-neon)

**OpenRouter's live metadata** (`/api/v1/models/google/gemini-4-neon/endpoints`,
2026-11-28):

| Endpoint | Input / output per M | Cached read per M | "Cache write" per M | Max output |
|---|---|---|---|---|
| `google-ai-studio` | $3 / $15 | $0.15 | $0.083 | 65,536 |
| `google-vertex/global` | $3 / $15 | $0.15 | $0.083 | 943,718 |
| `google-ai-studio/flex` | $1.50 / $7.50 | $0.075 | $0.042 | 943,718 |
| `google-ai-studio/priority` | $5.40 / $27 | $0.27 | $0.15 | 943,718 |
| `google-vertex/global/priority` | $5.40 / $27 | $0.27 | $0.15 | 943,718 |

All five list `supports_implicit_caching: false`, which the live check
contradicts. Reasoning bills at the output rate (`internal_reasoning`).

**Inferred:**

- The $0.083 "write" matches one-hour storage at $1/M for five minutes, so it
  looks like an explicit-cache price that Neon doesn't use. No request below
  reported a write.
- "Google recently updated its policy" most likely means Neon's implicit-only
  cache with its lower minimum, plus "durable caching". I found no OpenRouter
  changelog entry about it.

### 2. Live check (2026-11-28; 14 requests, $0.63 in all)

The prefix was about 18K tokens of seeded random text in the system message,
with a one-line question. Each test used a fresh prefix, `session_id` set,
`reasoning.effort: low` and `temperature: 0.7`. The script is in the
session's scratchpad; it isn't committed.

| Test | Endpoint | Call 1: cached / cost | Call 2: cached of prompt / cost |
|---|---|---|---|
| Implicit, same request, 8 s apart | Vertex | 0 / $0.069 | 16,225 of 18,282 / $0.030 |
| `cache_control` on the system text, 8 s apart | Vertex | 0, write 0 / $0.068 | 16,260 of 18,317, write 0 / $0.036 |
| Growing conversation (reply plus a short new message) | Vertex | 0 / $0.075 | 16,334 of 18,423 / $0.022 |
| AI Studio only, 8 s apart | AI Studio | 0 / $0.075 | **0** / $0.072 |
| AI Studio only, 40 s apart | AI Studio | 0 / $0.072 | 16,282 of 18,339 / $0.020 |

What it shows:

- **Implicit caching works on both providers,** with no markers. The
  growing-conversation case, which is the Workshop's case, hits.
- **`cache_control` changes nothing.** There was no write, and no more was
  cached.
- **The last ~2,050 tokens are never cached** (2,057–2,089 every time), which
  probably explains the blog's "2,050" rule. In a large room that's noise.
- **AI Studio missed a repeat 8 s later and hit one 40 s later.** It probably
  takes a few seconds before a new cache entry can be read. That matters for
  capability rounds, which follow each other quickly. It's one sample.
- **Reasoning:** with no setting (what the Workshop sends), Neon reasoned
  2,258 and 1,220 tokens on a short craft question. At `low`, it reasoned 952
  and 779. That's two samples each, so it's only a hint: roughly twice as
  much at the default.

### 2a. Flex latency check (2026-11-28, a Saturday; 6 requests, $0.18)

Okey asked whether flex is available and how slow it is.

- **Setup:** streamed requests with the same ~18K-token prompt and question
  and `reasoning.effort: low`. Each tier had its own prefix and `session_id`,
  with three calls 30 s apart.
- **Standard:** `provider.only: ['google-ai-studio']`.
- **Flex:** only `service_tier: 'flex'`, with no provider field. OpenRouter
  routed it to AI Studio flex, and the stream reported `service_tier: "flex"`.

| Call | Tier | First chunk | First visible text | Total | Reasoning / completion tokens | Cached | Cost |
|---|---|---|---|---|---|---|---|
| 1 | standard | 3.6 s | 10.0 s | 11.1 s | 778 / 951 | 0 | $0.069 |
| 2 | standard | 3.2 s | 9.0 s | 10.1 s | 723 / 878 | 16,319 | $0.022 |
| 3 | standard | 4.9 s | 12.2 s | 13.5 s | 973 / 1,156 | 16,319 | $0.026 |
| 1 | flex | 4.1 s | 15.0 s | 16.0 s | 1,326 / 1,499 | 0 | $0.039 |
| 2 | flex | 3.7 s | 10.7 s | 11.7 s | 773 / 945 | 16,319 | $0.011 |
| 3 | flex | 3.5 s | 14.9 s | 15.9 s | 1,369 / 1,539 | 16,319 | $0.016 |

- **No queueing seen.** The first chunk came in 3.5–4.1 s on flex and
  3.2–4.9 s on standard. Throughput was the same (81–97 tokens/s against
  85–87).
- **Total time follows reasoning length, not the tier.** Flex call 2
  reasoned as much as standard and finished as fast. Calls 1 and 3 reasoned
  ~1,350 tokens and took ~16 s.
- **Flex caches, and costs half:** a warm call was $0.011 on flex against
  $0.022 on standard.
- **The limit of this check:** one quiet weekend hour. Flex is a
  lower-priority tier, so busy hours may queue or refuse it. That's
  untested, and so is what OpenRouter does when flex is full (its docs say
  flex fallback is price-bounded).

### 3. What our requests do to the cache

I traced the path: `WorkshopRoomHandler` → `AssistantToolService.continueConversation`
→ `AgentRunEngine.executeTurn` → `OpenRouterClient.createStreamingChatCompletion`
→ `prepareOpenRouterPromptCacheRequest`.

- **The prefix stays stable turn to turn.**
  - The system message is built once a conversation.
  - Retained messages stay byte for byte. Per-turn frames ride on the newest
    user message only: trailer outcomes, reactions, reminders (AGENTS.md and
    its pinning tests).
  - Nothing compacts or trims history; that's #17, not started.
  - The system prompt holds no clock or per-turn value (checked
    `WorkshopPersona*.ts` for dates).
- **Routing is fine.** `session_id` keeps a conversation on one endpoint for
  60 idle minutes, and both default endpoints cache. Don't pin.
- **What does break the cache** (all expected, none bugs):
  - `replaceSystemMessagesBetweenRuns`: a change to behavior, About you or a
    standing directive rebuilds the system message, and the next turn is
    cold;
  - toggling web research adds or drops the `tools` array, which comes
    before content;
  - switching models;
  - a reply after the cache expires (3–5 minutes on average, per OpenRouter).
    This is the big one: a writer reading, thinking and typing often takes
    longer than that.

### 4. Where a dollar goes

**Assumptions, per call:**

- 1,500 visible output tokens.
- About 5K fresh input tokens when cached: the ~2K uncached tail plus ~3K
  new (the writer's message, frames, the last reply).
- Reasoning at 2K tokens, near the default we measured. Real Workshop
  replies may reason more; each 1K of reasoning costs $0.015.
- Default-tier prices: $3 fresh, $0.15 cached, $15 output, all per M.

| Context | Input, cold | Input, warm | Output + 2K reasoning | **Call, cold** | **Call, warm** |
|---|---|---|---|---|---|
| 50K | 50K × $3 = $0.150 | 45K × $0.15 + 5K × $3 = $0.022 | 3.5K × $15 = $0.053 | **$0.20** | **$0.07** |
| 150K | $0.450 | 145K × $0.15 + $0.015 = $0.037 | $0.053 | **$0.50** | **$0.09** |
| 400K | $1.200 | 395K × $0.15 + $0.015 = $0.074 | $0.053 | **$1.25** | **$0.13** |

**Reasoning level** (the measured counts are for `low` and the default only;
the rest is at $15/M per token):

| Reasoning tokens | 1K (≈ `low`) | 2K (≈ default) | 5K | 10K |
|---|---|---|---|---|
| Cost a call | $0.015 | $0.030 | $0.075 | $0.150 |

**A turn is one call for each capability round, plus one.** A cold 150K turn
with one `resource.read` costs 2 × $0.45 + ≈ $0.08 ≈ **$0.98**: Okey's
dollar. Warm, the same turn costs ≈ $0.15. At 400K, one cold call is already
$1.25.

**Flex** halves every row: a cold 150K call is ≈ $0.25, and a warm one
≈ $0.045.

So input dominates when the cache is cold. Reasoning matters only once the
cache is warm, or at `high`/`xhigh`.

## Proposals, ranked

| # | Proposal | Saves on a 150K room | Effort | Risk |
|---|---|---|---|---|
| 1 | Google implicit cache policy and clock | Makes the $0.50 → $0.09 call reachable on purpose (≈ $0.41 a call the writer sends in time) | Small | Low |
| 2 | Flex tier for Neon, opt-in | Half of everything: cold $0.50 → $0.25 a call, warm $0.09 → $0.045 | Small–medium | Medium (latency) |
| 3 | Workshop reasoning level | ≈ $0.015 a call (1K fewer tokens), more if real replies reason more | Small | Low |
| 4 | Show the cost per turn: fresh versus cached | Nothing directly; shows where the dollar went | Small | Low |
| 5 | Leave routing and markers alone; document what breaks the cache | Avoids losses | Docs only | None |

**1. A `googleImplicit` policy in `OpenRouterPromptCachePolicy`.**

- `supports`: `google/gemini-4-*`, with Neon at least. Like the Alibaba list,
  use model ids verified live, not the family name.
- `prepare`: messages unchanged, with no `cache_control`. The check shows it
  adds nothing.
- `startsEstimate`: `cachedTokens > 0` only. A read proves the cache, unlike
  Muse's assumption.
- `ttlSeconds`: a disclosed guideline, not a promise, as Muse's is: 180
  seconds, the low end of "3–5 minutes".
  - Refreshing on a read is honest only if reads don't extend it, and the
    blog says they don't. So the clock should count from the request that
    *wrote* the prefix.
  - In practice, start it at the first hit and don't restart it on later
    hits. That's a small change to how `estimateCacheExpiry` treats this
    policy.
- **Also worth it:** a line near the composer when the clock has run out
  ("Neon's cache has likely expired; this turn reads the room at full
  price, ≈ $0.45"). That one line is what saves money: it turns a habit into
  a choice.

**2. Flex for Neon, opt-in.**

- Send `service_tier: 'flex'` for `google/gemini-4-neon` when a setting is
  on (a Workshop setting, off by default).
- Flex endpoints never serve default routing, so the field is required.
- Flex is only on AI Studio for Neon, and AI Studio seemed slower to make a
  new entry readable.
- Unknowns: flex latency and queueing, and whether sticky routing still
  holds (we'd send no `provider.order`, so it should).
- Test with a short live run before building.

**3. A reasoning level for Workshop personas.**

- Thread `reasoning` through `AssistantToolService` into the run options, as
  Draft Edit does. Neon can't be turned off, so its lowest level is `low`.
- The live default reasoned roughly twice as much as `low`.
- It probably belongs on the per-model or per-session pin (#42), not a global
  setting.

**4. Make the cost visible.**

- Extend the bubble's "N cached" with the call's cost, and split fresh from
  cached.
- Count every capability round in the turn, not only the last call. Check
  whether `turn.usage` sums rounds today; I didn't trace that.
- This folds the older context-bar note into the bubble.

**5. Don't add `cache_control` for Neon, and don't pin a provider.**

- Markers wrote nothing and read no more.
- `provider.order` would switch sticky routing off and gain nothing, since
  both providers cache.
- Add a help line listing what breaks the cache: changing behavior or a
  standing directive mid-room, toggling web research, switching models.

**Not proposed: keep-warm pings.** A cached read of a 150K room costs about
$0.02. A ping every few minutes looks cheaper than a $0.45 miss, but the blog
says reads don't extend Gemini's cache, and whether a ping writes a new entry
is untested. Revisit only with a live test.

## Decisions for Okey

1. **Show a cache clock for Neon from a guideline (180 s) rather than a
   provider-stated TTL?** Lean: yes, disclosed as an estimate the way Muse's
   is, started only by an observed read.
2. **Offer flex for Neon?** Lean: yes, opt-in. The 2026-11-28 check found
   no added latency off-peak (section 2a). Before making it a default, use
   it in real rooms on weekdays and watch for slow or refused turns.
3. **Where does the reasoning level live: a Workshop setting, or the model
   pin (#42)?** Lean: the pin, defaulting to `low` for always-reasoning
   models.
4. **Warn before a turn that will read cold?** Lean: a passive line near the
   composer, never a confirmation.

## Completion criteria

- A Neon room's turns show a cache clock that starts only on a real read,
  labeled as an estimate.
- The composer says when the clock has run out.
- Neon's requests carry no `cache_control`, and a test pins it.
- A turn's bubble shows its cost, fresh versus cached, across all its calls.
- If flex is adopted, the setting sends `service_tier: 'flex'` only for
  Neon, and the bubble shows the tier that served it (`service_tier` in the
  response).
- If the reasoning level is adopted, Workshop runs send it, and Neon never
  receives `none`.
- A recorded live run in a real Neon room: a warm turn reads most of its
  prompt from cache, and its cost is recorded.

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
- `packages/core/src/shared/constants/promptCacheEstimates.ts` (the Muse
  precedent)
- `packages/core/src/presentation/webview/components/workshop/WorkshopTurnBubble.tsx`
- `docs/model-audit-2026-11-19.md`
- [#37 session cache key](../feature-workshop-session-cache-key/README.md),
  [provider conversation prompt cache](../feature-provider-conversation-prompt-cache/README.md),
  [context cache token visibility](../feature-context-cache-token-visibility/README.md),
  [#42 pin a model](../feature-workshop-pin-model-to-session/README.md)
