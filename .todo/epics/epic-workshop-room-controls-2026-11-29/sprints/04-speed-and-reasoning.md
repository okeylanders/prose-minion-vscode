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
- Capture model, tier and reasoning once when a run starts. Send top-level `service_tier` as `flex` or `priority`, omitting it for Standard and leaving sticky routing intact. Route supported reasoning via completion options. Preserve the ADR's cache identity and cold-price rules. On a definitive Economy capacity refusal before output, retry that request once at Standard while the run is live. Carry the fallback outcome to the reply. Preserve completed rounds. Record an observed provider fallback too.
- Start with the model picker, scope settings, `ReasoningCatalog.ts`, `OpenRouterClient.ts`, `AgentRunEngine.ts`, the Workshop session codec and the header. Update help for Economy, Standard, Fast, level choices, cache changes and possible Standard billing.

## Completion and PR evidence

- [ ] Test switching models/scopes, endpoint races, quantization, price deltas, unavailable options, current and legacy pin restore, confirmation differences, and capture across a multi-call run with intervening settings changes.
- [ ] Test supported request payloads, omission of a provider override, once-only fallback and reporting, per-tier cache identity, and the reasoning guard against `none`.
- [ ] Attach before-and-after screenshots of the picker, responsive controls, checking/retry and unavailable states, the changed-tier warning and the pinned header. Verify keyboard navigation and scope labels.
- [ ] Record focused tests, typecheck, changed-source lint, and build in the sprint PR. Record the weekday Economy observation as part of the real-room verification when available.
