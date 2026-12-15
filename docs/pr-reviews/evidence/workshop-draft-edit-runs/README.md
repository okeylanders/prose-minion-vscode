# Draft Edit in a Workshop reply

Playwright drove the production `WorkshopTurnBubble`, `WorkshopDraftEditCard`, shared buttons and `useWorkshopDraftEdit` in Chromium. The fixture mounts one reply in a full-tab frame with the Workshop styles. A local message port supplies invented Alice turns, prices, run state and results. These captures exercise the renderer. The extension host and live provider checks remain in the [live pass](../../../../.todo/epics/epic-workshop-draft-edit-runs-2026-12-15/live-pass.md).

| Width and pass | Warm dark | Follow a light editor |
|---|---|---|
| 760 px · Craft Flags | [Whole file](dark-760-whole.png) · [Preparing](dark-760-preparing.png) · [Counts](dark-760-counts.png) | [Whole file](light-760-whole.png) · [Excerpt](light-760-lines.png) · [Stop](light-760-running.png) |
| 1240 px · Proofread and Flag | [Whole file](dark-1240-whole.png) · [Preparing](dark-1240-preparing.png) · [Counts](dark-1240-counts.png) | [Whole file](light-1240-whole.png) · [Excerpt](light-1240-lines.png) · [Stop](light-1240-running.png) |

In each theme and width, Arrow Right selected the excerpt, Tab focused Run and Enter started it. Craft Flags read the chapter for context, while Proofread priced the excerpt alone. Stop was available during preparation and after dispatch. Only the dispatched card offered to let the writer close Workshop. The light examples exercised Stop and the dark examples received counts. Proofread shows a reported charge of $0.0031. The script checked horizontal overflow, the accessible Run label and the absence of a second Run after the result.
