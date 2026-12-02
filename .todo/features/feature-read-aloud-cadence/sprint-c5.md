# C5 · Release review fixes

All five planned sidebar sprints merged into the epic. This follow-up addresses the four P2 findings against the integrated sidebar in [release PR #355](https://github.com/okeylanders/prose-minion-vscode/pull/355). [Review report](../../../docs/pr-reviews/2026-12-02-pr-355-astra-6660fe18.md)

| Finding | Completion criterion |
| --- | --- |
| Active File preview | Moving the caret in a large file leaves its body unread. Pressing Measure still applies the source limit and reports the observed size. Verify the host preview and measurement paths. |
| Pronunciation write and refresh | A successful save or removal stays committed if remeasurement fails, is refused or is superseded. Retire the edit handle and show the writer when to measure again. Cover both operations and verify that a retry cannot repeat the write. |
| Earlier readings | If an edit changes the measured evidence for the same passage, preserve the paid reading, mark it as earlier and turn off sentence and claim links in both directions. Verify that an identical remeasurement keeps the links. |
| Edits during Listen | Guard pronunciation saves and removals while a paid call is running. Verify the UI controls, host admission and provider call count after dispatch. |

Run the complete tests, lint, typecheck and production build before merging into the epic. Check the shipping VSIX and repeat the evidence against its bundled webview. Report each disposition on the release PR and obtain the independent reviewer’s approval on the updated head.
