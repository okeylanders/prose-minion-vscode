# A persona can create a new file in a project location

**2.20** · Lane C is in release review in [#498](https://github.com/okeylanders/prose-minion-vscode/pull/498) after the service in [#479](https://github.com/okeylanders/prose-minion-vscode/pull/479) and cards in [#484](https://github.com/okeylanders/prose-minion-vscode/pull/484). Okey [accepted the partial Mac result](https://github.com/okeylanders/prose-minion-vscode/pull/484#issuecomment-7746437769). [Epic progress](../../epics/epic-workshop-create-files-2026-12-15/README.md) · [Design review](../../releases/v2.20.0-design-review.md) · [Finder checks before publication](../../epics/epic-workshop-create-files-2026-12-15/live-pass.md#finder-before-publication)

**Status:** **Decided, in 2.20** (Okey, 2026-12-15: "next idea to include in 2.20"; then "yes to your leans on #85"). C1–C12 stand, and Q1–Q3 are settled as leaned:
- **Q1:** the path must match the group's patterns. A folder no group covers is refused, and the persona suggests the location first.
- **Q2:** **Remove** moves the file to the trash while it is unchanged.
- **Q3:** all eight groups, chapters and manuscript included.

**Priority:** Medium
**Size:** Medium. It needs an addendum to [ADR 2026-11-05](../../../docs/adr/2026-11-05-workshop-persona-file-edits.md) (Persona File Edits). Creating a file becomes one more operation of the existing file-edit trailer, so the card, the claim, the checkpoint, the honest states and the setting are all reused. What's new is the path rules, folder creation, a never-overwrite write, and a Remove action.
**Index row:** 85

## The idea

Okey, 2026-12-15:

> next idea to include in 2.20 is to let the persona created and write a file to any of the project locations. This is for instances where a need to create a new character file or theme document etc. It should be able to create nested directories if needed as well.

Examples: a new character file under `characters/`, a theme document, a location note in a folder that doesn't exist yet.

## What exists today

- **Personas can only change files that already exist.** Persona File Edits (ADR 2026-11-05) lets a reply end with up to five `<prose-minion-file-edit>` trailers (`workshop-personas/file-edit-proposals.md`).
  - Each one names an existing file, either by `<group>` and `<path>` from the catalog or as `<excerpt/>`.
  - It carries find-and-replace pairs, `<append>`, `<prepend>` or `<rewrite>` (bounded by `PROMPT_BUDGETS.workshopFileEdits`; a rewrite is at most 16,000 characters).
  - The writer presses Apply on a card. `proseMinion.workshop.fileEdits` is `off` or `ask`, with no `auto`.
  - Staging resolves to a host identity, keeps a SHA-256 baseline, and classes the file as prose or notes. Apply writes through `DraftEditApplier` as one undo step, and never saves.
  - A path the catalog doesn't list is refused, so there is no way to make a new file.
- **The project locations are the eight context-path groups** (`CONTEXT_PATH_GROUPS`): characters, locations, themes, things, chapters, manuscript, projectBrief and general. Each is a list of patterns (`proseMinion.contextPaths.*`). The catalog lists `.md` and `.txt` files they match, with links refused.
- **The host already has a never-overwrite write.** The `FileSystem` port has `createDirectory`, `writeFile` and `rename(…, { overwrite: false })`. The Lightbox board store writes a new file by staging it, then renaming with no overwrite (ADR 2026-10-19 D12). `delete` can use the trash.
- **Personas can already suggest new project locations.** The locations proposal card (ADR 2026-11-19 D18–D28) adds context-path patterns on the writer's Apply.

## Leans

**C1. One more operation in the file-edit trailer: `<create>`.** Its body is the new file's whole text. A create takes no other change, as a rewrite doesn't. It shares the trailer's other rules: at most five trailers a reply, one per file, a required `<why>`, and a frame bound.

```xml
<prose-minion-file-edit>
  <group>characters</group>
  <path>characters/supporting/the-hatter.md</path>
  <why>The Hatter came up three times today; he needs his own note.</why>
  <create># The Hatter

Always at tea, because it is always six o'clock.</create>
</prose-minion-file-edit>
```

**C2. Same setting, same consent.** `proseMinion.workshop.fileEdits` governs creates too. With `off` the persona is never taught `<create>`. With `ask` the reply shows a card, and nothing is written until the writer presses **Create**. There is no `auto` (D12 keeps autonomy additive).

**C3. Where a file may be created** is checked when the reply commits, and again at Create. The path must:
- be in a configured group, never `<excerpt/>`;
- be safe: workspace-relative, `/`-separated, with no `..`, no leading `/` or drive, no `~`, no backslash, no control characters, and at most the catalog's 500 characters. These are the context-path suggestions' rules, refused before anything normalizes them;
- end in `.md` or `.txt`, the catalog's rule;
- **match one of that group's patterns** through the real resolver, so the new file joins the catalog and the persona can read and edit it afterwards (Q1);
- resolve under exactly one workspace root (an ambiguous multi-root target is refused, as staging does);
- not exist yet.

**C4. Missing folders are created** (Okey's "nested directories"), parent first.
- Every segment that already exists must be a directory: not a file, and not a link (links are refused, as the catalog refuses them).
- If a Create fails partway, it removes only the folders it made itself, and only if they're still empty. It never touches anything else. When the adapter cannot prove ownership or guarantee that the folder stays empty through cleanup, keep it and explain why (Okey, 2026-12-15).

**C5. Never overwrite.** The text is staged privately in the target folder, then renamed with `overwrite: false`, the board store's write. A file that appeared in the meantime leaves it untouched, and the card reads **already exists** in host words. An existing file is the edit path's job, and the persona is told so.

**C6. A new file is written to disk, then opened.**
- Unlike an edit, which is never saved for the writer, a create is a disk operation. There's nothing to lose because the file is new.
- Create opens the file in an editor beside the Workshop without taking focus.
- The card keeps **Remove** while the file still holds exactly the created text, checked by hash. Remove moves it to the trash, along with any folders the Create made that are now empty when C4’s safety checks can be guaranteed (Q2). Otherwise leave the folders in place and explain why. This does not prevent removing an unchanged file safely.

**C7. Bounds.** The body is at most `createCharacters` (lean: 16,000, the rewrite bound) and must fit the frame bound. Front matter is allowed. An empty create is dropped.

**C8. The card** shows the group, the path with any new folders marked, the why, and the content (collapsed, expandable) so the writer reviews it before Create.
- Its states are `pending`, `creating`, `created`, `exists`, `refused` and `unknown`. The words live in the one table, `shared/constants/workshopFileEditWords.ts`.
- Once created, the card offers **Open** and **Remove**.

**C9. Session state and export.** The proposal record gains `create` as an operation: optional and exact, forward-only, with a before-the-field fixture and no `schemaVersion` bump. Transcript export shows the path, the why and the state, never the content.

**C10. The persona hears back** through trailer outcomes' file-edit side. It gains closed create reasons: `exists`, `not-in-group`, `unsafe-path`, `wrong-type`, `too-long`, `folder-is-file` and `link`, each mapped in `WorkshopTrailerDropReasons`.

**C11. Boundaries.** No Workshop module calls the `FileSystem` port's write, rename or delete directly. The create goes through one host service, built in `extension.ts` and in `CoreServices`, which `boundaries.test.ts` pins beside the file-edit gateway. Workspace trust stays the boundary (D16).

**C12. Text, tests and logs.**
- The grammar section in `file-edit-proposals.md` is held to the codec by the existing prompt sync test, with every taught form decoding as written.
- A help section explains Create and Remove.
- Logs carry ids, counts and closed reasons, never a path, a folder name or content. Tests use *Alice*.

## Questions for Okey (all settled 2026-12-15, as leaned)

- **Q1. Must the path match a group's patterns?** Lean: yes, so the new file is in the catalog and the persona can read and edit it afterwards. A folder no group covers is refused, with a line saying to add a location first (the locations card). Or should a create anywhere inside a group's folders be allowed, even if no pattern matches?
- **Q2. Remove on the card** (to the trash, while the file is unchanged)? Lean: yes.
- **Q3. Which groups?** Lean: all eight, including chapters and manuscript, so a persona can start a new chapter file. A new file has nothing to protect, so the prose edit rules don't apply. Or should creates be limited to the notes groups (characters, locations, themes, things, projectBrief, general)?

## Related

- [ADR 2026-11-05: Persona File Edits](../../../docs/adr/2026-11-05-workshop-persona-file-edits.md) and the [readiness note](../feature-workshop-file-edit-proposal-readiness/README.md).
- [ADR 2026-11-19](../../../docs/adr/2026-11-19-workshop-persona-tools.md) D18–D28, the locations proposal: a path no group covers is that card's job.
- #77 and #84 (same release) change `resource.read` and `resource.search`, which read the file once it exists.

### C4 and C6 provider finding

The Linux desktop probe reproduced a new child being trashed after the provider checked that a directory was empty. A newly created directory could also be replaced before its first open. Okey approved the [safe cleanup fallback](../../epics/epic-workshop-create-files-2026-12-15/README.md) on 2026-12-15.

### Platform coverage (Okey, 2026-12-15)

The [2.20 design check](../../releases/v2.20.0-design-check.md) (P2-6) found Create's safety proven on Linux only. Okey: "yes".
- Okey ran the [D20 provider probes](https://github.com/okeylanders/prose-minion-vscode/pull/484#issuecomment-7744952168) on his Mac before [#484](https://github.com/okeylanders/prose-minion-vscode/pull/484) merged into the epic.
- Until Windows is proven, Create refuses there and shows the provider-limits help.
- **Result (Okey, 2026-12-15: "yes, accept the partial mac result"):** the Mac run at `da8c8b1` passed all 488 tests, Restricted Mode and every APFS provider check. The Finder steps (recovery and reveal) couldn't run under VS Code's extension test mode, so they move to the [live pass](../../epics/epic-workshop-create-files-2026-12-15/live-pass.md#finder-before-publication) before 2.20 ships.

### C5 implementation finding

VS Code 1.148’s desktop disk provider checks for an existing destination before an ordinary rename. The 2.20 probe reproduced a competing file being overwritten between those steps. Keep C5’s guarantee by publishing the complete private stage to an absent name in one exclusive filesystem operation. Then remove the private name. On Linux the bundled runtime’s hard link operation produced one intact winner and one refusal in each of 125 races. Test the actual provider on each platform, preserve a competitor and refuse when no safe operation is available. In an isolated Linux Extension Development Host the trash preserved an unchanged fixture, a competing file survived, a nonempty folder stayed intact and a provider without trash received zero delete calls. The test used a disposable trusted profile. OS Restore targeted a private staging path. Explain how to drag the item to the displayed project folder. Repeat on macOS and Windows.
