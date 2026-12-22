# H · Thinking gets its own allowance

**2.21 · High · Merged into release (#517, `0fc7a02`)** · `fix/thinking-allowance` → `release/v2.21.0`

With the shipped defaults (Sonnet 5.5, Max tokens 10,000), thinking can use an Assistant tool's whole reply limit, and the writer pays for an empty report. Okey, 2026-12-22, through Ada: "Fold into 2.21".

[Spec, options 1 and 3](../../archive/tech-debt/2026-12-22-thinking-spends-the-whole-reply-limit.md) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Defaults taken

| Implementation choice | Reason |
|---|---|
| An effort is sent where the model lists efforts, not a token budget | A budget didn't hold on the Claude 5.5 models in live runs. This replaces the kickoff's "reuse `reasoningRequest`" as written. |
| Max tokens stays the reply's length, and an allowance by effort is added: 8,000 low, 16,000 medium, 40,000 high, 64,000 above | `high` used 8,000 to 14,000 tokens on a 240-word scene. The allowance shrinks to fit a small window or output limit. |
| A run waits up to 8 seconds for the model catalog before choosing an effort. An effort the writer picked, or a room's pin, is sent unchanged. | Starting before the catalog was read is what caused the empty report. |
| Proofread and Craft Flags are fixed here too, after one live run each | They share the rule (accepted by the orchestrator; amends ADR 2026-10-21). Neither was cut off in its live runs, so for them the change is preventive. |
| A price before a run counts a quarter of the allowance, and says thinking can cost more | The whole allowance would nearly double a batch's quote at `low`, for tokens those runs didn't use. |
| `high` gets 40,000 | About three times what a 240-word scene used. It leaves the default reply its 10,000 on models that turn effort into 80% of the ceiling. |
| A model the catalog doesn't list, or a catalog wait that times out, gets `high`'s room. An effort the writer picked is still sent; otherwise none is. | Its default may be `high`. Six models with far lower limits accepted a 50,000 ceiling. |
| 10 ms of extra time per token of room | The live runs wrote 4 to 15 ms a token. |
