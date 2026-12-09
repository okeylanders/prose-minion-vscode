# Workshop drawings in persona replies

Accepted 2026-12-09. Feature #45 ([the note](../../.todo/features/feature-workshop-drawings-in-replies/README.md), D1–D7). Lane D of the 2.19 bundle ([epic](../../.todo/epics/epic-workshop-drawings-2026-12-09/README.md)).

A persona may draw: a ` ```svg ` block, and in step 2 a ` ```mermaid ` block, in a settled reply shows as a picture. This is a new rendering path past the bubble's rule that Markdown output never draws an image ("even a harmless-looking Markdown image can become an automatic network beacon carrying prompt-injected data"). That rule does not change. A drawing is not a Markdown image: it is a picture Prose Minion's own code builds from the block's text, sanitized, and shown only as an image from a `data:` URI.

## Context

- `MarkdownRenderer`'s `fencedBlocks` seam lets a caller render a top-level fenced block as its own element, falling back to an ordinary code block. Its language list is closed; the Chromatic Palettes spec asked for an ADR once a second renderer exists. This is it.
- The webview's policy already allows `img-src … data:`. The HTML export's policy is `default-src 'none'; style-src 'unsafe-inline'`, and the export is built on the extension host, which has no DOM for DOMPurify.
- A drawing costs output tokens, and its instructions cost context. Okey wants a setting (D2, D4).

## Decisions

### D1. The path: a fenced block in a settled reply

- **Two fence languages join `MarkdownFencedBlockLanguage`:** `svg` (slice 1) and `mermaid` (slice 2). Only the Workshop's reply bubbles register them, through one module-level map (`WORKSHOP_REPLY_FENCED_BLOCKS`). The Dictionary's `pm-palette` stays its own.
- **Where they draw:** a persona's settled reply body, a split reply's parts included (`WorkshopTurnBubble`). Not a capability card (its body is evidence), not a writer message (escaped plain text), not a streaming reply: a fence still arriving is unfinished text, and drawing it would flash "couldn't be read" until it closes. A reply draws once it settles.
- **Top-level fences only,** the seam's existing rule. A fence inside a list or quote stays code.
- **Recall, context and the Markdown and JSON exports see the block as text.** The model reads what it drew, no more. Nothing is stored: no session field, no codec change.

### D2. SVG: bounded, sanitized, an image

In order, each step failing closed:

1. **Bounded.** The block's UTF-8 bytes are at most `PROMPT_BUDGETS.workshopDrawings.svgBytes`. Over it, the block shows as the code it was, with the host line "Not drawn: this drawing is larger than the N KB Prose Minion draws."
2. **Well-formed.** The text parses as XML (`DOMParser`, `image/svg+xml`) with an `svg` root. Otherwise, the code it was, with "Not drawn: this drawing couldn't be read as SVG." An SVG image renderer would refuse such a file anyway, so the check says so in words.
3. **Sanitized.** DOMPurify's SVG profile on a private instance (its hooks never touch the Markdown sanitizer's), narrowed to one closed allowlist of elements and attributes (`shared/constants/workshopDrawings.ts`). An element outside it is removed with its content. In particular:
   - no `script`, `foreignObject`, `image`, `a`, animation (`animate`, `set`, …) or filter image;
   - no event handler (`on*`), and nothing outside the attribute allowlist;
   - `href` and `xlink:href` only as a same-document `#fragment`;
   - a value with `url(` only as `url(#fragment)`;
   - `style`, as an element or an attribute, only when it loads nothing: no `url(` but `url(#…)`, `@import`, `@font-face`, `image-set(`, `expression(` or backslash escape. Otherwise it is removed.
4. **An image, never live markup.** The sanitized element is serialized (`XMLSerializer`) and shown as `<img src="data:image/svg+xml;charset=utf-8,…">`. An SVG shown as an image runs no script and fetches nothing: a browser-enforced second wall behind the sanitizer. A root with a `viewBox` and no `width` takes the `viewBox`'s size, so it has an intrinsic size, scaled down to the bubble.
5. **Alt text** is the root's `<title>`, bounded, else "Drawing".

The rules live in one pure policy (`shared/utils/workshopDrawingPolicy.ts`: the allowlist checks, the CSS test, the size rule, the data URI) that the webview's DOM path and the export's host path both call, so the two draw alike.

### D3. Only host-supplied images draw (the rule lane E extends)

- **`HostSuppliedImage` is the one place a reply's content draws an `<img>`.** Its source is a `HostImageSource`, a branded value built only by named builders in `components/shared/hostImageSource.ts`: today `drawingImageSource`, from a sanitized drawing. Lane E (writer images) adds its builder there.
- **Markdown images stay stripped.** `sanitizeMarkdownHtml` is unchanged, and its no-images test still passes.
- **An architecture test** lists every webview module that may write `<img` (the host's own asset images and `HostSuppliedImage`). A new one joins it on purpose.

### D4. The setting: Drawings in replies

- **A boolean setting** (D8 names it `proseMinion.workshop.instructions.drawings` and moves its default into the optional-instruction table). The manifest repeats it and a sync test holds the two equal. **Off by default** (Okey, 2026-12-09, the note's D6, over D2's on: it saves context, and the off line keeps drawings discoverable). A change is the entry's `default` and the manifest line.
- **The row** is **Drawings in replies**, under Conversation settings → **Advanced**. It saves at once through `UPDATE_SETTING` (an allowlisted boolean), as the Memory tab's suggestion and helper-draft rows do, and says so. The state rides the session state envelope (`drawings`, beside `memorySuggestions`); the host always sends it, and absent reads the default.
- **On,** host and guest prompts carry `workshop-personas/drawings.md`: when a picture explains better than prose (an arc, a timeline, a map of who wants what), never decoration; one drawing a reply is usual; the bounds. **Off,** they carry `drawings-off.md` instead: one short line saying drawings exist and the writer can turn them on under Advanced, so a persona can offer when a picture would help.
- **A change applies from the next turn,** through the system-message rebuild: `drawings` joins `WorkshopPromptedGrammars`, and the config watcher's list of keys that resync conversation settings.
- **Measured.** Both files are Tool-use instructions in the context breakdown (`WORKSHOP_TOOL_USE_PROMPT_PATHS`), named "Drawings" and "Drawings (off)".
- **A sync test** holds the prompt's stated bounds to `PROMPT_BUDGETS.workshopDrawings`.

### D5. Off still draws

A reply that writes a block while the setting is off (the writer asked for one) still draws. Drawing is safe either way: the setting controls what the prompt teaches and costs, not the renderer. So the renderer reads no setting.

### D6. The HTML export: `img-src data:`, sanitized on the host

- **The export's policy gains `img-src data:`** and nothing else: still no script, font, stylesheet or fetched image.
- **The host sanitizes with the same policy over `saxes`** (already a core dependency): parse, keep only allowlisted elements and attributes, re-serialize. A parse error, or the byte bound, keeps the block as escaped code with the same host line.
- **Then an image from a `data:` URI**, as in the bubble. Chosen over inline SVG because the image boundary means a gap in the host's sanitizer still cannot become live markup in a file the writer shares, and the export then draws exactly as the bubble does.
- **The export's thread CSS mirror** gains the drawing rules, pinned to their source like the rest.

### D7. Mermaid (slice 2), if its weight allows

- **Loaded on demand:** `import('mermaid')` only when a settled reply holds a `mermaid` fence, as a separate webview chunk under the webview's `script-src` (its `cspSource` and nonce).
- **Strict:** `securityLevel: 'strict'`, `startOnLoad: false`, `htmlLabels: false` (no `foreignObject`). The SVG it returns goes through D2's sanitizer and is shown as a `data:` image, never inserted as markup. Its source is bounded (`PROMPT_BUDGETS.workshopDrawings.mermaidCharacters`); over it, failing to render, or not rendered within `renderWaitMs`, the code it was with a host line. Every writer type's own block and `dompurifyConfig` are locked with the rest (release review P3-4, P3-6).
- **In the export (Okey's D3: rendered):** the host has no layout engine, so it asks the open Workshop webview to render the export's diagrams (`WORKSHOP_EXPORT_DIAGRAMS_REQUEST` / `_RESULT`, by request id, bounded in count and time; each diagram answers for itself, and the webview answers before the host stops waiting, so one slow diagram costs only itself; a panel that is hidden or gone is answered at once with nothing drawn), sanitizes each answer again on the host, and draws it as in D6. A diagram not answered stays code with a host line.
- **Trimmed to a writer's diagrams** (orchestrator, 2026-12-09: go, measured by what the webview loads). The build ships flowchart, sequence, state, timeline, mind map, quadrant and journey (`WORKSHOP_MERMAID_DIAGRAM_TYPES`); every other diagram type's chunk, and KaTeX, is replaced at build time by a stub that refuses (`apps/vscode-extension/scripts/mermaidDiagrams.js`, held by `mermaidBuildSync.test.ts`). Pie was dropped: it alone pulls in a 680 KB parser. Another type shows as code, with its own host line.
- **Labels stay text.** Journey and timeline default to `foreignObject` labels, which the sanitizer removes, so both are set to plain text; journey's text then needs a locked `themeCSS` ink color on the paper card. Every key a diagram's `%%{init}%%` could use to loosen this is in Mermaid's `secure` list.
- **Measured** (Mermaid 11.17.2, production build): webview.js +7.1 KB; the first flowchart loads 707 KB in 4 chunks; all seven types 1.53 MB; the package adds 1.66 MB in 17 chunk files (untrimmed: about 3.4 MB in about 107).
- **The gate.** The PR records the bundle size. Over about 1 MB added to the webview's files, or anything that breaks the Chromium 114 floor, stops slice 2 before merge, and step 2 moves to the next round (D7 of the note). If it moves, this decision moves with it.

### D8. Amendment (Okey, 2026-12-09): the setting is the first optional instruction set

Okey: build the drawings flag so other sets of tool instructions can be made optional later, by adding an entry, not a second path. This amends D4 (the row, the prompt and the rebuild are as D4 says; their home changes).

- **One closed table,** `WORKSHOP_OPTIONAL_INSTRUCTIONS` (`shared/constants/workshopOptionalInstructions.ts`). Each entry has an id, a label (the row's name and the sections' name), a description, its default, the prompt files it adds while on (`onPaths`), the one-line file kept while off (`offPath`), and its help section. Drawings was the first entry; Next Prompt is the second (D9).
- **Settings share a prefix:** one boolean per entry, `proseMinion.workshop.instructions.<id>` (drawings: `workshop.instructions.drawings`, replacing D4's `workshop.drawings`). The entry's `default` is the only default; the manifest repeats it. `UPDATE_SETTING` accepts a key the table names, booleans only.
- **One reader each, no per-tool branch:**
  - the prompt assembly appends `workshopOptionalInstructionPaths(states)` for host and guest, in table order;
  - `WorkshopPromptedGrammars` holds one read per entry, so a change rebuilds the system message from the next turn;
  - the session state carries `optionalInstructions` (every id); the webview's `useWorkshopOptionalInstructions` hears it and writes through `UPDATE_SETTING`;
  - the Advanced tab maps the table to one row component.
- **Off keeps one line** naming the row (Conversation settings → Advanced → label), so a persona can ask the writer to turn it on.
- **Measured** as Tool-use instructions, each section named by its entry's label ("Drawings in replies", "Drawings in replies (off)"). The breakdown's parts stay the closed list they are.
- **`optionalInstructionsSync.test.ts`** holds every entry to the manifest, its prompt files, its off line, its help mapping, the assembly, the breakdown and its row.

### D9. Amendment (Okey, 2026-12-09): Next Prompt is the table's second entry

Okey: fold #75's suggestion setting into `WORKSHOP_OPTIONAL_INSTRUCTIONS` once lanes A–E merged ([the #45 note's D9](../../.todo/features/feature-workshop-drawings-in-replies/README.md#d9-next-prompt-becomes-the-tables-second-entry-okey-2026-12-09); [epic](../../.todo/epics/epic-workshop-optional-instructions-d9-2026-12-09/README.md)). The point is to prove D8's "just an entry": what #75 needs goes into the table or reads it, never into a branch of its own. This also amends [ADR 2026-12-04's 2026-12-09 addendum](2026-12-04-workshop-trailer-repair.md#n13-amendment-2026-12-09-the-setting-is-an-optional-instruction-set) (N3).

- **The entry.** id `nextPrompt`, label **Next prompt suggestions**, default **on** (R5), `onPaths` `workshop-personas/next-prompt.md` (unchanged), `offPath` `workshop-personas/next-prompt-off.md`, help section `workshop#suggested-next-messages`. Drawings stays first, so the assembled order is what it was.
- **The key moves** to `proseMinion.workshop.instructions.nextPrompt`, with **no migration**: Next Prompt first ships in 2.19, so no released build holds the old key. `proseMinion.workshop.nextPrompt.suggestions` leaves the manifest and the code. (A lean Okey may overturn; a rename migration would be one entry in `renamedSettingMigration.ts`.)
- **Off gains the table's one line:** that suggestions exist and where to turn them on. Before, off added nothing.
- **The row moves** to Conversation settings → Advanced, drawn by the table's one row component, beside Drawings. #75 had no row of its own (the VS Code setting only), so nothing is removed from another tab.
- **Read like any value of the table, not a type of its own.** The coercion reads only a boolean; anything else is the entry's default, so "only an explicit `false` is off" holds by the default alone.
- **The four hand-written seams go:** `WORKSHOP_NEXT_PROMPT_SUGGESTIONS_SETTING` and its coercion; `AssistantToolService.setWorkshopNextPromptGrammar` and its wiring in `extension.ts`; `options.nextPrompt` and the hand-listed path in the assembly, the tool-use set and the breakdown's names; the `nextPrompt` grammar in `WorkshopPromptedGrammars` and the watcher's own key. The table's readers (the assembly, the prompted grammars, the watcher's walk, the session state, the Advanced row) cover each.
- **What still reads the state** is #75's own behavior, not its instruction: completion drops a stray frame as `off`, and the webview view leaves the ghost out (N3, N6). Both read `optionalInstructions().nextPrompt`, the table's state, never a setting key.
- **The table did not need to grow.** Every field #75 needs (a default, on files, an off line, a help section, a label for the row and the breakdown) was there. A future entry that needs more extends the table generally, with its sync test.

## Consequences

- A persona can show an arc, a timeline or a map. The bubble's no-images rule holds for Markdown; the only new images are ones Prose Minion builds and sanitizes.
- Two parsers apply one policy: the browser's in the webview, `saxes` on the host. The policy's tests run against both.
- Hostile SVG is defused twice: the sanitizer removes what loads or runs, and the image boundary would stop it anyway.
- Logs carry counts and closed outcomes (drawn, too large, unreadable), never a drawing's text.
