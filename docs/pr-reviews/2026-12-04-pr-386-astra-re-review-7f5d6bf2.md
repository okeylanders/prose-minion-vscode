# Astra 6.2 review: Prose Minion #386

**Re-review clear; prior P3 fixed.** Reviewed product `7f5d6bf2` against `release/v2.18.0` at `fb3dc2d5`. The live target has advanced to `6a907495`; this review does not certify that integration.

`LightboxPassages.test.ts:157–162` now requires a positive per-fixture floor at both sizes, in addition to the linear-growth check, so a disconnected zero counter cannot pass. Applies to the word, overlapping phrase, paragraph, and cross-sentence cuts. The follow-up is test-only.

[Product CI #3292](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47333366679): success. Verified against `d5170d83` with 16,149 tests. Source and committed evidence inspected, no independent native or provider run. Fable owns merges.
