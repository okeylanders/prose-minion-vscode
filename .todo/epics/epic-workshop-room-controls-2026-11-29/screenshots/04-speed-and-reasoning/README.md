# Sprint 04 · Review visual evidence

These are Chromium captures of the production webview bundle with replayed,
synthetic host state. The before bundle is the Sprint 03 baseline; the after
bundle is Sprint 04 at `4c1c36bc`. Widths are CSS pixels. No provider request
was made. The host responses in the picker are simulated, including the
available tier and reasoning options.

- Category Search model choice, its default `openai/gpt-oss-120b:nitro` and no explicit speed: [before 1280](review-before-automatic-1280.png), [after 1280](review-after-automatic-1280.png); [before 520](review-before-automatic-520.png), [after 520](review-after-automatic-520.png). The before image shows the settings row; the after picker says automatic routing is active and does not mark Standard selected.
- Craft Flags model choice: [before 1280](review-before-craft-1280.png), [after 1280](review-after-craft-1280.png); [before 520](review-before-craft-520.png), [after 520](review-after-craft-520.png). The before image shows the settings row; the after image opens its picker and explains that the tool manages reasoning per pass.
- Economy capacity fallback: [before 1280](review-before-fallback-1280.png), [after 1280](review-after-fallback-1280.png); [before 520](review-before-fallback-520.png), [after 520](review-after-fallback-520.png). The after reply says Economy was busy and was retried at Standard. The old bundle does not render the fallback notice.

Craft Flags' native price confirmation: [before](review-before-craft-confirmation.png) and [after](review-after-craft-confirmation.png). These are real modal dialogs in an isolated VS Code Extension Development Host under Xvfb. A scratch helper calls the production `runCraftFlags` command and its production `describeCraftFlagsPlan` formatter, while injecting a synthetic active editor and a ready one-call Economy plan through the command's host and runner ports. The host confirmation uses the same `vscode.window.showWarningMessage` modal call as the production composition root. In both captures, Cancel returned `declined`; the fake runner rejects any attempt to run, and no provider request was made. The Xvfb host has no window manager, so the native dialog is positioned at the top-left edge of the desktop.
