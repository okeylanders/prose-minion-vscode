# Feature #52: Picking a Model in a Pinned Room Changes the Room's Model

**Date Identified:** 2026-12-01
**Status:** **Done in `release/v2.18.0`**, ships with 2.18.0: Everyday Conveniences round three, slice 3 ([#364](https://github.com/okeylanders/prose-minion-vscode/pull/364), merged into the release through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04). A pick in a pinned room re-pins that room; the Workshop setting stays. P3 (in a pinned room, the speed and reasoning rows change the pin too) waits for Okey's confirmation in the live pass. Decisions below stand as recorded.
**Priority:** Medium
**Origin:** Okey, 2026-12-01: "when clicking to change a model in the workshop tab. If that tab has the model pinned, the change is ignored. The user has to remember to unpin before changing. … It's confusing."

## What happens today (2.17, Room Controls)

- The room's model chip opens the model picker for the Workshop scope (`WorkshopModelPin.tsx`).
- **In a pinned room, a pick changes the Workshop setting, and the room stays on its pin.** The picker says so in a notice: "This session is pinned to {model}. A choice here changes the Workshop model setting; this session keeps its pin."
  - That followed #42's design, but in practice the pick looks ignored, since the room's model doesn't move.
- To change a pinned room's model, the writer has to unpin, pick, then pin again.

## Idea (Ada's lean)

- **In a pinned room, a pick re-pins the room to the chosen model,** copying its speed and reasoning as pinning does (`pinnedModel`; ADR 2026-11-29). **The Workshop setting is left alone.**
- **The picker's notice says what a pick does:** "This session is pinned. A choice here changes this session's model; the Workshop setting stays {setting}."
- **An unpinned room is unchanged:** a pick changes the Workshop setting, as today.
- A model change starts a new cache. The picker already says so for a speed change; say it for a model change in a pinned room too.

## Decisions (Okey, 2026-12-01: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| P1 | In a pinned room, does a pick re-pin the room, ask each time, or unpin and change the setting? | Re-pin. The pin means "this room's model"; the picker should change what the chip shows. Asking every time adds a step to the common case. |
| P2 | Does a pick in a pinned room also change the Workshop setting? | No. That's what Settings and unpinned rooms are for. |
| P3 | In a pinned room, what do the picker's Speed & price and Reasoning rows change? | The room's pin too, and the saved preference stays as it is. Otherwise they'd look ignored, the same bug as the pick. (Ada's lean, 2026-12-03; Okey confirms in round three's live pass.) |

## Completion criteria

- [ ] A pick in a pinned room changes the room's pinned model, speed and reasoning, and the Workshop setting doesn't change (tests).
- [ ] A pick in an unpinned room changes the Workshop setting, as today (test).
- [ ] In a pinned room, the Speed & price and Reasoning rows change the room's pin, and the saved preference doesn't change (P3; tests).
- [ ] The notice's words match what a pick does (test).
- [ ] The help section on pinning is updated.

## Related files

- `packages/core/src/presentation/webview/components/workshop/WorkshopModelPin.tsx`
- `docs/adr/2026-11-29-workshop-room-controls.md`
- [#42 Pin a model to a session](../feature-workshop-pin-model-to-session/README.md)
