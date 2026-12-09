# Feature: Personas Draw in Their Replies (SVG, then Mermaid)

**Date Identified:** 2026-11-27
**Status:** **Built for 2.19** in lane D (`epic/workshop-drawings`: PRs #424, #432, #436, #440; [ADR 2026-12-09](../../../docs/adr/2026-12-09-workshop-drawings.md)); release PR into `release/v2.19.0` under review. Into 2.19 (Okey, 2026-12-09, in the 2.19 orchestration scope). D1–D3 decided (Okey took Ada's leans, 2026-11-28); D2 amended 2026-12-09 (D4: the setting under Advanced; D5–D7 below; D8: the flag is the first of a family of optional tool instructions; D9: Next Prompt becomes its second entry, after the rest of 2.19; **done**). Medium. A short ADR: a new rendering path past the bubble's no-images rule.
**Priority:** Medium
**Origin:** Okey, 2026-11-27

## In Okey's words

> The model could include svg inline output and it render in the message
> bubble. That could make the more powerful models be able to communicate
> richly without enabling images for now. Right? Is there something else
> that might be better?

## What exists

- **The bubble forbids images on purpose.** `sanitizeMarkdownHtml`
  (`components/shared/MarkdownRenderer.tsx`) strips `img`, `style`, `object`
  and the rest: "even a harmless-looking Markdown image can become an
  automatic network beacon carrying prompt-injected data."
- **The renderer has a seam for this.** `MarkdownRenderer`'s `fencedBlocks`
  lets a fenced block render as its own element, falling back to an
  ordinary code block.
- **The webview allows `data:` images** (`img-src … data:` in
  `webviewHtml.ts`).
- **The HTML export's policy doesn't** (`default-src 'none'; style-src
  'unsafe-inline'`), so the export needs its own handling.

## Two kinds of drawing, and which is better

| | SVG | Mermaid |
|---|---|---|
| What a model writes | Raw shapes and text | A short text grammar: flowchart, timeline, mind map, quadrant |
| Good for | Freeform: a tension curve, an arc, a scene map | Structure: plot beats, relationships, timelines, who knows what |
| Reliability | Freehand layouts often overlap text | The library lays it out, so text never collides |
| Cost | No dependency | A large library in the webview |

For a writer's work (plot structure, relationships, timelines), **Mermaid
is usually the better tool:** the model says *what* connects, and the
layout is done for it. **SVG covers what Mermaid can't draw.** The lean is
both, SVG first because it's small (D1).

## Idea

1. **A fenced block draws.** A ` ```svg ` block in a reply renders as a
   drawing through the `fencedBlocks` seam; ` ```mermaid ` follows in
   step 2.
2. **SVG is drawn safely:**
   - it is sanitized with DOMPurify's SVG profile: no script, no
     `foreignObject`, no external `href`, no event handlers;
   - it is shown **as an image from a `data:` URI**, never as live markup.
     An SVG shown as an image can't run script or load anything;
   - it is bounded in bytes (`PROMPT_BUDGETS`). Over the bound, or failing
     to parse, it shows as the code block it was, with a host line.
3. **Mermaid (step 2)** renders in the webview with the library's strict
   security level, loaded only when a reply holds a diagram. Its bundle
   size is recorded in the PR.
4. **The prompt teaches restraint:** draw when a picture explains better
   than prose (an arc, a timeline, a map of who wants what), never for
   decoration. One drawing a reply is usual.
5. **The export draws them too.** The SVG goes inline, sanitized, or the
   export's policy gains `img-src data:`. A Mermaid diagram is rendered to
   SVG at export time, or kept as code (D3).
6. **Recall and context** see the code block as text. The model reads what
   it drew, no more.

## Decisions (Okey, 2026-11-28: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| D1 | SVG first, Mermaid first, or both together? | SVG first: no dependency. Mermaid as step 2. |
| D2 | A setting to turn drawings off? | Yes, on by default: a drawing costs output tokens. |
| D3 | Mermaid in the HTML export: rendered, or kept as code? | Rendered to SVG at export, so the file stands alone. |

### D2 amended (Okey, 2026-12-09)

> on drawings I think we should add a setting under the advanced tab that will turn that on/off ... When turned off the model doesn't have tool instructions for it [ to save on context ]... The model should know that it is available if the user turns it one.

| # | Question | Decision or lean |
|---|---|---|
| D4 | Where does the setting live, and what does off do? | **Decided:** a **Drawings in replies** row under Conversation settings → **Advanced**. When it's off, the persona prompts carry none of the drawing instructions. **Lean:** one short line stays, telling the persona that drawings exist and the writer can turn them on under Advanced, so it can offer when a picture would help. A change mid-room applies from the next turn through the system-message rebuild, as the memory suggestion level does. |
| D5 | When it's off and a reply writes an `svg` block anyway (the writer asked for one), does it draw? | **Lean: yes.** Drawing is safe either way; the setting controls what the prompt teaches and costs, not the renderer. |
| D6 | Default | **Decided (Okey, 2026-12-09): off.** "45: default to off". The off-state line tells the persona drawings exist and where to turn them on. |
| D7 | 2.19 scope | **Lean:** SVG (step 1) and Mermaid (step 2) both. Step 2 records Mermaid's bundle size; if it's too heavy, step 2 moves to the next round. |

### D8: the on/off flag is the first of a family (Okey, 2026-12-09)

> for the agent that's building the tool on/off flag for drawings... Let it know that that work should be open for us adding other tool on/off in the future. so users can save context by flipping off included tool instructions. The model will know tools exist and can ask the user to turn them on. I'm now sure which ones yet b/c the current set seems critical but I don't want to build in a way that would prevent us from easily adding more there to turn on/off.

**Decided:** build the drawings flag as the first entry of a general mechanism, so another set of tool instructions can be made optional later by adding an entry, not by building a second path. Which other tools join is not decided; today's set looks essential, so drawings is the only entry in 2.19.

**Leans for the shape** (the lane's ADR settles the details):

- **One closed table** of optional instruction sets. Each entry has an id, its setting, the prompt files it adds when on, the one line the prompt keeps when off, and its help section.
- **One reader.** The persona system-prompt assembly walks the table; no per-tool branch. A change mid-room rebuilds the system message from the next turn, as the memory suggestion level does.
- **When off,** the prompt keeps only the entry's one line. It says the tool exists and names the setting, so the persona can ask the writer to turn it on.
- **The Advanced tab draws one row per entry** from the table, with one component.
- **Settings** share a prefix, one boolean per entry, so the manifest and help tables stay plain.
- **The Context panel** measures each entry's prompt files under its own part.
- **A sync test** holds every entry to a prompt file, an off line, a help mapping and an Advanced row.

### D9: Next Prompt becomes the table's second entry (Okey, 2026-12-09)

> Should Next Prompt become the second entry in the optional-instructions table? Yes but we can do it after everything else finishes

**Decided:** fold #75's `proseMinion.workshop.nextPrompt.suggestions` and its prompt section into `WORKSHOP_OPTIONAL_INSTRUCTIONS` as the second entry, so Next Prompt stops being its own path. It's the last item of the 2.19 bundle, started once lanes A–E have merged into `release/v2.19.0`. The orchestrator kept them separate while #442 merges, to avoid churn and a second review of #435's approved code.

The work also proves that D8's "just an entry" holds for a second entry. For 2.19, whatever the entry needs to keep #75's behavior goes into the table, not into a special case:
- the default stays on (R5);
- a stray trailer is dropped and counted;
- the setting keeps its name, or moves under the shared prefix with a deliberate rename, since alpha has no compatibility promise.

The work needs a short ADR addendum (ADR 2026-12-09 and ADR 2026-12-04's 2026-12-09 addendum) and goes through release review like any lane.

**Done** (2026-12-09, [epic](../../epics/epic-workshop-optional-instructions-d9-2026-12-09/README.md)): [ADR 2026-12-09 D9](../../../docs/adr/2026-12-09-workshop-drawings.md#d9-amendment-okey-2026-12-09-next-prompt-is-the-tables-second-entry) and [ADR 2026-12-04 N13](../../../docs/adr/2026-12-04-workshop-trailer-repair.md#n13-amendment-2026-12-09-the-setting-is-an-optional-instruction-set). Next Prompt is the table's `nextPrompt` entry, `proseMinion.workshop.instructions.nextPrompt` (no migration: no released build had the old key), with an off line and a row under Advanced beside Drawings. The table needed no new field.

## Completion Criteria

- [x] An SVG block renders as a drawing; script, `foreignObject`, external
      references and handlers are removed, and it's shown as an image
      (tests, including hostile SVGs).
- [x] An over-bound or unparseable block stays a code block with a host
      line (test).
- [x] The bubble's no-images rule still holds for Markdown images (the
      existing test).
- [x] The HTML export shows drawings under its own policy (test).
- [x] The prompt and its sync test hold the bounds.
- [x] Step 2 adds Mermaid at the strict security level, loaded on demand,
      with its bundle size recorded.
- [x] A help section explains drawings and the setting.

## Related Files

- `packages/core/src/presentation/webview/components/shared/MarkdownRenderer.tsx`
  (`sanitizeMarkdownHtml`, `fencedBlocks`)
- `apps/vscode-extension/src/application/providers/webviewHtml.ts` (the webview's policy)
- `packages/core/src/application/services/workshop/export/WorkshopTranscriptHtml.ts` (the export's policy)
- `packages/core/resources/system-prompts/workshop-personas/`
