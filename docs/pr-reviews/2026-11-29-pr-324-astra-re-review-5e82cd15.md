# Astra 6.2 design re-review: PR #324

**Orchestrator handoff: READY TO MERGE into `epic/workshop-room-controls`.** Reviewed `5e82cd15d970ab15a2527bf3010a56fc511b8efe` on `b7aba24766cae85968a6d09925b6f3e0dd070e48`. This clears Sprint 00's design gate, not later implementation PRs or a Marketplace release.

- **Pin and Unpin:** D1 now binds the gesture and confirmation to the displayed source and target choices, pin state and room revision. The host revalidates at mutation; a competing scope change closes or refuses the action and refreshes the projection.
- **Routing and billing:** D3 separates Automatic omission from explicit Standard, distinguishes dispatched and provider-reported tiers, and avoids guessing when a tier is unreported. It requires a typed pre-output refusal, with a writer-facing disclosure in the same sprint as retry. Fast can be offered when advertised without a timing run.
- **Scope owners:** D3 names all editable consumers and their precedence. Task-owned reasoning remains intact; paid plans bind the effective choice and price at dispatch.
- **Persistence:** D1 and the compatibility packet explicitly keep V2 for this epic, test both checkpoint directions, distinguish refusal from cache-metadata loss, and document recovery without discarding newer files. The recorded witness reports the released reader opened four of 12 named/rolling pairs and refused eight; Sprint 08 read all 12. This is an explicit release trade-off, not a claim that an older extension can open every new save. Okey retains release approval.
- **Category Search:** Sprint 08 now requires request-bound progress, failure, cancellation and terminal events with an isolation test.

[Exact-revision CI #2866](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46222787126) checked the synthetic merge into the named base: typecheck, 1,051 suites, 14,959 tests, 60 snapshots, lint with zero errors, and both bundles passed. No live provider call, implementation approval or merge performed.
