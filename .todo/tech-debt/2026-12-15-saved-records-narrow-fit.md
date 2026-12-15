# Fit a whole saved item when the continuation consumes the remaining space

**Identified and reviewed on 2026-12-15** · Low priority · Open · [#494 release review, P3 item 6](https://github.com/okeylanders/prose-minion-vscode/pull/494#issuecomment-7733645076)

## Problem

The initial size test measures each item alone. A set of barely fitting items can still fail when the final response adds the remaining ids or the exhaustion notice. One whole item could fit by itself.

[Implementation reviewed at 35e96ec2b, `savedWhole`](https://github.com/okeylanders/prose-minion-vscode/blob/35e96ec2b0fe63a382944226b2a2578e9012b679/packages/core/src/application/services/workshop/saved/WorkshopSavedEvidence.ts)

## Proposed change

Measure the final escaped response with its metadata and continuation. Find a valid single-item response if one exists. If a further call cannot return a whole item, avoid suggesting it. Keep the same allowance, privacy and whole-item rule.

## Completion criteria

Test the exact single-item boundary and one token on either side for reports and dictionary entries. Include oversized and missing items. Check each continuation decodes, never loops, and stays within the remaining read allowance.
