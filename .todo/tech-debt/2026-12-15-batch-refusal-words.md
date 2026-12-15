# Distinguish skipped requests from paid failures in batch receipts

**Identified and reviewed on 2026-12-15** · Low priority · Open · [#494 release review, P3 item 3](https://github.com/okeylanders/prose-minion-vscode/pull/494#issuecomment-7733645076)

## Problem

An empty file, a failed Scansion measurement or an unavailable engine can produce “Request failed” before a send. A model output limit below the configured maximum can look like a file size issue. Another estimate alone cannot fix a stale pin, too many files or an invalid label.

[Implementation reviewed at 35e96ec2b, `WorkshopReportBatch`](https://github.com/okeylanders/prose-minion-vscode/blob/35e96ec2b0fe63a382944226b2a2578e9012b679/packages/core/src/application/services/workshop/reportBatch/WorkshopReportBatch.ts)

## Proposed change

Carry a specific preparation result through the estimate and receipt. Distinguish a file that is too large from a model output limit. Tell the writer when to narrow the selection, repin the file or choose another model. Preserve older receipts and avoid displaying internal errors.

## Completion criteria

Exercise each refusal with a stub provider. The writer can tell whether anything was sent and what to change. Verify counts, prices, billed failures, the saved-room display and both themes.
