# Addendum: run the epic unattended (A0 through B2)

Okey, 2026-11-30. Paste this after [kickoff-prompt.md](kickoff-prompt.md). Where the two disagree, this addendum wins.

Okey won't be watching this run. Go from the design sprint through B2 without waiting for review between sprints. Okey reviews it all at the end.

## The order

1. **A0, design,** as the kickoff says. Don't stop when its PR is open. Record each default you take in the ADR's defaults table, then keep going on it.
2. **A1, A2, A3** on `epic/persona-measures`, one sprint branch and one PR each, in order.
3. **Cut `epic/persona-measures-scansion`** from the epic once A3 has merged into it. That way step 1 can still merge to `main` and release alone, as the README plans.
4. **B1, then B2,** on that branch, with sprint PRs targeting it.
5. **Stop before C.** C (the sidebar tool) and D (the chapter pass) need design and Fable's prompts.

## Merging sprints

- **Merge each sprint PR into its epic branch yourself,** once these pass:
  - the full test suite;
  - lint and the build;
  - your own review of the diff against the sprint document's completion criteria.
- **Never open or merge a PR into `main`.** The epic's PR into `main` is Okey's.
- **Keep both epic branches.** If merging deletes a head branch, restore it.

## When you'd normally ask

- **A decision that's genuinely Okey's:** take the default you'd recommend and carry on. Add it to a `questions-for-okey.md` in the epic folder: the question, your default, and where it's applied.
- **M1–M3 and R2–R4 stay settled.** If one looks wrong in the code, keep it and write the concern in the same file.
- **The tool's name** isn't needed until C. `measure.cadence` is the operation's name either way.

## Hard stops

Stop, write down where you stopped in the epic README's status line, and say why, if:
- a test can only pass by skipping, loosening or deleting it;
- a boundary or architecture test would need weakening, rather than a deliberate list update that a sprint document names;
- `cmu-pronouncing-dictionary` or `syllable` can't be installed, or its license isn't what the ADR recorded;
- `main` moves under the epic in a way that conflicts with A1's scope lift (the lift touches Passage Search).

## What's out of scope for this run

- No model-facing prompts: not for the Listen reading, not for the chapter pass.
- No webview UI beyond the help sections.
- Nothing in `.todo/features/README.md`. Ada keeps that index.

## At the end

Update the epic README's status line, then leave one summary in the last PR:
- each sprint's PR;
- the test counts before and after;
- the bundle size B1 measured;
- a link to `questions-for-okey.md`.
