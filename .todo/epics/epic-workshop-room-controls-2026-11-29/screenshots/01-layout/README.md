# Sprint 01 · Layout visual evidence

These captures render the production-built webview in Chromium with a replayed
sample Workshop session and sample account/token data; they are not an
Extension Development Host smoke test. Widths are CSS viewport pixels.

- Workshop: [before 1280](before-layout-1280.png), [after 1280](after-layout-1280.png); [before 880](before-layout-880.png), [after 880](after-layout-880.png); [before 520](before-layout-520.png), [after 520](after-layout-520.png).
- Lightbox: [before](before-lightbox-1280.png), [after](after-lightbox-1280.png). The counter remains in the header.
- Sidebar: [before](before-sidebar-400.png), [after](after-sidebar-400.png), and [the explanation open](after-sidebar-disclosure-400.png). These are the sidebar surface at 400px; the after image replaces the mislabeled Lightbox capture noted in PR #325's review.
- No cache estimate: [1280](after-no-cache-1280.png) and [520](after-no-cache-520.png). The token count and balance remain available without the clock.
- Workshop token explanation open: [1280](after-footer-disclosure-1280.png) and [520](after-footer-disclosure-520.png). Both were opened by keyboard focus.

The sidebar counter is a focusable button; focus opens its explanation and
Escape closes it while keeping focus. Focus, hover, press-to-hold, Escape,
association and dismissal are covered by the focused sidebar disclosure tests.
