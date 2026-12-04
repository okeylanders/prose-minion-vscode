# A Dropped Trailer's Warning in the Thread: On-screen Design

**Date:** 2026-12-04
**Status:** Design approved by Okey on 2026-12-04, as drawn, with each of its leans (Q1–Q4). No product code. It covers slice 1 of the feature: the warning, Try again and Dismiss. Slices 2 and 3 change nothing the writer sees.
**Feature:** [README](README.md) (#71). H1a, H1b, the warning's shape and H2–H10 are decided (Okey, 2026-12-04), and this design draws each as decided.
**Mockups:** [`assets/`](assets/), built on the webview's own stylesheets as they stand on `release/v2.18.0`.

## Summary

- **A warning under the reply, centered,** shaped like the thread's other host lines: one sentence in the host's words, **Try again** and **Dismiss**.
- **A reply that was only the dropped request reads "Replied without a message."** (H7), with the warning under it.
- **Try again keeps its place and focus while Jill is asked.** Nothing new draws until she says something.
- **An answer that is the request alone puts its card in the original bubble.** The ask and the retry don't draw.
- **An answer with prose draws a request line and a new bubble,** as any reply.
- **Dropped again, the warning comes back** with the new reason. Each press is one attempt.
- **Dismiss only** once the writer has sent something else, or when the kind is turned off.
- **Dismissed, the warning is gone.** Jill isn't told.

![The warning](assets/01-warning.png)

## What the code does today

Read on `release/v2.18.0`.

| # | Finding |
|---|---|
| 1 | The recorded reasons' phrases are written for the persona: "the message is no longer visible to you", "you did not receive that link in a search result" (`workshopTrailerOutcomeWords.ts`). The writer's warning needs its own phrase per reason. A second `Record` over the same reasons keeps the rule that a reason with no phrase doesn't compile. |
| 2 | The note's example names the bad group ("drafts" isn't one of your context groups). The record holds counts and closed reasons only, never a name a model wrote (ADR 2026-11-17 D14). The warning as drawn says "it named a group that isn't one of your context groups" (Q1). |
| 3 | The thread's centered host lines are `.pm-ws-revision-divider` and `.pm-ws-memory-receipt`: text between two rules. The warning takes that shape, held to the bubble's 860px so it sits under its reply in a wide tab. |
| 4 | A press with nothing typed already draws as a divider line with a link back, "That reply ↑" (`WorkshopEditOfferRequestLine`). The retry's ask uses it when the answer has prose. |
| 5 | A reply still streaming never shows a trailer (`stripWorkshopReplyTrailersForStreaming`). So a retry that answers with the request alone streams nothing, and the pending state has no bubble to draw. |
| 6 | The paid-search card's buttons use `.settings-button`, which reads `--pm-primary*`. The full tab didn't define them when this was drawn; lane D1 added them ([#398](https://github.com/okeylanders/prose-minion-vscode/pull/398), [tech debt](../../archive/tech-debt/2026-12-03-workshop-card-buttons-without-primary-tokens.md)). The mockups assume the sidebar's mapping: the accent, white text, the lighter accent on hover. |

## The warning

| Part | What it is |
|---|---|
| Place | Directly under the reply, 12px below it. Under the last part of a split reply. |
| Shape | A bordered line, amber-tinted, centered between two rules. At 620px and below the rules go and the buttons take their own line. |
| Mark | The alert icon, in amber. |
| Sentence | Who and what in bold, then why: "**Jill's passage search couldn't run:** it named a group that isn't one of your context groups." |
| Second line | Only where the sentence needs one (see Dismiss only). |
| **Try again** | The full tab's primary button, on `--pm-primary`, `--pm-primary-text` and `--pm-primary-hover`. |
| **Dismiss** | The full tab's secondary button. |

- **One warning per reply.** A reply that dropped several requests lists them, and one Try again asks for all of them.
- **Counts come first** when a reply dropped some and kept others: "2 of Jill's 3 suggested edits couldn't be shown".
- **Reactions never warn** (H8).

### What it says

![What it says, by kind](assets/02-what-it-says.png)

| Kind | Sentence opens |
|---|---|
| Passage search | Jill's passage search couldn't run: |
| Category search | Jill's category search couldn't run: |
| File edits | Jill's suggested edit couldn't be shown: |
| Memory note | Jill's memory note couldn't be shown: (a change to one: "Jill's change to a memory note…") |
| Context paths | Jill's context-path suggestion couldn't be shown: |
| To-do | Jill's to-do change wasn't made: |
| Message link | Jill's link to a message couldn't be shown: |
| Highlights | Jill's highlights couldn't be placed: |
| Several kinds | Two requests in Jill's reply didn't go through: (then a line each) |

The reasons, in the writer's words. These are the ones drawn; every recorded reason gets one.

| Reason | Words |
|---|---|
| `malformed`, and a misspelled tag (H10) | the request wasn't written in a form Prose Minion can read |
| `unknown-group` | it named a group that isn't one of your context groups |
| `unknown-file` | it named a file that isn't in the group it named |
| `no-excerpt` | it named the excerpt, and this conversation has none |
| `oversized` | it was too long |
| `duplicate` | it repeated another in the same reply |
| `find-not-found` | the text it meant to change isn't in the note |
| `nothing-kept` | none of its patterns was safe and found a file |
| `todo-not-open` | the to-do it named isn't open |
| `turn-not-found` | the message is no longer here |
| `off` | suggested file edits are turned off (and the same for each kind's own setting) |

- **"It" is always the request,** never the persona. No sentence names anyone by pronoun.
- **No sentence holds a title, a quote, a path or a name a model wrote.**

## States

### Try again, pending

![Pending](assets/03-try-again-pending.png)

- **The button stays where it is, focused,** and reads "Asking Jill again…". Dismiss waits beside it. Both stay focusable.
- **Nothing else draws** until the answer arrives. A request alone streams nothing (finding 5).
- **If Jill starts writing prose,** the request line and her streaming bubble appear then.
- **Stop is the composer's Stop,** as for any run. A stopped retry leaves the warning as it was, Try again included.

### The retry answered with the request alone

![The card lands in the original bubble](assets/04-retry-landed-in-the-bubble.png)

- **The card lands in the reply that asked for it,** where it would have been. The warning goes.
- **The ask and the retry don't draw.** They are still their own turns in the ledger (the note's rule).
- **Focus moves to the card,** not to its Run: Run spends money, and Enter shouldn't press it by accident.
- **Announced once:** "Jill's passage search is ready, under the reply."
- **The reply's usage line counts the retry** (6,204 becomes 9,870 processed here), since the retry's own bubble isn't there to say it (Q2).

### The retry answered with prose

![A request line, then a new bubble](assets/05-retry-with-prose.png)

- **A request line:** "Asked Jill to send the passage search again." with **That reply ↑** back to the original.
- **Then Jill's new bubble,** with its card. The warning under the original goes.

### Dropped again

![Dropped again](assets/06-dropped-again.png)

| The retry was | The warning |
|---|---|
| The request alone | Comes back under the original reply: "**Jill tried again, and the passage search still couldn't run:** …" |
| Prose and the request | Sits under the new bubble, worded as a first warning |

- **Try again is offered again.** There is no automatic retry and no count of presses.
- **Focus stays on Try again** when the warning comes back in the same place.

### Dismiss only

![Dismiss only](assets/07-dismiss-only.png)

| When | Second line | Buttons |
|---|---|---|
| The writer has sent something else (H9) | Jill was told with your next message. | **Dismiss** |
| The kind is turned off | Turn them on under Conversation behavior, then ask Jill again. | **Dismiss** |
| The persona has left the room | Jill isn't in this conversation now. | **Dismiss** |

- **A send takes Try again away at once.** If a retry is running, the send waits for it, as a send waits for any run.
- **Helper repair turned off** (H6) changes nothing here. Try again still asks Jill, with the reason and the host's nearest names, and without the helper's corrected request.

### Dismissed

![Dismissed](assets/08-dismissed.png)

- **The warning is removed** and focus moves to the reply.
- **Nothing is left behind,** and there is no Undo (Q4).
- **A Rewind that removes a retry's answer** brings the warning back, since it's derived from the reply's outcomes. A dismissed one stays dismissed.

## Narrow widths

![The full tab at 760px](assets/narrow-01-warning-760.png)

At 760px the rail is a strip and the warning keeps its rules. In a 440px column the rules go and the buttons sit under the sentence:

![A 440px column](assets/narrow-01-warning-440.png)

## The theme check

![The frame's tokens swapped for a light set](assets/light-01-warning.png)

The Workshop ships warm-dark only. This frame swaps the frame's tokens for a light set, to show the warning reads no color of its own.

## Accessibility

- **A group named for what happened:** "A request in Jill's reply didn't go through".
- **The sentence is a status, announced once** when the reply settles. It isn't an alert: it arrives with the reply, and the reply is what the writer is reading.
- **Button names carry the persona:** "Try again: ask Jill to send it again", "Dismiss".
- **Tab order:** the reply's actions, its footer, then the warning's Try again and Dismiss.
- **Not color alone.** The icon and the words carry the warning; amber only tints it.
- **Focus never drops to the page.** Pending keeps it on the button; a landed card takes it; Dismiss hands it to the reply.

## On the leans

| # | Lean | If Okey flips it |
|---|---|---|
| H7 | The bubble names only what landed | Frame 2's first bubble would read "Asked for a passage search." above a warning that says it couldn't run. |
| H8 | Every kind but reactions warns | Frame 2 loses rows. Nothing else changes. |
| H9 | No Try again once the room has moved on | Frame 7's first warning keeps Try again, and frame 4's card could land far up the thread. |
| H10 | A misspelled tag counts as a drop | Frame 2's second row never appears; that reply shows nothing, as today. |
| H2–H6 | The helper's part | No screen changes. H3 leaves room for a confidence-scored automatic send later; the warning doesn't depend on who starts the retry, so frames 3 to 6 would serve it unchanged. |

## Questions, decided

Okey, 2026-12-04: "these look good! approved!" The design is approved as drawn, so each lean below is the decision.

| # | Question | Decision, as drawn |
|---|---|---|
| Q1 | Does the warning name the bad group or file ("drafts")? | **No. Fixed words only.** Naming it means the outcome record carries a name a model wrote, which ADR 2026-11-17 D14 rules out. If yes: the sentences in frames 1, 2, 3, 6 and 7 change, and D14 is amended. |
| Q2 | Does a hidden retry's usage count in the original bubble's usage line? | **Yes.** Otherwise the tokens are spent and shown nowhere. |
| Q3 | Where does "Rewind to here" cut on a bubble that holds a retry's card? | **After the retry's answer,** so the bubble keeps what it shows. Cutting between the reply and its retry would take the card out of the bubble the writer rewound to. |
| Q4 | Does Dismiss leave a mark, or offer Undo? | **Neither.** The reply's own words are still there to read. |

## What the mockups are

- `assets/trailer-warning.css` holds the assumed button tokens, the proposed rules, then the page around the frames.
- `assets/trailer-warning.html` links the product's stylesheets, then that file, and builds the frames.
- `assets/render.js` renders one PNG per state at 2x. `--sheet` adds a full-page sheet, which git ignores.
- Frame 1 is the full tab at 1240px. Frames 2 to 8 are the thread's column alone.
- The PNGs were rendered against `release/v2.18.0`'s stylesheets. The text is *Alice*.
