# Cadence pronunciation for unlisted hyphenated compounds

**Priority** Low (release review C-2). **Status** Resolved in [PR #349](https://github.com/okeylanders/prose-minion-vscode/pull/349).

After a whole-word lookup misses, cadence joins the isolated stress patterns of the parts when every part is known. One unknown part keeps the whole token uncertain.

Cadence keeps a hyphenated word as one token with its original source offsets. It checks the workspace override and the dictionary for that spelling. The dictionary includes `well-known` and lacks `tea-cup` and `half-past`. In the release review, “It was a well-known tea-cup.” produced `01011??` and unknown terminal stress. The two question marks preserve the fallback syllable estimate and make its uncertainty visible. [Release finding C-2](https://github.com/okeylanders/prose-minion-vscode/pull/345#issuecomment-7323083681)

## Follow-up

Agree on a pronunciation rule before deriving a compound from its parts. Two known component pronunciations establish how each part can sound in isolation. Their primary and secondary stresses can shift in the compound. A workspace pronunciation for the whole word already lets a writer supply the intended reading. Preserve whole-word overrides and attested dictionary entries ahead of any component rule.

Test that decision in `cadenceMeasures.test.ts` against a whole-compound override, an attested compound, an unlisted compound with two known parts and one with an unknown part. Pin the stress map, UTF-16 source span, twin eligibility and terminal stress. Until a rule can support a specific reading, retain the whole-word fallback and its explicit unknowns. [Word lookup](../../packages/core/src/tools/measure/cadence/cadenceWordProsody.ts) · [Scan tests](../../packages/core/src/__tests__/tools/measure/cadence/cadenceMeasures.test.ts)
