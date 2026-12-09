# The Searched well (feature #57, slice 1)

The rail's Material tab with Read in and the new Searched well under it
(ADR 2026-11-03 D11), from the built webview bundle rendered in Chromium as
the Workshop surface at `deviceScaleFactor: 2`, with one replayed session
snapshot (made-up *Alice* text): Jill's Passage Search, Jill's session
search of this conversation and saved sessions, and Margot's Category
Search with a long ask the host cut, its card earlier in the thread
(tagged "earlier in thread"). Recaptured after PR #397's review.

`node harness.js apps/vscode-extension/dist/webview.js <outDir>`

| File | What it shows |
|---|---|
| `searched-760.png` | Read in and the well at a 760 px tab; the rail opened from its strip, as a writer would below 900 px |
| `searched-1240.png` | The same at 1240 px |
| `tab-760.png`, `tab-1240.png` | The whole tab, for context |

Measured by the harness at both widths: every ask stays on one line (the
long two are cut with an ellipsis), and the rail does not scroll sideways.

**Light theme:** none. The full tab is pinned warm dark
(`styles/fulltab/tokens.css`, "no follow-VS-Code mode"), so there is no
light capture to take.
