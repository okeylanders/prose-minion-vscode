# PR #405: Astra 6.2 re-review

Review clear on the revised stale-room Reactions fix. No new actionable finding in the inspected change.

- Product: `d778bfc92986b8396fa9f721dc7b1d5ac74af601`.
- PR comparison base: `release/v2.18.0` at `e077aebb25b3b50dcffa35011abff2f210bdcc8f`.
- Live release observed during review: `9b4b2fcd373ff7fedb619073c4a62098ef001b9a`, after #410. The new base shares changes in the extension and Workshop room handlers/tests, not the reaction hook or its regression. The newer integration was not independently tested.

The previous P2 is resolved. `useWorkshopReactionBrowser.ts:191–214` clears live rows, errors and the pending request on a room revision change, including while closed. Responses must match both request and room revision. `useWorkshopReactionBrowser.test.ts:105–143` covers late replies, failed requests, and a closed-tab room switch.

Saved To-dos tests separately cover source keys, filtering by finding, other-tab Open at message, and scoped Undo. The combined synthetic case with the same label and to-do ID in two rooms has not been witnessed end to end. Source and committed tests reviewed; no independent native, private-corpus, or paid model run. Review is not merge clearance.

[Product-head CI #3425](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47426963393): in_progress. Checked at publication.
