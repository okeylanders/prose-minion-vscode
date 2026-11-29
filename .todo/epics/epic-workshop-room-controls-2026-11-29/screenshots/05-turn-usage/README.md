# Sprint 05 · Turn usage visual evidence

The captures render production webview bundles in Chromium with a synthetic
Workshop session and replayed per-call host evidence. The before bundle is
Sprint 04 before the usage line; the refreshed after bundle is Sprint 05 at
`ac4db298`, including the Sprint 04 review corrections. Widths are CSS pixels.
No provider request was made.

- Reported Economy across three calls: [1280](usage-after-multi-round-1280.png), [520](usage-after-multi-round-520.png), and [520 tooltip](usage-after-multi-round-tooltip-520.png). All three reported Economy; the line and table sum the calls.
- Mixed Economy and Standard after a capacity retry: [1280](usage-after-mixed-fallback-1280.png), [520](usage-after-mixed-fallback-520.png), and [520 tooltip](usage-after-mixed-fallback-tooltip-520.png). The notice says the request was retried at Standard; it does not claim a provider-reported tier that is absent.
- Served tier and cached count unreported: [1280](usage-after-missing-1280.png), [520](usage-after-missing-520.png), and [520 tooltip](usage-after-missing-tooltip-520.png). The line says Unknown tier; the table distinguishes Requested Fast from the unreported served tier.

Matching before and 880px images, and tooltip images for all three widths,
are in this folder. The request, cost, and token values are illustrative fixture data.
