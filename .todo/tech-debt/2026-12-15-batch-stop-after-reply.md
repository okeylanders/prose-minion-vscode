# Handle Stop between a paid reply and its save

**Identified and reviewed on 2026-12-15** · Low priority · Open · [#494 release review, P3 item 2](https://github.com/okeylanders/prose-minion-vscode/pull/494#issuecomment-7733645076)

## Problem

The provider can deliver a complete answer before Stop arrives. If cancellation wins before the answer is accepted for storage, the receipt records a stopped call and any reported cost. The answer is lost. Saves already accepted still drain.

[Implementation reviewed at 35e96ec2b, `ReportBatchCall`](https://github.com/okeylanders/prose-minion-vscode/blob/35e96ec2b0fe63a382944226b2a2578e9012b679/packages/core/src/infrastructure/api/services/analysis/ReportBatchCall.ts)

## Proposed change

Define when an answer is complete, including Scansion finalization. Check whether a fully validated response can be kept under the original consent after Stop. Never save to a different workspace or after access is revoked. Explain the boundary in help.

## Completion criteria

Hold a reply either side of validation and save admission. Test Stop, loss of permission, room replacement and a change of workspace. Verify the saved count and the known or missing charge exactly once. No later call starts after Stop.
