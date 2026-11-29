# Released Workshop session reader and rollback

GitHub identifies **v2.16.0**, published November 25, 2026, as the latest release at the time of this check. Its annotated tag `d049a8b8fe468b403d468c6349e6c6c157d595c8` resolves to commit `548a9c8ff40f615589be21c53e7f1ff8aba1e93a`. The test ran that commit’s unmodified decoder, session store, conversation manager and persistence coordinator in an isolated checkout. The filesystem was in memory. [GitHub release](https://github.com/okeylanders/prose-minion-vscode/releases/tag/v2.16.0) · [Released decoder](https://github.com/okeylanders/prose-minion-vscode/blob/548a9c8ff40f615589be21c53e7f1ff8aba1e93a/packages/core/src/application/services/workshop/WorkshopPersistedSession.ts)

**Upgrade works for all 24 sampled files. Rollback depends on what the room saved.** Sprint 08 read both files in each of 12 pairs, including the pair written by v2.16.0. The released reader accepted four pairs and refused eight. Every file has top-level `schemaVersion: 2`. Each pair contains original bytes from the named save and its rolling checkpoint. No keys were removed before reading. [Captured bytes, checksums, writer harness, reader harness and results](evidence/released-reader-v2.16.0.tar.gz)

| Writer | What the room saved | v2.16.0 outcome for both named and rolling |
| --- | --- | --- |
| v2.16.0 `548a9c8f` | Release control with a writer message and persona reply | Opens |
| 02 `b9575e4d` | Model-only session pin | Refuses the unknown session key `pinnedModel` |
| 03 `9d84c9d9` | Retained conversation with routing key, cache expiration and cache model | Opens. Saving with v2.16.0 retains both messages and drops all three archive hints |
| 04 `0307d5b0` | Pin with Economy and Low reasoning | Refuses `pinnedModel`. A separate Sprint 02 reader recognizes the pin and refuses the first unknown nested key, `serviceTier` |
| 04 | Unpinned reply with Economy requested and a Standard capacity fallback | Refuses the unknown turn key `serviceTiers` |
| 04 | Retained conversation with the three archive hints and `cacheRequestServiceTier` | Opens. Saving with v2.16.0 retains both messages and drops all four hints |
| 05 `e24f1675` | Unpinned reply with an observed billed cost of $0.00079 | Refuses the unknown turn key `inferenceCalls` |
| 07 `0f0beed6` | Two-part reply | Refuses the unknown turn key `replyPartStarts` |
| 07 | Two-part reply and a heart on part index 1 | Refuses `replyPartStarts` before admitting the turn. Its released reaction codec also has an exact identity that has no `part` field |
| 08 `a747228b` | Category Search card | Refuses the unknown turn key `categorySearchRequest` |
| 08 | Card, provisional results message and adopted Category Search delivery receipt | Refuses `categorySearchRequest` on the earlier card. The released exact turn codec has no `categorySearchResults` or `categorySearchDelivery` key |
| 08 | A reply with none of the new optional fields | Opens |

Sprints 00, 01 and 06 added no room-session field. Sprint 06’s JSON transcript export has its own version. Scope settings live in configuration. A pin with its captured preferences, a tiered reply, a billed reply, a split and a Category Search receipt are durable writer data. Unpinning alone cannot make historical turn fields readable by the earlier version. The two cache-only cases had no degraded conversation keys. Sprint 08 preserved their original metadata and messages on an explicit Save. [Released reaction shape](https://github.com/okeylanders/prose-minion-vscode/blob/548a9c8ff40f615589be21c53e7f1ff8aba1e93a/packages/core/src/application/services/workshop/session/WorkshopReactionRecords.ts) · [Released turn shape](https://github.com/okeylanders/prose-minion-vscode/blob/548a9c8ff40f615589be21c53e7f1ff8aba1e93a/packages/core/src/application/services/workshop/WorkshopSessionStateV1Shape.ts)

## What the writer experiences

For each of the eight refused rooms, the released session browser omitted the named file from its list. Opening its ID explicitly failed with the decoder’s unknown-field error. Startup with its rolling checkpoint returned `restored: false` and logged that rolling autosave was paused. Marking the room dirty and flushing left both input files byte-for-byte intact in all eight cases. Reopening these eight rooms with Sprint 08 succeeded without migration or normalization. Both readers applied the existing `headed-missing-room-offsets` normalization to the separate cache-only archive samples, whose synthetic conversation had no saved room offset. No sample invoked a schema migration. These observations cover persistence and startup through the production classes. They did not exercise a packaged VS Code UI.

The epic keeps the agreed optional, exact additions at schema 2. The prior release’s valid files keep their meaning in the newer reader. Rolling back to v2.16.0 with newer durable features requires a pre-upgrade copy of a compatible session, or reopening the newer file with the newer extension. Preserve both the named files and rolling checkpoints before downgrading. Keep separate copies of newer files if work continued after upgrade. Okey owns the Marketplace release and the decision to ship with these documented rollback limits. [Session codec release gate](../../../docs/adr/2026-07-30-workshop-session-codec-evolution.md#release-gate)

## Replay

The archive includes the 24 JSON files exactly as emitted, their SHA-256 manifest, the two recorded result tables, and the harnesses. The capture calls each sprint’s aggregate commit with synthetic text and completion evidence, then its real coordinator’s named save and rolling flush. The cache cases use the real conversation manager. No provider call or serialized JSON edit produced the samples. `reader.test.ts` tests the checkpoint decoder, list, rolling startup, explicit Open and dirty/flush protection. For the cache cases it also performs a named save and compares the archived messages and metadata.

Run the following from this repository. Use a fresh temporary directory and the repository’s declared development dependencies.

```bash
repo=$(git rev-parse --show-toplevel)
evidence=$(mktemp -d)
mkdir -p "$evidence/inputs" "$evidence/release" "$evidence/upgrade"
tar -xzf "$repo/.todo/epics/epic-workshop-room-controls-2026-11-29/evidence/released-reader-v2.16.0.tar.gz" -C "$evidence/inputs"
(cd "$evidence/inputs" && sha256sum -c SHA256SUMS)
git fetch origin refs/tags/v2.16.0
git archive 548a9c8ff40f615589be21c53e7f1ff8aba1e93a | tar -x -C "$evidence/release"
git fetch origin sprint/workshop-room-controls-08-persona-category-search
git archive a747228b1291f49d554035a000445aeb853435a3 | tar -x -C "$evidence/upgrade"
for version in release upgrade; do
  (
    cd "$evidence/$version"
    npm ci --ignore-scripts
    WITNESS_TREE="$PWD" WITNESS_SUITE=reader READER="$version" \
      node_modules/.bin/jest --runInBand -c "$evidence/inputs/jest.config.cjs"
  )
done
```
