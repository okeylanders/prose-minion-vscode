# Astra 6.2 re-review: PR #328

**HOLD — code re-review cleared**

- Reviewed head: `abdedd178425235df27d64cb2cd1a63588287b47`
- Target: `epic/workshop-room-controls` at `b7aba24766cae85968a6d09925b6f3e0dd070e48`
- Incremental product comparison base: `ae2f3841e8e5482751e049aedef6db40757e963e`
- [CI #2900](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46241757502): passed (15,105 tests and 60 snapshots; checked the exact head/base in the checkout log).

All three routing findings are resolved: conservative retry gating, exact free-variant selection, and no full estimate when known endpoint tariffs disagree.

- `OpenRouterEventStream.ts:2–32` handles chunk and line boundaries; `OpenRouterClient.ts:218–242,482–493,535–541,589–607,635–640` evaluates response evidence conservatively. `OpenRouterClient.test.ts:155–222` checks dispatch counts and supported pre-generation cases.
- `ModelRunCapabilities.ts:23–25,64–93,108–129,153–169` preserves exact variant discovery and rejects a complete estimate for divergent endpoint pricing; the matching tests at `ModelRunCapabilities.test.ts:43–96` cover exact and missing free rates, disagreements and reported zero.

The PR remains a draft. Land #327 and all preceding required slices first, then verify the exact current head and updated epic base with fresh CI. This review does not clear a merge, release, or Marketplace publication. No merges or live provider calls were performed.
