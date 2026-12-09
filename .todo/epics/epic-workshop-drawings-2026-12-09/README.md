# Epic: Personas Draw in Their Replies (2.19, lane D, #45)

**Status:** Slices 0–2 merged 2026-12-09; release PR into `release/v2.19.0` open. **Branch:** `epic/workshop-drawings`, cut from `release/v2.19.0`. **Orchestrator:** `session_01UrwceuUECA9pfdWfkDKDBK`.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) (what the release reviewer reviews against).

## Slices

| # | Slice | Branch | Spec | State |
|---|---|---|---|---|
| 0 | ADR: the drawing path past the bubble's no-images rule, the setting, the export | `sprint/workshop-drawings-00-adr` | [#45 note](../../features/feature-workshop-drawings-in-replies/README.md) D1–D7 → [ADR 2026-12-09](../../../docs/adr/2026-12-09-workshop-drawings.md) | Merged (#424) |
| 1 | SVG: sanitize, draw as a `data:` image, bounds, the optional-instructions table (D8) with drawings as its first entry, the export | `sprint/workshop-drawings-01-svg` | the ADR | Merged (#432; D6 in #436) |
| 2 | Mermaid: strict security, loaded on demand, bundle size recorded, rendered to SVG in the export | `sprint/workshop-drawings-02-mermaid` | the ADR | Merged (#440) |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
| D6 (note) | The setting's default | **Off** (Okey, 2026-12-09), in the drawings entry's `default` (`WORKSHOP_OPTIONAL_INSTRUCTIONS`), mirrored by the manifest and held by a sync test. Built on until his answer; flipped in the slice 1b PR. |
| D5 (note) | A block written while the setting is off | Draws: the setting shapes the prompt only. |
| D7 (note) | Mermaid in 2.19 | In, subject to the ~1 MB and Chromium 114 gate in slice 2. |
| ADR D6 | Export policy | `img-src data:` with a host-side `saxes` sanitizer over the shared policy, over inline SVG: the image boundary keeps a sanitizer gap from becoming live markup in a shared file. |
| ADR D4 | How the row saves | At once (`UPDATE_SETTING`), like the Memory tab's suggestion rows, not with the Apply draft. |
| ADR D1 | Streaming replies | Draw only once settled; a fence still arriving stays text. |
| ADR D3 | Lane E's seam | `HostSuppliedImage` + `hostImageSource.ts` builders, and an architecture test listing every module that may write `<img`. |
| D8 (note) | The family's shape | One closed table (`WORKSHOP_OPTIONAL_INSTRUCTIONS`); settings `proseMinion.workshop.instructions.<id>`; recorded as ADR D8, amended in the slice 1 PR (slice 0 had merged). |
| D8 (note) | "The Context panel measures each entry under its own part" | Its own named *sections* under the existing Tool-use part (`Drawings in replies`, `… (off)`); the breakdown's closed part list is unchanged. |
| D7 (note) | Mermaid's weight | Go (orchestrator, 2026-12-09), gated on what the webview loads: +7.1 KB up front, 707 KB on the first flowchart; 1.66 MB in the package. |
| ADR D7 | Which diagram types | Flowchart, sequence, state, timeline, mind map, quadrant, journey. Pie dropped (a 680 KB parser for one type); KaTeX stubbed. |
| ADR D7 | Journey and timeline labels | Plain text (`textPlacement: 'tspan'`), journey's ink set by a locked `themeCSS`; their default `foreignObject` labels would be sanitized away. |
| ADR D7 | The export's diagrams | The open webview renders them on the host's request (20 s, 40 diagrams); otherwise code with a host line. |

