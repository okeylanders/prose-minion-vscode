# Model picker run settings

The same sidebar Assistant picker is shown in each pair. Light uses the sidebar's Follow VS Code theme with a light editor background and foreground. Dark uses the sidebar's warm-dark setting. The catalog and capability response are deterministic fixtures.

| Viewport | Before | After |
|---|---|---|
| 500 × 760, light | [Before](before-500-light.png) | [After](after-500-light.png) |
| 500 × 760, dark | [Before](before-500-dark.png) | [After](after-500-dark.png) |
| 1100 × 760, light | [Before](before-1100-light.png) | [After](after-1100-light.png) |
| 1100 × 760, dark | [Before](before-1100-dark.png) | [After](after-1100-dark.png) |

A 360 px mouse-wheel scroll moved the list and left both the settings panel and Done footer in view. At 500 px the panel stayed at y=466–639 and the footer ended at y=711. At 1100 px the panel stayed at y=538–662. Applying `position: sticky` with the footer height as its bottom inset produced the same visibility in both themes. The shipped panel sits directly after the independently scrolling list.

Use `node docs/pr-reviews/evidence/conveniences-r3/02-picker.js <bundle.js> before` against the preceding sprint's bundle and repeat with the slice 2 bundle and `after`. The harness checks the accessible names of the options group and both radio groups, verifies the active choices, and prints viewport coordinates before and after a wheel scroll. Screenshots use unmodified production styles. The temporary sticky rule is applied only after each screenshot to measure the alternative.
