# Feature #62: Generate a Song From an Excerpt (For Fun)

**Date Identified:** 2026-12-03
**Status:** Idea, for later. Medium. G1–G3 open.
**Priority:** Low
**Origin:** Okey, 2026-12-03: "For fun, there are music models available, we might eventually add generate song from excerpt or selection (assuming it's lyrical) that takes instructions and outputs a music file."

## Idea

- **From a selection or the excerpt,** with the writer's instructions (genre, mood, tempo, voice), a music model makes a song file.
- **Priced first,** like every paid call. **The file is kept as #61 keeps audio:** out of the session file, in the extension's storage, referenced by key, played in a webview player.
- **"Assuming it's lyrical":** the writer decides. At most a short note when the text is long prose with no line breaks.
- **Where it lives:** a Workshop widget, or a tool beside Cadence's Read aloud. It shares #61's player and storage.

## Open questions

| # | Question | Ada's lean |
|---|---|---|
| G1 | Which music model and provider? | Check OpenRouter first; most music models sit with their own providers, so this likely waits on [#5 other providers](../feature-model-providers/README.md). |
| G2 | A widget, a tool, or both? | A Workshop widget: it's playful and conversational, and a persona can help write the instructions. |
| G3 | Build before or after #61? | After. #61 builds the audio storage and player this reuses. |

## Completion criteria

To be written when it's picked up.

## Related

- [#61 Read aloud](../feature-read-aloud-voice/README.md), [#5 Other providers](../feature-model-providers/README.md)
