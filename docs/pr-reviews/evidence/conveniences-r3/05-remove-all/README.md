# Remove all context in a fresh room

The fixture starts with three context files and a single project pin. The webview offers one confirmation and displays the host's success message after the context pills clear.

| Host and width | Context | Confirmation | Cleared |
|---|---|---|---|
| Dark, 300 px | [Three files](context-dark-300.png) | [Confirm](confirm-dark-300.png) | [Result](cleared-dark-300.png) |
| Light, 300 px | [Three files](context-light-300.png) | [Confirm](confirm-light-300.png) | [Result](cleared-light-300.png) |
| Dark, 440 px | [Three files](context-dark-440.png) | [Confirm](confirm-dark-440.png) | [Result](cleared-dark-440.png) |
| Light, 440 px | [Three files](context-light-440.png) | [Confirm](confirm-light-440.png) | [Result](cleared-light-440.png) |

Run `node docs/pr-reviews/evidence/conveniences-r3/05-remove-all.js [webview.js]`. In each Workshop host theme the harness cancels once, confirms once, and checks the single bulk request's room revision, confirmed context revision and request ID. It supplies the matching host result and verifies that a room with messages and standing context hides Remove all. Screenshots are crops of the production panel and confirmation in 300 px and 440 px viewports.
