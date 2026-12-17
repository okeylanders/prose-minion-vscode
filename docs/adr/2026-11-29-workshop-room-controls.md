# Workshop room model controls

**Date** 2026-11-29
**Status** Proposed for implementation, amended after review of PR #324. Okey settled the product decisions in #42 and #47.

A writer can keep one room on a particular model while changing the Workshop setting for other rooms. The same choice determines the context window against which a send is checked, the price the composer estimates, and the requests OpenRouter receives. A completed reply retains its own evidence of what actually ran.

## D1. The room owns its pin

| Owner | Durable value | Lifetime |
|---|---|---|
| Model scope | Existing selected model and a settings map keyed by model id for that scope’s tier and reasoning effort | Switching away and back restores the previous choice. Two scopes choosing Neon can use different tiers. |
| Workshop session | Optional exact `pinnedModel` object with `modelId`, then optional `serviceTier` and `reasoningEffort` | Pin copies the current effective choice. Unpin removes the object. New rooms start unpinned. |
| Persona run | Immutable requested model, tier and reasoning | Captured by the initiating room at run start and passed to preflight and every inference round. |
| Committed reply | Existing model stamp plus optional exact per-call usage evidence | Follows the reply through save, reload, rewind, branch and export projection. |

Use the room's session-operation gate for pin and unpin. Reject them during an active reply. A Pin gesture carries the room revision, displayed pin state and expected effective and scope choices. Each choice includes the exact requested model id, routing selection and reasoning effort. Unpin confirmation captures the source pin and the destination scope choice shown to the writer. Under the session-operation gate the host reads current scope settings and capabilities, then checks both choices, room revision and run state immediately before mutation. A changed scope choice can invalidate an otherwise current room revision. A mismatch refreshes the snapshot and requires a fresh gesture. The dialog closes if either choice or room revision changes while it is open. The immediate Unpin action for an unavailable model uses the same host check. Checkpoint the pin with the same rolling/named session write and conflict handling as other room edits. Open and reload hydrate it. Rewind keeps the current room pin and Branch copies it to the new room. Neither operation reconstructs it from a reply at the cut. Sidecars, paid searches, helper tasks and Lightbox keep their own model scopes. A delivery *back* from a search to a persona is a room run.

Sprint 02 writes `{modelId}`. In Sprint 04, serviceTier has the closed choices economy, standard and fast. Reasoning effort uses the provider contract’s closed effort values. Workshop’s unpinned default explicitly requests Standard. An old model-only pin uses explicit Standard and the model’s default reasoning selection, independent of later scope edits. A newly pinned room copies the displayed tuple. The Workshop picker has three tiers, and a pin never introduces a fourth routing mode. Omit reasoning when the model has none or its levels are unknown. For a model known to require reasoning, its default selection is the lowest supported level. Validate optional fields and object keys exactly at the published codec boundary. Keep schemaVersion. At each addition, preserve authentic pre-field fixture bytes from the preceding implementation, open and re-save them, and exercise both named and rolling restore. Write tests for malformed and unexpected values as well as absence. [Session codec](2026-07-30-workshop-session-codec-evolution.md) · [Room ownership](2026-11-25-workshop-tabs.md) · [History cuts](2026-09-30-workshop-rewind-and-branch.md)

### Session compatibility and release

Keep `schemaVersion: 2` throughout this epic. New fields are optional and use exact keys and closed values. A missing field restores the semantics of the originating release. The normal V1-to-V2 migration remains available for genuine V1 files. This epic adds no V2 migration and performs no automatic downgrade conversion.

| Sprint | Durable addition to assess against the released reader |
|---|---|
| 02 | Room-level model-only pin. Older rooms follow the scope, and older readers can refuse a file with the new pin. |
| 03 | Retain and interpret an expiry estimate on the conversation. Verify the actual archive field set against the released reader independently from whether that reader retains an elapsed deadline. |
| 04 | Pin tier and effort, per-turn tier/fallback summary, and tier-qualified conversation cache metadata. Exercise each optional field independently. |
| 05 | Per-inference evidence on a turn. Old turns retain only their previously recorded usage. |
| 06 | Writer labels and export-only reactions change the exported document. The export JSON version has its own contract and the session requires no new field. |
| 07 | Reply part starts and optional reaction part on standing and delivered rows. An old whole-turn reaction keeps its original identity when opened or saved by the new reader. |
| 08 | Category Search request, result marker, delivery receipt and trailer outcome. Existing Passage Search records retain their previous interpretation. |
| 2.21 B | Per-call BYOK evidence on `inferenceCalls` (`byok`, `upstreamCostUsd`, `cacheWriteTokens`, `servedProvider`, `cacheWriteTtl`; addendum 2026-12-16). Older rows keep D6's reading. |

Test upgrade with authentic pre-field named and rolling sessions for each slice. Test downgrade independently using the unmodified v2.16.0 release reader at `548a9c8f`. It opened a plain Sprint 08 pair. It refused newly saved named and rolling pairs containing a pin, a tier/fallback summary, per-call billing, split replies with part reactions, or a Category Search card. A Sprint 02 reader additionally rejected `serviceTier` inside a Sprint 04 pin it otherwise recognized. On the affected files the released named browser omitted the session, direct Open failed, and rolling recovery paused autosave. A dirty operation followed by closing the release left the original bytes intact. The release accepted the Sprint 03 and 04 cache-archive-only pairs and preserved their messages on Save, but discarded the routing key, deadline, cache model and, when present, cache tier. Across 12 named/rolling pairs the release accepted four and refused eight. The new reader reopened all 12 pairs and retained the cache metadata.

These optional additions intentionally support older-to-newer upgrade at V2. The rollback witness is part of Okey’s release decision. Writers planning to revert should retain pre-upgrade copies of their named and rolling files, then restore a compatible copy after reinstalling the older extension. To resume a newer saved file, reopen it with a compatible newer build. [Codec release gate](2026-07-30-workshop-session-codec-evolution.md#release-gate) · [Released-reader witness and rollback](../../.todo/epics/epic-workshop-room-controls-2026-11-29/release-compatibility.md)

## D2. Resolve once at the room boundary

For an unpinned room, resolve the assistant scope’s current model and its saved choices for that model. A pin supplies the full choice ahead of the setting. Return a host projection with the effective choice, pin state, availability and the differing setting fields. The header, pin action and any confirm consume this same projection. Capture it at admission for host and guest runs, fresh and continued runs, the first guest invitation, edit-offer answers, and directed deliveries. A tool side pass dispatches two distinct operations. Its isolated tool report keeps the tool scope. Its host synthesis captures the room choice for either a fresh or a continued persona conversation. [Side-pass dispatch](../../packages/core/src/application/services/workshop/RunWorkshopToolSidePass.ts) Every admitted run explicitly supplies `AgentRunOptions.model`, including unpinned persona runs. A setting change while capabilities are executing can change a later turn.

A successful live catalog read that omits the pinned model supports a refusal before sending or committing the writer’s message. Restore the draft through the existing restore path. The unavailable banner names the model and offers immediate Unpin. Unknown catalog state (including offline fallback rows) keeps ordinary send behavior. Use the shared window catalog and its existing explicit refresh on reopening the browser. A missing recommendation, an outstanding request or an empty fallback price supplies no evidence of removal. Normalize routing aliases for capability lookup while preserving the actual requested id on the wire. [Pin decisions and states](../../.todo/features/feature-workshop-pin-model-to-session/design.md)

## D3. A provider option for speed, an existing option for reasoning

Use the generic run options for model, dispatch tier and reasoning in streaming and non-streaming calls. Keep the caller's routing selection, the tier actually requested on each wire call, and any provider-reported served tier as three distinct facts.

| Routing selection | Request field | What can be inferred before the response |
|---|---|---|
| Existing Automatic routing (no tier override) | Omit `service_tier` | OpenRouter's routing policy and the model id choose the eligible endpoints. A curated `:nitro` admits priority endpoints, and `:floor` admits flex endpoints. |
| Explicit Standard on a supported model, including a Standard retry | `service_tier: "default"` | The client requested the default tier. The model id retains its exact routing suffix. |
| Explicit Economy or Fast on a supported model | `service_tier: "flex"` or `"priority"` | The client requested the named tier. A completed call can report a different tier. |

The feature note’s early Standard-by-omission example predates the routing-alias review. Use the table above for wire serialization so an explicit Standard choice excludes other tier admissions while an existing Automatic call keeps its route. Keep the original model id and retained-conversation routing key on every attempt. Use the base id solely for capability lookup. No choice injects provider order. Endpoint advertisements qualify a price estimate. Only a recognizable `service_tier` in the completed response or stream qualifies the served tier. An omitted or unknown response value stays unknown, including when a call requested an explicit tier. A receipt may say “requested Economy, served tier unreported” and still show a separately reported billed cost. The picker’s default for a base model explicitly requests Standard. A scope other than Workshop with an unedited `:nitro` or `:floor` model retains Automatic routing, as does a generic provider caller that sets no tier. Distinguish that state from a saved explicit Standard choice wherever the picker can edit the distinction. Capturing an unset tier in a priced plan freezes omission through dispatch. [OpenRouter service tiers](https://openrouter.ai/docs/guides/features/service-tiers) · [Run options](../../packages/core/src/infrastructure/api/orchestration/AgentRunContracts.ts) · [Reasoning conversion](../../packages/core/src/infrastructure/api/orchestration/ReasoningRequest.ts)

Use live endpoints for the selected model’s tiers, price differences and supported capabilities. Suppress Economy when its discounted endpoint reports reduced precision such as fp4 or fp8. Offer an advertised Fast immediately. Missing endpoint data suppresses unverified options and prices and offers a retry in the picker. Explicit reasoning requires supported effort levels. Preserve provider-default reasoning when those levels are unknown. Persist choices per scope and model through the settings owner. Late endpoint responses must match the current selection before updating its controls. Selecting a model applies it and keeps the picker open until Done. A picker opened from a pinned room edits that room’s pin. Bind each pick and each Speed & price or Reasoning edit to the initiating room revision and displayed pin. Recheck under the session-operation gate immediately before mutation and drop a stale gesture when the room was replaced. Picking a model copies its saved Workshop tier and reasoning, falling back to Standard and the model’s default reasoning as for pinning. Editing either row updates the pin and preserves the other field. These operations leave the Workshop setting and the model’s saved preferences intact. The notice identifies the unchanged Workshop setting and explains that changing the pinned model starts a new cache. An unpinned room continues to edit the Workshop scope. [Decisions P1–P3](../../.todo/features/feature-workshop-pinned-room-model-pick/README.md)

With consecutive picker edits (PR #379), speed and reasoning edits name a single field on a particular pinned model. The session operation queue applies them in order to the latest pin for that model, even when both came from the same displayed preferences. It rechecks the room, pinned model and Workshop settings after endpoint preparation. Pin, Unpin and model replacement keep their displayed-choice checks.

The initiating selection stays fixed across rounds. A typed, pre-output Economy capacity refusal permits one retry of that particular provider request at explicit Standard while the run remains live. A typed unsupported-tier refusal may also choose Standard with a disclosure. A generic 429, a network error, cancellation, partial stream output or an ambiguous failure cannot authorize a replay. Preserve all previously completed rounds. Ship the writer-visible fallback sentence and export disclosure in Sprint 04 alongside the retry. Say “retried at Standard” for a retry whose response has no tier. Name served Economy and Standard together only when provider evidence establishes both. Sprint 05 adds the per-call table and billed totals. [Speed and cache decisions](../../.todo/features/feature-model-price-speed-and-cache/README.md#decisions-okey-2026-11-29)

### Scope consumers and precedence

The picker edits window settings keyed by scope and exact model id. Following scopes inherit the configured model id and read their own preferences for that id. An explicit caller-owned option, including an explicit provider-default reasoning choice, wins over the scoped default. Capture the resolved options before dispatch. Preserve existing temperature, output ceilings and task policies. Expose effort editing only where a runtime path consumes it.

| Scope | Dispatch owner | Options consumed |
|---|---|---|
| `assistant` | Assistant analysis and Workshop persona admission | Tier and effort. Workshop captures the room pin or scope tuple, including on directed results and side-pass synthesis. |
| `dictionary` | `DictionaryService` lookup and follow-up | Tier and effort on the dictionary engine, including when called as a capability. |
| `context` | `ContextAssistantService` | Tier and effort on the context engine. |
| `widget` | Gesture Playground, Creative Variations, Show vs Tell and other widget engines | Tier and effort on ordinary widget calls. A call with a fixed reasoning policy, such as Lexical Gravity's Low preview, keeps its explicit effort. |
| `lightbox` | `LightboxReadingRunner` | Tier and effort on the Lightbox engine. Capture both in the priced press snapshot with its rate, then use the same tuple for queued lenses and Opinion. A changed tuple invalidates the priced press. |
| `proofread`, `craft` | `ProofreadService`, `CraftFlagsService` | Model-picker tier. Draft Edit's selected pass level and its named budgets determine reasoning and the output ceiling. Omit the model-picker effort editor here and keep the mandatory-reasoning refusal in the pass. Craft Flags prices the captured tier with the pass-owned output and reasoning budget. |
| `helper` | `HelperAgentService` | Model-picker tier. The helper's task policy and `helperReasoningRequest` determine reasoning and the output allowance. Omit the effort editor here. |
| `category` | `CategorySearchService` sidebar and Workshop plan/run | Capture model, tier and effort for every batch. Price the precise captured model and effective route. Include options and rate in the paid plan key. The sidebar uses its own direct run. |
| `passageSearch` | `PassageSearchService` and `PassageSearchModelOrganizer` | Capture model, tier and effort for reader batches and any priced organizer pass. Use each pass's captured route and price for its estimate and dispatch. A separately requested organizer operation takes a new priced choice. |

Both paid searches revalidate the priced plan at Run. A changed model, tier, effort, rate or source invalidates the price and requires a fresh writer action. No live tariff for the selected route means an unknown dollar estimate. The subsequent directed reply is a separate persona run with the room's captured choice. Verify each editable scope through its real owner or an injected provider transport that observes the outgoing options. [Scope selection](../../packages/core/src/infrastructure/api/orchestration/ModelScopeSelections.ts) · [Resource manager](../../packages/core/src/infrastructure/api/orchestration/AIResourceManager.ts)

## D4. Price and measure the choice governing the next request

The engine preflight and capability evidence window use the run’s model. The Context panel continues to identify the model of the latest measured request. Changing a pin cannot relabel that measurement or its breakdown. The header chip names the room’s current effective model, shows a non-Standard tier, and puts reasoning in its accessible name and tooltip. The reply label and derived divider read historical stamps. A difference in model, tier or reasoning triggers the designed unpin confirmation, except for a confirmed unavailable model. Only a change of model or tier warrants the cache-change sentence.

Resolve the cold price from the current room’s measured context and the live input price for its effective model and tier. Display one approximate full-price read (“≈ $…”), including the model and basis in the tooltip. Tool rounds and fallback can exceed this estimate. Without a live price for that route omit the dollar amount. An Automatic routed alias may select endpoints with different tariffs. Suppress its dollar estimate unless the available route evidence establishes one applicable input rate. An indeterminate alias route has no single Standard tariff. The window’s Tokens Processed and balance remain window-wide. [Context breakdown](2026-11-18-workshop-context-breakdown.md) · [On-screen controls](../../.todo/features/feature-model-price-speed-and-cache/design.md)

## D5. Google’s clock starts with evidence

Add `googleImplicit` ahead of the native fallback in `OpenRouterPromptCachePolicy`. Admit individual base ids with documented live repeat hits, initially `google/gemini-4-neon`. Neon’s Vertex repeat read 16,225 prompt tokens and its AI Studio repeat after 40 seconds read 16,282. Forward retained messages unchanged without cache-control markers. Preserve the opaque session routing hint. A positive cached-token count establishes a 180-second *estimate* measured from request dispatch. A reported write, a cold call and a missing usage block cannot start a Google clock.

Keep an estimate with its retained conversation, exact requested model and tier. Use the tier reported by the completed response or stream when recognizable. If the response omits the field and this attempt sent explicit Standard (`service_tier: "default"`), use Standard as the cache estimate’s routing key. This includes a retry that actually sent Standard. OpenRouter restricts that request to the Standard pool even on a routed alias. The receipt still records the served tier as unreported. Automatic routing can admit multiple tiers, and Economy or Fast can fall back off-tier. These attempts need a recognized response tier for a new estimate. An explicitly returned unrecognized tier also leaves the estimate unavailable. [OpenRouter service tiers](https://openrouter.ai/docs/guides/features/service-tiers)

Preserve legacy clock reads under their documented historical semantics. Within an observed warm interval, a later hit keeps the first deadline. Once that interval has elapsed a newly observed read can establish a new estimate. Track the first qualifying observation across rounds, including when persistence only commits after the final round. Independent conversations, a model change, and a tier change cannot borrow each other’s deadline. A reasoning-only change preserves the identity. Carry the observed deadline through existing snapshot/clock paths, preserving the compression and missing-final-measurement guards. Match identity at both host reads (`getConversationContextBudget`, `getConversationCacheEstimate`) and in the room projection. Give generic readers an optional effective identity so existing callers retain their engine default. Preserve each other cache policy’s own start and renewal rule.

After a known estimate expires, the footer passively announces “The cache has likely expired” once and describes the composer. All models with an estimated clock use this line. A room without a clock shows none. Explain that OpenRouter supplies no exact expiry. A timer never initiates traffic. [Cache policy registry](../../packages/core/src/infrastructure/api/providers/OpenRouterPromptCachePolicy.ts) · [Wire observation](../../packages/core/src/infrastructure/api/providers/OpenRouterClient.ts)

## D6. Report the bill for the turn

The engine already folds capability and correction round usage through `addUsage`, including nested usage. Today it skips missing observations and sums whichever costs were present. This cannot establish an exact whole-turn bill. Record optional per-call metadata alongside the aggregate from the run completion callback, including the dispatched tier (or Automatic), separately observed tier, provider-reported billed `usage.cost`, prompt tokens, cached prompt tokens, output, and reported reasoning tokens. Collect observations once per completed inference, independent of how many stream chunks report metadata. Nested work already included in the parent aggregate must enter the call breakdown exactly once. Use a closed call-purpose vocabulary for the table. Retain the requested model stamp and served model evidence independently.

Display a whole-turn cost only when all included calls have a finite nonnegative billed cost. Preserve zero. Treat omitted cache data or cost as unknown, and avoid deriving a whole-turn fresh count from incomplete cached-token evidence. Count reasoning inside output. Show known breakdowns per call and identify missing observations. Fresh tokens are prompt minus cached tokens when both are known. Plain Standard can omit its badge. A Standard fallback carries the host disclosure in the bubble and in the read-only transcript projection. Older replies keep the usage facts their codec actually recorded. No window-global price can identify a room reply.

Verify a multi-round streamed turn, a non-streaming turn, missing cost and cache fields, Standard fallback after a successful Economy round, and two simultaneous tabs with distinct pins. Compare before/after captures and help against the decision tables in each implementation sprint. Diagnosis uses ids, counts, model ids and closed outcomes. Request bodies, paths, arbitrary error text and model prose are outside the telemetry contract. [Run completion](../../packages/core/src/application/services/workshop/WorkshopRunCompletion.ts) · [Transcript projection rules](2026-10-05-workshop-transcript-export.md)

## Addendum 2026-12-16: a call billed to the writer's own key (#88, lane B of 2.21)

A writer who brings their own Anthropic or OpenAI key to OpenRouter (BYOK) sees every cost read "$0.00": OpenRouter charged nothing, and D6 shows only what OpenRouter charged. This addendum extends D6's per-call evidence with what OpenRouter reports about a BYOK call, and replaces D6's display rule for those calls. It changes nothing for a call OpenRouter billed itself.

### What the wire says (live check, 2026-12-16)

Recorded in the epic's [Live response](../../.todo/epics/epic-byok-cost-display-2026-12-16/README.md#live-response). Anthropic and OpenAI BYOK calls were checked, streamed and not, with a cache write and a cache read. Every one reported:

- `usage.is_byok: true` and `usage.cost: 0`;
- `usage.cost_details.upstream_inference_cost` equal to the provider's charge at catalog rates, to the digit;
- `usage.prompt_tokens_details.cache_write_tokens`;
- the serving provider's name in the top-level `provider`.

On a call OpenRouter routed to a non-BYOK endpoint, the response's upstream cost **repeats** `cost`. One room can hold both kinds: the same keys saw Sonnet served by Bedrock and GPT-5-mini by Azure, billed by OpenRouter.

### D6a. One reader, strict

`readInferenceUsage` (`OpenRouterClient`) stays the only reader of `usage`. It adds four facts, each read strictly; anything else is absent, and absent means unknown:

| Evidence field | Wire field | Read when |
|---|---|---|
| `byok` | `usage.is_byok` | it is a boolean. |
| `upstreamCostUsd` | `usage.cost_details.upstream_inference_cost` | `is_byok` is `true` and the value is finite and ≥ 0. Never otherwise: on a non-BYOK call it repeats `cost` and would read as the writer's charge. |
| `cacheWriteTokens` | `usage.prompt_tokens_details.cache_write_tokens` | it is a safe nonnegative integer. |
| `servedProvider` | top-level `provider` | it is a non-empty string of at most 64 characters with no control character, trimmed. |

The client also records `cacheWriteTtl` (`5m` or `1h`): the lifetime its own cache mark asked for (`prepareOpenRouterPromptCacheRequest`). It's kept only beside a reported cache write, the one place an estimate needs it, and is absent otherwise. The response never says which lifetime applied, and a 1-hour write has its own catalog rate. A streamed call reads these from the terminal usage chunk, as it reads the rest, so a stream and a plain call record the same facts. The generation lookup (`/api/v1/generation`) adds nothing for a BYOK call and is not called.

`billedCostUsd` keeps its meaning: OpenRouter's own charge, `usage.cost`. For a BYOK call that is OpenRouter's fee (B5), usually zero.

### D6b. The record

`InferenceCallEvidence` and a turn's `inferenceCalls` rows gain the five fields as optional, exact keys:

- `byok` (boolean);
- `upstreamCostUsd` (a finite nonnegative number, allowed only beside `byok: true`; a row with it and no `byok: true` is refused, an illegal state);
- `cacheWriteTokens` (a nonnegative integer);
- `servedProvider` (a non-empty string within the bound above);
- `cacheWriteTtl` (`5m` or `1h`, allowed only beside `cacheWriteTokens`).

`WorkshopInferenceCallRecords` reads and writes them. `schemaVersion` stays 2, and nothing migrates (ADR 2026-07-30). A row from before the fields reads exactly as before. Forward-only: an older build's exact reader refuses a turn that holds one, as Sprint 05's reader did for per-call billing (the D1 release table gains this row).

**An estimate is never stored** (B6). It is computed when shown, from the stored tokens and the catalog's rates at that time, so it can move when a price moves. That is the stated limit.

### D6c. What a call cost, in words

One helper owns the words and the arithmetic; every surface that shows a cost renders through it (lane B slice 02), reading a summary (D6e). Per call:

1. **`byok` is not `true`** (OpenRouter billed it, or the row predates the field): `billedCostUsd` as D6 says, unchanged. An old row with `billedCostUsd: 0` may have been BYOK, and nothing can tell. It keeps today's words rather than gaining a guess.
2. **`byok: true` with `upstreamCostUsd`:** the provider's charge, plainly, labelled as billed to the writer's key and naming `servedProvider` ("$0.04, billed to your OpenAI key"; "your provider key" when the name is absent).
3. **`byok: true` without `upstreamCostUsd`:** an estimate from the tokens at the model's catalog rates, marked "≈ … estimated". The parts:
   - uncached prompt = `promptTokens − cachedPromptTokens − cacheWriteTokens` at the prompt rate;
   - cache reads at `input_cache_read`;
   - cache writes at `input_cache_write`, or `input_cache_write_1h` for a 1-hour mark;
   - `outputTokens` at the completion rate.

   Output is `outputTokens` (`completion_tokens`) as the provider bills it, never plus reasoning. Checked live on 2026-12-16: Anthropic (BYOK, reasoning on) counted 264 reasoning tokens inside 282 completion tokens and billed 282; Azure reported 99 reasoning tokens beside 41 completion tokens and billed 41. Both bill `completion_tokens` at the completion rate. A missing count or rate, an unknown `cacheWriteTtl` beside cache writes, or counts that don't add up make the estimate **unavailable**, never a guess.

   **Only a Standard call is priced at the catalog's rates** (release review of the epic, 2026-12-17). The catalog's base `pricing` is Standard's. Economy and Fast bill at their own rates, cache rates included, which the base pricing doesn't give. A `:nitro` or `:floor` route can serve several tiers, as `getCachedInputPrice` already holds. So a call is priced only on affirmative Standard evidence: the tier the response reported (`reportedServiceTier`), or, when it reported none, an explicit Standard request (`calledServiceTier`), which OpenRouter keeps to the Standard pool. Automatic sends no tier, so a call with neither field is not known to be Standard (Astra review of #509). A call served on another tier, one with no tier evidence, or one asked on such a route has its part read **unavailable**. A call asked on Fast but served on Standard is priced at Standard's rates. The rates are looked up by the served model id, else the requested one: a live check on 2026-12-17 found the served id is the catalog's own id (`anthropic/claude-haiku-4.5`), and for `openrouter/auto` only the served id (`openai/gpt-6.1-terra`) names a priced model.
4. **OpenRouter's fee stays visible:** a BYOK call whose `billedCostUsd` is above zero shows it beside the provider's charge as OpenRouter's part (B5).

### D6d. A turn's bill (amends D6's display rule)

D6 showed a whole-turn cost only when every call reported `usage.cost`. With BYOK, a call's charge is its OpenRouter part plus, for a BYOK call, its provider part:

- **Every part reported:** an exact total. It names the part billed to each of the writer's keys, one part a key ("$0.0111 billed to your Anthropic key; $0.002 billed to your OpenAI key"), and the part OpenRouter billed.
- **Some part estimated, none unknown:** "≈" before the total, naming the estimated part.
- **Any part unavailable or unknown** (a call with no cost evidence, an unavailable estimate, a BYOK call with no fee reported): no total. The words say which part is missing, as D6 did.

A record with no call on the writer's key reads exactly as before: a report batch receipt keeps "$0.0031 reported · 1 unknown", and a Draft Edit card or a Proofread or Craft Flags notification keeps its OpenRouter figure. The charges' words replace them only when a call was billed to a key (release review of the epic, 2026-12-17).

Zero stays a figure; it's never hidden. A BYOK call is never shown as "$0.00" for the provider's part.

### D6e. Charges stored outside a turn (Astra review of #501, P2)

A turn keeps its per-call rows (D6b). Four other records store a cost today as one number, and one number can't say what part a writer's key paid or price what wasn't reported:

- a saved report (`SavedReportCodec`, `costUsd`);
- a report batch's receipt on its turn (`knownCostUsd`, `unknownCosts`);
- a saved Lightbox board's reading groups (`usage.costUsd`);
- a Workshop Draft Edit run's record.

Each gains one optional, exact field beside its number: **`charges`, an `InferenceCharges` summary**. It's built by one pure function from per-call rows (`summarizeInferenceCharges`), and summaries add (`addInferenceCharges`), so an aggregate over many calls stays bounded. The words helper (D6c) reads only a summary. A turn's rows are summarized when shown.

| Part | Holds |
|---|---|
| `calls` | Calls counted. |
| `openRouter` | `usd`: the sum of reported `billedCostUsd`. `unknownCalls`: calls that reported none. |
| `byok`, when any call was BYOK | `keys`: one entry per serving provider, so each of the writer's keys keeps its own amount (Astra re-review of #501, P2). Each key holds `provider`, `reportedUsd` and `reportedCalls` (the provider charges reported). It also holds `unpriced`: calls with no reported charge but complete counts, grouped by model and cache lifetime (`modelId`, `cacheWriteTtl?`, `calls`, `promptTokens`, `cachedPromptTokens`, `cacheWriteTokens`, `outputTokens`). Last, `unknownCalls`: calls with neither. At most 4 named keys, sorted by provider. A provider past that bound, or a BYOK call that named none, goes to one **neutral key** with no `provider`, which is worded "your provider key", or "your other provider keys" beside named ones: never a provider it may not have used. At most 8 unpriced groups across all keys; a group past that counts as its key's unknown calls. Each call's counts are checked on their own (cache reads and writes within its prompt) before the call joins a group, so a sum never makes a malformed call look sound. |

The helper prices each key's `unpriced` groups at the catalog's rates when shown, so no estimate is stored (B6). Each key is its own part: reported, estimated or unavailable. An unknown part is counted, never folded into zero.

**Reading old records.** A record without `charges` keeps its number and today's words: a stored 0 from before the field may have been BYOK, and nothing can tell. A record with `charges` is forward-only: an older build's exact reader refuses it, as it would any new key. A saved report an older build can't read stays on disk untouched (ADR 2026-12-15: a newer version stays in place). The number is still written beside `charges` as OpenRouter's part, so its meaning doesn't change.

**Ownership.** Lane B builds the summary, the codecs' `charges` decoders and the helper. Saved reports and their store are shared with lanes A and C, so those edits are reserved with the 2.21 orchestrator first.

**Tests.** Save and reopen a saved report, and save and reopen a batch receipt, each mixing a reported provider charge, an estimate and an unknown charge. The unknown part never reads as zero. A two-provider witness saves and reopens a summary and reads back each key's own amount. Each record that gains `charges` is read from a fixture written before the field, and a saved Lightbox board from before it (`board-v1.json`) still reads unchanged.

### Failure paths

- A field of the wrong type is absent, not an error, and the call's other facts still record.
- `is_byok: true` with no upstream cost falls to the estimate.
- `is_byok` missing reads as not BYOK, so D6's rule holds.
- A call stopped before its usage arrived records no cost and leaves the turn without a total, as before.
- The catalog unavailable (offline fallback, priced at zero) makes every estimate unavailable, never zero: a rate the live catalog did not give is no rate.

### Logs

Flags and counts only: whether a call was BYOK, whether an upstream cost came, and how many estimates were unavailable. Never an amount beside a turn id, report or text.

### Tests

- The reader, non-streamed and streamed:
  - a BYOK response with an upstream cost;
  - a BYOK response without one;
  - a non-BYOK response whose upstream cost repeats `cost` (recorded as not BYOK, no `upstreamCostUsd`);
  - malformed values of each field.
- The codec:
  - each field present, absent and malformed;
  - `upstreamCostUsd` without `byok: true` refused;
  - authentic named and rolling sessions written by the release before the fields, read and re-saved byte-stable through the new reader.
- The helper:
  - reported, estimated (cache reads and writes, both lifetimes), unavailable (a missing rate, an unknown lifetime);
  - a fee above zero;
  - a non-BYOK call unchanged;
  - a mixed turn.
