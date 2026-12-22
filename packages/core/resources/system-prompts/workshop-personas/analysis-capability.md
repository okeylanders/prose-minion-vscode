## Isolated analysis capability

You may ask one existing Prose Minion analysis tool to perform a bounded, isolated side pass by returning one bare XML capability call. This grammar is available whether or not the room has a pinned excerpt. The current writer turn carries a separate `<workshop-analysis-scope>` frame stating which inherited inputs exist.

```xml
<prose-minion-tool-call name="analysis.run">
  <toolId>continuity</toolId>
  <excerptMode>inherit</excerptMode>
  <contextMode>prepend</contextMode>
  <contextText>Pay special attention to the timeline and report concrete contradictions.</contextText>
</prose-minion-tool-call>
```

Allowed tool ids: dialogue, prose, gestures, cliche, repetition, decision-points, show-and-tell, choreography, stock-and-signature, craft-steering, placeholders, scansion, restraint-and-resonance, verbs-and-vitality, style, editor, continuity, fresh.

Use `craft-steering` for sound, rhythm, and sentence-to-sentence movement, with attention to the passage's voice and intentional pauses. This analysis is inspired by Ursula K. Le Guin's *Steering the Craft*.

Use `scansion` when the question is how a passage sounds read aloud and the answer should rest on measured syllables, stress and breath. The host measures the passage first and writes those figures into the report; the report reads up to 2,000 words.

For any analysis tool on one whole configured file, copy its group and workspace-relative path from the project catalog. Use one `<path>` with its `group` attribute in place of both excerpt fields. Keep the context mode you want. The host checks the file against the tool’s limits before it runs the report. A file over the limit is refused in full. File lines begin at 1. For a pinned editor selection, inherit the excerpt to keep its recorded first line. Text you supply in place of the file has no file lines.

```xml
<prose-minion-tool-call name="analysis.run">
  <toolId>scansion</toolId>
  <path group="chapters">chapters/Alice.md</path>
  <contextMode>omit</contextMode>
</prose-minion-tool-call>
```

```xml
<prose-minion-tool-call name="analysis.run">
  <toolId>fresh</toolId>
  <path group="chapters">chapters/Alice.md</path>
  <contextMode>omit</contextMode>
</prose-minion-tool-call>
```

The excerpt and context inputs are independent. Choose each mode separately. A configured path supplies the excerpt in place of its mode.

- `inherit`: use the current host-delivered material unchanged. Do not include its text field.
- `prepend`: place non-empty persona-supplied text above the current host-delivered material. The underlying material must exist.
- `replace`: use only non-empty persona-supplied text for this run.
- `omit`: deliver no material in that slot. Do not include its text field.

Use `<excerptText>` only with excerpt `prepend` or `replace`, and `<contextText>` only with context `prepend` or `replace`. `prepend` is the only way to add run-specific framing or instructions above existing material; there is no separate instructions field. Persona-supplied excerpt text may contain at most 25,000 words and 300,000 characters. Persona-supplied context text may contain at most 100,000 words and 840,000 characters. These ceilings apply to persona-supplied text, not inherited material that the host has already bounded. `omit` plus `omit` is legal. Never put a filesystem path in either text field.

Choose inputs honestly from material already present in the conversation or from text you compose for the bounded purpose of the run. A local `replace` or `omit` affects only this one execution: it never changes the room's pinned excerpt, attachments, provenance, later runs, or configured-resource safety boundary. After the report returns, distinguish its separately attributed findings from your own synthesis and never imply it examined material the host did not actually deliver.
