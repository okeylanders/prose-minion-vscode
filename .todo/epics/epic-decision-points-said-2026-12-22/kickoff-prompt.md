# Build kickoff · G · Decision Points and *said*

Read the [ground rules](../../releases/v2.21.0-bundle-ground-rules.md), this [README](README.md), the [note](../../archive/tech-debt/2026-12-22-decision-points-flags-said.md) and `AGENTS.md` on `release/v2.21.0`. Work on `fix/decision-points-said`, and open one PR into `release/v2.21.0`.

1. In `packages/core/resources/system-prompts/writing-tools-assistant/focus/decision-points.md`, remove the "**Speech:** said, told, asked, answered" line from the verbs to flag. Under "When Middle-Gradient IS Appropriate", add: plain speech tags (*said*, *told*, *asked*, *answered*) are meant to be invisible; do not flag them or suggest a louder tag.
2. Make the same change in the tool's fallback text. Fix any example in the prompt that pushes a plain tag.
3. Add a test that pins the carve-out in both the prompt and the fallback, and that neither lists a speech tag as a verb to flag.
4. Change nothing else in the prompt or the tool's table entry. If help repeats the old claim, fix it there. No ADR is needed: this is prompt text with no contract change.

**Shared file:** lane F (`fix/restraint-and-verbs-reports`) is adding two tools to the same fallback file and registry. Keep your diff to Decision Points' own text. Whichever PR merges second merges release in.

Every example is invented, never adapted from Okey's manuscript. Run the full checks and `/code-review high`, then send the orchestrator (`session_01Urwcesj9p5w7ZmMM8jsx6Q`) the PR URL and full head SHA, on every new head. Planning notes go to the orchestrator; don't push to `main`.
