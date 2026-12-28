# Saved reports in the Assistant sidebar

Select **Saved reports (3)** beside the excerpt source. With no excerpt source, the label names the active editor file. A whole file chosen through **Choose file** has the same button over the excerpt. The list opens over the Assistant.

| State | 300 px dark | 300 px light | 440 px dark | 440 px light |
| --- | --- | --- | --- | --- |
| Selected lines | [View](entry-dark-300.png) | [View](entry-light-300.png) | [View](entry-dark-440.png) | [View](entry-light-440.png) |
| Active file after Clear | [View](active-dark-300.png) | [View](active-light-300.png) | [View](active-dark-440.png) | [View](active-light-440.png) |
| Whole file | [View](whole-dark-300.png) | [View](whole-light-300.png) | [View](whole-dark-440.png) | [View](whole-light-440.png) |
| Whole file, after a restart | [View](whole-restarted-dark-300.png) | [View](whole-restarted-light-300.png) | [View](whole-restarted-dark-440.png) | [View](whole-restarted-light-440.png) |
| Newest per tool | [View](latest-dark-300.png) | [View](latest-light-300.png) | [View](latest-dark-440.png) | [View](latest-light-440.png) |
| All versions | [View](all-dark-300.png) | [View](all-light-300.png) | [View](all-dark-440.png) | [View](all-light-440.png) |
| Open | [View](open-dark-300.png) | [View](open-light-300.png) | [View](open-dark-440.png) | [View](open-light-440.png) |
| Open, scrolled, after Save a copy | [View](open-saved-dark-300.png) | [View](open-saved-light-300.png) | [View](open-saved-dark-440.png) | [View](open-saved-light-440.png) |
| Delete confirmation | [View](delete-dark-300.png) | [View](delete-light-300.png) | [View](delete-dark-440.png) | [View](delete-light-440.png) |
| Session only and unsaved input | [View](session-dark-300.png) | [View](session-light-300.png) | [View](session-dark-440.png) | [View](session-light-440.png) |
| Automatic saving off, whole file | [View](saving-off-whole-dark-300.png) | [View](saving-off-whole-light-300.png) | [View](saving-off-whole-dark-440.png) | [View](saving-off-whole-light-440.png) |
| Automatic saving off, active file | [View](saving-off-active-dark-300.png) | [View](saving-off-active-light-300.png) | [View](saving-off-active-dark-440.png) | [View](saving-off-active-light-440.png) |

## Reproduce

Run from the repository root with Playwright available to Node and Chromium installed. Set `CHROMIUM_BIN` for a system browser. Set `WEBVIEW_BUNDLE` to test a bundle built elsewhere. The optional final argument selects the capture directory.

```sh
npm run build
node docs/pr-reviews/evidence/saved-reports/sidebar.cjs
```

[The harness](sidebar.cjs) loads the production webview bundle with an invented Alice excerpt, local VS Code colors and simulated host replies. It drives the real picker, filters and dialogs. Newest per tool shows two of three versions. All versions shows three. The checks cover focus in both Tab directions, focus after refresh, Escape from a snapshot and a confirmation, Cancel, one confirmed delete and a count of two on returning to the opener. Only a `source` request for an excerpt names its file, in `excerptUri` ([D5a](../../../adr/2026-12-15-saved-reports.md)). No other saved reports request may carry an absolute URI or a file path. The last two rows were captured on 2026-12-24. The two **Open** rows were captured on 2026-12-28, when an opened report began to draw its Markdown and gained Copy and Save (D5c): the harness checks that no raw Markdown shows, that the buttons hold still while the report scrolls, and what each one posts.

The 300 px captures also show the existing title and OpenRouter status touching above the sidebar tabs. The report controls wrap inside the available width. Storage and extension dispatch have separate automated tests. The [Extension Development Host pass](../../../../.todo/epics/epic-saved-reports-2026-12-15/live-pass.md) covers a running VS Code window.
