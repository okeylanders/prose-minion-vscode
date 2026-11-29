# Sprint 00 · Design

**Status** Planned.\
**Priority** High.\
**Branch** `sprint/workshop-room-controls-00-design`\
**PR base** `epic/workshop-room-controls`

The Workshop needs one definition of the model a room uses, how it starts a run, and which details it can show before and after the run. Record that contract before changing the room or provider code. [Epic brief](../README.md) · [Model pin design](../../../features/feature-workshop-pin-model-to-session/design.md) · [Price, speed and cache decisions](../../../features/feature-model-price-speed-and-cache/README.md#decisions-okey-2026-11-29)

## Deliverables and completion

- [ ] Record the authority for the model, tier and reasoning level in one ADR for #42 and #47. Cover scope preferences by model, the room pin, the model-only compatibility case, and the immutable run-start selection on `AgentRunOptions.model` and the run's completion options.
- [ ] Trace the current entry points and related files in the architecture runway. Locate the room/session and message boundaries, provider request and usage paths, model catalog and settings owners, and the header, context meter, composer cache clock and reply label readers. Assign the changes and verification to sprints 01–08.
- [ ] Record Google implicit cache admission, evidence, estimate lifetime and tier identity, the displayed cold estimate, Economy fallback, and billed usage across a turn. Explain which price and model each display uses.
- [ ] Record each new durable field against the actual released reader as well as named and rolling forward-upgrade fixtures. Keep V2 and document which newer files a downgrade can reopen. [Released-reader assessment](../release-compatibility.md)
- [ ] Preserve the host-neutral engine, session codec and tab ownership conventions. Plan the existing reactions and Passage Search ADR addenda for their implementation sprints.
- [ ] Cross-check the sprint plans, linked decisions, paths and PR targets. Run `git diff --check` and record the result in the design PR. This documentation sprint has no product tests or screenshot changes.

## Related files

- [Room controls ADR](../../../../docs/adr/2026-11-29-workshop-room-controls.md)
- [Architecture runway](../runway.md)
