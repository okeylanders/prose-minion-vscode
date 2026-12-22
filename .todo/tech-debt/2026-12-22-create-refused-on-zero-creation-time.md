# Create is refused, with the wrong words, when a folder above the project reports no creation time

**Date:** 2026-12-22
**Status:** Identified
**Priority:** Low
**Found in:** [#515 release review](https://github.com/okeylanders/prose-minion-vscode/pull/515#issuecomment-7961041203). It's a separate P3, not #515's.

## Problem

`ProjectFilePath` checks every folder from `/` down to the project, and refuses any whose creation time (birth time) is 0. So Create is refused whenever the project folder, or any folder above it, reports no creation time.

The reviewer confirmed it on two kinds of volume:
- ext4 folders that came with a prebuilt disk image. In the cloud containers, `/`, `/tmp` and `/home` report 0, though new files there have creation times.
- ext4 with 128-byte inodes, which have no room for a creation time.

**The refusal itself is by design** (the persona file-edits ADR), and nothing is lost. Saved reports don't use this check.

**The problem is the message.** It says "Open one trusted local folder", which the writer may already have done. The provider-limit wording (that this volume can't confirm a safe create) fits better.

**The tests.** `VsCodeProjectFileHost`, `publishedFileMode` and `ProjectFilePath` (34 tests) fail locally in those containers and pass in CI. They should say they can't run on a volume like that and skip with that reason, rather than fail.

## Fix

- When the folder check refuses because a folder reports no creation time, give the provider-limit words, and say the volume can't confirm a safe create.
- Make the three suites detect such a volume and report it as the reason they can't run, without weakening what they assert where creation times exist.

## Completion criteria

- A writer on such a volume reads why Create isn't available, in words that match the cause.
- The three suites report a clear reason instead of failing on a volume without creation times, and still run in full in CI.
