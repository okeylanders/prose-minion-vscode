# Stopping one waiting run stops the other, without saying so

**Date:** 2026-12-29
**Status:** Resolved in 2.22.0 by [#543](https://github.com/okeylanders/prose-minion-vscode/pull/543), merged on 2026-12-30 as `9216cc55b`. Stop also says nothing now when its run has already gone out.
**Priority:** Low
**Found by:** the 2.22 release reviewer, on [#532](https://github.com/okeylanders/prose-minion-vscode/pull/532#issuecomment-8174013978) (P3)

## What happens

A run on a chosen file waits while the file is read again. If the read is slow and the writer has pressed both a tool and **Generate context**, each has its own **Stop**. Pressing one ends both, and only the one pressed says "Stopped. Nothing was sent."

Nothing is sent or charged by mistake. The writer may think the other run is still coming.

It needs a slow disk or network folder and two presses within the wait, so it's rare.

## Fix

In `packages/core/src/presentation/webview/hooks/domain/useAssistantExcerptReload.ts`, `stop(kind)` calls `drop`, which clears every waiting run. Make Stop end only its own kind, and leave the other waiting. An edit, × or a new choice still ends both, and says so at the excerpt.

## Completion criteria

- [x] With both waiting, Stop beside one leaves the other to run when its read arrives (test).
- [x] Each line says only what happened to its own run.
