# PR #417: Astra 6.2 re-review

- Product: `deb30f878c7876d494a2c521e8a37ad149c58d50`.
- Live release base: `release/v2.18.0` at `21f99eb7758343e6c9d2d4dae9a01dc4469aa161`.
- [CI #3494](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47475732809): 16,767 tests passed against the exact reviewed pair.

The helper privacy P2 is fixed: the repair serializer applies value checks before dispatch, including operation identity and closed group/count validators. Unverified text such as paths, identifiers and other free-form values stays host-side behind placeholders. Trailer repair can expose a path only when it matches a host-approved nearby name, not merely because it is in a path field. Tests cover redaction and refill integrity.

The stale saved-link P2 is fixed: after validating the saved session, the handler checks the room revision and pending replacements again before reveal/open. A regression covers a room replacement during the read.

**Nonblocking P3: Bind a replacement name to the field it replaces.** `WorkshopRepairSkeleton.ts:225–226,269–279` counts a new host-approved name globally when deciding which unused placeholders may drop. A name inserted in one checked field can therefore allow a different checked field’s placeholder to be omitted. Bind each substitution to its original field and retain unrelated values. The final suggestion is still validated and is not automatically executed; this is suggestion fidelity, not a disclosure.

No other actionable regression found in inspected retry cancellation and trailer frame parsing. Source and committed tests inspected; no independent native or paid provider run, and no private archive replay. This is not a merge decision.
