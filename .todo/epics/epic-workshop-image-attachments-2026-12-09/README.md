# Epic: Attach Images to a Workshop Message (2.19, lane E, #78)

**Status:** Started 2026-12-09 (design). **Branch:** `epic/workshop-image-attachments`, cut from `release/v2.19.0`. **Orchestrator:** `session_01UrwceuUECA9pfdWfkDKDBK`.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) (what the release reviewer reviews against).

## Slices

| # | Slice | Branch | Spec | State |
|---|---|---|---|---|
| D | Design: the pill, the bubble's thumbnail, the viewer, the refusals (HTML in the feature folder; Okey approves) | `design/workshop-image-attachments` (`.todo` only, lands on `main`) | [#78 note](../../features/feature-workshop-image-attachments/README.md) | **Approved** (Okey, 2026-12-09): [design.html](../../features/feature-workshop-image-attachments/design.html), [design-notes.md](../../features/feature-workshop-image-attachments/design-notes.md), [screenshots](../../features/feature-workshop-image-attachments/screenshots/). Frames 6 and 7 redrawn for the ADR's P14 |
| 0 | ADR: attachment kind, storage, engine wire seam, session fields, model gate | `sprint/workshop-image-attachments-00-adr` | the note, the design, the [Multimodal Composer draft](../epic-workshop-multimodal-composer-2026-09-03/epic-workshop-multimodal-composer.md) | **Merged** (PR #429, `cde0c59`): [ADR 2026-12-09](../../../docs/adr/2026-12-09-workshop-image-attachments.md). P1–P6 decided (Okey, 2026-12-09); P7–P15 are the ADR's choices |
| 1 | Host: the asset store, thumbnails and scaling, the attachment kind and session fields | `sprint/workshop-image-attachments-01-store` | the ADR | **Merged** (PR #437, `35481c6`) |
| 2 | Engine: the image resolver seam, `image_url` blocks, the model gate, text-only later turns | `sprint/workshop-image-attachments-02-wire` | the ADR | **PR open** (2026-12-09) |
| 3 | Composer: paste, drop, Attach image…, the pill, refusals (after lane C's slice 2) | `sprint/workshop-image-attachments-03-composer` | the ADR, the design | Not started |
| 4 | Bubble and viewer; export, recall and transcript labels; help (after lane D's slice 1) | `sprint/workshop-image-attachments-04-bubble` | the ADR, the design | Not started |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
| Slice D | Light theme: the Workshop ships warm-dark only | "Light" is the frame's tokens swapped for a light set, as the trailer-warning design did |
| Slice D | Where the screenshots go ("beside it") | A `screenshots/` folder beside `design.html`, 40 PNGs, so the note stays findable |
| Slice D | Points the note leaves open that the design had to draw | Each is assumed and listed in the design notes' "What the ADR must settle" (15 points); slice 0 confirms or changes them |
| Slice 0 | A new ADR, or an amendment to ADR 2026-11-27 | New: it adds a store, an engine seam and a model gate, not only a pill |
| Slice 0 | The six decisions pending with Okey (the orchestrator, 2026-12-09) | The design notes' leans, P1–P6 in the ADR. **Decided** (Okey, 2026-12-09) |
| Slice 0 | Which library scales and thumbnails (Q1 said "the host makes") | None: the Workshop webview's canvas does the pixel work and the host verifies the result from its header (P7) |
| Slice 0 | Metadata in a stored image | PNG, JPEG and WebP are always re-encoded, so no EXIF or location is stored or sent (P8) |
| Slice 0 | GIFs | Stored and sent as given, never scaled; a still thumbnail (P9) |
| Slice 0 | An asset no session references | Never deleted once sent; a pill removed before it was ever sent takes its file with it (P10). [Follow-up](../../tech-debt/2026-12-09-workshop-image-assets-are-never-swept.md) |
| Slice 0 | A window with no project folder, or several | Images are refused there, in words (P11) |
| Slice 0 | A message to an analysis tool that carries an image | Refused before dispatch (P12) |
| Slice 0 | Whether an image takes an attachment slot | Yes: one of the message's 7, at most 4 images (P13). Changes design-notes point 6 |
| Slice 0 | The image-only bubble | Today's "Shared N attachments" (P14). Withdraws design C18 |
| Slice 1 | Which bounds the session codec enforces | Shape only (64-hex asset, a known format, whole positive sizes, `scaledFrom` larger). The long edge and the bytes are the stage's: a session saved under one release's bounds keeps reading under another's |
| Slice 1 | A file under an asset's name whose bytes fail its digest | Replaced by the next write of that picture (the name says what its bytes must be), and reported as reused, never created, so removing a pill never deletes it |
| Slice 1 | Where the meta and the marker live | `shared/types/messages/workshop/images.ts` (the meta); `shared/constants/workshopImages.ts` (formats table, label, marker, byte words); `application/services/workshop/WorkshopImageAttachment.ts` (validator, clone, staged input) |
| Slice 2 | P15: a ceiling on one request's image bytes | Measured: twenty 1568-px JPEGs (12.6 MB as base64) went through to Claude Haiku 5.5 in 5.8 s, about 2,195 tokens an image. Taken: `requestBytes` 32 MiB, newest first, older images sent as a host line; `tokensPerImage` raised from 1,600 to 3,300 so the estimate matches. The ADR's open point records it |
| Slice 2 | Where the run's resolver comes from | The admitted choice (`workshopPersonaAdmission`) carries it, so every persona run that spreads the choice carries it; `boundaries.test.ts` pins the five call sites |
| Slice 2 | The images a marker may name during a run | The room's sent images plus those staged for this send: a message's artifacts are recorded only when its run completes |
| Slice 2 | "Again before dispatch" | The same gate, after the admitted choice resolves; a refusal there rolls the turn back with the draft restored (the composer's acknowledgement has already been sent) |
| Slice 1 | File sizes under 1 MB | "0.4 MB", as the ADR's D2 says ("the same way, to one decimal"); under 0.1 MB in whole KB. Design C22's "412 KB" yields to the ADR |
