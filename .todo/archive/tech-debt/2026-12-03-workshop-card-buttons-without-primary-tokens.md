# Tech debt: two Workshop cards' buttons use a sidebar class whose colors the Workshop doesn't define

**Date:** 2026-12-03
**Status:** ✅ RESOLVED (2026-12-04, `sprint/debt-02-card-button-tokens`): `fulltab/tokens.css` defines the three tokens, mapped to the coral accent; `sharedRuleTokens.test.ts` guards it; before and after screenshots are in `docs/pr-reviews/evidence/tech-debt-sweep-2-18/slice-2-card-buttons/`.
**Priority:** Medium. The writer has to find the paid-search card's Estimate, Run, Send and Discard, and the context-paths card's Apply and Decline. If they draw as plain text, they don't read as buttons.
**Found by:** Fable, designing #68 (2026-12-03); Ada confirmed the CSS on `release/v2.18.0`.

## Problem

- **`.settings-button`** (`presentation/webview/index.css`) draws with `background: var(--pm-primary)`, `color: var(--pm-primary-text)` and, on hover, `var(--pm-primary-hover)`, with no fallback.
- **Those three tokens are defined only on the sidebar's root,** `.app-container` and its `[data-pm-theme="follow"]` variant (`index.css`).
- **The full tabs define their own tokens** under `[data-pm-frame="fulltab"]` (`styles/fulltab/tokens.css`), with `--pm-accent` and no `--pm-primary*`.
- **Two Workshop cards use the class:** `WorkshopPassageSearchCard.tsx` (the paid-search card, Passage Search and Category Search alike) and `WorkshopLocationsProposalCard.tsx` (a persona's context-paths card).
- **So in the Workshop, the button gets no background and inherits the text color,** with a transparent border unless the theme sets `--vscode-button-border`: plain text.
- **The repo already knows the split:** `passageSearch.css`'s progress bar reads `var(--pm-primary, var(--pm-accent))`, with the comment "The sidebar names its accent --pm-primary; the full tabs name it --pm-accent."

## Fix (lean)

- **Define the button tokens once on the full-tab frame:** `--pm-primary`, `--pm-primary-text` and `--pm-primary-hover` in `styles/fulltab/tokens.css`, mapped to the frame's accent, with VS Code's button colors where the frame follows the theme. Every shared rule that reads them then works in both frames.
- **Or give the two cards the full tab's own button class.** It's less general: the next shared component would hit the same gap.
- **Check before and after with a screenshot** of each card in the Workshop (Playwright, both themes).
- **A guard test (optional):** each `var(--pm-…)` a shared rule reads without a fallback is defined on both frame roots.

## Completion criteria

- [x] Both cards' buttons draw as buttons in the Workshop, in both themes (screenshots).
- [x] The sidebar's buttons are unchanged.
- [x] Workshop and Lightbox parity tests pass unchanged.

## Related files

- `packages/core/src/presentation/webview/index.css` (`.settings-button`, the `.app-container` tokens)
- `packages/core/src/presentation/webview/styles/fulltab/tokens.css`
- `packages/core/src/presentation/webview/styles/passageSearch.css` (the fallback that already works around it)
- `packages/core/src/presentation/webview/components/workshop/passageSearch/WorkshopPassageSearchCard.tsx`
- `packages/core/src/presentation/webview/components/workshop/locations/WorkshopLocationsProposalCard.tsx`
