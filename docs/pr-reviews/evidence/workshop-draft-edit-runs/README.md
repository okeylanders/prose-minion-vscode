# Draft Edit in a Workshop reply

Playwright drove the production `WorkshopTurnBubble`, `WorkshopDraftEditCard`, shared buttons and `useWorkshopDraftEdit` in Chromium. The fixture mounts one reply in a full-tab frame with the Workshop styles. A local message port supplies invented Alice turns, prices, run state and results. These captures exercise the renderer. The extension host and live provider checks remain in the [live pass](../../../../.todo/epics/epic-workshop-draft-edit-runs-2026-12-15/live-pass.md).

| Width and pass | Warm dark | Follow a light editor |
|---|---|---|
| 760 px · Craft Flags | [Whole file](dark-760-whole.png) · [Preparing](dark-760-preparing.png) · [Counts](dark-760-counts.png) | [Whole file](light-760-whole.png) · [Excerpt](light-760-lines.png) · [Stop](light-760-running.png) |
| 1240 px · Proofread and Flag | [Whole file](dark-1240-whole.png) · [Preparing](dark-1240-preparing.png) · [Counts](dark-1240-counts.png) | [Whole file](light-1240-whole.png) · [Excerpt](light-1240-lines.png) · [Stop](light-1240-running.png) |

In each theme and width, Arrow Right selected the excerpt, Tab focused Run and Enter started it. Craft Flags read the chapter for context, while Proofread priced the excerpt alone. Stop was available during preparation and after dispatch. Only the dispatched card offered to let the writer close Workshop. The light examples exercised Stop and the dark examples received counts. Proofread shows a reported charge of $0.0031. The script checked horizontal overflow, the accessible Run label and the absence of a second Run after the result.

## Cancel after Workshop closes

[Native notification in VS Code 1.148.0 on Linux x64](linux-detached-cancel.png)

An isolated Extension Development Host ran the Workshop handler, paid slot, priced starter and editor adapters in a disposable workspace. A local test extension supplied the command's cancellable progress adapter, synthetic replies, file authority and a checkpoint. No provider received a request.

After Proofread dispatched, the test closed the paid slot and disposed the handler. The other editor kept focus. The screenshot shows the **Cancel** button still available for the intended file. Clicking it delivered one native cancellation, stopped the held call, left zero new flags and sent zero late room messages. Neither file changed or saved.

This check exercised the native notification with the handler disposed directly. Keep the integrated tab, persisted room and live provider checks on the live pass.
