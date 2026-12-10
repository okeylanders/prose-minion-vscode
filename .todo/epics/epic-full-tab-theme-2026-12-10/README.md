# Epic: Full Tabs Follow the VS Code Theme (#80)

**Status:** Built; release PR open (2026-12-10)
**Priority:** Medium
**Release:** 2.19 (`release/v2.19.0`)
**Branch:** `epic/full-tab-theme`, cut from `release/v2.19.0`
**Spec:** [the #80 note](../../features/feature-full-tab-follow-vscode-theme/README.md)
**Kickoff:** [v2.19.0-full-tab-theme-kickoff.md](../../releases/v2.19.0-full-tab-theme-kickoff.md)
**ADR:** [ADR 2026-10-19, addendum to D2 of 2026-12-10](../../../docs/adr/2026-10-19-lightbox-inspiration-board.md#d2-a-shared-full-tab-shell-is-extracted-first-with-no-behavior-change)

## Problem

The sidebar follows the VS Code theme by default; the Workshop and Lightbox
full tabs are pinned warm-dark (ADR 2026-10-19 D2). On a light theme a
writer sees a light sidebar beside two dark tabs. Okey, 2026-12-10: "one
switch, default follow vscode".

## Slices

| # | Branch | What | PR | Merge |
|---|--------|------|----|-------|
| 0 | `sprint/full-tab-theme-00-adr` | ADR 2026-10-19 D2 addendum; this README | #454 | `5278e5e` |
| 1 | `sprint/full-tab-theme-01-switch` | `proseMinion.ui.theme` (renamed, default follow), live in open tabs, the stamp, a toggle in each tab's header, help | #455 | `ad1f73a` |
| 2 | `sprint/full-tab-theme-02-tokens` | The full-tab anchor-and-mix ramp, warm-dark unchanged, the follow block | #456 | `b038c33` |
| 3 | `sprint/full-tab-theme-03-light` | Literal colours to tokens; identity palettes checked; contrast test | #457 | `c2f4c57` |
| 4 | `sprint/full-tab-theme-04-contrast` | High contrast; screenshots; live pass | #458 | `4cdd7b1` |

## Defaults taken

| Question | Default | Source |
|----------|---------|--------|
| The setting's new key | `proseMinion.ui.theme`, values `follow-vscode` (default) and `warm-dark`, no shim | Note lean; Okey's Q1 |
| A toggle in each full tab's header | Yes: the sidebar's `ThemeToggle`, writing the same key | Kickoff lean (slice 1) |
| Where the stamp goes | `data-pm-theme` on `#root`, beside the host's `data-pm-frame`, set by `useFullTabChrome` | Keeps the parity snapshots unchanged (kickoff's watch-for) |
| How the setting reaches an open tab | The settings watcher pushes `SETTINGS_DATA` when the key changes; each tab asks on mount | `useFullTabChrome` already routes `SETTINGS_DATA` |
| Warm-dark's stops | Pinned to today's exact hex values; only follow mode derives surfaces from the anchor | "Warm-dark keeps today's exact values" |
| The primary button in follow mode | Follows the theme's button (`--vscode-button-*`), as the sidebar's does; falls back to coral and dark ink | Kickoff: "follow mode re-points the anchor, text and buttons" |
| The help section's id | Renamed `overview#appearance-and-diagnostics` (was `sidebar-appearance-and-diagnostics`): the old name no longer fits a section that covers the full tabs too. A persona holding the old id gets "unknown id" and can search again. Deliberate, against AGENTS.md's "preserve section ids", as the kickoff allows | Kickoff slice 1 |
| A tab's first paint before its settings arrive | The persisted palette, else follow (the default); the host doesn't stamp `#root` itself. A writer who pinned warm-dark sees one follow frame only on a tab's very first open | Keeps `webviewHtml` free of settings reads |
| Washes at an alpha | RGB-triplet tokens (`rgba(var(--pm-amber-rgb), .4)`): warm-dark computes the identical `rgba`, and a light theme's triplet darkens the wash with its colour | Keeps warm-dark's computed styles byte-identical |
| The persona schematic | Stays its own dark blueprint in every theme, like drawings' paper card | Its stylesheet says it is "intentional and theme-independent" |
| Status colours on a dark follow theme | Kept, except pink and the error red, which take lighter shades: a theme's surfaces sit lighter than warm-dark's and they fell under 4.5:1 | `followModeContrast.test.ts` |
| Light-theme variants | Scoped to follow mode under `body.vscode-light` / `body.vscode-high-contrast-light` | VS Code's own webview body classes |

## For the release-prep session (What's New)

- `proseMinion.ui.sidebarTheme` is renamed `proseMinion.ui.theme`. A writer
  who pinned warm-dark in the sidebar pins it again (alpha, no shim).
- The Workshop and Lightbox tabs now follow the VS Code theme by default,
  as the sidebar does; each tab's header has the same toggle.

## Completion criteria

See [the note's](../../features/feature-full-tab-follow-vscode-theme/README.md#completion-criteria).
