# The Workshop keeps an all-thinking reply's host line, and pays to synthesize it

**Date:** 2026-12-22
**Status:** Resolved. [#518](https://github.com/okeylanders/prose-minion-vscode/pull/518) merged into `release/v2.21.0` as `a0dada1` (2026-12-22) after release review. It ships in 2.21.0. Archived 2026-12-22.
**Priority:** Medium. It costs a second paid call for nothing, and the next request sends the host's words back to the model as the persona's own.
**Found in:** [#517 release review](https://github.com/okeylanders/prose-minion-vscode/pull/517#issuecomment-7963367081) (P3-2; a note was asked for before merge). This is older behavior for any host-written fallback.

## Problem

- **Retained:** when a reply is all thinking, the engine stores the host's line in the conversation as the assistant's own message. The next request then sends it back to the model.
- **Synthesized:** when the writer runs a tool and its report comes back all thinking, `RunWorkshopToolSidePass` still adopts the host's line as the report. It then makes a second paid call asking the persona to synthesize it.

## Fix

- End a tool run that comes back all thinking with the host's line shown to the writer, and make no synthesis call.
- Decide what the conversation history holds for that turn: nothing, or a host-marked note the model reads as the host's, never as its own reply. Record the choice in the run engine's ADR (2026-07-10).

## Completion criteria

- An all-thinking tool report starts no synthesis call.
- The next request carries no host line presented as the assistant's reply.
- Tests cover both: a tool sidecar, and a persona reply.
