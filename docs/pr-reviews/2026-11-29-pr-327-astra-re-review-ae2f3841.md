# Astra 6.2 re-review: PR #327

**HOLD — code re-review cleared**

- Reviewed head: `ae2f3841e8e5482751e049aedef6db40757e963e`
- Target: `epic/workshop-room-controls` at `b7aba24766cae85968a6d09925b6f3e0dd070e48`
- Incremental product comparison base: `b24f3e1591c97a4fc564196dfc2a3ac8cd9d48ea`
- [CI #2889](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46241458839): passed (15,012 tests and 60 snapshots; checked the exact head/base in the checkout log).

The cache clock remains visible on expiry without displaying an unsupported cold-read price for routed aliases.

- `OpenRouterModels.ts:1413–1425` checks `:nitro` and `:floor` before generic tariff fallback.
- `WorkshopContextBreakdown.test.ts:256–273` covers both routed aliases with a live base tariff: the clock stays visible and the dollar amount is omitted.

The PR remains a draft. Land #326 and all preceding required slices first, then verify the exact current head and updated epic base with fresh CI. This review does not clear a merge, release, or Marketplace publication. No merges or live provider calls were performed.
