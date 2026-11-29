# Astra 6.2 re-review: PR #326

**HOLD — code re-review cleared**

- Reviewed head: `b24f3e1591c97a4fc564196dfc2a3ac8cd9d48ea`
- Target: `epic/workshop-room-controls` at `b7aba24766cae85968a6d09925b6f3e0dd070e48`
- Incremental product comparison base: `789db24ab65b06f92c018737877712870288a0b7`
- [CI #2888](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46241453491): passed (14,996 tests and 60 snapshots; checked the exact head/base in the checkout log).

All three pin findings are resolved. The unavailable-model shortcut now rechecks live state before unpinning; exact free variants are recognized independently of paid siblings; direct-tool cache timing is not filtered by the persona pin.

- `WorkshopSessionPersistenceCoordinator.ts:659–678` rechecks availability inside the serialized mutation, and `WorkshopModelPin.tsx:54–71` separates recovery from confirmed intent.
- `OpenRouterModels.ts:1375–1386` uses exact `:free` identity. `workshopTabs.integration.test.ts:991–1013` covers missing and restored free variants, preserved draft, no provider dispatch, and explicit reconfirmation.
- `WorkshopApp.tsx:618–621` separates the direct-tool clock from the persona pin; the header test covers that boundary.

The PR remains a draft. Land #325 and all preceding required slices first, then verify the exact current head and updated epic base with fresh CI. This review does not clear a merge, release, or Marketplace publication. No merges or live provider calls were performed.
