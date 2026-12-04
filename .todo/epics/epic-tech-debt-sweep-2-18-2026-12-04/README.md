# Epic: The 2.18 Tech-Debt Sweep

**Status:** Started 2026-12-04 by the 2.18 bundle orchestrator. Lane D1 of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md). (The stored-file rewrite fence is lane D2, its own epic.)
**Branches:** slice 1 is `fix/lightbox-passages-clock-test`, its own small PR straight into `release/v2.18.0` through the release reviewer, since it fails unrelated PRs. Slices 2–5 go through `epic/tech-debt-sweep-2-18`, cut from `release/v2.18.0`, with one release PR.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

## Slices

| # | Slice | Note | Branch | State |
|---|---|---|---|---|
| 1 | The Lightbox passage tests stop failing CI on timing | [note](../../tech-debt/2026-11-19-lightbox-passages-wall-clock-test.md) (closes its two predecessors) | `fix/lightbox-passages-clock-test` → `release/v2.18.0` | Not started |
| 2 | The full tabs define the button tokens the two Workshop cards read | [note](../../archive/tech-debt/2026-12-03-workshop-card-buttons-without-primary-tokens.md) | `sprint/debt-02-card-button-tokens` | In review |
| 3 | Lexical Gravity stops logging a rejected reply's text | [note](../../tech-debt/2026-11-18-lexical-gravity-logs-rejected-reply-text.md) | `sprint/debt-03-lexical-gravity-logs` | Not started |
| 4 | A send refused by the session gate gives its draft back | [note](../../tech-debt/2026-11-18-workshop-gated-send-loses-draft.md) | `sprint/debt-04-gated-send-draft` | Not started |
| 5 | The Metrics tab counts same-named files in different roots apart | [note](../../archive/tech-debt/2026-12-01-metrics-tab-merges-same-named-files-across-roots.md) | `sprint/debt-05-metrics-roots` | In review |

## Defaults taken

| Where | Default | Why |
|---|---|---|
| Slice 2: the full tabs' button tokens | Mapped to the frame's coral accent (`--pm-accent`, `--pm-accent-hi`, white text); VS Code's button colors are not read | The full tabs are pinned warm dark with no follow mode (`tokens.css`), so there is no theme to follow. The sidebar's pinned palette maps them the same way. |
| Slice 2: the guard test | `sharedRuleTokens.test.ts` covers `.settings-button`'s rules and `contextPathsSuggestion.css`, the rules the two cards share with the sidebar | It stays small. Telling which other rules are shared would need a component-to-stylesheet map. |
| Slice 2: `passageSearch.css` | The progress bar's `var(--pm-primary, var(--pm-accent))` workaround becomes `var(--pm-primary)` | Both frames define it now. |
| Slice 5: naming a file's root | A `root` field on each resolved file (the folder's name, only when several roots are open), drawn as `ch01.md · alice`; `relative` stays the plain workspace-relative path | The webview trims a path to its file name, and a root folded into the path could not be told from a subfolder. The Search tab and every other reader of `relative` are unchanged. |
| Slice 5: per-chapter figures | `ProseStatsService.analyzeFiles` reads the texts the resolver already read; `analyzeMultipleFiles` and the service's file-system and workspace dependencies are removed | Finding a file again by its relative path picked the first root's file for both rows, and read every file twice. |
| Slice 5: nested roots | A file under two open roots takes the innermost one's name | That root holds it most closely. |
