# Design notes: Attach Images to a Workshop Message (#78, slice D)

**Date:** 2026-12-09
**Status:** **Approved** (Okey, 2026-12-09). Slices 3 and 4 build against it and the ADR.
**Design:** [design.html](design.html) (with [design.css](design.css): the proposed rules, then the mock's page).
**Screenshots:** [screenshots/](screenshots/), `<theme>-<width>-<frame>.png`, at `deviceScaleFactor` 2.

## Changed by the ADR (2026-12-09)

**Approved** (Okey, 2026-12-09: "78 decisions approved": the design and the ADR's P1–P6). [ADR 2026-12-09](../../../docs/adr/2026-12-09-workshop-image-attachments.md) took these notes' leans, with two changes and two additions. Slices 3 and 4 follow the ADR.

- **C18 changed, and frames 6 and 7 are redrawn.** A message of images alone already has a rule: the bubble says "Shared N attachments" (ADR D11, P14).
- **Point 6 is reversed.** An image takes one of the message's 7 attachment slots, and at most 4 of them are images (ADR D2, P13). No frame changes: frame 3's four images and a file are five of the seven.
- **Two refusals the frames don't show:** no project folder open, or several (ADR D5, P11), and a message addressed to an analysis tool (ADR D9, P12). Both draw as frame 4's line.

## How it was made

- **The product's own styles.** The page links the webview's stylesheets in the order `index.tsx` and `WorkshopApp.tsx` import them. The header, thread, bubbles, pills, composer, sheet and model card are drawn by today's rules, in today's markup. Only the rules under "PROPOSED" in `design.css` are new.
- **Against today's composer.** Lane C's composer slice lands before slice 3. If it moves the tray or the controls row, the pill and the line move with them; nothing here depends on their place.
- **Light is a check, not a theme.** The Workshop ships warm-dark only. "Light" swaps the frame's tokens for a light set, as the trailer-warning design did, to show the new rules name no colour of their own.
- **Made-up content.** The words are *Alice*. The four pictures are drawn in the page (a map, a marked-up page, a timeline screenshot, a watch sketch), never a writer's.
- **To render:** `node .todo/features/feature-workshop-image-attachments/render.js`, from a checkout of `release/v2.19.0` or later. It prints each frame's overflow; every frame is within its frame at 1240 and 760 px.

## The frames

| # | Screenshot | What it shows |
|---|---|---|
| 1 | `01-staged-pill` | The full tab. An image pill beside a file pill, a Pasted text pill and the live Selected Text pill |
| 2 | `02-ways-in` | The `+` menu's new item; a file held over the composer; the pill while an image is being added |
| 3 | `03-the-pill` | One image; four (the bound) with a file; a scaled image; keyboard focus on the thumbnail |
| 4 | `04-refused-at-the-door` | Format, unreadable, bytes, images per message, images per conversation, several at once |
| 5 | `05-model-cannot-see-images` | Said before the send; refused at the send; the model list didn't load; the model browser's badge |
| 6 | `06-sent-bubble` | The full tab. Thumbnails above the bubble, with a file chip; a message of images alone |
| 7 | `07-viewer` | The full tab with the viewer open on image 2 of 3 |
| 8 | `08-image-missing` | A missing image on a sent bubble, its viewer, the model's line, a staged image gone missing |
| 9 | `09-later-turns-text-only-model` | The quiet note above the composer, and I4's line |
| 10 | `10-narrow-440` | The tray, a refusal and a sent message in a 440 px column |

## Choices made

Each is mine to defend and Okey's to overrule.

**The pill**

- **C1. A tile, not a capsule.** The thumbnail is 40 px, so the pill is a rounded tile of the pills' own surface and border. At the capsules' 24 px a screenshot can't be told from another, which was Q1's reason for thumbnails.
- **C2. The thumbnail opens the viewer; the × removes.** The same split as a Pasted text pill (label opens, × removes).
- **C3. It says "Image", then format and size: `PNG · 1200×800`. Never a file name.** A pasted screenshot has none, and a name would travel into the session file, the export and recall. The picture tells images apart.
- **C4. The size is the size as sent.** A scaled image adds `· scaled` on the pill; its tooltip and the viewer's foot say "scaled for sending, from 3024×4032". Bytes show in the tooltip and the viewer only.
- **C5. A new `image` glyph** for the menu item, the pending pill and the missing tile. The icon set has none.

**Getting in**

- **C6. "Attach image…" is the `+` menu's second item,** beside "Attach to this message", above "Add to standing context". Its second line: "rides one message; or paste or drop one".
- **C7. The whole composer is the drop target.** While a file is held over it, its edge is dashed coral and the hint line reads "Drop to attach the image to this message". Nothing else changes.
- **C8. A dashed "Adding image…" pill while the image is read, checked and stored.** Send is off until it settles, as it is while Pasted text is staging. The host waits too (the `@` rule, PR #271 F-01).

**Refusals at the door**

- **C9. One line under the pills, on its own row,** in the refused pill's amber. The draft and every other pill stay. It is a line, not a capsule, because these are sentences and a capsule that wraps draws badly (frame 10).
- **C10. It starts with what happened:** "Not attached." or "Not sent.", then why, then what to do when there is something to do.
- **C11. It has a ×, and clears on the next attach, remove or send.** `role="alert"`.
- **C12. Several at once: admit in order up to the bounds, then one line, counts first** ("2 of 5 images weren't attached: …"), as the trailer warning counts.

**The model gate**

- **C13. Two layers.** Where the webview knows the conversation's model can't see images, a line says so as soon as an image is staged, and Send is off (focusable, described by the line). The host's refusal at the send is always there, whatever the webview knew: the draft and pills come back with "Not sent."
- **C14. "Choose a model…" on the line** opens the header's model browser.
- **C15. A "sees images" badge on the model browser's cards,** so "a model that can" is findable. No filter in this lane.
- **C16. Unknown means no, and says why:** the model list didn't load.

**Sent**

- **C17. Thumbnails above the bubble, right-aligned, 96 px tall,** before the message's other attachment chips. Each is a button that opens the viewer. No caption; the tooltip and the accessible name carry format and size.
- **C18. A message of images alone keeps its bubble,** with today's line for an attachment-only message, "Shared N attachments" (`workshopTurnForWebview`; images count in N). The bubble is where the time, reactions and Rewind live. The model is sent no invented words. *(Changed by the ADR, P14: this first read "Sent without a message.")*

**The viewer**

- **C19. The Workshop's text sheet, with the image where the text would be** (`WorkshopModalShell`, the sheet's head and foot). Eyebrow "Sent attachment" or "Message attachment"; title "Image"; one line under it.
- **C20. The image fits the sheet. No zoom of its own.** "Open in editor tab" opens the stored file in VS Code's image preview, which zooms and pans.
- **C21. Previous and Next when the message carries several** ("Image 2 of 3"), also on the arrow keys. Escape or Close returns focus to the thumbnail.
- **C22. The foot states the facts:** `PNG · 1568×1018 · 412 KB · scaled for sending, from 3024×1964`.

**Missing, and text-only later**

- **C23. A missing image keeps its place:** a dashed tile, "Image missing", with the format and size the session still knows. The rest of the session reads as it was.
- **C24. Its viewer says where the file would be** (`prose-minion/sessions/assets/`) and what happens meanwhile: it isn't sent, and the model is told an image was attached.
- **C25. The conversation goes on.** A missing image is not a reason to refuse a later send; only a *staged* image whose file is gone refuses its own send.
- **C26. I4 gets one quiet note above the composer** when the conversation holds images and its model can't see them: "{Model} can't see the image in this conversation. It's told what was attached." Nothing is refused.

**Accessibility**

- **C27. Thumbnails are `alt=""` inside named buttons.** Names carry what the host knows: "View the image: PNG, 1200 by 800", "Show the image that was sent: …", "Image missing on this machine: …". The host never describes a picture.
- **C28. The pill is a `group`** named "Attachment: Image, PNG, 1200 by 800"; a disabled control stays focusable with its reason.

## The words

| Where | Words |
|---|---|
| Menu item | **Attach image…** · rides one message; or paste or drop one |
| Drop | Drop to attach the image to this message |
| Pending | Adding image… |
| Format | **Not attached.** That file isn't a PNG, JPEG, WebP or GIF image. |
| Unreadable | **Not attached.** That image couldn't be read. It may be damaged, or not the kind of file its name says. |
| Bytes | **Not attached.** That image is 14.2 MB, and an image can be at most 10 MB. |
| Per message | **Not attached.** A message can carry 4 images. Remove one to attach another. |
| Per conversation | **Not attached.** This conversation already holds 20 images, the most it can. |
| Several | **2 of 5 images weren't attached:** 1 was over 10 MB, and a message can carry 4. |
| Model, before the send | **{Model} can't see images.** Choose a model that can, or remove the image, to send. |
| Model, at the send | **Not sent.** {Model} can't see images. Choose a model that can, or remove the image, and send again. |
| Model unknown | **Not sent.** Prose Minion couldn't check whether {Model} can see images: the model list didn't load. Try again in a moment, or remove the image. |
| Staged image gone | **Not sent.** An image's file is no longer on this machine. Remove it to send. |
| Later turns, text-only | {Model} can't see the image in this conversation. It's told what was attached. (plural: "the 3 images") |
| Missing tile | **Image missing** · PNG · 1200×800 |
| Missing, in the viewer | The session remembers a PNG image, 1200×800, but its file isn't here. Images are kept beside the sessions, in `prose-minion/sessions/assets/`. If this session came from another machine, bring that folder along too. Until then the image isn't sent with later messages, and the model is told an image was attached here. |
| Viewer, sent | The image as it was sent with this message. |
| Viewer, staged | The image that will go with your next message. |
| Viewer, loading | Loading the image… |
| Image-only bubble | Shared 3 attachments (today's line; not new) |
| To the model, text-only (I4) | An image the writer attached (PNG, 1200×800); this model can't see images. |
| To the model, missing | An image the writer attached (PNG, 1200×800); its file is missing, so it can't be shown. |

No line names anyone by pronoun. The numbers come from `PROMPT_BUDGETS`, never from a string.

## What the ADR must settle

The design assumes the first answer in each. Where the ADR chooses otherwise, the named frames change.

1. **Bytes cross from the webview to the host at intake.** A pasted or dropped image exists only in the webview, so its bytes travel once, webview to host. That departs from Selected Text's rule and the draft's invariant 2, on purpose. Assumed: the webview checks type and size before it posts; the host checks again and trusts nothing; the picker's file is read on the host and never crosses.
2. **What is stored, and which size the label carries.** Assumed: the store keeps the image as sent (scaled when Q3 applies), one content-addressed file; the label's size is the size as sent; the original's size is kept as a fact for "scaled from". If the original is stored too, C4 and C22 need a second look.
3. **How thumbnails reach the webview.** Assumed: by attachment id on request, held in memory, never in `setState` and never in the session file. Twenty `data:` thumbnails in every session-state post would be the wrong default.
4. **How the full image reaches the viewer.** Assumed: a `data:` URL on request, by id, correlated, never persisted (the policy already allows `data:` images). The alternative is a webview URI with the assets folder in `localResourceRoots`, which puts a path in the webview.
5. **Whether the webview learns which models see images.** C13's first layer, C15 and C26 need a per-model flag in `MODEL_DATA` (yes, no, unknown). Without it, those three go and the host's refusal at the send stands alone (frame 5's second and third rows).
6. **What counts toward each bound.** *(Settled otherwise by the ADR, P13: an image takes one of the 7 slots, at most 4 images.)* Assumed here: images have their own per-message bound (4) and take none of the 7 attachment slots; the conversation's 20 counts images in the ledger plus staged ones, so a Rewind lowers it and a Branch copies it.
7. **A missing image on later turns.** Assumed: a host line in its place, as I4 does for a text-only model, never a refused send (C25). Also when "missing" is learned: at open, or when a thumbnail is asked for.
8. **GIFs.** What is sent (the first frame, or the file), whether the thumbnail and viewer animate, and how Q3's "keeping the original's format" holds for an animated one. Assumed for the design: a still thumbnail, and the label `GIF · 480×270`.
9. **A paste that holds both text and an image** (a spreadsheet range, a web page). Assumed: text wins and the paste behaves as today; an image is staged only when the clipboard holds an image and no text.
10. **Dropping in a VS Code webview.** Files from the system's file manager arrive as drop events. A drag from VS Code's own Explorer may need Shift held (VS Code's rule for dropping into a webview). Confirm in the Extension Development Host; if so, the help says it and C7 stands.
11. **"Open in editor tab".** It opens the stored asset through `ShellService`, so the writer sees a path under `prose-minion/sessions/assets/`. Their own file, but say yes or no (C20). Without it the viewer has no zoom.
12. **An image-only message.** What the retained user message holds (no invented words) and what the bubble says. *(Settled by the ADR, P14: an empty body, and today's "Shared N attachments".)*
13. **Units.** The bound is 10 MiB; the words say "10 MB". Pick the unit the writer reads and round the same way everywhere.
14. **Before the reply commits.** Thumbnails draw at once. Whether the viewer opens while `sentAttachmentsPending` holds, or says "Available after the reply" as the chips do.
15. **The refusal line as a shared rule.** `.pm-ws-comp-attachment-line` could also carry Pasted text's refusal, which today is a capsule. Not required by this lane.

## Not in this design

- **Export, recall and the transcript** draw nothing new: the label only, "Image: PNG, 1200×800" (I8).
- **Images in replies.** Markdown images in a reply stay stripped; only host-supplied writer images are drawn.
- **Audio, video, PDF, remote URLs, editing or cropping.** The draft epic's, for later.
- **A filter for image models** in the model browser.
