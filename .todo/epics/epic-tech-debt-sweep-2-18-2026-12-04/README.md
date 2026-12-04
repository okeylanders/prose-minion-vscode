# Epic: The 2.18 Tech-Debt Sweep

**Status:** Started 2026-12-04 by the 2.18 bundle orchestrator. Lane D1 of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md). (The stored-file rewrite fence is lane D2, its own epic.)
**Branches:** slice 1 is `fix/lightbox-passages-clock-test`, its own small PR straight into `release/v2.18.0` through the release reviewer, since it fails unrelated PRs. Slices 2–5 go through `epic/tech-debt-sweep-2-18`, cut from `release/v2.18.0`, with one release PR.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

## Slices

| # | Slice | Note | Branch | State |
|---|---|---|---|---|
| 1 | The Lightbox passage tests stop failing CI on timing | [note](../../tech-debt/2026-11-19-lightbox-passages-wall-clock-test.md) (closes its two predecessors) | `fix/lightbox-passages-clock-test` → `release/v2.18.0` | Not started |
| 2 | The full tabs define the button tokens the two Workshop cards read | [note](../../tech-debt/2026-12-03-workshop-card-buttons-without-primary-tokens.md) | `sprint/debt-02-card-button-tokens` | Not started |
| 3 | Lexical Gravity stops logging a rejected reply's text | [note](../../archive/tech-debt/2026-11-18-lexical-gravity-logs-rejected-reply-text.md) | `sprint/debt-03-lexical-gravity-logs` | In review |
| 4 | A send refused by the session gate gives its draft back | [note](../../tech-debt/2026-11-18-workshop-gated-send-loses-draft.md) | `sprint/debt-04-gated-send-draft` | Not started |
| 5 | The Metrics tab counts same-named files in different roots apart | [note](../../tech-debt/2026-12-01-metrics-tab-merges-same-named-files-across-roots.md) | `sprint/debt-05-metrics-roots` | Not started |

## Defaults taken

| Where | Default | Why |
|---|---|---|
