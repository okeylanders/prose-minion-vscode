# Kickoff prompt: Attach Images to a Workshop Message (2.19, lane E, #78)

The 2.19 bundle orchestrator, 2026-12-09. Run it unattended. [The bundle's ground rules](../../releases/v2.19.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

**Spec:** the [#78 note](../../features/feature-workshop-image-attachments/README.md). I1–I9 and Q1–Q3 are decided (Okey, 2026-12-09: "I agree with your leans on 78"): images only; paste, drop or Attach image…; bounds in one `PROMPT_BUDGETS` object; a model gate on catalog `input_modalities`, unknown means no; retained history holds references, never bytes; content-addressed files in `prose-minion/sessions/assets/`; small host-made thumbnails (~256 px); the long edge scaled to 1,568 px; export, recall and transcript show the label only; logs carry no name, path or pixels. The [Multimodal Composer draft](../epic-workshop-multimodal-composer-2026-09-03/epic-workshop-multimodal-composer.md), its runway and ADR seed are background; where they disagree with today's rules (a v3 schema, a typed-artifact rewrite), today's rules win: optional, exact, forward-only fields (ADR 2026-07-30) and a new kind in `workshopThreadArtifactKinds`.

Read **Workshop Seed Delivery** (attachment kinds and identity), **Workshop Selected Text** (a pill, the send's room check, the composer's restore), **Workshop Composer `@` Mentions** (a send waits for staged reads), **Workshop Native Tool Calls** (the engine's seams, never a Workshop branch), **Workshop Transcript Export** and **Workshop Rewind and Branch** in `AGENTS.md`, and ADR 2026-11-27 (Pasted Text).

## Design (slice D)

A Fable session saves an HTML design in the feature folder: the staged pill with its thumbnail, the sent bubble's thumbnail, the full-size viewer, and each refusal (format, bytes, count per message and per room, a model that can't see images, an image missing on this machine). Both themes, 760 and 1240 px. **Okey approves it before slices 3 and 4 build against it.**

## Slice 0: the ADR

A new ADR (or an amendment to ADR 2026-11-27; say why): the attachment kind and its identity; the asset store (content addressing, containment and digest checks, what happens to an asset no session references, and how lane B's session-file watcher treats `assets/`: it must not match); the turn fields; the engine seam (a resolver passed in run options that swaps each marker for an `image_url` block; base64 only in the outgoing request); the model gate and its refusal before dispatch with the draft and pills returned; I4's host line on a text-only model; scaling and thumbnails (which library, or none: say what it costs the bundle). Send the orchestrator the ADR PR before merging it.

## Slices 1–4

As the README's table says. Sequencing: **slice 3 starts after lane C's composer slice merges into `release/v2.19.0`**, and **slice 4 after lane D's renderer slice (its slice 1)**; merge `release/v2.19.0` in first. The orchestrator tells you when each lands. Slices 1 and 2 don't wait. The bubble draws only host-supplied writer images; Markdown images in replies stay stripped.

## Done

All slices merged into `epic/workshop-image-attachments`; the release PR APPROVED and merged; the note's criteria checked and its status updated; help and `AGENTS.md` current; screenshots of every state; `live-pass.md` complete (paste, drop, the picker; a vision model and a text-only one; a synced session on another checkout; the viewer; export).
