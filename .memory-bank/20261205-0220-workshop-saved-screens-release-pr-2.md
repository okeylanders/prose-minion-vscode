# Workshop Saved-Item Screens: release PR 2 (slice 3)

**Date:** 2026-12-05 · **Lane:** A1 of the 2.18 bundle · **Epic:** [epic-workshop-saved-screens-2026-12-04](../.todo/epics/epic-workshop-saved-screens-2026-12-04/README.md) · **ADR:** [2026-12-04](../docs/adr/2026-12-04-workshop-saved-item-screens.md) D11, D12

## Facts

- Release PR 1 (#405, slices 0–2) merged into `release/v2.18.0` as `611706a`, approved at `ca03fbc` after three review rounds. Its P3 settlements are PR #412, and its F2 fix (stale live reactions after a room switch) is PR #407. F4's last two cases are the Low note `.todo/tech-debt/2026-12-04-todo-screen-unavailable-reads-as-busy.md`.
- Slice 3 (`transcript.reactions`) merged into the epic as PR #411, merge commit `82687536`, after Astra's review and two re-reviews.
- `AGENTS.md` is the symlink to `.ai/central-agent-setup.md` (mode 120000). Slice 1 had turned it into a regular file; restored at `ac923ebf`. Edit `.ai/central-agent-setup.md` only, never copy between them.

## Decisions worth remembering

- `transcript.reactions` is the one door a persona reads reactions through: the open room through a types-only port (`WorkshopLiveRoomReactions`, implemented outside recall), then the newest 50 saved sessions; filters by registry id or label and by writer or persona, acting on one reaction.
- It continues from a position (`<start>`), never a page. The next call starts at the first message left out. A list whose first message does not fit is refused, with no next call.
- Publication is withheld when any matching message, shown or not, is an open-room turn the room could not see.
- Merging #414 with this epic: 128 Workshop routes (63 mutation, 65 direct), 31 composed route owners; the To-dos and Reactions handlers are the 30th and 31st.

## Verification at release PR 2

- Full suite on the merged epic; typechecks for core, webview and extension; `npm run build`.

## Open

- Live pass: `.todo/epics/epic-workshop-saved-screens-2026-12-04/live-pass.md`, slices 1–3.
