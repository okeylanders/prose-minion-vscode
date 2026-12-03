# Kickoff addendum: slices 13–16 (the Assistant excerpt's source, and the Scansion Report)

Okey, 2026-12-03. For Astra, part way through round three. Okey decided these the same day ("yes to both, go with your leans"). Everything in the [kickoff](kickoff-prompt.md) applies to these slices too: the per-slice rules, the help, `AGENTS.md`, screenshots, logs and the hard stops.

---

## Add them to the epic

- **Add four rows to the README's slice table,** after slice 12 and before Close:

  | # | Item | Okey's # | Branch |
  |---|---|---|---|
  | 13 | The context bot reads its source file | tech debt | `sprint/conveniences-r3-13-context-bot-source` |
  | 14 | The Scansion Report opens on its diagnostic and cites lines | 64 | `sprint/conveniences-r3-14-scansion-order-and-lines` |
  | 15 | A pasted excerpt finds its file | 65 | `sprint/conveniences-r3-15-excerpt-finds-its-file` |
  | 16 | Choose a whole file as the excerpt | 66 | `sprint/conveniences-r3-16-excerpt-choose-file` |

- **Build them in that order, after slice 12.**
  - 13 comes first: it sets the excerpt's source shape that 14, 15 and 16 use.
- **The closing slice and the release PR** cover them as they cover the others.
- **The `AGENTS.md` work:** slice 13 adds a short **Assistant Excerpt Source** section. Slices 14–16 extend it, and slice 14 updates the Scansion lines in the Cadence material.

## 13. The context bot reads its source file (tech debt)

[The note](../../tech-debt/2026-12-03-sidebar-context-bot-never-reads-its-source.md). Since v2.6.0, the Assistant tab sends a relative path as `sourceFileUri`, and `ContextAssistantService` reads it with `fileURLToPath`. That throws `Invalid URL`, so the source document is never read, and the model is told the file "could not be read".

- **One source shape for the Assistant tab's excerpt,** defined once in `shared/types/messages/`. For example:

  ```ts
  { uri, displayPath, startLine?, endLine? }
  ```

  It replaces the bare `sourceFileUri` string on `GENERATE_CONTEXT` and the three analysis payloads. Alpha rules: the old field goes.
  - The editor's selection fills it from `SELECTION_DATA`.
  - Slices 15 and 16 fill it too.
- **The host checks `uri` before any read:**
  - it's a `file` URI, inside a workspace folder (`pathContainment`);
  - it's read through the `FileSystem` port, bounded as now (`boundSourceContent`).

  Anything else is refused in host words, and nothing is read.
- **The prompt names the file by its display path.** It never shows a URI or a raw error message (`tools/assist/contextAssistant.ts`).
- **The excerpt's source line gets its ×** (#65's FS decisions): clearing it empties the source.
- **Tests:**
  - a context run from an editor selection carries the source document in its prompt, using a made-up *Alice* file;
  - a relative path, a non-file URI and a file outside the workspace are each refused, unread;
  - the prompt holds no URI or raw error.

## 14. The Scansion Report opens on its diagnostic and cites lines (#64)

[The note](../../features/feature-scansion-report-diagnostic-first-and-lines/README.md), with L1–L4 decided.

- **The order:**
  1. the model's report, from Quick Diagnostic on;
  2. the light check's note, when there is one;
  3. **Measured revisions**;
  4. **Measured**, last. A stopped or cut-off report ends there too.

  `prepare` keeps measuring before any call, and the section is appended by `finish`.
- **Each row's `line`** is the passage's first file line plus the line breaks before the sentence's `start`. A sentence that spans lines takes its first line.
- **Where the first line comes from** (carry the number; never parse a label):
  - **the Assistant:** slice 13's source shape (`startLine`);
  - **the Cadence button:** the measurement snapshot's `startLine` (`CadenceSnapshots`);
  - **a persona's call:** `<path>` starts at line 1; the excerpt starts at its own first line if it records one, and otherwise gets no lines.
- **With no known first line,** there's no Line column and no `line` in the rows, and the model cites "S3" as today.
- **The prompt** (`focus/scansion.md`):
  - says Measured is at the end;
  - teaches "S3 (line 42)" when rows carry `line`.
- **The light check** never flags "line N".
- **The help and the sync tests** move with the prompt.

## 15. A pasted excerpt finds its file (#65)

[The note](../../features/feature-assistant-excerpt-finds-its-file/README.md), with FS1–FS5 decided: Okey's item 3 with item 5's chooser, searched by the host, with no model.

- **When it runs:**
  - a native paste that didn't match the editor's selection;
  - the Paste button's clipboard fallback.

  Nothing else starts a search. An editor source always wins.
- **The request:** a route beside the selection routes. It carries a webview-minted `requestId` and the excerpt. Only the latest answer is taken, and a newer paste or a × drops a pending one.
- **The search:**
  - It covers `chapters` and `manuscript`, each listed once through `listGroupFiles`.
  - Its bounds are in `PROMPT_BUDGETS`: files, bytes a file, and a minimum excerpt length below which it doesn't search. Lean 4 words; record what you take.
  - It matches exactly, with line endings and runs of whitespace folded. Map each match back to the file's own offsets for its lines.
  - Several matches in one file are several places.
- **The answer:**
  - **one place, in a search that read every listed file:** the source, in slice 13's shape, shown as "Source: chapters/ch07.md · lines 40–52 · found", with ×;
  - **several places, or one in a search that didn't read everything:** "Found in N places · Choose…". The list shows each place's display path and lines, and **None**. Bound how many rows it lists, and say "and N more".
  - **none:** nothing changes.
- **The webview never sends a path.** It sends the excerpt and gets back sources the host found, which slice 13's checks guard at use.
- **Logs** carry counts and the outcome only: files read, places found, applied or chosen. Never the excerpt, a path or a line.

## 16. Choose a whole file as the excerpt (#66)

[The note](../../features/feature-assistant-excerpt-choose-file/README.md), with C1–C3 decided.

- **"Choose file" beside Paste,** with the accessible name "Choose a file for the excerpt".
- **The picker (C1)** is the Lightbox's pair: the shared project picker (`ProjectResourcePickerModal`), with "Explore project folders…" for VS Code's file dialog.
  - The shared picker's styles are scoped to the full-tab frame (`styles/fulltab/modal.css`, `[data-pm-frame="fulltab"]`).
  - If showing it in the sidebar needs more than also scoping those rules to the sidebar, use VS Code's file dialog alone, opened at the workspace, and record it as a default.
  - Any change to the shared picker keeps the Workshop's parity tests passing unchanged.
- **The host reads the file:** by catalog key from the picker, or as the dialog returns it. It reads only text files inside the workspace.
  - The excerpt becomes the whole text. The source is the file, lines 1 to the end, in slice 13's shape.
  - **Over the excerpt's 100,000-character limit, it's refused in words (C2).** The excerpt is left unchanged, never cut.
- **The excerpt is replaced** without a confirmation, as Paste replaces it (C3).
