# Cadence sidebar implementation defaults

Fable's design settles Q1–Q10. Two implementation choices supplement those decisions.

| Question | Default used | Where it applies |
| --- | --- | --- |
| How many successful measurements should one window retain? | Eight, matching Workshop's bounded selection history. An older ID asks the writer to measure again. | C1 snapshot service |
| How far past the suggested field lengths may a model reply go? | Four times the ask, following Passage Search's safety multiple. The prompt presents only the asks. | C3 Listen codec and budget tests |

[ADR and defaults](../../../docs/adr/2026-12-02-cadence-sidebar.md) · [Approved design](design.md)

## Visual comparison

Fable’s example labels the seven-sentence tea-party passage as 58 words. The released host counts 57 (6, 6, 2, 24, 5, 11 and 3 across the seven sentences). The sidebar shows that same count in the measured header and in the description of what Listen will send. The evidence uses the original wording and the host’s count.

In state 05, saving the stress pattern `1 0 0` for Quillaby gives the name three known beats. Stress alone supplies no consonant sounds at its edges, so the host reports three pileups in S4. Fable’s illustration also marked the boundaries on either side of Quillaby’s, bringing its pictured total to five. The packaged view draws the three supported boundaries: cramped/script (6 consonants), wax/had (3) and had/cracked (3).

State 01 uses the extension’s existing sidebar header, account status, theme control and navigation. Its empty view therefore takes more vertical space than Fable’s simplified header. The capture opens Cadence with no editor and waits for the writer to press Measure.
