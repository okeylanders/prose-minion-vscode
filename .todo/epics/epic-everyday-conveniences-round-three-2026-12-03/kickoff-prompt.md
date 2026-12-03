# Kickoff prompt: Everyday Conveniences, Round Three

Okey, 2026-12-03. For Astra. Run it unattended. The ground rules of [the Persona Measures unattended addendum](../epic-persona-measures-2026-11-27/unattended-addendum.md) apply, and so does the release loop under **Release branches** in `AGENTS.md`. Where this prompt differs from either, this prompt wins.

---

You're building ten small writer features as one epic, shipped in 2.18. **Every item is decided.** The decisions are in each source note's Decisions table, plus two more in the [epic README](README.md) (P3 and W1). Build them as written. Don't redesign. Where a note leaves something open, take the lean it gives, or the nearest thing to the note's intent, and record it in the README's "Defaults taken" table.

## Read first

- **The [epic README](README.md):** the ten items, their source notes, the slice table you keep current, and the two added decisions.
- **Each slice's source note** before you start that slice: what exists, the idea, the decisions and the completion criteria. The completion criteria are the slice's tests.
- **`AGENTS.md`,** especially:
  - **Release branches**;
  - **Workshop tab ownership** and **Workshop Rewind and Branch** (slice 6);
  - **Workshop room model controls** (slice 3);
  - **Workshop Pinned Context** and **Workshop Excerpt Re-read** (slice 5: one room operation, never one message per file);
  - **Workshop File Reads**, **Workshop Trailer Outcomes** and **Workshop Persona File Edits** (slice 7);
  - **Workshop Widget Replies** and **Workshop Session Codec Evolution** (slice 8);
  - **Workshop Session Recall** (slice 9);
  - **Workshop help reference** (every slice: a feature is done when its help section explains it).

## Branches

1. Cut **`epic/everyday-conveniences-round-three`** from `release/v2.18.0`, and push it.
2. Make one sprint branch per slice, named as the README's table names it, each with its PR into the epic.
3. **Merge each sprint PR yourself** once the full tests, lint, typecheck and build pass, and you've checked its note's completion criteria.
4. **One slice at a time,** in the order below. Cut each from the epic after the one before it has merged, so the shared lists conflict at most once.
5. **Merge `release/v2.18.0` into the epic** before slice 6, and again before the closing slice. Other work keeps landing there. Conflicts come mostly in shared lists: `PROMPT_BUDGETS`, the trailer-outcome words, the architecture tests' closed module lists, `help/index.json` and `AGENTS.md`. Keep both sides' entries.

## The slices

**In every slice:**
- the help section that describes the feature is updated, `help/index.json` maps it, and `helpReferenceSync.test.ts` passes. Regenerate the help tables only if the manifest changed;
- `AGENTS.md` is updated wherever it describes behavior the slice changes;
- every visible change gets screenshots at the widths its note names (300px and 440px if it names none), dark and light. Use a Playwright harness in `docs/pr-reviews/evidence/conveniences-r3/`, as earlier slices did (for example `docs/pr-reviews/evidence/lightbox-slice-2a-visual/harness.js`);
- logs carry ids, counts and outcomes, never a path, title, quote or message;
- the webview CSS floor test (`webviewCssFloor.test.ts`, Chromium 114) passes.

### 0. Runway and ADR amendments

- **A runway** (`runway.md` in this folder, on the epic branch): for each slice, the files it touches, checked against `release/v2.18.0` with paths. Say where a note's "What exists" no longer matches the code, and what you'll do about it.
- **The ADR amendments, before any code:**
  - ADR 2026-09-30 (Rewind and Branch), D2 and §6, and the tabs ADR (2026-11-25), D5: Branch opens an unsaved room from any source and writes no file (slice 6);
  - ADR 2026-11-29 (Room Controls): a pick in a pinned room re-pins it, and the run-settings rows change the pin (slice 3, P1, P2 and P3);
  - the Conversation Widgets ADR (2026-07-22): Gesture Playground's menu-only call, and Commit and More gestures working without a dictionary (slice 8).

### 1. The newline hint (#54)

As the note says. Also:
- **Alt/Option+Enter must actually insert a newline** at the caret, not just skip the send. Test the text that results, and that Undo removes it.
- **The hint names the platform's key:** "⌥+Enter" on macOS and "Alt+Enter" elsewhere.
- **Keep the existing rules:** with the `@` list open, Alt/Option+Enter does what Shift+Enter does today. Nothing acts during IME composition.

### 2. The picker's settings panel (#53)

As the note says. Check whether `position: sticky` keeps the panel in view at 500px. If it doesn't fit, keep the panel directly under the list, and say so in the PR.

### 3. A pick in a pinned room (#52)

P1 and P2 from the note, and **P3** from the epic README.
- **Bind the pick to the room it was made in,** by room revision, as Room Controls binds a pin. A pick that reaches a replaced room is dropped.
- **The new pin copies** the model's saved speed and reasoning for the Workshop scope, or Standard and the model's default reasoning when none are saved, as pinning does.
- **The picker's notice says what a pick does,** in the note's words, including the new-cache line for a model change.

### 4. The Memory modal's settings link (#50)

As the note says. It's webview only.

### 5. Remove all in a fresh room (#56)

- **"Every attachment" means the room's context attachments,** the Context panel's pills. Message attachments staged above the composer and the excerpt stay.
- **The host decides "no messages yet,"** not just the webview. A request that arrives after the first message is refused in host words.
- **One room operation:** a new route on `WorkshopContextHandler`, carrying `roomRevision` and a webview-minted `requestId`, run through the room's mutation path as Attach missing is (`runContextRefresh`). A replaced room refuses it, and nothing is removed.
- **The pinned list is never written.**

### 6. Branch into an unsaved tab (#38's rest)

B1 and B2 from the note.
- **Branch from here, from any room, opens a new tab holding the cut room, unsaved,** through `rewindWorkshopSession`. It writes no file. Remove the saved-branch path and its saved-source checks entirely. Alpha rules: no dual behavior.
- **The new room** gets its own rolling slot and session identity under the tabs rules. It never claims the source's named session.
  - Its title says where it came from ("… — branch, unsaved").
  - It keeps what Branch keeps today (the pinned model, the cache key), except anything that names the source's file.
- **Rewind's confirm** offers "Branch in new tab instead", which reaches the same operation.
- **Resolve the destination before the first await** (Workshop tab ownership). The source tab, its file, its claims, its held search results and its composer stay as they were.
- **With no workspace folder or several roots,** the new room lives in memory, as any tab does there. Enable Branch there if the tabs rules allow it. Otherwise keep it disabled, and record that as a default.
- **Rewrite AGENTS.md's "Branch" bullet** under Workshop Rewind and Branch.

### 7. Highlights in any file (#58)

Build exactly what the note's [kickoff](../../features/feature-workshop-highlights-any-file/kickoff-prompt.md) gives under "What to build" and "Tests", with HX1–HX3. **Its "Branch" and "Shipping" sections don't apply.** This slice is a sprint PR into the epic, like the others.

### 8. Gesture Playground without the dictionary (#51)

- **`design.md` is the spec:** every state, its words and accessible names, and Q1–Q9 as decided.
- **Put each of your screenshots beside Fable's PNG for the same state** (`assets/`). A state you can't build as drawn: build the nearest thing, show both images, and list it in the live-pass checklist. Don't redesign.
- **Commit and More gestures must work without a dictionary.** That means changing:
  - the modal's gates;
  - the host's draft validation;
  - the config codec, so an empty dictionary is valid.

  The host still always writes the field. A session with an empty dictionary is a forward-only change: an older build may refuse it. Say so in the ADR addendum, and keep the existing session fixtures reading.
- **The menu-only prompt** has its own output ceiling in `PROMPT_BUDGETS`, and a worked example that decodes through the production codec, held by a sync test.
- **The live comparison** of menus with and without the dictionary needs a model key. If you have none, say so in the PR, and put the comparison in the live-pass checklist for Okey.

### 9. One recall window (#55, part)

Decision W1. **Paging is not this slice.**
- **One shared number** in `PROMPT_BUDGETS.workshopTranscriptRecall` replaces `searchSessions`, `todoSessions` and `catalogSessions`, at 200. `transcript.todos`' `<recent>` then allows 1–200.
- **Update the recall grammar's stated limits** (`transcript-recall-capability.md`: "at most 50; without it, the newest 50" for to-dos) and the help. `transcriptRecallPromptSync.test.ts` holds them to the number.
- **Check each read still fits:**
  - a to-do read over 200 sessions stays within `readSourceBytes`, and says how many sessions it scanned when it stops short;
  - a 200-session catalog is fitted to the room as other recall results are, or says how many sessions it left out.

  Test both.
- **Leave `bookmarkSessions` as it is.** It isn't part of this decision.

### 10. The BYOK help section (#32)

Add the note's drafted section to `overview.md`, after "Settings and models", as written.
- Check the OpenRouter link still works.
- It names no fee, allowance or price.
- No existing section id changes.
- A test shows `help.search` finds it for "Claude account", "OpenAI key" and "BYOK".

### Close

1. **`live-pass.md`** in this folder: a checklist for Okey's Extension Development Host run, one block per slice. It includes P3's confirmation, #51's live comparison if you couldn't run it, and any state you couldn't build as drawn.
2. **Check `AGENTS.md`** against every slice.
3. **A memory-bank entry.**
4. **The README's slice table** shows every PR.
5. **Don't edit the source notes or `.todo/features/README.md`.** Ada updates them on `main` after the release PR merges.

## Shipping

1. Once the closing slice is merged into the epic, **merge `release/v2.18.0` into the epic** and run the full checks again.
2. Open **`epic/everyday-conveniences-round-three` → `release/v2.18.0`.** Its description lists every slice's PR, the test counts before and after, the bundle size change, a link to the visual evidence, the live-pass checklist, and every default you took.
3. **The release reviewer** is a Claude session that checks hourly for open PRs into `release/v2.18.0` whose head branch is in `.todo/releases/v2.18.0-review-queue.md`. This epic is listed there. Its PR comment starts with exactly `Release review: APPROVED` or `Release review: CHANGES NEEDED`, followed by a ledger ranked P1, P2 and P3.
4. **On CHANGES NEEDED:** fix every P1 and P2 on the epic with a sprint PR, merged on green, and reply on the release PR finding by finding. A P3 you leave gets a `.todo/tech-debt/` note named in that reply.
5. **On APPROVED for the PR's current head commit:** merge with a **merge commit**, never squash or rebase. An approval of an earlier commit doesn't count.
6. **Record the review** in `docs/pr-reviews/`.
7. **Never touch `main`. Don't wait on Okey.**

## Hard stops

Stop, say where you stopped in the README's status line, and say why, if:
- a test can only pass by skipping, loosening or deleting it;
- a boundary test would need weakening rather than a deliberate list update named in the runway;
- a decision in a note or the README proves impossible as written. Say which one, and what you'd do instead;
- a group and path can't be resolved through `resolveConfiguredResource` without changing that rule (slice 7).

A hard stop in one slice doesn't stop the others. Skip to the next slice that doesn't depend on it, and say so.
