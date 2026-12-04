# Kickoff prompt: A "Searched" Well Beside Read In (#57)

The 2.18 bundle orchestrator, 2026-12-04. Run it unattended. [The bundle's ground rules](../../releases/v2.18.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

A small, decided feature (S1–S4 in [the note](../../features/feature-workshop-searches-well/README.md)). Build it as written.

## Read first

- **The note** and the [epic README](README.md).
- **`AGENTS.md`:** **Workshop Passage Search Requests** (the card's derived status; `delivered`), **Workshop Session Recall** (session search, the capability cards, `current` scope, publication withheld), **Workshop Earlier Turns** (jumping to a turn outside the window goes through the wrapped jump), the Read in well's rules wherever `AGENTS.md` and its ADR describe the manifest.

## Slices

### 0. Runway

`runway.md` in this folder: the files the well touches, checked against `release/v2.18.0`, and where the note's "What exists" no longer matches. **Read from the ledger,** with no new session field. If the webview needs a new projection from the host, derive it host-side, as Read in's rows are, and record the shape in a short addendum to the ADR that owns Read in.

### 1. The well

- **Rows:** each Passage Search, Category Search and session search (`transcript.search`) a persona ran, in time order; kind, a one-line ask cut with an ellipsis, when, by whom and counts. Only searches that ran (S3). Never `resource.search` or `resource.catalog`.
- **A row jumps** to its card or turn through the wrapped turn jump (a turn outside the window too).
- **An older session shows its searches:** a test against an authentic fixture from before the feature.
- **Help** describes the well. Logs carry counts and kinds only, never a question, query or category.

**Sharing files:** lane B is changing reply trailers and run completion in parallel; you shouldn't need those files. If you do, tell the orchestrator first.

## Done

Both slices merged, the release PR APPROVED and merged with a merge commit, the note's completion criteria checked (measures excepted), help and `AGENTS.md` current, `live-pass.md` complete.
