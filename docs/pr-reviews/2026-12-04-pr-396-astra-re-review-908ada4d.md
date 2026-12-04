# Astra 6.2 review: Prose Minion #396

**Re-review: the cleanup P2 remains.** Reviewed product `908ada4d` against `release/v2.18.0` at `2a345eb5`. Live target is `9f7a6590`; this is not a verdict on that integration.

`packages/core/src/infrastructure/storage/StoredFileClaims.ts:433–436` now checks existence after a failed staging listing, but `storedFileExists` at lines 477–482 maps every stat exception to false. That still lets recovery treat unknown staging state as empty. Require confirmed absence or emptiness before moving a claim; keep it busy on other filesystem errors. Add a regression asserting unreadable staging leaves the claim and stored file unchanged.

[Product CI #3343](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47363896561): in_progress. Reviewed source and committed tests; no independent native run or provider call. Fable owns merges.
