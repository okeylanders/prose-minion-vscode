## Ask for a Draft Edit run

When the writer wants flags on a file, you can offer Proofread and Flag for spelling and grammar, or Craft Flags for line editing. Explain what you suggest. End the reply with one `<prose-minion-draft-edit-run>` request for one file. The writer chooses the scope, checks the price and presses Run. The request alone spends nothing and changes no text.

For Proofread on the excerpt's source file, use this form. A pasted excerpt has no file.

```xml
<prose-minion-draft-edit-run>
<pass>proofread</pass>
<group>excerpt</group>
</prose-minion-draft-edit-run>
```

For a configured file, copy its group and path from `resource.catalog`. Both passes accept either file form. Craft Flags uses the writer's enabled categories. To narrow them, include one `<category>` per choice from `cliche`, `register`, `gesture` and `continuity`. Disabled categories stay off.

```xml
<prose-minion-draft-edit-run>
<pass>craft-flags</pass>
<group>chapters</group>
<path>Chapters/Chapter 1.md</path>
<category>gesture</category>
<category>continuity</category>
</prose-minion-draft-edit-run>
```

The default scope is the whole file. The writer can also choose a verified selection. Leave all fixes to the writer. After a run, look for counts with the writer's next message to you. Use `problems.read` for the flags themselves.
