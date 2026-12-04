# Feature #67: The Learner Widgets (Learner: English, Learner: The Storytelling Craft)

**Date Identified:** 2026-12-03 (the concepts date from the Conversation Widgets epic, 2026-07)
**Status:** Proposed as a Claude-side epic (Okey, 2026-12-03: "a good job for Fable and Opus… most of this work could happen on your side in parallel"). Large. Designs pulled from Claude Design into `docs/design/` (2026-12-03). L1–L5 open.
**Priority:** Medium
**Origin:** Okey, 2026-12-03, pointing at the two "coming soon" cards in the widget browser's Learners group: "the learners widgets. I think they'd be a good job for Fable and Opus, plus I think the designs kind of still exist in Claude Design."

## What exists

- **Two cards in the widget browser,** "coming soon": `learner-english` ("An explorable field guide to how English works — learn, inspect, practice, bring") and `learner-craft` ("An explorable textbook for storytelling technique"), in `shared/constants/workshopWidgets.ts`, ids in the `WorkshopWidgetId` union.
- **Two concept notes:** [Learner: English](../../epics/epic-conversation-widgets-2026-07-22/concepts/learner-english.md) and [Learner: Art of the Craft](../../epics/epic-conversation-widgets-2026-07-22/concepts/learner-art-of-the-craft.md). Each proposes the same smallest slice: one chapter across all four modes.
- **Two Claude Design spreads, now in the repo** (`docs/design/`):
  - `Prose Minion - Learner Storytelling Craft.html` (Spread 05: the shared Learner shell), with `pm-learner.css` and `pm-learner.js`;
  - `Prose Minion - Learner English.html` (Spread 06: the second pack on the same shell), with `pm-english.css` and `pm-english.js`;
  - both use `pm-controller.*`, since a lesson can draft a Prose Controller directive (`Prose Minion - Prose Controller.html`).

## What the designs already decide

The English spread answers its note's three promotion questions:

- **Reference philosophy:** a *labelled* mixture. Every pack entry carries an **authority rung** (rule, convention, house style, choice), and each rung states what breaking it costs, never a verdict. Disputed usage is labelled as disputed.
- **Parser uncertainty:** a state, not a number. A span is "parse certain" or "ambiguous", and ambiguous shows both readings written out, marked with a **?** in the text. The parser never picks.
- **Entrances:** both doors into one surface. The composer's Widgets door opens prefilled from the selection; a Learning door in the Workshop's chrome opens cold on the contents. One panel, one state.

Shared by both spreads:

- **Four modes:** Learn, Inspect, Practice, Bring to the room.
- **Browsing spends nothing.** No thread event before Bring.
- **One-shot commit:** a `widget:learner` thread artifact naming the pack and its version, the chapter, observations, the exercise and a question, under the shared ceiling, with a chip that reopens the lesson.
- **The model isn't the source of rules.** Definitions, taxonomies and exercises come from a versioned pack; the model explains and responds to this passage, tagged with the topic and pack version. No invented citations.
- **A lesson may draft a standing directive, never install it.** The Controller opens with Install unpressed.
- **Dialect isn't error.** Nothing on the surface edits the manuscript.

## Decisions (open)

| # | Question | Lean |
|---|---|---|
| L1 | Which ships first? | The shell with one Craft chapter (Scene, Summary, Show and Tell, with its prefilled launch into Show vs. Tell), then English's sentence architecture as the second pack: its spread is the test that the shell is a shell. |
| L2 | Where does the curriculum live? | Packaged with the extension, under `packages/core/resources/learner/<pack>/`, versioned and schema-checked by a test, like help. Never written by a model. |
| L3 | Is the Inspect parse deterministic? | Yes: the word-frequency tagger and the shared sentence rule (`proseSentenceSpans`), with ambiguity as a state. A model explains a span; it never decides one. |
| L4 | The Prose Controller isn't built. What does "draft a directive" do? | Leave the cross-link out until the Controller exists, or point it at an existing standing directive if one fits. Decided in the runway. |
| L5 | The Learning door in the Workshop's chrome | Lean: ship the Widgets door first; the Learning door follows once both packs have a second chapter (the English spread's own open question). |

## Completion criteria

- [ ] A runway and ADR (Fable) settle L1–L5 and the pack schema.
- [ ] The shell and one chapter work across the four modes, with Bring committing one artifact and a chip (tests).
- [ ] The second pack is content plus at most the shell changes its spread names (the authority rung).
- [ ] Help, `AGENTS.md`, and the widget browser's cards go live.

## Related files

- `packages/core/src/shared/constants/workshopWidgets.ts`, `shared/types/messages/workshop/widgets.ts`
- `packages/core/src/presentation/webview/components/workshop/widgets/` (the existing widgets' slices)
- `docs/design/README.md` (the design index)
- [Conversation Widgets concepts](../../epics/epic-conversation-widgets-2026-07-22/concepts/README.md)
