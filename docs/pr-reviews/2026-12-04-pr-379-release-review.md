# Everyday Conveniences Round Three release review

The release reviewer requested changes on product commit `203f737cc7a9ead3bb34f34d8d7b385fcbee2e9b` against `release/v2.18.0`. The reviewer reported 16,127 passing tests in 1,134 suites, 60 passing snapshots, successful typecheck and production build, and zero lint errors. One worker ran out of memory during concurrent Jest runs. Its ten tests passed in isolation. [Release verdict and full ledger](https://github.com/okeylanders/prose-minion-vscode/pull/379#issuecomment-7398421773)

Astra independently reported the citation issue as an integration P2. [Integration review](2026-12-04-pr-379-astra-203f737c.md)

The [release receipt](https://github.com/okeylanders/prose-minion-vscode/pull/379#issuecomment-7398498692) tracks the reviewed commit, signed reviewer verdict and merge commit as the PR advances.

[Review sprint #380](https://github.com/okeylanders/prose-minion-vscode/pull/380) carries the fixes, regressions and debt disposition below.

## Findings and disposition

- **S16-F1, P2.** Each occurrence offered by the source chooser now verifies the positions of line breaks. An aligned choice supplies file lines to Scansion. A differently wrapped choice, an edited excerpt or an older restored search result keeps its file and inclusive range and uses sentence numbers alone. The regression goes from clipboard paste through the real chooser, Scansion request, host measurements and report. It exercises a one-line paste, equally many breaks in different places, aligned CRLF and a cleared source.
- **R6-1, P2.** Branch already checked the room’s accepted workspace when the operation started. It now also checks after asynchronous assistant setup, immediately before exporting the cut. The author sees the existing workspace-change refusal. Tests remove a root both before Branch and during a held setup. Neither path exports, writes a session, or opens a destination tab.
- **R3-1, P3.** Queued speed and reasoning edits apply the individual changed field to the current pin for the displayed model. Three quick changes from one rendered state survive in storage. A different model, room or Workshop setting still refuses an outdated request.
- **R5-1, P3.** Remove all stays focusable and reports why it is unavailable while the room is locked. Keyboard and pointer activation observe the lock.
- **R5-2, P3.** Busy-room replies now validate the request ID and both revisions through the same handler as other replies. The host returns only validated correlation fields.
- **R7-1, P3.** Highlight frame capacity now includes the optional configured group and file path with JSON escaping. A boundary regression exercises a full set and a 500-character target.
- **R9-1, P3, deferred at merge.** An unindexed legacy save outside the to-do window can duplicate the ID of a listed session. Stopping at the file cutoff today would incorrectly treat that ID as unique. The release retained the byte budget and duplicate protection while the team investigated bounded identity checks for mixed-format archives. [Debt record](../../.todo/archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md)
- **R15-1, P3.** The reported relative path already passed the configured-path scheme check. A finder regression now exercises `notes/act:1.md` through the configured listing and checks its file lines. The display path uses the shared anchored rule. Tests cover schemes, drives, traversal and empty path segments.
- **R13-1, P3.** Workshop help and the epic README now explain when the Context wizard can read the source file and which inputs it uses for a file outside the workspace. [Help evidence](evidence/conveniences-r3/13-excerpt-source)

## Cross-slice acceptance

In a native Extension Development Host, the workspace picker loaded the complete 3,600-word chapter. Scansion then displayed its 2,000-word limit and suggested selecting one scene, with no model key configured. In the host integration test the same oversized input makes zero model calls and a 1,600-word chosen file reaches the scripted model once. [Native screenshots](evidence/conveniences-r3/review-scansion)

A second native run saved a synthetic approved highlight reply as a new named Workshop session, closed its tab and reopened the saved copy in a new tab. Show opened `drafts/garden.md`; VS Code Problems showed both annotations at column 1 on lines 3 and 4. Clear removed both. The CRLF manuscript compared byte-for-byte equal after Save, Show and Clear (SHA-256 `ed6919116cc643b320da7e89333b6ed30641517fec8f49f6f7ba5d82a27525dd`). [Reproducible native check](evidence/conveniences-r3/review-highlights.js)


## Follow-up after the release merge

- **R13-1.** The Workshop wizard now asks Re-read from file to authorize the source held by the room. It reads an exact configured file outside the workspace under the usual byte and word limits. It discards the surrounding text if the path loses authorization during the read. The Assistant sidebar continues to require workspace membership. [Help captures](evidence/conveniences-r3/13-excerpt-source)
- **R9-1.** To-do recall now confines full checkpoint decoding to the listing window. Older saves can disqualify duplicate IDs using a summary index or a bounded check of a legacy file’s outer fields. When it cannot establish uniqueness, recall reports incomplete coverage and withholds potentially ambiguous to-dos. [Resolution](../../.todo/archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) · [Recall evidence](evidence/conveniences-r3/09-recall)
