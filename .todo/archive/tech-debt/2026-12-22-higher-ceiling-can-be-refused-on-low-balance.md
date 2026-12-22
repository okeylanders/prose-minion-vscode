# A higher output ceiling can be refused on a low OpenRouter balance

**Date:** 2026-12-22
**Status:** Resolved. [#518](https://github.com/okeylanders/prose-minion-vscode/pull/518) merged into `release/v2.21.0` as `a0dada1` (2026-12-22) after release review. It ships in 2.21.0. Archived 2026-12-22.
**Priority:** Low to medium.
**Found in:** [#517 release review](https://github.com/okeylanders/prose-minion-vscode/pull/517#issuecomment-7963367081) (P3-3; a note was asked for before merge).

## Problem

OpenRouter [reserves each request's cost up front](https://openrouter.ai/docs/api/reference/limits#in-flight-spending-budget), based on `max_tokens`. For some prepaid accounts, those with a low balance or little spending history, a request over that budget gets a `402` before it runs.

#517 raises the ceiling it sends from 10,000 to between 18,000 and 50,000 when a model reasons, which raises that reserve. Parallel calls raise it most: seven Dictionary blocks on Haiku 5.5 go from 3,500 to 19,500 each. The writer then sees "add credits", although the run would have fit.

So ADR 2026-07-10's addendum line "an allowance never costs a request its place" isn't true for those accounts.

## Fix

1. **Now:** list it under the ADR's Risks and in the help, and correct that line.
2. **Later:** on a `402` from a request that carried an allowance, retry once without it, or name Max tokens and Reasoning in that message.

## Completion criteria

- The ADR and help state the risk.
- A `402` on a request with an allowance either retries once without it, or tells the writer which settings lower the reserve.
