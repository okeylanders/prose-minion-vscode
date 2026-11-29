# Astra 6.2 re-review: PR #331

**HOLD — code re-review cleared**

- Reviewed head: `e6cce6d6a966afe4f34fd9c9537139ab16854067`
- Target: `epic/workshop-room-controls` at `b7aba24766cae85968a6d09925b6f3e0dd070e48`
- Incremental product comparison base: `921800c45d4b54de2f5f7fed2189ebe5725ff188`
- [CI #2897](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46241756394): passed (15,179 tests and 60 snapshots; checked the exact head/base in the checkout log).

The Markdown and saved-session issue is resolved: split replies preserve significant indentation, literal markers, and hard-break whitespace.

- `workshopReplyParts.ts:25–28,48–93` removes structural markers and adjacent blank lines without stripping significant whitespace.
- `WorkshopSplitReactionSession.test.ts:25–52` exercises streaming, settlement, named and rolling save/reopen, and HTML, Markdown and JSON output.

The PR remains a draft. Land #330 and all preceding required slices first, then verify the exact current head and updated epic base with fresh CI. This review does not clear a merge, release, or Marketplace publication. No merges or live provider calls were performed.
