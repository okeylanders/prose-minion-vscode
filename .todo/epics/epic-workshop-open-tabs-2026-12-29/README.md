# Epic: A Persona Knows Which Workshop Tabs Are Open (#90)

**Date:** 2026-12-29 · **Release:** 2.22.0, lane B · **Branch:** `epic/workshop-open-tabs`
**Status:** Done. [#537](https://github.com/okeylanders/prose-minion-vscode/pull/537) merged into `release/v2.22.0` on 2026-12-29 as `01025dea4`. Okey's [live pass](live-pass.md) is open. Started the same day (Okey: "put #90 in 2.22 with your leans"). **Builder:** `session_01Urwcetv7PqZT3TwrqFaFpv`
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) · **Spec:** [note](../../features/feature-workshop-persona-sees-open-tabs/README.md)

## Slices

| # | Slice | Status | PR |
|---|---|---|---|
| 00 | ADR addendum | Merged into the epic, 2026-12-29 | [#529](https://github.com/okeylanders/prose-minion-vscode/pull/529) |
| 01 | List the open tabs, read one's latest turns | Merged into the epic, 2026-12-29 | [#531](https://github.com/okeylanders/prose-minion-vscode/pull/531) |
| 02 | The link, help and instructions | Merged into the epic, 2026-12-29 | [#535](https://github.com/okeylanders/prose-minion-vscode/pull/535) |
| Release | The epic into `release/v2.22.0` | Merged, 2026-12-29 | [#537](https://github.com/okeylanders/prose-minion-vscode/pull/537) |

## Defaults taken

| Choice | Why |
|---|---|
| The call is `transcript.tabs`, and a tab's id is `tab@{session id}`. | `@` can't appear in a saved session's id, so the two never mix. |
| An id survives Save and Rewind, and ends with New, Open or a close. | Save gives the session a new id, but it's still the same tab. |
| `<last>` counts messages, not the one-line events. | Otherwise six tool cards would be "the last six turns". |
| The tab list is private, and a tab read is shared with the reply. | The same as the catalog and saved reads. |
| A saved tab's link is a saved-session link. | It still works after the tab closes. |
| An unsaved tab's link names no tab ("Show the other tab"). | Session files keep ids, never names. |

## Known limits

- After a VS Code restart, a tab nobody has clicked isn't loaded. The list names these by the labels VS Code keeps when it can, and otherwise counts them. The persona asks for a click, or reads the saved session from its file.
- After a restart, a link made while a tab was unsaved can't find that tab if it has been saved since. The line under the reply points to Sessions.
