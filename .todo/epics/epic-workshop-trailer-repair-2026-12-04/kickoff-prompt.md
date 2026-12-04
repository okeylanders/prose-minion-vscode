# Kickoff prompt: Dropped Trailers Show, the Helper Repairs Requests, and a Persona Opens a Saved Session (#71, #70)

The 2.18 bundle orchestrator, 2026-12-04. Run it unattended. [The bundle's ground rules](../../releases/v2.18.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

You're building #71 (minus H7) and #70 as one epic shipped in 2.18. Both change reply trailers, trailer outcomes, run completion and the persona prompts, so they share one lane and go in order. **H7 isn't yours:** it's on `fix/workshop-trailer-host-line` in another session, changing the host line in `completeWorkshopRun`. Build slice 0 now. **Start slice 1 only after the orchestrator tells you H7 has merged into `release/v2.18.0`** (then merge the release branch into your epic first), and slices 2, 4 and 5 only after it sends you Okey's answers on the leans.

## Read first

- **The [epic README](README.md):** the slice table you keep current, and E1.
- **#71's [note](../../features/feature-helper-repairs-tool-calls/README.md)** (Okey's words on how a retry draws are the spec) and **H7's [kickoff](../../features/feature-helper-repairs-tool-calls/kickoff-h7.md)** (so you know what it changes).
- **#70's [note](../../features/feature-workshop-persona-opens-saved-session/README.md).**
- **`AGENTS.md`:** **Workshop Trailer Outcomes**, **Workshop Reply Edit Actions** (directed runs, `finalReplyCheck`, `deferRetention`, ids-only presses), **Workshop Passage Search Requests** (results delivery, the second directed-run kind), **Workshop Native Tool Calls** (the engine has seams, never branches), **Helper Agent**, **Workshop Session Recall** (Go to message, the go-to trailer's settlement), **Workshop tab ownership** (a named open reveals its owner; resolve the destination before the first await), **Workshop Earlier Turns** (the jump), **Workshop split replies** (drawing parts of one stored turn) and **Workshop Rewind and Branch**.
- **ADR 2026-11-17** D13–D15 (trailer outcomes), **ADR 2026-11-10** (directed runs), **ADR 2026-11-05** (helper), **ADR 2026-11-25** (tabs), round three's go-to addendum (find it from **Workshop Session Recall**'s Go to message bullet).

## The slices

### 0. Runway and ADR

- **`runway.md`** in this folder, on the epic branch: per slice, the files it touches, checked against `release/v2.18.0` with paths, where a note's "What exists" no longer matches the code, and the lines H7 will change (from its kickoff).
- **Before code,** one ADR (`docs/adr/2026-12-04-workshop-trailer-repair.md`) or amendments to the owners, covering:
  - the warning's display view, derived from `trailerOutcomes` (kind, counts, the reason's fixed phrase), never the frame's text; which kinds warn (H8);
  - Dismiss, optional and exact on the turn, never told to the persona;
  - misspelled tags folded to a kind's `malformed` (H10);
  - the third `WorkshopDirectedRun` kind (Try again): ids only from the webview; the ask and the answer stored as their own turns; a trailer-only answer drawn into the original bubble; Rewind brings the warning back; offered only while the reply is the room's latest (H9);
  - the `tool-call-repair` helper policy, `proseMinion.workshop.toolCallRepair` (H6), what the helper is given and never given, and that a suggestion reaches the persona only after the production codec and settlement accept it (H2), never run by the host (H3);
  - the engine seam: `invalidRequestInstruction` may return a promise; `AgentRunEngine` names no feature;
  - #70: saved refs (`{sessionId}/{turnId}`, `{sessionId}`) on `<prose-minion-go-to-turn>` (O2), accepted only from recall results this conversation (O4), checked at commit through recall's projection, new drop reasons, and the open-in-tab route.
  Write H2–H10 and O2–O5 as leans marked "pending Okey"; the orchestrator will send the answers.

### 1. #71 slice 1a: the warning

The centered warning under a reply with dropped trailers, in host words from `workshopTrailerOutcomeWords`, with **Dismiss** (Try again comes in slice 2). Misspelled tags count as drops. Reactions don't warn. Use the warning's design from #71's folder (the orchestrator tells you when it lands). Its buttons need the full tab's button tokens, which lane D1 is adding; if they haven't reached `release/v2.18.0` when you get here, tell the orchestrator rather than defining them yourself.

### 2. #71 slice 1b: Try again

As the note's items 3–5: the directed run, the helper's checked suggestion with "What changed", host-computed "Did you mean…" names (H4), Okey's drawing rules, one attempt per press. Tests for each item of the note's completion criteria that this slice owns.

### 3. #71 slice 2: tool calls, automatically

The note's items 8 and 9, through the engine seam, within the existing correction budget. The host never runs a suggestion (test).

### 4. #70: open a saved session

The control on a reply whose go-to trailer names a saved ref; pressing it opens the session in a new Workshop tab, or reveals the tab that owns it (O3), and lands on the turn through the Earlier Turns jump; a gone turn opens at the end, a gone session says so. A bad or guessed ref is dropped and counted. The prompt teaches both ref kinds; the sync test decodes every taught form. Use the control's design from #70's folder.

### 5. #71 slice 3: the persona asks (only if Okey keeps it in 2.18)

The note's item 10. The orchestrator will tell you whether to build it or record it as a follow-up note.

## Done

Every slice Okey kept merged into the epic, the release PR open and APPROVED, merged with a merge commit, both notes' completion criteria checked, help and `AGENTS.md` current, and `live-pass.md` complete.
