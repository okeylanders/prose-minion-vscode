# Sprint 02 · Pin the room model

**Status** Planned after 01.\
**Priority** High.\
**Branch** `sprint/workshop-room-controls-02-model-pin`\
**PR base** `epic/workshop-room-controls`

Let each Workshop room keep the model the writer sees when they pin it. [Decisions PM1–PM3](../../../features/feature-workshop-pin-model-to-session/README.md#decisions-okey-2026-11-28-adas-leans-taken) · [Pin design and decisions Q1–Q8](../../../features/feature-workshop-pin-model-to-session/design.md)

## Scope and related files

- Add an optional, exact session `pinnedModel` following the sprint 00 ADR. Read the pin or the Workshop setting on the host and publish the effective state for the header. Preserve it across save, load, restore, Rewind and Branch. Send the expected source pin, destination setting and room revision with each gesture. Recheck after async catalog work inside the operation gate. On mismatch refresh and require another gesture. Block pin changes while a reply runs.
- Carry the effective model through `AgentRunOptions.model` for every room persona run, including directed replies. Use it for preflight, window measurement, the cache clock and price lookups. Keep labels and dividers derived from reply stamps. Each sidecar and helper continues to use its own scope.
- Add the joined chip and Pin/Pinned control, accessible names, live announcements, busy descriptions, and setting-difference note. The browser edits the setting and explains the room's pin. The settings overlay explains pinned sessions. Confirm Unpin only when changing the effective model, except when a catalog-confirmed missing model already prevents sending.
- On confirmed unavailability, show the stored label or id, alert and Unpin action. Refuse dispatch, use the shared draft restore, and let Unpin recover the room. Distinguish a failed catalog load from a model absent in a successful catalog.
- Start with `WorkshopRoomHandler.ts`, the session coordinator and store, shared room messages, persona run options, `WorkshopRunCompletion.ts`, and the Workshop header, confirmation dialog and browser. Update Workshop help for Pin, Unpin and unavailable models.

## Completion and PR evidence

- [ ] Use two tabs sharing the Workshop setting. Pause A’s Pin validation, change the model in B and resume A. The pin stays absent and A sees the refreshed choice. Open A’s Unpin dialog, change the target in B and submit the stale action. The old pin remains and the next gesture displays the new target. Repeat in Sprint 04 with tier-only and effort-only edits.
- [ ] Test model selection across run entry points, room isolation, busy actions, read-only catalog failure, missing-model draft restoration, effective-model readers and independent sidecar scopes.
- [ ] Test the authentic pre-pin session fixture, pinned save/restore and Branch/Rewind, without a schema version bump.
- [ ] Attach before-and-after screenshots showing two room models, unpinned and pinned states, a differing setting, Unpin confirmation and the unavailable-model recovery. Include narrow and wide headers and verify keyboard focus returns to the pin.
- [ ] Record focused tests, typecheck, changed-source lint, and build in the sprint PR.
