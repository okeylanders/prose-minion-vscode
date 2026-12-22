# Build kickoff · I · When a reply is still all thinking

Read this [README](README.md), its three notes (each has the fix and completion criteria) and [#517's release verdict](https://github.com/okeylanders/prose-minion-vscode/pull/517#issuecomment-7963367081), which has the evidence. The reviewer's repro tests weren't committed, so write failing tests first. Work on `fix/all-thinking-follow-ups`, and open one PR into `release/v2.21.0`.

1. **Dictionary.** A `host-fallback` result is never recorded in the lookup history, by the same guard a persona's lookup has. A fast block that comes back all thinking is a failed block. Its line names the Reasoning setting or another model, never Max tokens: its ceiling is fixed.
2. **Workshop.** An all-thinking tool report ends with the host's line shown to the writer and makes no synthesis call. No later request presents the host's line as the assistant's reply.
   - **Decide what history holds for that turn,** for a persona reply and for a tool run. Record it in the run engine ADR's addendum (2026-07-10), and send the orchestrator the decision before you build it.
   - Rewind marks, Branch, the session codec and `inferenceCalls` stay sound: the call was billed, so its cost still shows. A session saved before this change still opens.
   - Check the directed runs too (edit offers, search results, Try again): an all-thinking answer must not be adopted as one.
3. **402 reserve.** Correct "an allowance never costs a request its place" in the ADR, and put the risk in its Risks and in help. On a 402 from a request that carried an allowance, either retry once without it, or name Max tokens and Reasoning in the message. Choose, and say why.
   - If you retry: never after any output arrived, never after a Stop, and never twice. Weigh that without the room the retry can come back all thinking and still be billed.
   - A 402 can't be provoked live here. Test it with a mocked transport, and say so in the PR.
4. **Reviewer's nit.** Trim the thinking room to the chosen speed's output limit (`getModelRunTokenLimits`), not the model's top limit.

The engine still names no feature. Examples are invented, never adapted from Okey's manuscript. Update help, AGENTS.md and the changelog. Run the full checks and `/code-review high`, then send the orchestrator (`session_01Urwcesj9p5w7ZmMM8jsx6Q`) the PR URL and full head SHA, on every new head. Planning notes go to the orchestrator; don't push to `main`.
