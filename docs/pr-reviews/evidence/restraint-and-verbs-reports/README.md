# Restraint & Resonance and Verbs & Vitality: evidence

Lane F of 2.21 (#89), `fix/restraint-and-verbs-reports`.

## Pickers

`harness.js` renders the built webview bundle in Chromium under VS Code's dark, light and High Contrast themes, opens each writing-tool picker and scrolls the two new cards into view:

- **Workshop** (760 px): Tools in the composer, then the Writing tools sheet.
- **Sidebar** (300 px): Assistant, then All tools, then the Writing Tools modal.

```
node harness.js <apps/vscode-extension/dist/webview.js> <outDir>
```

`facts.json` records every card's name and description in order, whether both new cards are wholly in the shot, and whether the page scrolls sideways. In all six runs both cards are in view, under Craft & Voice after Scansion, and nothing scrolls sideways.

## Live check of the prompts (2026-12-22)

The system and user messages the runner builds, sent straight to OpenRouter with an invented tea-party scene of about 240 words. This was not the installed extension. These runs came before the four small prompt corrections listed in the PR; the reports were not run again after them.

| Model and reasoning | Tool | Result |
|---|---|---|
| `anthropic/claude-sonnet-5.5`, default | Restraint & Resonance | No report: all 10,000 tokens went to thinking |
| same | Verbs & Vitality | No report: the same |
| same | Craft Steering (already on release) | No report: the same |
| `anthropic/claude-sonnet-5.5`, low | Verbs & Vitality | No report: the same |
| `anthropic/claude-haiku-5.5`, default | Restraint & Resonance | No report: the same |
| same | Verbs & Vitality | Cut off at 10,000 tokens, 5,220 of them thinking |
| `anthropic/claude-haiku-5.5`, low | Restraint & Resonance | Complete: ten sections in order, a Volume Ladder, no variations |
| same | Verbs & Vitality | Complete: nine sections in order, no counts stated |

- **The empty reports are not specific to these prompts.** Craft Steering does the same at the extension's default model and `proseMinion.maxTokens` (10,000).
- **One territory miss, in both complete reports.** Each analysed "Alice experienced a pronounced disinclination to remain" itself, where the design sends a single inflated sentence to Style. Two small wording changes, tried on scratch copies, didn't fix it reliably, so the approved text stands.
- **Verbs & Vitality listed one preserved line as a candidate too** (the Dormouse), then recommended leaving it as written.

A short excerpt from the Verbs & Vitality report, on the invented scene:

> She made the decision to take a seat anyway.
>
> - **Where the energy sits:** In "decision", which carries the choice, and in "made" and "take", both of which are empty.
