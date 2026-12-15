# Remember a batch that was running when Workshop closed

**Identified and reviewed on 2026-12-15** · Low priority · Open · [#494 release review, P3 item 1](https://github.com/okeylanders/prose-minion-vscode/pull/494#issuecomment-7733645076)

## Problem

A report batch saves each successful report but records its receipt only at the end. Reloading the room between the first paid call and the receipt offers Estimate and Run again. The writer can repeat work without realizing it might have been charged.

[Implementation reviewed at 35e96ec2b, `WorkshopReportBatchHandler`](https://github.com/okeylanders/prose-minion-vscode/blob/35e96ec2b0fe63a382944226b2a2578e9012b679/packages/core/src/application/handlers/domain/workshop/WorkshopReportBatchHandler.ts)

## Proposed change

Use the Draft Edit checkpoint pattern. Record the approved run before the first dispatch. If the room reopens with an unsettled run, show that its outcome is unknown. Keep completed reports discoverable. Preserve the ability to read old sessions without this field.

## Completion criteria

Simulate a failed initial checkpoint, a crash after one successful save, and a crash after a billed response. The first case sends nothing. The other two explain the uncertainty, keep existing copies and never replay a paid call on reopen.
