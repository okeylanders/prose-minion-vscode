# The Dictionary saves an all-thinking result as a lookup

**Date:** 2026-12-22
**Status:** Resolved. [#518](https://github.com/okeylanders/prose-minion-vscode/pull/518) merged into `release/v2.21.0` as `a0dada1` (2026-12-22) after release review. It ships in 2.21.0. Archived 2026-12-22.
**Priority:** Medium. It puts a host line, not a definition, into the lookup history, where it can be offered again or read by a persona.
**Found in:** [#517 release review](https://github.com/okeylanders/prose-minion-vscode/pull/517#issuecomment-7963367081) (P3-1; a note was asked for before merge). The gap is older than #517, but the Dictionary is in its scope.

## Problem

- **The full lookup:** `DictionaryHandler.ts` (around line 257) records any result whose outcome is `entry`, and `DictionaryService` sets that for every completed run. When the model's reply is all thinking, the result is the host's fallback line, and it's saved in the lookup history as if it were a definition. From there it can be offered as an earlier lookup, or read by a persona. A persona's own lookup already guards against this (`WorkshopPersonaCapability.ts`, around line 1050).
- **The fast entries:** each block has the same gap. Their line also says to raise Max Tokens, which can't help, because a block's ceiling is fixed at 3,500 or 6,000.

## Fix

- Skip `host-fallback` results when recording the history.
- Treat a fast block that came back all thinking as failed, not as an entry.
- Leave Max Tokens out of a block's line, and name what can actually help: the Reasoning setting, or another model.

## Completion criteria

- A run that comes back all thinking adds nothing to the lookup history.
- A fast block in that state shows as failed, in words that fit its fixed ceiling.
- Tests cover a full lookup and a fast block.
