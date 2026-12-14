# D9 evidence: Next Prompt as the optional instructions' second entry

- `advanced-{dark,light}-{1240,760}.png`: Conversation settings → Advanced at the defaults, **Drawings in replies** off and **Next prompt suggestions** on, both drawn by the table's one row component. `node advanced-harness.js <apps/vscode-extension/dist/webview.js> .`
  - Every capture: rows `drawings`, `nextPrompt` in table order; Next prompt suggestions `aria-checked=true`; no sideways scroll; no page errors.
- No CSS changed, so the Chromium 114 floor test is untouched.
