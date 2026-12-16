# B · BYOK costs

**2.21 · Small to medium · Planned** · `epic/byok-cost-display` → `release/v2.21.0`

A call billed to the writer's own provider key through OpenRouter shows the provider's charge, or an estimate from its tokens marked "≈", labelled as billed to the writer's key: never "$0.00".

[#88 · B1–B8](../../features/feature-byok-cost-display/README.md) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 00 | `sprint/byok-cost-display-00-check` | A live BYOK response (Anthropic and OpenAI models, streamed and not) recorded with amounts and ids only; which fields are present; the design note it settles; the session-field addendum. |
| 01 | `sprint/byok-cost-display-01-reader` | `readInferenceUsage` reads the BYOK flag, upstream cost and cache-write tokens strictly; `inferenceCalls` fields optional and exact; before-the-field fixtures. |
| 02 | `sprint/byok-cost-display-02-words` | One words helper and the catalog-rate estimate; every cost surface renders through it; whole-turn rule (B7); tests per B8; help, AGENTS.md, evidence. |

## Defaults taken

| Implementation choice | Reason |
|---|---|
