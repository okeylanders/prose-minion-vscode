# 2.18 tech-debt sweep (lane D1) complete

2026-12-04. Lane D1 of the 2.18 bundle, built unattended under the bundle orchestrator. [Epic README](../.todo/epics/epic-tech-debt-sweep-2-18-2026-12-04/README.md) · [Live pass](../.todo/epics/epic-tech-debt-sweep-2-18-2026-12-04/live-pass.md)

## What landed

| # | Slice | PRs | How it shipped |
|---|---|---|---|
| 1 | The Lightbox long-row passage tests count work (`countLightboxPassageWork`, each read of an instance's bounds, throwing past 16 per instance) instead of a clock | #386 | Straight to `release/v2.18.0` (`8ac7a134`) |
| 2 | The full-tab frame defines `--pm-primary`, `--pm-primary-text` (the frame's dark ink, 5.32:1 on coral; white was 3.40:1) and `--pm-primary-hover`; `sharedRuleTokens.test.ts` guards both roots and the contrast | #389 → #398 | Release PR 1, slice 2 alone, for lane B's warning buttons (`e57eaa60`) |
| 3 | Lexical Gravity logs a closed rejection kind (`output-limit`, `frame`, `json`, `format`) and the reply's length, never reply text or a model-written field name; `boundedLogText` removed | #392 | Release PR 2 |
| 4 | An uncorrelated send refused at the session gate gets `WORKSHOP_COMPOSER_DRAFT_RESTORED`; a correlated one was already restored by its refused acknowledgement | #395 | Release PR 2 |
| 5 | The Metrics tab deduplicates by `hostFileIdentity`, carries each file's root name when several roots are open (`ch01.md · alice`), and computes per-chapter stats from the files as read (the old relative-path lookup read the first root's file for both rows) | #400 | Release PR 2 |

## Decisions worth keeping

- **Two release PRs.** The orchestrator split the release so slice 2's tokens reached `release/v2.18.0` early; slices 3–5 waited for it.
- **Review findings fixed in place.**
  - #386 P3: a counter that stopped counting must fail, so each cut must read every instance at least once.
  - #392 P2: a validator's message can carry a model-chosen key name, so it goes only to the recovery file.
  - #398 P2: white labels failed contrast, so the label is now dark ink.
- **Slice 4 was smaller than its note:** correlated sends (`submissionId`) arrived after the note was filed.
- **Slice 5's root travels as its own field:** the webview trims paths to file names, and a root folded into the path is ambiguous with a subfolder.

## Verification

- The final epic tree (with slice 5): 1,142 suites / 16,197 tests, lint at 0 errors, typecheck and build clean.
- CI was green on every sprint PR before its merge.

## Follow-ups

- None filed by this lane.
- The live-pass list holds the two things Okey checks by hand: the card buttons in both themes, and the two-root Metrics table.
