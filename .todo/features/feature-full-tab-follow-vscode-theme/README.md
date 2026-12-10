# Full Tabs Follow the VS Code Theme

**Status:** Idea (Okey, 2026-12-10). Waits on Okey's two decisions below, and on the 2.19 design patches, which touch the same stylesheets.
**Priority:** Medium
**Size:** Medium. A theme pass over the Workshop's and Lightbox's stylesheets, plus an amendment to [ADR 2026-10-19](../../../docs/adr/2026-10-19-lightbox-inspiration-board.md) D2, which pinned the full tabs to warm-dark.
**Idea number:** 80

## The idea

Okey, 2026-12-10:

> We need to allow the workshop tabs to use the vscode theme. I think the sidebar already does but the full tabs don't.

## What's there today (checked on `release/v2.19.0`, 2026-12-10)

- **The sidebar follows the VS Code theme by default.** `proseMinion.ui.sidebarTheme` takes `follow-vscode` (the default) or `warm-dark`, with a toggle in the sidebar header (`ThemeToggle`, `useThemeSettings`).
  - `App.tsx` stamps `data-pm-theme="follow"` on `.app-container`.
  - In `index.css`, every surface derives from one anchor through `color-mix`. Follow mode re-points that anchor to `--vscode-editor-background`, the text ladder to the theme's foreground colours, and the buttons to the theme's buttons. The coral accent stays as the brand mark.
- **The full tabs are pinned warm-dark on purpose.** `styles/fulltab/tokens.css` sets fixed hex values under `[data-pm-frame="fulltab"]`, and its header says "full tabs are pinned warm-dark in v1 (no follow-VS-Code mode)". The primary button's comment depends on that: "the full tabs never follow VS Code's theme, so VS Code's button colors are not read here." `sharedRuleTokens.test.ts` holds its contrast.
- **No derived ramp.** Unlike the sidebar, the full-tab tokens are separate fixed values, so a follow mode needs a ramp of its own, or the sidebar's.
- **Literal colours outside the tokens:** about 356 across some 33 stylesheets.
  - `styles/workshop`: 126 in 11 files.
  - `components/workshop` (widget CSS): 126 in 6 files.
  - `styles/lightbox`: 56 in 11 files.
  - `styles/fulltab`: 48 in 5 files.

  Some are deliberate palettes (the Workshop's participant identity colours, Lightbox's gravity orbits, ribbons and status colours). Others assume a dark backdrop. A light theme exposes every one of them, which is most of the work.
- **What's already safe:** drawings render on their own paper card with Mermaid's `neutral` theme, so they don't depend on the backdrop. The HTML transcript export copies thread CSS verbatim and a test pins it to its sources; it keeps its own page palette.

## Leans (Ada; for Okey to confirm or change)

1. **Reuse the sidebar's ramp.** Give the full-tab tokens the same anchor-and-mix structure, with warm-dark's anchor pinned so its look is unchanged byte for byte. A follow mode then re-points the anchor, text and buttons as the sidebar does. The coral accent stays.
2. **Literal colours become tokens.** Status colours, washes and hairlines move to tokens that follow mode re-points. Identity palettes (participants, gravity, ribbons) stay fixed, but each one is checked for contrast against a light and a dark anchor and given a light-theme variant where it fails.
3. **High contrast.** In follow mode, on a high-contrast theme (`body.vscode-high-contrast`), borders use `--vscode-contrastBorder` and focus uses `--vscode-focusBorder`.
4. **Evidence.** Screenshots of the Workshop and Lightbox in warm-dark, Dark+, Light+ and High Contrast, at 760px and 1240px. A contrast test like `sharedRuleTokens.test.ts` for the follow mode's text and button pairs. The Chromium 114 floor holds; `color-mix` is already in use.
5. **Order.** It runs after the design patches merge, because both edit the same full-tab stylesheets (the save modal, the loading states, the Material tab's pill).

## Okey's decisions needed

- **Q1: one switch or two?**
  - **(a)** The existing **Editor theme** setting governs the sidebar and every full tab. The key is renamed to cover both, e.g. `proseMinion.ui.theme`; alpha rules allow it, and a writer who pinned warm-dark in the sidebar would need to pin it again.
  - **(b)** A separate setting for the full tabs, e.g. `proseMinion.ui.fullTabTheme`, with the same two values and a toggle in each tab's header.

  **Lean: (a).** One switch matches how Okey described it ("the sidebar already does").
- **Q2: the full tabs' default.** Follow VS Code, as the sidebar does, or warm-dark until the light-theme pass has had a live check? **Lean:** follow VS Code, matching the sidebar. The live pass covers a light theme before release, and warm-dark stays one click away.

## Related files

- `packages/core/src/presentation/webview/styles/fulltab/tokens.css` and the other `styles/fulltab/*.css`
- `packages/core/src/presentation/webview/styles/workshop/*.css`, `styles/lightbox/*.css`, and widget CSS under `components/workshop/widgets/`
- `packages/core/src/presentation/webview/index.css` (the sidebar's ramp and follow block, near lines 220–360)
- `packages/core/src/presentation/webview/hooks/domain/useThemeSettings.ts`, `components/shared/ThemeToggle.tsx`, `App.tsx`
- `packages/core/src/presentation/webview/components/fulltab/FullTabShell.tsx`, `hooks/fulltab/useFullTabChrome.ts`, `WorkshopApp.tsx`, `LightboxApp.tsx`
- `packages/core/src/application/handlers/domain/ConfigurationHandler.ts` and `MessageHandler.ts`'s settings watcher (the setting reaches the tabs)
- `apps/vscode-extension/package.json` (the setting); help: `overview.md#sidebar-appearance-and-diagnostics` and `help/index.json`
- Tests: `sharedRuleTokens.test.ts`, `webviewCssFloor.test.ts`, `FullTabShell.test.tsx`, the transcript export's mirrored-style test

## Completion criteria

- [ ] With follow mode on, the Workshop and Lightbox tabs take the active VS Code theme's background, text and buttons in Dark+, Light+ and High Contrast. Every surface stays legible, and the coral accent stays.
- [ ] Warm-dark mode looks exactly as it does today; screenshots before and after match.
- [ ] Changing the setting or the toggle updates open tabs at once, with no reload.
- [ ] Contrast tests cover the follow mode's text and primary-button pairs.
- [ ] The HTML transcript export and drawings are unchanged.
- [ ] Help and the settings tables are updated; `helpReferenceSync.test.ts` passes.
- [ ] Live pass: a Workshop room and a Lightbox board under a light theme, a dark theme and High Contrast.
