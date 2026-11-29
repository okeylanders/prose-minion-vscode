# Sprint 04 · Review visual evidence

These are Chromium captures of the production webview bundle with replayed,
synthetic host state. The before bundle is the Sprint 03 baseline; the after
bundle is Sprint 04 at `4c1c36bc`. Widths are CSS pixels. No provider request
was made. The host responses in the picker are simulated, including the
available tier and reasoning options.

- Category Search model choice, its default `openai/gpt-oss-120b:nitro` and no explicit speed: [before 1280](review-before-automatic-1280.png), [after 1280](review-after-automatic-1280.png); [before 520](review-before-automatic-520.png), [after 520](review-after-automatic-520.png). The before image shows the settings row; the after picker says automatic routing is active and does not mark Standard selected.
- Craft Flags model choice: [before 1280](review-before-craft-1280.png), [after 1280](review-after-craft-1280.png); [before 520](review-before-craft-520.png), [after 520](review-after-craft-520.png). The before image shows the settings row; the after image opens its picker and explains that the tool manages reasoning per pass.
- Economy capacity fallback: [before 1280](review-before-fallback-1280.png), [after 1280](review-after-fallback-1280.png); [before 520](review-before-fallback-520.png), [after 520](review-after-fallback-520.png). The after reply says Economy was busy and was retried at Standard. The old bundle does not render the fallback notice.

Craft Flags' price confirmation is a native host prompt, not a webview. It was
not screenshot here. Running the production `describeCraftFlagsPlan` function
with a synthetic 3,214-word, one-call Economy estimate of $0.0612 produces:

> Craft Flags reads all 3,214 words of chapter-03.md. That is 1 request to reader-model on Economy (≈ $0.06). OpenRouter may charge the Standard price if Economy is busy.

This checks the wording function directly; it does not demonstrate the native
prompt or a provider call.
