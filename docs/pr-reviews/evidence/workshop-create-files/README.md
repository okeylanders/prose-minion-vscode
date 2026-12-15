# Workshop new file cards

Playwright opened the production Workshop webview in Chromium with light and dark VS Code theme variables. A local fixture supplied an invented conversation with Jill and simulated the extension's replies. These checks exercised the webview only. The real file and editor checks are documented in [File Edits D20](../../../adr/2026-11-05-workshop-persona-file-edits.md).

| Review step | Light 760 | Light 1240 | Dark 760 | Dark 1240 |
|---|---|---|---|---|
| Expand the proposed file | [View](create-light-760.png) | [View](create-light-1240.png) | [View](create-dark-760.png) | [View](create-dark-1240.png) |
| Reopen on a simulated unsupported provider | [View](windows-light-760.png) | [View](windows-light-1240.png) | [View](windows-dark-760.png) | [View](windows-dark-1240.png) |
| Read the partial Create and hidden folder warning | [View](retained-light-760.png) | [View](retained-light-1240.png) | [View](retained-dark-760.png) | [View](retained-dark-1240.png) |
| Confirm Remove | [View](confirm-light-760.png) | [View](confirm-light-1240.png) | [View](confirm-dark-760.png) | [View](confirm-dark-1240.png) |
| Read the Trash and folder result | [View](removed-light-760.png) | [View](removed-light-1240.png) | [View](removed-dark-760.png) | [View](removed-dark-1240.png) |
| Reveal a recovered item | [View](recovery-light-760.png) | [View](recovery-light-1240.png) | [View](recovery-dark-760.png) | [View](recovery-dark-1240.png) |

Each run checked that reviewing the body sent no action. Enter on Create sent only the action and card identifiers. The button blocked another press during creation. Remove opened a dialog without sending an action. Escape closed it. A fresh confirmation sent Remove. The settled card offered no second Remove. After a verified recovery response it offered Show in file manager. Neither the card nor the thread scrolled sideways.

The app tests also exercise selecting a replacement room while the confirmation is open. It must close, even when both rooms use the same turn id and card index. A stale action cannot gain the new room's authority.

The follow-up replayed a changed-file refusal and reopened the room with a successful fresh check. Remove required a new confirmation. A partial Create showed the retained folders and asked the writer to check for draft text before committing or sharing. A multi-root refusal named the single open folder requirement and offered no Create action.


The provider follow-up supplied the blocked view of a saved pending card. Its full contents stayed readable. It explained the Windows limit and offered only Decline. In all four views Decline posted one decline action. These are simulated responses. Okey runs the [Mac kit](../../../../scripts/workshop-create-files-mac/README.md) separately for APFS and Finder.
