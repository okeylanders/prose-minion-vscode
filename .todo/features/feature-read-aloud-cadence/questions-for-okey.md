# Cadence sidebar implementation defaults

Fable's design settles Q1–Q10. Two implementation choices supplement those decisions.

| Question | Default used | Where it applies |
| --- | --- | --- |
| How many successful measurements should one window retain? | Eight, matching Workshop's bounded selection history. An older ID asks the writer to measure again. | C1 snapshot service |
| How far past the suggested field lengths may a model reply go? | Four times the ask, following Passage Search's safety multiple. The prompt presents only the asks. | C3 Listen codec and budget tests |

[ADR and defaults](../../../docs/adr/2026-12-02-cadence-sidebar.md) · [Approved design](design.md)
