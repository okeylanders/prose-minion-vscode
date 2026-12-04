# A Persona Opens a Saved Session in a New Tab: On-screen Design

**Date:** 2026-12-04
**Status:** Design approved by Okey on 2026-12-04, as drawn, with each of its leans (Q1–Q3). No product code. A short note: the control is one more chip in the reply's footer row.
**Feature:** [README](README.md) (#70). O1–O5 are decided (Okey, 2026-12-04), and this design draws each as decided.
**Mockups:** [`assets/`](assets/), built on the webview's own stylesheets as they stand on `release/v2.18.0`.

## Summary

- **One chip in the reply's footer row,** where **Go to message** sits today: **Open "Session title" in a new tab**, and with a message, **· at this message**.
- **The writer presses it.** Nothing opens by itself (O1), and there is no confirmation, since no room is replaced.
- **Pressed, the chip keeps its place and focus** and reads "Opening "Session title"…".
- **The new tab opens on the message,** which takes focus. A session already open in another tab is shown there instead (O3).
- **Back in this tab,** the chip has a check and one line under the row says what happened.
- **A message that's gone:** the session opens at its end, and both tabs say why.
- **A session that's gone:** no tab opens, and the row says so.

![The control](assets/01-control.png)

## What the code does today

Read on `release/v2.18.0`.

| # | Finding |
|---|---|
| 1 | **Go to message** is a footer chip: `button.pm-ws-offer.pm-ws-go-to-message` in `WorkshopTurnFoot`, after the edit offers and the highlights group, before the widget chip. The new control is the same chip in the same place. A reply carries one go-to trailer, so it never has both. |
| 2 | A session's default name is long: "alice-ch3.md - The Rabbit's watch runs backward - Nov 4, 2026". The chip has to cut it short. |
| 3 | An edit-offer chip already shows waiting as a dashed border and a dot (`.pm-ws-offer-asked`, `.pm-ws-offer-dot`). Opening reuses both. |
| 4 | The Bookmarks screen's **Open at bookmark** replaces the room in the current tab, behind Open's confirmation. This control opens a tab, so it asks nothing. |
| 5 | The Workshop's toast is a pill fixed to the tab's bottom-right corner (`.pm-ws-toast`). The new tab uses it to say a message is gone. |
| 6 | A turn outside the window is reached by the Earlier Turns jump, which shows its own loading row and stops after three pages. The new tab lands the same way. |

## The control

![The control and its siblings](assets/02-control-and-siblings.png)

| The persona gave | The chip |
|---|---|
| A message in this conversation (`current@…`) | **Go to message**, as today |
| A saved session and a message | **Open "Session title" in a new tab · at this message** |
| A saved session alone (O5) | **Open "Session title" in a new tab** |

| Part | What it is |
|---|---|
| Icon | An arrow leaving a box, in the accent |
| Session title | In quotation marks, bold. Cut short with an ellipsis past 34 characters, and sooner in a narrow column. It is the only part that is cut. |
| "· at this message" | Muted, after the label |
| Tooltip and accessible name | "Open the saved session "{whole title}" in a new Workshop tab, at the message Jill pointed to" |

- **The row wraps.** Beside edit offers and a widget chip, the chips take the lines they need and the reaction corner stays at the right.
- **The reply's own prose says why.** The chip carries no excerpt of the message.

## States

### Opening

![Opening](assets/03-opening.png)

The chip keeps its place and focus, dashed, with "Opening "Session title"…". It stays focusable and does nothing if pressed again.

### After the press, in this tab

![After the press](assets/04-after-the-press.png)

| What happened | The line under the row |
|---|---|
| Opened in a new tab, on the message | Opened in a new tab, at the message. |
| Opened in a new tab, session alone | Opened in a new tab. |
| Already open in another tab (O3) | "Session title" was already open in another tab. That tab is showing the message. |
| The message is gone | The message is no longer in "Session title", so the session opened at its end. (amber, with the alert icon) |
| The session is the one in this tab | This is the session you're in. The message is shown above. (no tab opens; the thread scrolls) |

- **The chip's icon becomes a check.** Its words don't change, and pressing it again shows that tab again.
- **The line is a status, announced once.** The writer's focus is in the other tab by then, so the line is what they find on coming back.
- **Nothing here is saved.** The check and the line last while this tab stays open. After a reload the chip is ready again, and a press shows the tab that has the session.

### The new tab

![The new tab, on the message](assets/05-new-tab-at-the-message.png)

- **The saved session opens as any named session does,** with its own participant, excerpt and save state.
- **The message is scrolled to and takes focus.** A message outside the window loads through the Earlier Turns jump first.
- **A message too far back for the jump** (more than three pages) opens in the read-only preview, as a bookmark's jump does.
- **A split reply** lands on the reply's group, as Go to message does.

![The new tab when the message is gone](assets/06-new-tab-message-gone.png)

When the message is gone, the session opens at its end and a toast says: "The message you were sent to is no longer in this session, so it opened at the end."

### The session can't be opened

![It can't be opened](assets/07-cannot-open.png)

| Why | The line | The chip |
|---|---|---|
| The session no longer exists | This saved session no longer exists. | Stays focusable; does nothing |
| Being saved in another window | "Session title" is being saved in another window. Try again in a moment. | Ready |
| Left mid-save | "Session title" was left mid-save and needs recovery before it can open. Recover it from Browse all sessions. | Ready |
| Two files share the session's id | The Bookmarks screen's own line for a shared session id | Stays focusable; does nothing |

No tab opens in any of these.

### A reference that didn't check out

A reference the persona wasn't given, or one that doesn't resolve when the reply commits, is dropped (O4). The reply gets no chip. With [#71](../feature-helper-repairs-tool-calls/design.md) it gets that design's warning: "Jill's link to a saved session couldn't be shown: …".

## Narrow widths

![The full tab at 760px](assets/narrow-01-control-760.png)

In a 440px column the title is cut sooner and the reaction corner drops under the chip:

![A 440px column](assets/narrow-01-control-440.png)

## The theme check

![The frame's tokens swapped for a light set](assets/light-01-control.png)

The Workshop ships warm-dark only. This frame swaps the frame's tokens for a light set, to show the control reads no color of its own.

## Accessibility

- **A button with a whole name:** the session's full title and "in a new Workshop tab", so a screen reader hears where focus is about to go.
- **Opening keeps focus on the chip.** When the tab opens, VS Code moves focus to it, and there the message takes it.
- **A chip that can't act stays focusable,** with its line as its description (`aria-describedby`).
- **Not color alone.** Opened is a check; a problem is the alert icon and the words.
- **Tab order** is the footer row's: edit offers, highlights, this chip, the widget chip, then the reactions.

## On the leans

| # | Lean | If Okey flips it |
|---|---|---|
| O2 | The existing trailer, the reference deciding | No screen changes. It is a second trailer in the prompt and the codec. |
| O3 | A session open in another tab is shown there | Frame 4's second row goes. A second tab on one session isn't possible (ADR 2026-11-25), so the flip would be a refusal: "…is open in another tab." |
| O4 | Only references the persona received, and only what recall could read | No screen changes. Fewer or more replies get a chip. |
| O5 | A session without a message is allowed | Frame 2's third row goes, and every chip ends "· at this message". |

## Questions, decided

Okey, 2026-12-04: "these look good! approved!" The design is approved as drawn, so each lean below is the decision.

| # | Question | Decision, as drawn |
|---|---|---|
| Q1 | "at this message", or name the message ("at Wren's reply, Nov 4")? | **"at this message", as the note has it.** Naming it tells the writer where they'll land, and the host already read the turn to check it. Frame 2's last row shows it. If yes: every chip's last words change, and nothing else. |
| Q2 | Does the chip say beforehand that the session is open in another tab? | **No. It says so after the press.** Keeping it true beforehand means every tab hears of every other tab's opens and closes. If yes: frame 1's chip would read "Show "Session title" in its tab". |
| Q3 | Is the check and its line kept across a reload? | **No.** It's what this tab did, not something about the session. |

## What the mockups are

- `assets/open-session.css` holds the proposed rules, then the page around the frames.
- `assets/open-session.html` links the product's stylesheets, then that file, and builds the frames.
- `assets/render.js` renders one PNG per state at 2x. `--sheet` adds a full-page sheet, which git ignores.
- Frames 1, 5 and 6 are the full tab at 1240px. The rest are the thread's column alone.
- The PNGs were rendered against `release/v2.18.0`'s stylesheets, which have Go to message. The text is *Alice*.
