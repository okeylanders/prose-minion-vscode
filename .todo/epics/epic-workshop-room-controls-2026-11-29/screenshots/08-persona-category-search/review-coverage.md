# Category Search coverage

These Chromium captures show the sidebar report rendered by the production webview. Workshop’s **Open report** uses the same Markdown formatter. Both bundles received the same synthetic result for each comparison.

| Search result | Before | After |
| --- | --- | --- |
| Preflight refused every batch | [Report](review-before-unsent.png) | [Report](review-after-unsent.png) |
| One 400-candidate batch completed and the final candidate was unsent | [Report](review-before-mixed.png) | [Report](review-after-mixed.png) |

The service tests produce both results with a controlled engine, assert the reported coverage, and check the all-batches-completed case.
