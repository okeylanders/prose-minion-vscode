# Build kickoff · H · Thinking gets its own allowance

Read the [ground rules](../../releases/v2.21.0-bundle-ground-rules.md), this [README](README.md), the [spec](../../archive/tech-debt/2026-12-22-thinking-spends-the-whole-reply-limit.md), and `AGENTS.md` on `release/v2.21.0`: Draft Edit's reasoning levels, Workshop room model controls, Costs and your own provider key, Helper Agent, and the engine's rules. Work on `fix/thinking-allowance`, and open one PR into `release/v2.21.0`.

## 00 · Find out who is affected, then the ADR

1. **Reproduce through production code,** not a hand-built request: the real runner, client and default settings, on invented text. One Assistant tool first.
2. **Map every call that sends `maxTokens`:** the Assistant tools, Workshop host and guest replies, tool sidecars, `analysis.run`, report batches, the context assistant, dictionary, widgets, searches, the Lightbox. For each, say what ceiling it sends, whether thinking counts against it, and whether it's affected. Test the Workshop's persona replies and one sidecar live.
3. **Write a short ADR addendum** and send the orchestrator its commit, with the map, before the fix. It settles:
   - how large the allowance is, and how it relates to the reasoning effort the writer picked for that model and scope (`modelRunPreferences`, a room's pin). An allowance added only to `max_tokens` doesn't cap thinking: at low effort one run still used 10,000. Say what holds the reply's share;
   - what is sent for a model whose reasoning is mandatory, one that can turn it off, and one the catalog doesn't know;
   - the effect on context-window preflight, on prices shown before a run, and on a report batch's approved plan.

## 01 · The fix

- Reuse Draft Edit's `reasoningRequest` and the catalog's reasoning facts. Don't write a second rule, and don't put a feature branch in the engine.
- **"Max tokens" means the reply's length.** Update the setting's description and help to say thinking is billed on top.
- **A reply that is still all thinking says so** and names the setting, as `draftEditCeilingRejection` does. An empty report is never saved as a report.
- **Costs stay honest.** Prices shown before a run account for the allowance or say what they leave out. Cost words go through the one helper (#510).
- Fix every affected call in the map the same way. If one needs a different answer, say so before building it.

## Tests and evidence

- Pin the request's ceiling and reasoning fields for the three kinds of model.
- Pin the all-thinking reply's message, and that nothing is saved.
- Live, through production code on the shipped defaults: at least three writing tools and one Workshop persona reply each return text. Keep paid runs few, and record counts and finish reasons only. The check in the installed extension is Okey's, in the live pass.
- Changelog line, under Fixed: writers on the default settings could get an empty report in 2.19 and 2.20.

Every example is invented, never adapted from Okey's manuscript. Regenerate the help tables if the manifest changes. Run the full checks and `/code-review high`, then send the orchestrator (`session_01Urwcesj9p5w7ZmMM8jsx6Q`) the PR URL and full head SHA, on every new head. Planning notes go to the orchestrator; don't push to `main`.
