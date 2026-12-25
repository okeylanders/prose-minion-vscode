# A refused request with a fixed ceiling still says to lower Max Tokens

**Date:** 2026-12-22
**Status:** Resolved in 2.21.1 by [#522](https://github.com/okeylanders/prose-minion-vscode/pull/522) (merged 2026-12-25 as `e963353`). Archived.
**Priority:** Low
**Found in:** [#518 release review](https://github.com/okeylanders/prose-minion-vscode/pull/518#issuecomment-7967847176) (P3; a note was asked for before merge)

## Problem

When the Dictionary's fast blocks are refused with a `402` (OpenRouter's up-front reserve, see #517's archived note), the note under the entry says to "lower the model's Reasoning in the model picker or Max Tokens in settings". A fast block's ceiling is fixed at 3,500 or 6,000, so Max Tokens can't help. The rule #518 added to AGENTS.md says a fast block's words never name it. Fast blocks run in parallel, so they're the likeliest to be refused.

Any other feature with a fixed ceiling that shows the engine's message has the same problem. The Lightbox already has its own wording without Max Tokens.

## Fix

Pick one:

- give fast blocks wording that leaves Max Tokens out, as the Lightbox's does; or
- have the engine name Max Tokens only when the caller's ceiling came from that setting.

The second also covers every other fixed-ceiling caller.

Also correct the ADR: the run engine's addendum (ADR 2026-07-10) says nothing is retried on a `402`. The Dictionary's fast blocks still resend once through their existing retry for any failed block. That can't charge twice, because the refused first try cost nothing, but the ADR should say so.

## Completion criteria

- No message for a request with a fixed ceiling names Max Tokens.
- A test covers a refused fast block.
- ADR 2026-07-10's addendum mentions the fast blocks' one resend.

## Resolution

A caller tells the engine when its ceiling came from the Max Tokens setting (`maxTokensIsSetting`), and only then do the engine's messages name it: the refusal over credits, the empty reply's line and the cut-off notice. The Workshop's reply reader recognizes both cut-off notices. ADR 2026-07-10's addendum now mentions the fast blocks' one resend.
