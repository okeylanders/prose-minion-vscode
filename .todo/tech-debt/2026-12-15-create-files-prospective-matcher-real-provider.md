# Create files: the prospective membership matcher is tested only against the mock catalog

**Date:** 2026-12-15
**Status:** Identified
**Priority:** Low
**Found in:** [#498 release review](https://github.com/okeylanders/prose-minion-vscode/pull/498#issuecomment-7751524941) (P3; a note was asked for before merge)

## Problem

`ContextResourceResolverProspective.test.ts` compares the prospective matcher, which decides whether a not-yet-existing path would join a group (ADR D15.3), with the mock project's `findFiles`, not with VS Code's real search. Two behaviors are unproven against the real provider: case folding on APFS, and `**/*` over dot-folders.

The matcher errs toward refusing: it matches case-sensitively, and braces, brackets and `..` read as incomplete. The one worrying case, `.GIT/x.md` beside an existing `.git/` on a case-insensitive volume, is already refused by the host's `checkCase` as `ambiguous`.

## Recommendation

Add an integration test in the Extension Development Host suite that runs the prospective matcher and `workspace.findFiles` over the same fixture patterns, on Linux, and where the runner allows on macOS. Cover case-only differences and dot-folders, and assert that the matcher never admits a path the real search would exclude.

## Related Files

`ContextResourceResolver.ts` (`prospective()`), `ContextResourceResolverProspective.test.ts`, `apps/vscode-extension/src/__tests__/`

## Completion Criteria

An integration test holds the prospective matcher to VS Code's real search for the listed cases.
