# Review how many sentences a cadence summary flags

**Priority** Low (release review C-4). **Status** Resolved in [PR #349](https://github.com/okeylanders/prose-minion-vscode/pull/349).

The summary now lists twins, sags and pileups of at least five consonants. Each source total reports all pileups and how many meet the summary threshold. The sentence and word views retain all pileups.

B3b requires the summary to list each sentence with a twin, sag or pileup exactly once. In the 6,000-word chapter fixture, 500 of 550 sentences qualified. With a 200k-token window the summary delivered 502 rows in three calls and the sentence view delivered 551 rows in three calls. The reviewer identified common consonant pileups as a contributor. The summary still supplies per-source totals and breath statistics, but the flagged list did little to shorten this chapter review. [Release finding C-4](https://github.com/okeylanders/prose-minion-vscode/pull/345#issuecomment-7323083681) · [Chapter measurements](https://github.com/okeylanders/prose-minion-vscode/pull/343)

## Follow-up

Measure the share of sentences flagged for each reason and the overlap between reasons on several prose samples. Record the number of rows and pages alongside the existing chapter fixture. Ask whether writers need a complete list of matching sentence IDs or a shorter first pass with counts by kind and a way to retrieve the full detail. Keep the B3b flag rule and its existing thresholds until the intended summary changes.

For any agreed presentation, compare totals and listed IDs with the same full scan, verify that sentences meeting several conditions appear only once, and test a chapter with few flags as well as the dense fixture. If a presentation shows a subset, disclose the number shown and make the remainder reachable. [Summary projection](../../packages/core/src/infrastructure/api/services/measurement/WorkshopMeasureCadenceRows.ts) · [B3b decisions](../../docs/adr/2026-11-30-workshop-persona-measures.md)
