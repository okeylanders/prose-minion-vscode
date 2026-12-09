# Kickoff prompt: Personas Draw in Their Replies (2.19, lane D, #45)

The 2.19 bundle orchestrator, 2026-12-09. Run it unattended. [The bundle's ground rules](../../releases/v2.19.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

**Spec:** the [#45 note](../../features/feature-workshop-drawings-in-replies/README.md). D1–D4 are decided. D5 and D7 are leans; take them unless the orchestrator says otherwise. **D6 (the default) is with Okey:** build with the setting **on** by default (D2) and keep the default in one place, so a change is one line; the orchestrator will tell you his answer. Read **Workshop Transcript Export** (mirrored styles, one projection), **Workshop Memory Index and Suggestion Level** (a setting-gated prompt section and the system-message rebuild) and **Workshop Context Breakdown** (a new system-prompt section is measured) in `AGENTS.md`.

- **Slice 0, the ADR:** a short new ADR. The rendering path: a ` ```svg ` block through `MarkdownRenderer`'s `fencedBlocks`, sanitized with DOMPurify's SVG profile (no script, `foreignObject`, external `href`, event handlers or `style` that loads anything), shown only as an image from a `data:` URI, never as live markup; bounded in bytes in `PROMPT_BUDGETS`; over the bound or unparseable, the code block it was, with a host line. Markdown images in a reply stay stripped (the bubble's rule is unchanged). The setting (D4: a **Drawings in replies** row under Conversation settings → Advanced; off leaves out the drawing instructions but keeps one short line saying drawings exist and where to turn them on; D5: a block still draws when off). The export's policy (D3, and `img-src data:` or inline sanitized SVG: pick one and say why). Mermaid's strict security level and on-demand load.
- **Slice 1, SVG.** Hostile-SVG tests (script, `foreignObject`, `xlink:href` to a URL, `on*` handlers, CSS `url()`, an oversized block). The existing no-images test still passes. Screenshots of a drawing in a bubble, both themes, 760 and 1240 px. The prompt section's sync test holds its bounds.
- **Slice 2, Mermaid.** Loaded only when a reply holds a diagram; record the bundle size in the PR. **If it's heavy** (over about 1 MB added to the webview bundle, or it breaks the Chromium 114 floor), stop and tell the orchestrator before merging: D7 moves it to the next round.
- **Lane C runs beside you** (`epic/workshop-next-prompt`): it also adds a setting-gated persona prompt section. Whoever lands second keeps both entries.
- **Lane E (images, later) builds on your renderer slice:** it will draw host-supplied writer images in the bubble. Keep the "only host-supplied images draw" rule in one named place it can extend.
- Help: a drawings section in `packages/core/resources/help/` and `help/index.json`; regenerate the tables. `AGENTS.md` gets a short **Workshop Drawings** section.

## Done

Slices merged into `epic/workshop-drawings` (slice 2 only if Mermaid stays in 2.19); the release PR APPROVED and merged; the note's criteria checked and its status updated; `live-pass.md` complete (an SVG and a Mermaid diagram drawn; the setting off; the HTML export opened in a browser).
