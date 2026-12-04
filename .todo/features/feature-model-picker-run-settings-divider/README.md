# Feature #53: The Model Picker's Run Settings Stand Apart From the List

**Date Identified:** 2026-12-01
**Status:** **Done in `release/v2.18.0`**, ships with 2.18.0: Everyday Conveniences round three, slice 2 ([#363](https://github.com/okeylanders/prose-minion-vscode/pull/363), merged into the release through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04). Decisions below stand as recorded.
**Priority:** Low
**Origin:** Okey, 2026-12-01: "The divider to set the settings for the selected model in the model pick should pop more. It currently looks like part of the model list."

## What exists

- Under the model list, the picker shows the chosen model's options: "Options for {model}" and "For {scope}", then **Speed & price** and **Reasoning** rows. This is `ModelBrowserOptions.tsx`'s `mb-choice` block, added in 2.17 (#47).
- It's styled like the list above it, so it reads as one more row, not as settings for the selected model.

## Idea

- **Make it a separate panel:**
  - a clear rule above it;
  - a tinted background from the theme's colors;
  - a heading such as "Settings for {model}" in the picker's small-caps label style.
- **Keep it in view** when the list scrolls, if it fits at 500px. Otherwise keep it directly under the list.
- **The same component serves every scope** that shows these options, so the change reaches all of them.
- **Evidence:** before and after shots at 500px and wide, dark and light, in the PR.

## Completion criteria

- [ ] The options panel reads as separate from the list at every width, dark and light (screenshots in the PR).
- [ ] The webview CSS floor test passes, and accessible names are unchanged (tests).

## Related files

- `packages/core/src/presentation/webview/components/shared/ModelBrowserOptions.tsx`, `ModelBrowserModal.tsx`
- [#47 Model price, speed and cache](../feature-model-price-speed-and-cache/README.md)
