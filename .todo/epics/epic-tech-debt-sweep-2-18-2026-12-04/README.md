# Epic: The 2.18 Tech-Debt Sweep

**Status:** Slices 1–5 built and merged on 2026-12-04: slice 1 in #386, slice 2 in release PR 1 (#398), and slices 3–5 in release PR 2 (#410, merge 4f3a639). **Lane D1 is complete.** Started the same day by the 2.18 bundle orchestrator. Lane D1 of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md). (The stored-file rewrite fence is lane D2, its own epic.)
**Branches:** slice 1 is `fix/lightbox-passages-clock-test`, its own small PR straight into `release/v2.18.0` through the release reviewer, since it fails unrelated PRs. Slices 2–5 go through `epic/tech-debt-sweep-2-18`, cut from `release/v2.18.0`, in **two release PRs** (the orchestrator, 2026-12-04): the first carries slice 2 alone, since lane B's warning buttons need its tokens in `release/v2.18.0`; the second carries slices 3–5. Slice 3 (#392) and later sprint PRs merge into the epic only after the first release PR has merged.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

## Slices

| # | Slice | Note | Branch | State |
|---|---|---|---|---|
| 1 | The Lightbox passage tests stop failing CI on timing | [note](../../archive/tech-debt/2026-11-19-lightbox-passages-wall-clock-test.md) (closes its two predecessors) | `fix/lightbox-passages-clock-test` → `release/v2.18.0` | Merged (#386, `8ac7a134`) |
| 2 | The full tabs define the button tokens the two Workshop cards read | [note](../../archive/tech-debt/2026-12-03-workshop-card-buttons-without-primary-tokens.md) | `sprint/debt-02-card-button-tokens` | Merged (#389); released in #398 (`e57eaa60`) |
| 3 | Lexical Gravity stops logging a rejected reply's text | [note](../../archive/tech-debt/2026-11-18-lexical-gravity-logs-rejected-reply-text.md) | `sprint/debt-03-lexical-gravity-logs` | Merged (#392, `fa21d73a`); release PR 2 |
| 4 | A send refused by the session gate gives its draft back | [note](../../archive/tech-debt/2026-11-18-workshop-gated-send-loses-draft.md) | `sprint/debt-04-gated-send-draft` | Merged (#395, `01fbf3d6`); release PR 2 |
| 5 | The Metrics tab counts same-named files in different roots apart | [note](../../archive/tech-debt/2026-12-01-metrics-tab-merges-same-named-files-across-roots.md) | `sprint/debt-05-metrics-roots` | Merged (#400, `2f1053c3`); release PR 2 |

## Defaults taken

| Where | Default | Why |
|---|---|---|
| Slice 2: the full tabs' button tokens | Mapped to the frame's coral accent (`--pm-accent`, `--pm-accent-hi`), with the frame's dark ink (`--pm-inset`) as the label; VS Code's button colors are not read | The full tabs are pinned warm dark with no follow mode (`tokens.css`), so there is no theme to follow. White labels on the coral were 3.40:1 (2.74:1 hovered), under 4.5:1 (PR #398 review P2); the ink is 5.32:1 and 6.60:1, held by a test. |
| Slice 2: the guard test | `sharedRuleTokens.test.ts` covers `.settings-button`'s rules and `contextPathsSuggestion.css`, the rules the two cards share with the sidebar | It stays small. Telling which other rules are shared would need a component-to-stylesheet map. |
| Slice 2: `passageSearch.css` | The progress bar's `var(--pm-primary, var(--pm-accent))` workaround becomes `var(--pm-primary)` | Both frames define it now. |
| Slice 4: the correlated send at the gate | Given back by its refused acknowledgement (`WORKSHOP_SEND_ACKNOWLEDGED`, `accepted: false`), not by `WORKSHOP_COMPOSER_DRAFT_RESTORED`. Only a send without a `submissionId` gets that message | The composer now keeps a correlated draft until the verdict and re-seeds it with `keepDraft`, the same merge rule. Posting the message as well would put the text back twice. The gate's words reach the writer as the route error either way. |
| Slice 5: naming a file's root | A `root` field on each resolved file (the folder's name, only when several roots are open), drawn as `ch01.md · alice`; `relative` stays the plain workspace-relative path | The webview trims a path to its file name, and a root folded into the path could not be told from a subfolder. The Search tab and every other reader of `relative` are unchanged. |
| Slice 5: per-chapter figures | `ProseStatsService.analyzeFiles` reads the texts the resolver already read; `analyzeMultipleFiles` and the service's file-system and workspace dependencies are removed | Finding a file again by its relative path picked the first root's file for both rows, and read every file twice. |
| Slice 5: nested roots | A file under two open roots takes the innermost one's name | That root holds it most closely. |
