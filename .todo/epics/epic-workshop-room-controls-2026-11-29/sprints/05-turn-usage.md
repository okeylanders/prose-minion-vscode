# Sprint 05 · Whole-turn usage

**Status** Planned after 04.\
**Priority** High.\
**Branch** `sprint/workshop-room-controls-05-turn-usage`\
**PR base** `epic/workshop-room-controls`

Show the writer what OpenRouter billed for each persona turn and how much of the input came from cache. [Part C and acceptance criteria](../../../features/feature-model-price-speed-and-cache/README.md#part-c-each-turns-cost-and-tier-on-the-reply) · [Usage line design](../../../features/feature-model-price-speed-and-cache/design.md#part-c-the-replys-usage-line)

## Scope and related files

- Extend Sprint 04’s response-tier decoding and fallback disclosure with a per-call row and reported `usage.cost` in both transports. Trace aggregation across native capability and final-reply calls, including fallbacks. Persist optional exact usage details and closed call labels so a restored turn gives the same account. Preserve absent versus zero. Show a whole-turn cost only when every included call has a billed cost. Keep fresh and cached totals unknown when their reports are incomplete.
- Replace the two existing usage badges with tier, billed cost, call count when more than one, fresh input and reported cached input. Format cost under a dollar to three decimals. Put processed and reasoning tokens in the focusable tooltip, with a row per call and a total. Use host-owned call labels with no request text or paths.
- Preserve Sprint 04’s fallback notice in the reply and transcript. Name mixed served Economy and Standard only when both tiers were observed. Otherwise identify the requested retry and mark the missing observation. Omit the tier from an ordinary Standard line. Reserve header space with sprint 06's name and timestamp layout in mind.
- Start with `OpenRouterClient.ts`, `AgentRunEngine.ts`, `WorkshopRunCompletion.ts`, Workshop turn usage and codecs, `WorkshopTurnBubble.tsx` and transcript export. Update Workshop help for billed cost, fresh versus cached tokens, call counts and fallback.

## Completion and PR evidence

- [ ] Test stream/non-stream normalization, multi-call totals, reported zero versus unknown detail, mixed tier, fallback receipts, export and authentic pre-feature session fixtures without a schema version bump.
- [ ] Test usage line accessibility and tooltip totals. Confirm provider usage belongs to the initiating room and that the window-wide footer total still behaves independently.
- [ ] Attach before-and-after screenshots of the ordinary, mixed-tier and fallback usage displays. Include the open table and usage line wrapping at 880 and 520px.
- [ ] Record a real Neon Workshop room at Economy with a warm turn's billed cost. Record focused tests, typecheck, changed-source lint and build in the sprint PR.
