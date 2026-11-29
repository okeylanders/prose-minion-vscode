# Price, Speed and Cache, per Model: On-screen Design

**Date:** 2026-11-29
**Status:** Design approved; Okey took the recommendations D1–D7 (2026-11-29). No product code.
**Feature:** [README](README.md) (#47). Its seven decisions are still open;
this design follows each one's lean and marks what depends on it.
**Builds on:** the model pin ([#42 design](../feature-workshop-pin-model-to-session/design.md))
and the Workshop's header and footer
([layout](../feature-workshop-pin-model-to-session/layout.md)).
**Mockups:** [`assets/price-speed-cache.html`](assets/price-speed-cache.html),
built on the layout mockup and the webview's own stylesheets.

## Summary

| Part | Where it shows | What it adds |
|---|---|---|
| B | The model picker | A bar above the picker's foot, for the chosen model: **Speed & price** and **Reasoning**. |
| B meets #42 | The header's model chip | The tier as a small tag when it isn't Standard. The reasoning level in the tooltip. |
| A | The composer's footer, left | When the clock runs out, one passive line: "The cache has likely expired; this turn reads the room at full price, ≈ $0.45." |
| C | The reply's header, right | One usage line: tier, cost, fresh, cached, for the whole turn. |

## What depends on which decision

| Decision | Lean drawn | Screens it touches | If the answer differs |
|---|---|---|---|
| 1. A Google clock from a 180 s guideline | Yes | A1: when the clock shows, and its tooltip | No clock for Google models; the cold line can't appear for them. |
| 2. A verified list of Google models | A list | None on screen | None. |
| 3. Saved per scope's model, folded into the pin | Per scope | B1 ("For the Workshop"), P (the chip and the pin's words) | Global: drop "For the Workshop" from the bar; the pin holds only the model, and the chip's tag reads the global tier. |
| 4. Economy for open-weight models | Left out | B2, the two DeepSeek bars | The second DeepSeek bar is the other answer, already drawn. |
| 5. Fast only after it's timed | Timed first | B2, "Fast not yet timed" | Offer it now: that bar goes away. |
| 6. Economy busy: retry once at Standard | Retry and say | C, "Economy was busy" | Fail and ask: the bubble's line becomes a failed turn with a **Send at Standard** action; needs its own drawing. |
| 7. A passive line, never a confirmation | Passive | A2 | A confirmation would be a dialog on Send; not drawn. |

In the mockups, a grey tag on a frame names its decision.

## Part B: the model picker

![The picker](assets/b1-picker-1280.png)

### Where the bar sits

**Docked above the picker's foot,** always in view while the list scrolls,
for the model that is checked.

- **Never at the top.** The picker chooses a model first; these options
  depend on it.
- **Not under the selected card.** A row inside the list scrolls away with
  its card, and it would push the cards below it down each time the choice
  moves.
- **The bar names its model and its scope:** "Gemini 4 Neon" and "For the
  Workshop". The same model can run on Economy in the Workshop and Standard
  for Proofread (decision 3), so the bar says whose setting it is.

### One behavior change: picking a card no longer closes the picker

Today a press on a card selects the model and closes the picker. With a
bar to use after choosing, that can't hold: the writer would never reach
the bar for a newly chosen model.

- **A card press selects the model and updates the bar.** The picker stays
  open.
- **Done** (in the foot), the close button and Escape close it.
- **Every change applies as it is made,** as a model choice does today.
  There is no Cancel.

This is the one place the design was harder than the note suggests. (See
D1.)

### The two controls

Each is a radio group drawn as a segmented control.

| Control | Options | Accessible name |
|---|---|---|
| **Speed & price** | Economy −50% · Standard · Fast +80% | Group: "Speed and price". Options: "Economy, 50% less", "Standard", "Fast, 80% more". |
| **Reasoning** | The model's own levels, in its order. Neon: Low · Medium · High · Extra high. No Off unless the model has one. | Group: "Reasoning". Options: the level's name. |

- **Keyboard:** Tab reaches the checked option of each group. Left and
  Right move and select within the group, wrapping, and skip an option that
  isn't offered. Home and End go to the first and last offered.
- **The percentages** come from the model's own endpoint prices. When they
  can't be worked out, the option shows its name alone.
- **A change is announced once,** politely: "Speed and price: Economy, for
  the Workshop."

### The bar's states

![The bar's states](assets/b2-bar-states-1280.png)

| State | What the bar shows |
|---|---|
| A model with every tier | All three options. Standard is the default. |
| **A tier the model doesn't have** | The option stays in its place, hatched, with **"not offered"** beside its name. It is `aria-disabled`, takes no press, and its name is "Economy, not offered for this model". It is never hidden: the writer sees that the model lacks it, not that the control forgot it. |
| **Open-weight Economy** (decision 4, the lean) | Economy "not offered", and one line under the control: "Economy isn't offered for open-weight models yet: their discounted hosts run reduced-precision builds." |
| Open-weight Economy (decision 4, the other answer) | Economy offered, with: "Economy runs this model on a reduced-precision build (fp8). Replies may differ from Standard's." |
| **Fast not yet timed** (decision 5, the lean) | "Fast · not offered yet". |
| A model that doesn't reason | Reasoning: "This model doesn't reason." No control. |
| **Checking** | "Checking what this model offers…" in place of both controls, with `aria-busy`. The model is already chosen; only the options wait. |
| **The check failed** | "Couldn't check what this model offers. It runs at Standard, with its own default reasoning." and **Try again**. |
| **Just changed, with a Workshop room open** | Under Speed & price, in amber: "A new speed starts a new cache. In an open room, the next turn reads at full price once." |

- **The mid-room line** shows only for the Workshop's scope, only after the
  tier changed in this visit to the picker, and only while a Workshop room
  with a conversation is open. A reasoning change doesn't show it:
  reasoning doesn't move the request to another endpoint.
- **A saved tier the model no longer has:** the bar shows Standard checked,
  with "Economy is no longer offered for this model. It runs at Standard."
- The percentages for Claude Opus 5.5 and DeepSeek V4.1 in the drawing are
  made up. Only Neon's were checked.

### Later: chips on every card, and the filter

![Later](assets/b3-later-chips-and-filter-1280.png)

- **Chips** "Economy" and "Fast" join a card's badges, after the context
  badge.
- **A filter chip** "Has Economy" sits at the end of the group chips, as a
  toggle (`aria-pressed`).
- **Both wait for a background pass** over every model's endpoints (about
  130 calls), cached per window. Until a card's tiers are known it shows no
  chip, never a guess. While the pass runs, the filter is disabled with
  "Checking models… 41 of 133".

## How it meets the pin (#42)

![The header chip](assets/p-header-chip-1280.png)

A room's model becomes three things: the model, its tier and its reasoning
level. A pin holds all three.

**On the chip: the tier, and only when it isn't Standard.**

- **Why the tier shows:** it changes what every turn costs and which cache
  the room reads, and with tabs two rooms can differ by tier alone.
- **Why Standard shows nothing:** most rooms run at Standard, and a tag on
  every chip says nothing.
- **Why the reasoning level stays in the tooltip:** it is a quieter
  setting, and "Gemini 4 Neon · Economy · Low" doesn't fit a header chip.

| State | Chip | Chip's accessible name and tooltip | Pin's accessible name |
|---|---|---|---|
| Unpinned, Economy at Low | Gemini 4 Neon `Economy` ⌄ · Pin | Browse assistant model options. Current model: Gemini 4 Neon, Economy, Low reasoning | Pin this session to Gemini 4 Neon, Economy, Low reasoning |
| Pinned | The same, accented · Pinned | …Current model: Gemini 4 Neon, Economy, Low reasoning, pinned to this session | Pinned to Gemini 4 Neon, Economy, Low reasoning. Unpin this session |
| Pinned, the setting differs | The same, with the note under it | …pinned to this session. Workshop setting: Standard, Medium reasoning | The same |
| Standard | Gemini 4 Neon ⌄ · Pin | …Current model: Gemini 4 Neon, Standard, Low reasoning | Pin this session to Gemini 4 Neon, Standard, Low reasoning |

- **The note under a pinned chip names only what differs:** "Workshop
  setting: GPT-5" for another model, "Workshop setting: Standard · Medium
  reasoning" for the same model at another tier and level.
- **"Differs" now includes the tier and the level.** So #42's unpin confirm
  also shows when only those differ, with the body naming them: "The next
  reply will use Standard at Medium reasoning, the Workshop setting,
  instead of Economy at Low." A tier change starts a new cache; the
  sentence about the cache stays only then.
- **The picker opened from a pinned room** keeps #42's notice, and its bar
  shows the setting's tier and level, not the pin's.
- **The chip is 60px wider at most** (290px, from 230px). The decluttered
  header has the room.
- The Fast tag is blue; Economy's is green. Neither color is the only
  signal: the word is always there.

## Part A: the line where the cache clock stands

The clock running, at the footer's left, as the layout put it:

![The clock running](assets/a1-clock-running-1280.png)

The clock run out:

![The cold line](assets/a2-cold-line-1280.png)

> The cache has likely expired; this turn reads the room at full price,
> ≈ $0.45.

- **It takes the clock's place.** Today an elapsed clock reads "Est. Cache
  Time Remaining: window elapsed", dimmed. The line replaces that.
- **It is passive** (decision 7). It asks nothing, opens nothing, and Send
  works as ever. It is not `role="alert"`.
- **Heard without interrupting:** when the clock runs out, the line is
  announced once, politely. It is also the message box's description, so
  it is read again on returning to the composer.
- **Its tooltip** (the footer item's real tooltip, as the layout defines
  them): "Estimated from this room's context, about 150K tokens, at Gemini
  4 Neon's Standard input price. A turn that reads files makes more than
  one call. The clock is an estimate; OpenRouter doesn't report an expiry."
- **The price follows the room's tier:** ≈ $0.23 on Economy.
- **When the price isn't known** (no live price for the model), the line
  ends at "at full price."
- **When there never was a cache read,** nothing shows, as today.
- **Amber,** one step warmer than the clock's accent, and never red: it is
  a cost, not a fault.

### Wide and narrow

The line is long, so **the Enter hint yields to it at every width.**

| Composer's width | The footer |
|---|---|
| 844px (a 1280px tab) | One line: the cold line at the left, Tokens Processed and the balance at the right. |
| 764px (880px) | Two rows: the line, then the count and balance at the right. [Image](assets/a2-cold-line-880.png) |
| 404px (520px) | The line wraps to two lines of text, then the count and balance. [Image](assets/a2-cold-line-520.png) |

The line is never cut short and never hidden: it is the one thing in the
footer that can save a dollar.

## Part C: the reply's usage line

![The usage line](assets/c-usage-line-1280.png)

One line at the right of the reply's header, where "N processed" and the
"N cached" pill are today:

```
Economy · $0.011 · 1,963 fresh · 16,319 cached
```

| Part | Shown when | Notes |
|---|---|---|
| **Tier** | It isn't Standard, or Standard was a fallback | "Economy" green, "Fast" blue, a fallback's "Standard" amber. A plain Standard turn shows no tier. |
| **Cost** | OpenRouter billed one | The turn's billed cost, every call summed. Three decimals under a dollar. |
| **N calls** | The turn made more than one | The capability rounds plus the reply. |
| **N fresh** | Always | Prompt tokens read at full price, every call summed. |
| **N cached** | The provider reported it | Green above zero, as the pill is today. "0 cached" is plain. |

- **"N processed" goes into the tooltip.** Fresh and cached say more, and
  the header gains the time (#44) on its other side.
- **It is a button that changes nothing,** like the footer's items, so its
  tooltip shows on hover and on keyboard focus.
- **Accessible name:** the line in words: "Economy. Cost $0.090. 3 calls.
  19,356 fresh prompt tokens, 453,970 read from cache."
- **The tooltip is a small table,** one row per call and a total: fresh,
  cached, output and cost. Under it: "Out includes 1,940 reasoning tokens.
  Cost is what OpenRouter billed." A one-call turn shows the same table
  with one row.
- **Call names are the host's words** ("asked to read a file", "the
  reply"), never a path or a request's text.

### A turn that fell back

```
Standard · $0.022 · 1,963 fresh · 16,319 cached
ⓘ Economy was busy; sent at the standard price.
```

- The tier reads **Standard**, in amber, and one line sits under the
  header, above the reply's text.
- The line is the host's, and part of the turn: it stays in the thread and
  is in the transcript export.
- **A turn where only some calls fell back** reads "Economy + Standard" and
  the tooltip's rows each name their tier.

### Beside the model label and the time

```
JILL · Gemini 4 Neon · Nov 28, Saturday 11:10 AM          Economy · $0.011 · 1,963 fresh · 16,319 cached
```

- **Left:** the participant, the model, then #44's time.
- **Right:** the usage line.
- **Narrow:** the header already wraps. The usage line drops to its own
  row, right-aligned ([880px](assets/c-usage-line-880.png),
  [520px](assets/c-usage-line-520.png)). The model's name is still the
  part cut short first; the time is never cut.

## Decisions (Okey, 2026-11-29: the recommendations, taken)

| # | Question | Decision |
|---|---|---|
| D1 | Picking a card stops closing the picker, and **Done** closes it. All right? | **Yes.** The bar can't be reached otherwise. The alternative is a second step after choosing, which is one more screen for every model change. |
| D2 | The tier on the header chip only when it isn't Standard, and the reasoning level in the tooltip only? | **Yes.** |
| D3 | A plain Standard turn shows no tier on its usage line? | **Yes;** the README's example shows the tier, but most turns would say "Standard" to no purpose. |
| D4 | Does the cold line show for every model with a clock (Anthropic, OpenAI, Muse), or Google only? | **Every model with a clock.** The estimate is the same sum, and Anthropic's cold read costs more than Neon's. |
| D5 | Does the cold line's price count one read or the turn's likely rounds? | **One read,** with the tooltip saying a turn that reads files makes more calls. A guess at rounds would be wrong more often than it helps. |
| D6 | Does "N processed" leave the bubble's face for the tooltip? | **Yes.** |
| D7 | The mid-room line in the picker shows only after a change. Should the bar always say that a tier is a separate cache? | **No.** It matters at the moment of the change. |

## Harder than its lean suggests

- **Decision 3 (per scope's model, folded into the pin).** "Per scope's
  model" has two readings. Does Economy belong to the Workshop's *choice of
  Neon*, so switching to Opus and back to Neon restores Economy? Or to the
  Workshop's scope, so it carries over to whatever model is picked next,
  where it may not be offered? The design assumes the first: the bar shows
  each model's own saved tier and level for that scope, and a model never
  inherits a tier it doesn't have. That needs a small map per scope, not
  two settings. It also widens #42: a pin, the "setting differs" note and
  the unpin confirm all now compare three things.
- **Decision 6 (retry at Standard).** The retry makes the cost of a turn
  uncertain at the moment of sending: the writer chose Economy and the
  cold line promised ≈ $0.23, and the turn can bill twice that. The
  bubble's line says so after the fact. That is the right trade for not
  losing a turn, but it should be a stated one.
- **Decision 4 (open-weight Economy).** Leaving it out is easy to draw but
  needs a rule for what "open-weight" means in code. The endpoint data
  carries a quantization field (`fp4`, `fp8`); "Economy is not offered
  where the discounted endpoint is a reduced-precision build" is a rule
  the data can answer, where "open-weight" is a hand-kept list.
- **Part B's bar itself** changes how the picker closes (D1). The note
  reads as an added row; it is a changed flow.

## Proposed styles

In the "PROPOSED: #47" block of
[`assets/price-speed-cache.html`](assets/price-speed-cache.html):

- **The picker** (`index.css`, shared by every surface): `.mb-choice` and
  its rows, `.mb-seg`, `.mb-seg-opt`, `.mb-choice-note`, `.mb-choice-done`,
  and the later `.mb-badge.tier`.
- **The Workshop** (`styles/workshop/shell.css`): `.pm-ws-model-tier`,
  `.pm-ws-foot-stat-cold`, `.has-cold-line`, `.pm-ws-turn-usage-line`,
  `.pm-ws-usage-*`, `.pm-ws-turn-fallback`, `.pm-ws-usage-tip`,
  `.pm-ws-turn-time`.

Plain flex, grid and `color-mix`, all already in these sheets.

## Revising the mockups

```bash
node .todo/features/feature-model-price-speed-and-cache/assets/render.js
```

It writes one PNG per frame at 1280px, and the picker, the header chip, the
cold line and the usage line at 880px and 520px too. `--sheets` adds a
full-page sheet per width, which `assets/.gitignore` keeps out of the
repository.
