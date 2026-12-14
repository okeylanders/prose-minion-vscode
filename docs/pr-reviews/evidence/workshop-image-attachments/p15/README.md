# P15: one request's image bytes, measured

ADR 2026-12-09 P15, slice 2 (2026-12-09). It shows whether a conversation's images, resent with every turn, go through to a vision model in one request.

## How

1. `node generate-images.js <dir>`: Chromium's canvas (the encoder the Workshop webview uses, ADR D4) draws twenty 1568×1045 photo-like images and encodes each as JPEG at quality 0.9.
2. `python3 build-request.py <model> <dir> <body.json>`: one user message holding the twenty images, each in its thread-artifact frame, as the wire builder sends them (`image_url` blocks with `data:` URLs).
3. `curl` posts the body to OpenRouter's chat completions endpoint, with `max_tokens` 20.

## Result

| Model | Request | Outcome | Time | Prompt tokens |
|---|---|---|---|---|
| `anthropic/claude-haiku-5.5` | 12,604,250 bytes (9.5 MB of JPEG) | HTTP 200; the model counted all 20 | 5.8 s (0.13 s to first byte) | 43,898 (about 2,195 an image) |
| `google/gemma-4-31b-it:free` | the same | HTTP 429: the free pool was rate-limited upstream | n/a | n/a |

## What it changed

- **`requestBytes`, 32 MiB of base64.** Typical images fit with room to spare. The bounds, though, allow twenty unscaled 10 MB GIFs (about 270 MB as base64), which no provider takes. So the newest images within 32 MiB are sent, and an older one is sent as a host line.
- **`tokensPerImage` 1,600 → 3,300.** The billed 2,195 tokens an image matches `ceil(width × height / 750)` (2,185) uncut. The cap now sits at the long edge's square (1568² / 750, about 3,279).
