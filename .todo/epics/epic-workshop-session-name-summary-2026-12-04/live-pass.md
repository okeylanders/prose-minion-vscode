# Live pass: Workshop Session Name Draft and Summary

What Okey checks by hand in the Extension Development Host. Each slice adds its lines.

- [ ] (slice 1) Save session on an unnamed room opens with `alice-ch3.md - Jill - Nov 4, 2026`, the room's start date.
- [ ] (slice 1) Save session on an open conversation (no excerpt file) opens with `Jill - Nov 4, 2026`; Export… on the same room starts from the same name.
- [ ] (slice 1) A room started before midnight and saved after it keeps the start day.
- [ ] (slice 1) The Current session row in Sessions reads `Jill - Nov 4, 2026` for a new unsaved room.
- [ ] (slice 2) With `proseMinion.workshop.memory.helperDrafts: false` in user settings before upgrading, start Prose Minion: the setting is now `proseMinion.workshop.helperDrafts: false`, the old key is gone, and Save to memory… drafts nothing.
- [ ] (slice 2) The same at workspace level (`.vscode/settings.json`), and in a multi-root workspace at one folder's level.
- [ ] (slice 2) Conversation settings → Memory → Helper drafts: choosing **Only when I ask** writes `false` at once (VS Code Settings shows it), and choosing it back writes `true`.
