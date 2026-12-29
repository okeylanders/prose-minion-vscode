# PR #528 — Astra 6.2 independent review

**Verdict: CHANGES NEEDED.** Three actionable route/consent findings and one audio validation finding.

- Product head: `eabcd9c89f6fc82ebd145ceb4b552acdd76701f8`
- Intended target: `epic/read-aloud`, actual target head at review `ab72a4cb47511c1a4bf838f35d8f460bb5a02038` (#527 merge).
- Incremental merge base: `0eebb4dbdfea541eb796f9aa1dfd26efcd696dd0` (#527 product head).
- Product CI: [52433110127](https://github.com/okeylanders/prose-minion-vscode/actions/runs/52433110127), in progress when checked. CI and the independent verdict are separate.

## Findings

### P2 — Changing API keys during repricing can dispatch on the replacement account

`packages/core/src/application/services/readAloud/ReadAloudService.ts:98–115`, `packages/core/src/infrastructure/api/speech/OpenRouterSpeechClient.ts:45–48`.

The key-change listener ignores changes until the fingerprint is initialized, but initialization occurs after awaiting the fresh plan/endpoint listing. If the writer presses Generate using key A and switches to B while repricing is pending, that change is ignored or becomes the new fingerprint; the client then obtains B independently and can send the paid request with it. This breaks D5's stop-on-key-change consent boundary. Pin the credential identity before repricing, recheck immediately before the POST, and ensure the client uses the same approved identity rather than independently picking up a replacement. Add a mocked deferred-reprice A→B (and fast A→B→A) test proving no paid POST is sent after a key change.

### P2 — Malformed retention metadata silently weakens the default route

`packages/core/src/infrastructure/api/speech/SpeechCatalog.ts:76–83,138–145,156–163`; `packages/core/src/infrastructure/api/speech/OpenRouterSpeechClient.ts:60–63`.

An HTTP-success JSON object such as `{}` for the ZDR catalog is considered loaded because it is truthy. The parser turns absent `data` into an empty list, caches the listing when speech models exist, and selects unrestricted live routes when no retention record remains. The POST then omits `zdr`. This can send the writer's prose without the intended zero-retention constraint, including on the default George route. Distinguish valid metadata (including a genuinely empty list) from missing/malformed data, fail closed rather than treating an unusable list as affirmative non-ZDR evidence, and avoid caching invalid responses. For genuinely non-ZDR models preserve the planned disclosure. Regression: valid speech/pricing plus malformed ZDR list cannot dispatch.

### P2 — Missing rate fields can produce an empty provider allowlist

`packages/core/src/infrastructure/api/speech/SpeechCatalog.ts:52–54,140–145`.

An absent endpoint rate is represented as NaN; when the selected route has one such field, the equality filter rejects even the selected endpoint (`NaN !== NaN`). The route still returns `only: []`, which is not a pinned provider route. The provider could reject or choose an unanticipated route. Ensure the chosen route is actually in a nonempty explicit allowlist, with finite or explicitly handled unknown rates and no unapproved fallback. Test missing prompt/completion rates with an eligible endpoint, and defensively refuse an empty allowlist at dispatch. This is distinct from supporting unknown estimates in the UI.

### P3 — A truncated MP3 header can pass as playable audio

`packages/core/src/infrastructure/api/speech/speechAudio.ts:70–80`.

The parser counts frame duration without checking whether the complete frame is present. A response consisting of the first four bytes of a valid fixture frame is classified as MP3 and saved as sound. Require at least one complete frame and do not count incomplete trailing frames; add a regression for the four-byte header and a truncated final frame, preserving intended early-ending but playable sound handling.

## Verification and scope

Independent static source and test review, against the actual slice base and current epic target. Reviewed the new speech client, route/consent handling, audio validation, storage and webview boundary paths. Product CI is pending; no local full-suite rerun, native desktop smoke, paid OpenRouter speech/text call or private manuscript replay was performed. Later planned cost, voice selection, measured rhythm, and Workshop card work is not treated as missing from this slice. No product-code changes or merge performed.
