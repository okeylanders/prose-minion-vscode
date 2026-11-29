# Feature: Pin a Model to a Workshop Session

**Date Identified:** 2026-11-27
**Status:** Idea, decided: Okey took Ada's leans (2026-11-28). The on-screen design is drawn and approved ([design.md](design.md), 2026-11-28), and so is the header and footer layout ([layout.md](layout.md), 2026-11-29), whose L1–L6 Okey decided as recommended. Okey took the pin design's recommendations Q1–Q8 too (2026-11-29), so nothing in either design is open. Next: a short ADR on which model a run uses, and what follows it (window measure, prices, cache clock). Medium.
**Priority:** Medium
**Origin:** Okey, 2026-11-27

## In Okey's words

> Pin model in session. I use different models for different work. It'd be
> nice to have a "pin" button next to model. If the model is pinned, it
> doesn't switch if the setting changes elsewhere, and the pin would save to
> the session so the model survives. If the user unpins it switches back to
> the selected model in settings.

## What exists

- **Every room uses the Workshop's model setting** (the `assistant` scope,
  `proseMinion.assistantModel`). Change it anywhere, and every room's next
  reply switches.
- **The engine already takes a model per run.** `AgentRunOptions.model`
  overrides the engine's model, and the preflight measures against it too
  (`orchestration/AgentRunContracts.ts`). Craft Flags sends every call to the
  model it priced this way.
- **Personas have no model of their own.**
- **With tabs (2.17), rooms differ.** A pin lets each tab keep its own
  model: one for drafting, another for line work.

## Idea

1. **A pin beside the model name** in the room. Pinning stores
   `pinnedModel` on the session: optional and additive, with no
   `schemaVersion` bump.
2. **A pinned room sends every run to its pinned model.** That includes
   replies, guest replies, edit-offer answers and search deliveries, through
   `AgentRunOptions.model`. A settings change doesn't move it.
3. **Unpin** clears the field. The room follows the setting again from the
   next reply.
4. **Everything that names "the model" reads the room's effective model:**
   the window measure, the context meter, prices, the cache clock (today it
   compares against the setting) and the label.
5. **The pin follows the room.** It survives a reload, reopening the saved
   session, Rewind and Branch.
6. **A pinned model that's gone** (removed from OpenRouter, or no longer
   offered) is refused in host words, with Unpin offered. A pinned room is
   never quietly sent to another model.
7. **Styling:** a small pin toggle in the model label's row, needing mockups
   first. The parked [header model browser](../feature-workshop-header-model-browser/README.md)
   is the natural home for picking a model to pin.

## Decisions (Okey, 2026-11-28: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| PM1 | Pin to the current model only, or pick any model to pin? | Pin the current one first. Picking comes with the model browser. |
| PM2 | Do Branch and Rewind keep the pin? | Yes; it's the room's. |
| PM3 | Do tool sidecars and helper tasks follow the pin? | No: they have their own scopes. Only the room's persona runs. |

## Design

[design.md](design.md) (2026-11-28) has the on-screen design: where the pin
lives, every state with its copy and accessible names, how each surface
reads the room's model, and eight decisions (Q1–Q8, Okey took the
recommendations on 2026-11-29). It proposes no product code.

- **The pin is the right end of the header's model chip.** The chip names
  the room's model in place of the setting.
- **A note under the chip** says when the setting names another model.
- **Unpinning asks once,** only when it would change the next reply's model.

![Pinned, and the setting names another model](assets/3-pinned-setting-differs.png)

![The pinned model is no longer available](assets/5-unavailable.png)

Every state, dark and light, at 1280, 880 and 520px, is one run of
`node .todo/features/feature-workshop-pin-model-to-session/assets/render.js`
away. Those full-page sheets are not committed (about 3 MB each). The light
sheets use a provisional palette: the Workshop is warm-dark only today. The mockups' source is [`assets/pin-model.html`](assets/pin-model.html).

### Header and composer footer layout

[layout.md](layout.md) (2026-11-29) reworks the header the pin lives in,
from Okey's marked-up screenshot. It proposes no product code.

- **The header keeps four things:** participant, session, Saved, and the
  model with its pin.
- **The line under the composer carries the rest:** the cache clock at its
  left; the token count and the OpenRouter balance at its right.
- **"Window tokens" becomes "Tokens Processed",** with a tooltip that says
  what it counts.
- **"Include selected text" moves beside the + button.**

![Before](assets/layout-1-before-1280.png)

![After](assets/layout-2-after-1280.png)

The layout mockups' source is [`assets/layout.html`](assets/layout.html).

## Completion Criteria

- [ ] Pin stores the model on the session; every persona run in the room
      sends to it, and a settings change doesn't move it (tests).
- [ ] Unpin returns to the setting from the next reply (test).
- [ ] The window measure, prices, cache clock and label read the effective
      model (tests).
- [ ] The pin survives reload, reopen, Rewind and Branch; a session without
      it reads as today, from the pre-feature fixture (tests).
- [ ] A pinned model that's unavailable refuses in host words and offers
      Unpin (test).
- [ ] A help section explains pinning.

## Related

- [Session cache key](../feature-workshop-session-cache-key/README.md)
  (#37): a pin also keeps the cache warm, since a model change starts a new
  cache.

## Related Files

- `packages/core/src/infrastructure/api/orchestration/AgentRunContracts.ts` (`AgentRunOptions.model`)
- `packages/core/src/infrastructure/api/services/analysis/AssistantToolService.ts`
- `packages/core/src/application/services/workshop/WorkshopPersistedSession.ts`
- `packages/core/src/presentation/webview/WorkshopApp.tsx` (the cache clock's model check)
