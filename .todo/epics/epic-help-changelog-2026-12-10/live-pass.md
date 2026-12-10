# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.

## Slices 1–2 (the changelog in help)

- [ ] Ask a **host** "What's new in this version?" The persona reads the newest release's notes (its help card names `changelog#2-19-0-…` or the newest release) and answers from them, naming the section.
- [ ] Ask a **guest** the same question: the same route, the same sections.
- [ ] Ask a host and a guest "When did Find in chat arrive?" The persona searches, reads a changelog section, and names the release (2.18.0).
- [ ] Ask "How do I pin a file to every conversation?" The answer still comes from the reference (`workshop#pinned-context`), not from release notes.

## Slice 3 (gates and help)

- [ ] Ask a persona "Can you tell me what's new?": it may cite `overview#about-this-reference`, which now says personas answer from the release notes, or read the newest changelog sections directly.
- [ ] In a packaged VSIX (or after `npm run package`), confirm `CHANGELOG.md` sits at the extension root and the same "What's new" question works in the installed build, not only the Extension Development Host.
