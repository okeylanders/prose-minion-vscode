# Feature #78: Attach Images to a Workshop Message

**Date Identified:** 2026-12-09
**Status:** **Built** (lane E slices 1–4 merged into `epic/workshop-image-attachments`, 2026-12-09; the release PR into `release/v2.19.0` follows). **Design approved** (Okey, 2026-12-09: "78 decisions approved": the design and the ADR's P1–P6). **Into 2.19** (Okey, 2026-12-09, in the 2.19 orchestration scope). **Decided** (Okey, 2026-12-09: "I agree with your leans on 78"): I1–I9 and Q1–Q3 as written. Needs a design pass (the pill, the bubble, the viewer, the refusals) and an ADR before code.
**Priority:** Medium
**Origin:** Okey, 2026-12-09: "#? attach images to messages."

## What exists

- **A September draft covers this and more.** [The Multimodal Composer epic](../../epics/epic-workshop-multimodal-composer-2026-09-03/epic-workshop-multimodal-composer.md) (Draft, 2026-09-03) plans images, audio and video, with an [architecture runway](../../epics/epic-workshop-multimodal-composer-2026-09-03/architecture-change-runway.md) and an [ADR seed](../../epics/epic-workshop-multimodal-composer-2026-09-03/adr-seed-durable-multimodal-workshop-messages.md). Its Sprint 02 (long paste) shipped on its own as the Pasted Text pill ([ADR 2026-11-27](../../../docs/adr/2026-11-27-workshop-pasted-text.md)). The rest was never started.
- **Some of the draft no longer matches the house rules.**
  - It plans a schema-v3 session format with a v2→v3 migration. Today's rule is optional, exact, forward-only fields with no `schemaVersion` bump (ADR 2026-07-30), as Selected Text, Pasted Text and Room Controls did.
  - It plans a typed-artifact rewrite (Sprint 01). Since then, `workshopThreadArtifactKinds` became the registry of attachment kinds (`lightbox-tile`, `selected-text`, `pasted-text`), and a new kind joins it.
- **Text only, end to end.**
  - Retained transcript content is a string (`OpenRouterMessage.content`).
  - The wire allows text blocks only (`OpenRouterWireMessage`, `OpenRouterTextContentBlock`).
  - The model catalog doesn't read `architecture.input_modalities`.
- **The webview's policy already allows `data:` images** (`img-src … data:` in `webviewHtml.ts`). The bubble strips images from Markdown on purpose: a model's image link can be a network beacon (`sanitizeMarkdownHtml`).

## Idea

The writer attaches an image to a message, and a persona that can see images sees it. **Images only**: audio, video and PDF stay in the draft epic for later.

## Decisions (Okey, 2026-12-09: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| I1 | How does an image get in? | Three ways: paste into the composer (a screenshot), drop a file on it, or **Attach image…** in the `+` menu (the host's picker). PNG, JPEG, WebP and GIF. It stages as an image pill above the composer, removable like the others. |
| I2 | Bounds | In `PROMPT_BUDGETS`, one canonical object: bytes per image (the draft's 10 MiB), images per message (4) and images per room (20). Over a bound, the image is refused in host words and the rest of the draft stays. |
| I3 | Which models? | Only a model whose catalog `architecture.input_modalities` includes `image`. With unknown evidence, none (the draft's invariant 3). A send with an image to any other model is refused before dispatch, in words naming the model, and the draft and pills come back. |
| I4 | Later turns on a text-only model | Images already in history are sent as one host line each, never dropped silently: "An image the writer attached (PNG, 1200×800); this model can't see images." |
| I5 | Retained history | It holds a reference, never bytes: a marker in the retained user message. The wire builder swaps each marker for an `image_url` block read from the store. The engine gets a seam (a resolver passed in run options), never a Workshop branch. Base64 exists only in the outgoing request (the draft's invariant 4). |
| I6 | Where the bytes live | Content-addressed files beside the sessions, read through containment and digest checks (the draft's invariant 8). A synced session keeps its images. See Q2. |
| I7 | What the writer sees | A thumbnail in the pill and on the sent bubble, and a viewer at full size. Only writer images the host supplies are drawn; Markdown images in a reply stay stripped. See Q1. |
| I8 | Export, recall, transcript | The label only ("Image: PNG, 1200×800"), like Selected Text (ADR 2026-11-14 D16). Tool sidecars, the helper and recall never receive an image. |
| I9 | Logs | Counts, byte sizes, dimensions and formats. Never a file name, a path or pixels. |

### Also decided (Okey, 2026-12-09)

| # | Question | Decision |
|---|---|---|
| Q1 | Thumbnails? The draft says no thumbnails and no bytes in the webview. | **Yes, small ones.** The host makes a bounded thumbnail (about 256 px, a few KB) and sends it as a `data:` URL; the full image opens on request. Without a thumbnail, a writer can't tell which screenshot they attached. |
| Q2 | Where do images live: in the project beside the sessions (synced by git, larger repo), or in the extension's own storage (not synced; another machine shows "image missing")? | **Beside the sessions**, in `prose-minion/sessions/assets/` as the draft planned, so a synced session keeps its pictures. |
| Q3 | Shrink large images before sending? | **Yes:** scale the long edge to 1,568 px (larger images cost tokens and are scaled down by providers anyway), keeping the original's format. |

## Design (slice D, 2026-12-09; approved by Okey)

- [design.html](design.html): the staged pill, the three ways in, each refusal, the model gate, the sent bubble, the viewer, a missing image. It links the webview's own stylesheets; [design.css](design.css) holds the proposed rules.
- [design-notes.md](design-notes.md): the choices made, the words, and what the ADR must settle.
- [screenshots/](screenshots/): every frame, dark and light, at 1240 and 760 px. `node .todo/features/feature-workshop-image-attachments/render.js` makes them.

## Completion Criteria

- [x] An ADR (or an amendment of ADR 2026-11-27) records the attachment kind, the storage, the engine seam, the session fields and the model gate, before code. ([ADR 2026-12-09](../../../docs/adr/2026-12-09-workshop-image-attachments.md), proposed; P1–P6 decided by Okey, P7–P15 the ADR's choices.)
- [x] Paste, drop and the picker stage an image pill; a bound or format refusal keeps the rest of the draft (tests). (Slice 3: `WorkshopImageAttachmentHandler.test.ts`, `WorkshopComposer.images.test.tsx`, `useWorkshopImages.test.ts`.)
- [x] A send to a model without image input is refused before dispatch, and the draft and pills come back (test). (Slice 2: `WorkshopImageSendGate.test.ts`.)
- [x] The request carries `image_url` blocks built from the store; retained history and session files hold references only; logs carry no name, path or pixels (tests). (Slice 2: `OpenRouterUserContentBlocks.test.ts`, `OpenRouterClient.userContent.test.ts`, `WorkshopImageContentParts.test.ts`; slices 1–4 assert the logs.)
- [x] A session from before the field still reads (authentic fixture, ADR 2026-07-30). (Slice 1: `workshop-session-v2-before-image-attachments{,-rolling}.json`.)
- [x] Later turns on a text-only model say what was attached (test). (Slice 2: `WorkshopImageContentParts.test.ts`; slice 3's composer note, C26.)
- [x] Export, recall and the transcript show the label only (test). (Slice 4: `WorkshopTranscript.test.ts`, "Image: PNG, 1200×800".)
- [x] The bubble's no-images rule for Markdown in replies still holds (the existing test). (Every image draws through lane D's `HostSuppliedImage`; `hostSuppliedImages.test.ts` lists who builds one.)
- [x] Screenshots, dark and light, of the pill, the bubble, the viewer and each refusal. ([evidence](../../../docs/pr-reviews/evidence/workshop-image-attachments/README.md), slices 3 and 4.)
- [x] A help section explains attaching images and which models can see them. (`packages/core/resources/help/workshop.md#images-on-a-message`.)

## Related Files

- `packages/core/src/shared/constants/workshopThreadArtifactKinds.ts` (the attachment-kind registry)
- `packages/core/src/infrastructure/api/providers/OpenRouterChatContracts.ts` (retained and wire message shapes)
- `packages/core/src/infrastructure/api/providers/OpenRouterClient.ts`, `orchestration/ConversationManager.ts`
- `packages/core/src/presentation/webview/components/workshop/WorkshopComposer.tsx` (paste handling; the Pasted Text pill's precedent)
- `packages/core/src/presentation/webview/components/shared/MarkdownRenderer.tsx` (`sanitizeMarkdownHtml`)
- `apps/vscode-extension/src/application/providers/webviewHtml.ts` (the webview's policy)
- [docs/adr/2026-11-27-workshop-pasted-text.md](../../../docs/adr/2026-11-27-workshop-pasted-text.md)
