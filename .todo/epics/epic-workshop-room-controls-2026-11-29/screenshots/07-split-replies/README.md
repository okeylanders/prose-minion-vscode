# Sprint 07 · Indented Markdown review evidence

These Chromium captures show the real built Workshop webview with the same
synthetic reply fed through the production split parser before and after the
whitespace fix. The before parser is from `d063cd1b` and the after parser is
from `c84e13b5`; each output is rendered by its respective built webview. The
fixture's second part starts with an indented literal `<prose-minion-split/>`
line followed by an indented code example.

- [Before 1280](review-before-indented-code-1280.png) · [after 1280](review-after-indented-code-1280.png)
- [Before 880](review-before-indented-code-880.png) · [after 880](review-after-indented-code-880.png)
- [Before 520](review-before-indented-code-520.png) · [after 520](review-after-indented-code-520.png)

Before, trimming the second part promotes the literal marker to an HTML-like
line and removes the indentation needed for a code block. Parsing the joined
content again changes it, so the saved-session validator rejects it. After,
the marker stays indented and the code block renders intact; reparsing leaves
the content unchanged. The focused regression follows the same case through
streaming, settlement, named and rolling save/reopen, and HTML, Markdown and
JSON exports. This is a replayed webview fixture, not a live provider call.
