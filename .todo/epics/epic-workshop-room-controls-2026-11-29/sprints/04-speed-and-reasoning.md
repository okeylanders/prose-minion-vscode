# Sprint 04 · Speed, price and reasoning

**Status** Planned after 03.\
**Priority** High.\
**Branch** `sprint/workshop-room-controls-04-speed-and-reasoning`\
**PR base** `epic/workshop-room-controls`

Let the writer choose the offered tier and reasoning level for each model in a scope, and keep both choices with a pinned room. [Part B](../../../features/feature-model-price-speed-and-cache/README.md#part-b-price-speed-and-reasoning-per-model-in-the-model-picker) · [Picker and pin design](../../../features/feature-model-price-speed-and-cache/design.md#part-b-the-model-picker)

## Scope and related files

- Dock Speed & price and Reasoning above the footer in `ModelBrowserModal.tsx`. Selecting a card stays in the picker, applies immediately, and refreshes the bar for that model and scope. Done, Escape and close dismiss it. Implement the radio-group keyboard behavior, scoped announcements, and checking, failed/retry, unsupported and saved-but-no-longer-offered states. Ignore obsolete endpoint responses.
- Use endpoint data for available tiers and price deltas. Exclude a discounted reduced-precision build using endpoint quantization such as `fp4` or `fp8`. Offer Fast as soon as endpoint data supports it. Use the model's actual reasoning choices through the existing Draft Edit reasoning seams, with the lowest default for always-reasoning models and no Off for them.
- Save per scope and model through the settings owner. Compare the full pin tuple with the setting, with a non-Standard tier tag and reasoning in the chip description. Name the differences in the pin note and Unpin confirmation. Explain a fresh cache on a model or tier change, and show the mid-room tier warning under the design's D7 conditions.
- Capture the routing selection per run. In both transports send explicit Standard as `service_tier: "default"`, Economy as `"flex"`, and Fast as `"priority"`. The unpinned Workshop UI defaults to explicit Standard and a pin copies that choice. A generic caller with an unset routing override uses Automatic, omits the field and preserves the existing curated alias and routing key. Record the dispatched and provider-reported tier independently. A missing report remains unknown.
- Ship the visible fallback sentence in the reply and its transcript export with the retry. On a positive pre-output Economy capacity refusal, send one retry of that request at explicit Standard. A cancellation, generic 429, partial output or ambiguous failure cannot authorize replay. Describe the tier requested when the served tier is unknown. Record a confirmed provider change separately.
- Follow the [scope and precedence table](../../../../docs/adr/2026-11-29-workshop-room-controls.md#scope-consumers-and-precedence) through each service. Require a runtime consumer for each editable control. Draft Edit and Helper retain task-owned reasoning, including explicit provider-default options. Verify the paid plan and every reader/organizer dispatch use the captured model, tier, reasoning and rate. Unknown Automatic/alias rates suppress the dollar amount. Sprint 08 reuses this boundary when adding directed Category Search.
- Start with the model picker, scope settings, `ReasoningCatalog.ts`, `OpenRouterClient.ts`, `AgentRunEngine.ts`, the Workshop session codec and the header. Update help for Economy, Standard, Fast, level choices, cache changes and possible Standard billing.

## Completion and PR evidence

- [ ] Observe two tabs while A waits for endpoint metadata and B edits only tier or effort. Reject the stale Pin and the old Unpin destination, preserve A’s pin state, and refresh the displayed tuple before another gesture.
- [ ] Inspect the emitted provider options for all ten scopes. Include different Workshop/Proofread choices on the same model, pass-prescribed Draft Edit/Helper reasoning and frozen Category/Passage pricing. Cover explicit default vs Automatic on a curated alias, unreported served tier, a one-shot retry on each transport and the Sprint 04 writer-visible disclosure.
- [ ] Test switching models/scopes, endpoint races, quantization, price deltas, unavailable options, current and legacy pin restore, confirmation differences, and capture across a multi-call run with intervening settings changes.
- [ ] Test supported request payloads, omission of a provider override, once-only fallback and reporting, per-tier cache identity, and the reasoning guard against `none`. For an observed Neon read on an explicit Standard attempt, exercise omitted tier metadata in both transports and on a Standard retry. Keep the first deadline and the unreported receipt. Cover Automatic, off-tier fallback and unrecognized response values independently.
- [ ] Attach before-and-after screenshots of the picker, responsive controls, checking/retry and unavailable states, the changed-tier warning and the pinned header. Verify keyboard navigation and scope labels.
- [ ] Record focused tests, typecheck, changed-source lint, and build in the sprint PR. Record the weekday Economy observation as part of the real-room verification when available.
