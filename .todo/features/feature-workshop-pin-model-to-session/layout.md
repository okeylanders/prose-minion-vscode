# The Workshop's Header and Composer Footer: Layout

**Date:** 2026-11-29
**Status:** Design proposed, for Okey's review. No product code.
**Origin:** Okey's marked-up screenshot, 2026-11-28: "the Workshop tab is
getting crowded." Filed with #42 because [the model pin](design.md) lives in
the header this reworks.
**Mockups:** [`assets/layout.html`](assets/layout.html), built on the
webview's own stylesheets.

## Summary

- **The header keeps four things:** the participant, the session, its save
  state, and the model chip with its pin.
- **The line under the composer becomes a footer.** The cache clock sits at
  its left, the Enter hint stays in the middle, and the token count and the
  OpenRouter balance sit at its right.
- **"Window tokens" becomes "Tokens Processed",** with a tooltip that says
  what it counts and what it doesn't.
- **"Include selected text" moves beside the + button,** where the cache
  clock was.
- **When the composer is narrow, the hint yields first,** then the footer
  takes two rows. Nothing goes behind a disclosure.

Before:

![Before, 1280px](assets/layout-1-before-1280.png)

After:

![After, 1280px](assets/layout-2-after-1280.png)

## What moves

| Item | Today | Proposed |
|---|---|---|
| Participant chip (Jill) | Header | Header, unchanged |
| Session chip and "Saved" | Header | Header. The name gets more room: 320px, from 180px. |
| Model chip | Header | Header, with the pin joined to it ([design.md](design.md)) |
| "Window tokens 215,675" | Header | Footer, right. Renamed **Tokens Processed**. |
| "● OpenRouter $ 9.90" | Header | Footer, right, after the token count |
| "Est. Cache Time Remaining: 30 min" | Composer row, centered | Footer, left |
| "Include selected text" | Composer row, after the clock | Composer row, directly after + |
| Expression chip, Widgets, Tools, Send | Composer row, right | Unchanged |
| "Enter to send · Shift+Enter for a new line" | Its own line, centered | Footer, middle |

The header's row goes from six things to four. The composer's row goes from
seven to six, and its one centered item is gone, so the row reads as two
groups: what rides with the message at the left, how it is sent at the
right.

## The header

```
[ Jill ] [ Chapter 1 · Polish pass, second read of the fall ⌄ ] ● Saved [ GPT-5.6 Terra ⌄ ][ 📌 Pin ]
```

- **Order and focus order:** participant, session, model chip, pin. "Saved"
  is a status, not a control, and takes no focus.
- **Words and accessible names are unchanged** for the participant and the
  session. The model chip's and the pin's are in
  [design.md](design.md), "The control".
- **The session's name is cut at 320px** on a wide header (180px today),
  240px at 1100px and below, and 150px at 520px and below. Its full name
  stays in its tooltip, as today.

### The pin's states in the roomier header

![Pin states](assets/layout-4-pin-states-1280.png)

- **Pinned, the setting differs:** the note ("Workshop setting: Claude
  Sonnet 5") sits under the chip, right-aligned to it. With the token and
  balance chips gone, the chip is the row's last item, so the note lines up
  with the header's edge and nothing stands beside it.
- **Unavailable:** the amber chip and "Not available" sit the same way. The
  banner and the refused send are as [design.md](design.md) draws them.
- **Pinned, the setting matches:** no note, as before.

Nothing about the pin's words, names or behavior changes.

## The composer row

```
[ + ] [ ○ Include selected text ]                [ ◇ Balanced · AMPLIFIED ] [ Widgets ] [ Tools ] [ Send ]
```

- **Focus order:** the message box, +, Include selected text, the
  expression chip, Widgets, Tools, Send. This is today's order with the
  clock removed. The clock took no focus, so nothing shifts for a keyboard.
- **"Include selected text" keeps its words, its switch role and its
  tooltips.** Only its place changes.
- **"Add excerpt"**, when the room offers it, keeps its place after the
  toggle.

## The footer

```
🕑 Est. Cache Time Remaining: 30 min      Enter to send · Shift+Enter for a new line      Tokens Processed 215,675   ● OpenRouter $ 9.90
```

Three groups on the hint's line, in this order in the page and for focus:

| # | Item | Visible words | Accessible name | Description (its tooltip) |
|---|---|---|---|---|
| 1 | Cache clock | Est. Cache Time Remaining: 30 min | The same words | Today's `title` text, unchanged: whose window it is, and that it is an estimate. A Meta model's caveat joins it. |
| 2 | Hint | Enter to send · Shift+Enter for a new line | Not a control. It becomes the message box's `aria-describedby`. | None |
| 3 | Token count | Tokens Processed 215,675 | Tokens Processed: 215,675 | See below |
| 4 | Balance | ● OpenRouter $ 9.90 | OpenRouter balance: $9.90 | Today's `title` text, unchanged: credits remaining, and the last request's price in this window |

- **Each of the three status items is a button** that changes nothing. It
  exists to take focus and show its tooltip. Pressing it keeps the tooltip
  open until Escape, a second press or focus leaving, so touch and
  screen-magnifier users can read it.
- **The tooltip is real text,** `role="tooltip"`, tied to its item with
  `aria-describedby`. It isn't a `title`. It shows on hover and on keyboard
  focus, the pointer can move onto it, and Escape dismisses it.
- **The clock keeps its accent color** and dims when the window has
  elapsed, as today. With no estimate it isn't drawn, and the left side is
  empty.
- **The footer is quiet:** 11px, the hint's size, in the dim text color,
  with the figures one step brighter.
- **The count is not a live region.** It changes on every request and would
  talk over the reply.

![No estimate, and a Meta model](assets/layout-5-footer-variants-1280.png)

## "Tokens Processed" and its tooltip

![Tooltip](assets/layout-3-tokens-tooltip-1280.png)

**What the counter counts.** I checked: it is
`AIResourceManager.windowTokenUsage()`, from the one manager the
composition root builds per VS Code window. So it covers every request
Prose Minion makes in that window: every Workshop tab, the Lightbox, and
the sidebar's tools. It is a running total of prompt and completion tokens,
and it can be reset from the sidebar's token widget. It is not this room's
total, not the cache, and not the context.

**The final wording:**

> Total tokens processed by every Prose Minion request in this VS Code
> window, across all turns, tabs and tools. It isn't what's cached, and it
> isn't this room's context.
>
> Prompt 201,330 · completion 14,345. Retained history is counted again
> each time it is sent.

- The first paragraph is the explanation Okey asked for.
- The second keeps what today's `title` says (the prompt and completion
  split, and why the number grows faster than the conversation), in plainer
  words.
- **Accessible name:** "Tokens Processed: 215,675".
  **Accessible description:** the tooltip's text, both paragraphs.

## Wide and narrow

The footer answers to **the composer's own width**, not the tab's, through
a container query on `.pm-ws-composer-wrap`. The rail can be open, a strip
or an overlay at the same tab width, so the tab's width doesn't say how
much room the composer has.

| Composer's width | What happens | Why |
|---|---|---|
| Wider than 1100px | Everything on one line. A Meta model's caveat ("Meta does not guarantee the cache window.") shows beside the clock. | There is room. |
| 1100px to 820px | The Meta caveat leaves the line. It stays in the clock's tooltip and description. | It is a caveat on an estimate, read once. |
| 820px to 480px | **The hint yields.** The clock sits at the left, the count and balance at the right. | The hint is learn-once chrome; the other three are live figures. It stays the message box's description, so a screen reader still hears it. |
| Narrower than 480px | **Two rows:** the clock, then the count and balance, left-aligned. | Each is short and glanceable. A disclosure would add a control to save one 16px row. |

Tab by tab:

| Tab width | Rail | Composer | Header | Footer |
|---|---|---|---|---|
| 1280px | Open (372px) | 844px | One row. | One line, with the hint. |
| 880px | A strip (52px) | 764px | Stacked (the 1100px rule). The four actions fit one row, right-aligned. Today they take two. | Clock left, count and balance right. No hint. |
| 520px | A strip | 404px | Actions on two rows, left-aligned: participant, session and Saved; then the model and its pin. Today they take three. | Two rows. |

880px:

![After, 880px](assets/layout-2-after-880.png)

520px:

![After, 520px](assets/layout-2-after-520.png)

The before images at these widths are
[`layout-1-before-880.png`](assets/layout-1-before-880.png) and
[`layout-1-before-520.png`](assets/layout-1-before-520.png). The tooltip at
each is [`880`](assets/layout-3-tokens-tooltip-880.png) and
[`520`](assets/layout-3-tokens-tooltip-520.png): below 480px it opens from
the item's left edge and is never wider than the composer.

**Found on the way, not part of this change:** at 520px the composer row's
right group (expression chip, Widgets, Tools, Send) doesn't wrap, and Send
is pushed past the composer's edge. It does this today; the before image
shows it. Letting that group wrap fixes it. I've left it out of the
proposed rules so this change stays what Okey asked for. (See L5.)

## What this touches in the code

For whoever builds it:

- **`FullTabHeaderStatus` is shared with the Lightbox.** It draws the model
  chip, the token count and the balance as one fragment. The Workshop would
  stop taking the last two from it and draw them in its footer. The
  Lightbox's header is unchanged unless Okey wants the rename there too.
  (See L1.)
- **The footer is the Workshop composer's,** in `WorkshopComposer`, where
  `.pm-ws-composer-hint` is today. `WorkshopCacheIndicator` moves into it.
- **Container queries** are new to these sheets. They arrived in Chromium
  105, under the 114 floor. `webviewCssFloor.test.ts` should be checked for
  how it reads `@container` and `cqw` before the rules land.
- **The proposed rules** are in the "PROPOSED: the layout" block of
  [`assets/layout.html`](assets/layout.html): `.pm-ws-composer-foot`,
  `.pm-ws-foot-left`, `-right`, `.pm-ws-foot-stat`, `.pm-ws-foot-tip`,
  `.pm-ws-foot-note` and `.pm-ws-header-roomy`.
- **The help reference** names "Window tokens" where it explains the
  header. It changes with the rename.

## Decisions (Okey, 2026-11-29: the recommendations, taken)

| # | Question | Decision |
|---|---|---|
| L1 | Is the rename the Workshop's only, or everywhere the counter shows (the Lightbox's header, the sidebar's token widget)? | **Everywhere.** It is one counter; two names for it would suggest two numbers. The Lightbox keeps it in its header, where it isn't crowded. |
| L2 | The hint is hidden below an 820px composer. Is that all right? | **Yes.** It is learn-once, and it stays the message box's description. If you'd rather keep it, the alternative is a second footer row at that width. |
| L3 | Should the token count say "this window" on its face, for example "Tokens Processed (window) 215,675"? | **No.** The tooltip says it, and the label stays short. |
| L4 | Should the count show this room's total, with the window's total in the tooltip? | **Not in this change.** It is the better number for a footer under one room's composer, but the host has no per-room total today. Worth its own note. |
| L5 | Fix the Send button running off the composer at 520px while here? | **Yes, as a separate small fix:** let the right group wrap. |
| L6 | The footer's items become focusable to show their tooltips: three more Tab stops after Send. Acceptable? | **Yes.** They come last, after Send, so they never sit between the message box and sending. |

## Revising the mockups

```bash
node .todo/features/feature-workshop-pin-model-to-session/assets/render.js
```

It writes the layout frames as `layout-<n>-<name>-<width>.png`: all five at
1280px, and the before, the after and the tooltip at 880px and 520px. The
page has no side padding, so each frame is exactly as wide as the viewport
and the composer's container query sees what a real tab would give it.
