# Feature #77: A Persona Can Ask `resource.read` for Line Numbers

**2.20** · Merged into `release/v2.20.0` in [#480](https://github.com/okeylanders/prose-minion-vscode/pull/480) at [`ea7712512`](https://github.com/okeylanders/prose-minion-vscode/commit/ea7712512f01a4d77a3069fb46ef2b96dc70ddf6). [Epic progress](../../epics/epic-workshop-reads-search-2026-12-15/README.md)

**Date Identified:** 2026-12-08
**Status:** **Decided, in 2.20** (Okey, 2026-12-11: "add 77 with your leans, plus 81 and the bugs"). N1–N8 stand as written. Small to medium; an amendment to [ADR 2026-11-14](../../../docs/adr/2026-11-14-everyday-conveniences.md) D1–D8 (File Reads), no new ADR.
**Priority:** Medium
**Origin:** Okey, 2026-12-08, with a screenshot of Jill's reply after reading `Drafts/chapter-6.11.md` in full: "Okay, 6.11 is read in full, all 323 lines. The read doesn't number lines, so I'm matching the to-do's 11, 105 and 291 by order…". Okey: "can we add an argument to the read tool so that line numbers can be flagged for turn on and the model can see line numbers".

## The problem

A persona often has to match a line number: from a to-do, a Problem (`problems.read`), a highlight, a search result, or the writer's own "around line 105". `resource.read` delivers a file's text with a header (`Lines: 1-323 of 323.`), but the lines themselves carry no numbers. So the persona counts by order, which is slow and error-prone on a long chapter.

## What exists (checked on `release/v2.18.0`)

- **The read is `WorkshopResource*`** in `application/services/workshop/`: the codec (`WorkshopResourceXmlCodec.ts`), the plan and fit (`WorkshopResourceReadPlan.ts`, `reads/WorkshopReadWindowFit`), the renderer (`WorkshopResourceReadRenderer.ts`), and the instruction (`WorkshopResourceInstruction.ts`, code, frozen per conversation).
- **`resource.read` takes** `<group>`, 1 to `readPaths` of `<path>`, and `startLine` / `endLine` beside exactly one path (AGENTS.md, Workshop File Reads).
- **The renderer writes each file as** a header (`Lines: a-b of N`) and then `file.lines.slice(...).join('\n')` in a neutralized fence (~line 178). The numbers are already known there.
- **Bounds measure the delivered text:** `readBytes`, `readBytesMulti` (fair shares), `readMinimumBytes`, the half-the-room window fit, and the `line-too-long` outcome. A line is never cut.
- **Every continuation is a complete one-path call that decodes as written** (`resourceReadPromptSync.test.ts`), and the native tool-call translator maps fields through `WORKSHOP_NATIVE_CALL_FIELDS`.
- **Manifest rows carry each file's line range and fingerprint** (`deliveredSources`), and the writer's Read in reader shows what was read.

## Leans (decided 2026-12-11, as written)

| # | Question | Lean |
|---|---|---|
| N1 | The argument | An optional `<lineNumbers>on</lineNumbers>` on `resource.read`. Absent means off. The codec accepts `on` or `true`, case aside, so a native call's boolean `true`, which the translator writes as text, reads too. Anything else is refused (`invalid-line-numbers`). The prompt teaches `on`. It joins `WORKSHOP_NATIVE_CALL_FIELDS` under `lineNumbers`. |
| N2 | The format | Each delivered line starts with its **real** line number in the file (so a read from `startLine` 100 starts at 100), right-aligned to the read's widest number, then a tab, as `cat -n` does. Blank lines are numbered too. The header says it once: "Numbered: each line starts with its line number and a tab; the number is not part of the file." |
| N3 | Default and reach | **Off by default,** so today's reads cost what they cost. It works with `startLine` / `endLine` and with multi-file reads, each file numbered by its own lines. |
| N4 | Cost and bounds | Prefixes count toward everything that measures the delivered text: the window fit, `readBytes`, the fair shares, `readMinimumBytes` and `line-too-long`. A numbered read fits a few fewer lines, never more than its bound. For prose (long paragraph lines) the cost is small: about 5–7 bytes per line, around 2 KB for Jill's 323 lines. |
| N5 | What the writer and the records see | Fingerprints and manifest rows stay over the file's own text, never the prefixes. The Read in reader shows the text as it does now. The card's metadata notes "line numbers", so the writer can see the read was numbered. |
| N6 | Continuations | A numbered read's continuation hints carry `<lineNumbers>on</lineNumbers>`, and the sync test decodes them as written, as it does every hint. |
| N7 | What the prompt teaches | Ask for line numbers when you need to find or cite lines (a to-do, a Problem, a highlight, a search result, the writer's "line 105"). **Never copy a number into a quote:** file edits, highlights and edit offers anchor on the file's exact text, so a quote with a prefix won't anchor and is dropped (counted, as now). A test holds the instruction's wording. |
| N8 | Scope | `resource.read` only. The excerpt frame and `history.diff` keep their forms. A follow-up can number those if this proves useful. |

### Things to watch at build time

- **The instruction is frozen per conversation** (`WorkshopResourceInstruction.ts`). An existing conversation doesn't learn the field until a new one starts. The codec accepts it from any conversation.
- **The quote risk in N7** is the real one. If drops from prefixed quotes show up in trailer outcomes, a later change could strip a leading `^\s*\d+\t` from a quote before anchoring. Don't add that pre-emptively: it would let a model's mistake through silently.

## Open questions

1. **Which release?** **Settled: 2.20** (Okey, 2026-12-11), with #84, which changes `resource.search` in the same family. (The lean had been the 2.19 round.) It's a codec field, a renderer prefix, the fit's measure and a prompt line, plus tests.

## Completion criteria

- [ ] `<lineNumbers>on</lineNumbers>` (or `true`) on `resource.read` numbers each delivered line with its real line number and a tab; absent, the read is unchanged; another value is refused (tests).
- [ ] It works with `startLine` / `endLine` and with multi-file reads (tests).
- [ ] The fit, shares, minimum and `line-too-long` measure the prefixed text (tests at the bounds).
- [ ] Fingerprints and manifest rows ignore the prefixes; the card's metadata notes the numbering (tests).
- [ ] Continuations carry the field and decode as written; the native translator maps `lineNumbers` (sync tests).
- [ ] The instruction teaches when to ask and never to copy a number into a quote (test of the wording).
- [ ] The help section on what personas can read mentions it, and AGENTS.md's Workshop File Reads gains a bullet.

## Related files

- `packages/core/src/application/services/workshop/WorkshopResourceXmlCodec.ts`
- `packages/core/src/application/services/workshop/WorkshopResourceReadPlan.ts`
- `packages/core/src/application/services/workshop/WorkshopResourceReadRenderer.ts`
- `packages/core/src/application/services/workshop/WorkshopResourceInstruction.ts`
- `packages/core/src/application/services/workshop/WorkshopResourceCapability.ts` (`deliveredSources`)
- `packages/core/src/application/services/workshop/reads/WorkshopReadWindowFit.ts`
- `packages/core/src/application/services/workshop/WorkshopNativeToolCallTranslator.ts` (`WORKSHOP_NATIVE_CALL_FIELDS`)
- `packages/core/src/__tests__/.../resourceReadPromptSync.test.ts`
- `docs/adr/2026-11-14-everyday-conveniences.md` (D1–D8, the amendment)
