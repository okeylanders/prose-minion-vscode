# Kickoff prompt: Workshop Room Controls (for Astra)

Paste this into Astra's session on `okeylanders/prose-minion-vscode`.

---

You're building the **Workshop Room Controls** epic for the Prose Minion VS Code extension. Read `AGENTS.md` first. Its sections on Workshop tab ownership, Rewind and Branch, the session codec, the context breakdown, reactions, transcript export, Passage Search requests, the help reference and Draft Edit's reasoning levels all apply.

## The brief

`.todo/epics/epic-workshop-room-controls-2026-11-29/README.md` has the order, the sprint outline and the working rules. Each item's note holds its decisions; the designs sit beside the notes:

- **#42, the pin and the layout:** `.todo/features/feature-workshop-pin-model-to-session/`: `design.md` (Q1–Q8) and `layout.md` (L1–L6). Nothing there is open.
- **#47, price, speed and cache:** `.todo/features/feature-model-price-speed-and-cache/`: the research, live checks, parts A–C, and its on-screen design (`design.md`, with its own D1–D7).
  - **Its decisions are settled:** the note's 1–7 and the design's D1–D7. Note decision 3's reading: tier and reasoning belong to the scope's choice of a model, and a pin holds model, tier and level, so #42's pin carries all three.
- **#40, #41, #43, #44, #46:** each note's Decisions table is settled.

## Start here

1. **Cut `epic/workshop-room-controls` from `main`.**
2. **Sprint 00 (design).** One ADR for the room's model controls (#42 and #47):
   - which model, speed tier and reasoning level a run uses, and where each is saved: the session's pin, or the scope's setting;
   - how a run carries them (`AgentRunOptions.model` and the run's completion options, read once at the start of a run, so a turn never mixes tiers or levels);
   - what follows the effective model: the window measure, prices, the cache clock, the reply's label and the header's chip;
   - the Google cache policy (`OpenRouterPromptCachePolicy`) and its clock.

   Add a runway (the files each sprint touches, checked against the code) and the sprint documents. Open the PR into the epic.
3. **Then the sprints in order:**
   - **01:** the layout;
   - **02:** the pin;
   - **03–05:** #47's parts A, B and C;
   - **06:** bubble polish (#40, #44, #43);
   - **07:** #41;
   - **08:** #46.

   Each sprint is its own PR into the epic, with its help section, tests and before-and-after screenshots for anything on screen.

## Ground rules

- **The engine has seams, not branches.** A per-run model, tier or reasoning level goes through run options the engine already has, or a new option that names no feature. Never put a Workshop branch in `AgentRunEngine`.
- **The session codec:** every new field is optional and exact, with no `schemaVersion` bump. An authentic session fixture from before each field must still read (ADR 2026-07-30).
- **Prices are approximate, never a cap** ("≈ $…").
- **A cost the reply shows is OpenRouter's billed `usage.cost`.**
- **A cache clock is an estimate, and says so.**
- **Logs** carry ids, counts, model ids and closed outcomes. Never the writer's text, a quote or a path.
- **Don't reopen a settled decision.** Ask Okey about anything that's genuinely his.
- **PRs:** a PR into `main` is Okey's release decision; never open one without him. Sprint PRs go into the epic, and Okey routes their reviews.
