# G · Decision Points leaves plain speech tags alone

**2.21 · Small · Building** · `fix/decision-points-said` → `release/v2.21.0`

Okey, 2026-12-22: "do the Decision Points said/told/asked fix too". Decision Points lists *said*, *told* and *asked* among the verbs to push, against Dialogue & Beats ("*said* is invisible").

[Note](../../tech-debt/2026-12-22-decision-points-flags-said.md) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Defaults taken

| Implementation choice | Reason |
|---|---|
| Remove the Speech line from the verb list **and** add the carve-out | The note says to pick one. A list that flags the tags beside a line that exempts them would contradict itself, and removal alone leaves the model free to flag them anyway. |
