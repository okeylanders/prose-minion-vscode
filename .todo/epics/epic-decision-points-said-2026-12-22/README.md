# G · Decision Points leaves plain speech tags alone

**2.21 · Small · Merged into release (#515, `95263bd`)** · `fix/decision-points-said` → `release/v2.21.0`

Okey, 2026-12-22: "do the Decision Points said/told/asked fix too". Decision Points lists *said*, *told* and *asked* among the verbs to push, against Dialogue & Beats ("*said* is invisible").

[Note](../../archive/tech-debt/2026-12-22-decision-points-flags-said.md) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Defaults taken

| Implementation choice | Reason |
|---|---|
| Remove the Speech line from the verb list **and** add the carve-out | The note says to pick one. A list that flags the tags beside a line that exempts them would contradict itself, and removal alone leaves the model free to flag them anyway. |
| The standalone prompt (`resources/standalone-prompts/decision-points-standalone.md`) gets the same edit | It ships a copy of the same text with the same Speech line. The kickoff didn't name it. |
| The exemption stands ahead of the "Flag but note" list and names Low Priority | `/code-review`: inside the list, the model could still flag *said* as acceptable. |
| "Another tag, louder or quieter", in suggestions, revisions and variations | `/code-review`: a low-gradient variation could turn *said* into *murmured*. |
| The "spoke really softly" → "whispered" example became "pulled really hard" → "yanked" | The old pair taught swapping a speech verb for a stronger tag. |
