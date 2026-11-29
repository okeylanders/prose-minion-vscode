# Sprint 03 · Google cache policy and elapsed clock

**Status** Planned after 02.\
**Priority** High.\
**Branch** `sprint/workshop-room-controls-03-google-cache`\
**PR base** `epic/workshop-room-controls`

Let writers see a measured sign of a warm implicit cache and an approximate price for a cold prompt read. [Part A](../../../features/feature-model-price-speed-and-cache/README.md#part-a-a-cache-policy-for-google-models) · [Cold-line design](../../../features/feature-model-price-speed-and-cache/design.md#part-a-the-line-where-the-cache-clock-stands)

## Scope and related files

- Add the `googleImplicit` policy to `OpenRouterPromptCachePolicy.ts`. List only model ids with recorded live repeat hits. Send unchanged messages with no `cache_control`. Start the 180-second estimate on a positive observed read, anchor it to that request’s dispatch and retain the first-hit deadline through subsequent hits in the same window, and follow the ADR's expiry and reset rules.
- In `WorkshopCacheIndicator.tsx` and the composer footer, replace an elapsed clock with the passive cold-read line for every model with a clock. Use the room's context and effective input price for one prompt read. End at “full price” if pricing is unknown. Keep the slot clear when there is no cache estimate. Sprint 04 connects the estimate to tier selection.
- Make the line readable at all widths. It takes the Enter hint's visual space, announces expiry once politely, and describes the composer. Its tooltip explains the approximate token basis and price, possible extra calls and the provider's undisclosed expiry.
- Update Workshop help to explain the Google guideline, the meaning of a hit, elapsed clock and one-read price estimate.

## Completion and PR evidence

- [ ] Distinguish the request model and the observed cache read. Once Sprint 04 adds tier routing, retain a positive read on an explicit Standard attempt even when the response omits its tier. Apply the identity rules in the ADR to all other attempts. Omit dollar amounts when Automatic alias routing cannot establish a single applicable rate.
- [ ] Test no injection, verified-model admission, absent/zero/positive usage, a later hit within the same window, expiry, identity changes and unaffected existing policies.
- [ ] Test estimated price and unknown price, announcement and description, and no display without an estimate. Check 1280, 880 and 520px tab layouts, including a wrapped cold line.
- [ ] Record the provider/model and observed cache read for every Google id added. Use the existing Neon repeat-hit evidence where applicable.
- [ ] Attach before-and-after screenshots showing a running clock and the elapsed clock's replacement at wide and narrow widths. Record focused tests, typecheck, changed-source lint, and build in the sprint PR.
