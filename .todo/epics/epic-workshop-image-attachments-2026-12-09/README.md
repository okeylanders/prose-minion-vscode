# Epic: Attach Images to a Workshop Message (2.19, lane E, #78)

**Status:** Started 2026-12-09 (design). **Branch:** `epic/workshop-image-attachments`, cut from `release/v2.19.0`. **Orchestrator:** `session_01UrwceuUECA9pfdWfkDKDBK`.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) (what the release reviewer reviews against).

## Slices

| # | Slice | Branch | Spec | State |
|---|---|---|---|---|
| D | Design: the pill, the bubble's thumbnail, the viewer, the refusals (HTML in the feature folder; Okey approves) | `design/workshop-image-attachments` (`.todo` only, lands on `main`) | [#78 note](../../features/feature-workshop-image-attachments/README.md) | **Awaiting Okey's approval** (2026-12-09): [design.html](../../features/feature-workshop-image-attachments/design.html), [design-notes.md](../../features/feature-workshop-image-attachments/design-notes.md), [screenshots](../../features/feature-workshop-image-attachments/screenshots/) |
| 0 | ADR: attachment kind, storage, engine wire seam, session fields, model gate | `sprint/workshop-image-attachments-00-adr` | the note, the design, the [Multimodal Composer draft](../epic-workshop-multimodal-composer-2026-09-03/epic-workshop-multimodal-composer.md) | Not started |
| 1 | Host: the asset store, thumbnails and scaling, the attachment kind and session fields | `sprint/workshop-image-attachments-01-store` | the ADR | Not started |
| 2 | Engine: the image resolver seam, `image_url` blocks, the model gate, text-only later turns | `sprint/workshop-image-attachments-02-wire` | the ADR | Not started |
| 3 | Composer: paste, drop, Attach image…, the pill, refusals (after lane C's slice 2) | `sprint/workshop-image-attachments-03-composer` | the ADR, the design | Not started |
| 4 | Bubble and viewer; export, recall and transcript labels; help (after lane D's slice 1) | `sprint/workshop-image-attachments-04-bubble` | the ADR, the design | Not started |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
| Slice D | Light theme: the Workshop ships warm-dark only | "Light" is the frame's tokens swapped for a light set, as the trailer-warning design did |
| Slice D | Where the screenshots go ("beside it") | A `screenshots/` folder beside `design.html`, 40 PNGs, so the note stays findable |
| Slice D | Points the note leaves open that the design had to draw | Each is assumed and listed in the design notes' "What the ADR must settle" (15 points); slice 0 confirms or changes them |
