# Draft Edit in a Workshop reply

Playwright drove the production `WorkshopTurnBubble`, `WorkshopDraftEditCard`, shared buttons and `useWorkshopDraftEdit` in Chromium. The fixture mounts one reply in a full-tab frame with the Workshop styles. A local message port supplies invented Alice turns, prices, run state and results. These captures exercise the renderer. The extension host and live provider checks remain in the [live pass](../../../../.todo/epics/epic-workshop-draft-edit-runs-2026-12-15/live-pass.md).

| Width and pass | Warm dark | Follow a light editor |
|---|---|---|
| 760 px · Craft Flags | [Whole file](dark-760-whole.png) · [Counts](dark-760-counts.png) | [Whole file](light-760-whole.png) · [Excerpt](light-760-lines.png) · [Stop](light-760-running.png) |
| 1240 px · Proofread and Flag | [Whole file](dark-1240-whole.png) · [Counts](dark-1240-counts.png) | [Whole file](light-1240-whole.png) · [Excerpt](light-1240-lines.png) · [Stop](light-1240-running.png) |

In each theme and width, Arrow Right selected the excerpt, Tab focused Run and Enter started it. Craft Flags read the chapter for context, while Proofread priced the excerpt alone. The light examples reached Stop and the dark examples received counts. The script checked horizontal overflow, the accessible Run label and the absence of a second Run after the result.
