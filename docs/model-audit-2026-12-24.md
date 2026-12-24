# OpenRouter model audit — December 24, 2026

The December 17–24 audit adds nine interactive text models to the shared model pickers and Category Search. The defaults retain their current model selections. Context, prices, and reasoning support come from OpenRouter's live metadata. [OpenRouter model catalog](https://openrouter.ai/api/v1/models)

| Added to OpenRouter | Model | Context tokens | Reasoning |
| --- | --- | ---: | --- |
| Dec 24 | [Hy4.1 Flash](https://openrouter.ai/tencent/) | 1,048,576 | Optional |
| Dec 21 | [Claude Opus 5.6](https://openrouter.ai/anthropic/claude-opus-5.6) | 1,000,000 | Required |
| Dec 21 | [Claude Sonnet 5.6](https://openrouter.ai/anthropic/claude-sonnet-5.6) | 1,000,000 | Required |
| Dec 21 | [SubQ Savant 1.5](https://openrouter.ai/subquadratic/subq-savant-1.5) | 4,194,304 | Required |
| Dec 19 | [INTELLECT-4](https://openrouter.ai/prime-intellect/intellect-4) | 1,048,576 | Required |
| Dec 18 | [Muse Glimmer 1.5](https://openrouter.ai/meta/muse-glimmer-1.5) | 1,048,576 | Required |
| Dec 18 | [Gemini Helium](https://openrouter.ai/google/gemini-helium) | 1,048,576 | Required |
| Dec 17 | [Mistral 5 Flash](https://openrouter.ai/mistralai/mistral-5-flash) | 1,048,576 | Required |
| Dec 17 | [Mistral 5 Nano](https://openrouter.ai/mistralai/mistral-5-nano) | 1,048,576 | Required |

The picker additions use the standard interactive routes. Batch variants serve batch jobs, the INTELLECT-4 free variant duplicates the model under separate rate limits, and the Gemini Helium Latest alias follows future releases. Nex-IC targets semiconductor engineering, GPT-6.2 Cyber has restricted access and targets security research, and SubQ Snap uses the Decisions API. [OpenRouter model catalog](https://openrouter.ai/api/v1/models), [Nex-IC](https://openrouter.ai/nex-agi/nex-ic), [SubQ Snap](https://openrouter.ai/provider/subquadratic)

## SubQ in Prose Minion

OpenRouter lists a 4,194,304-token context window and a separate 32,768-token completion ceiling. The listed rates at the audit were $0.05 per million input tokens, $0.25 per million output tokens, and $0.005 per million cached input tokens. The sole route requires allowing provisional providers in OpenRouter's privacy settings. [SubQ Savant 1.5 on OpenRouter](https://openrouter.ai/subquadratic/subq-savant-1.5)

Prose Minion uses the live window in the model picker, inference preflight, Workshop context meter and read-fit calculations, and Lightbox estimates. Preflight reserves the requested reply and 5% headroom. Feature budgets still apply, including 25,000 words for Workshop excerpts, 100,000 words for standing context attachments, and 50,000 words for a Lightbox source. Retained conversation history can use more of the window as it grows.

An engine test with mocked OpenRouter responses checks that an estimated 1.1M-token request passes with SubQ's catalog metadata, fails with a 1M-token model, and sends a completion budget within SubQ's ceiling. Live completion behavior and prose quality remain unverified.
