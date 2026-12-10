# Evidence: 2.19 design patches

Captures from the built webview bundle (`apps/vscode-extension/dist/webview.js`) rendered in Chromium by [`harness.js`](harness.js), `deviceScaleFactor: 2`, reduced motion on. Every file is named `item<N>-<state>-<theme or size>-<before|after>.png`: **before** is `release/v2.19.0` at `c23a52b`, **after** is this branch.

- The **sidebar** (items 1 and 2) is drawn with the reference VS Code palettes, dark and light, that the Cadence evidence uses (`.todo/features/feature-read-aloud-cadence/assets/cadence.html`).
- The **Workshop** full tab (items 3–6) is pinned warm-dark (`styles/fulltab/tokens.css`), so it has no light theme to capture.
- All text is made up (*Alice*). Okey's own screenshots showed his manuscript and are not in the repository.

## Reproduce

```bash
npm ci && npm run build
node docs/pr-reviews/evidence/design-patches-2-19/harness.js \
  apps/vscode-extension/dist/webview.js /tmp/out after [item ...]
```

Each capture prints its layout facts as one JSON line. Item 2 drives the real Cadence route through the Cadence harness's fixture host (`../cadence-sidebar/fixture-host.js`); every other item replays host messages.

## Item 1: a chosen file covers the Assistant's excerpt box (`item1/`)

| File | What it shows |
|---|---|
| `item1-whole-file-{dark,light}-{300,440}` | Before: the source line above an undimmed box. After: the box dims; the file's name, middle-truncated with the full path as its title, and its × sit centered over it. |
| `item1-selection-{dark,light}-{300,440}` | A pasted editor selection keeps its source line and an undimmed box, before and after. |

Facts (after): the pill is centered (dx 0, dy 3 px, the word count below the box taking its share); the dimmed text is `rgb(157,157,157)` on the dark inset and `rgb(97,97,97)` on the light one, both over 4.5:1; the × is named "Clear drafts/…/chapter-01-the-riverbank.md"; the Choose file button is named "Choose file for the excerpt".

## Item 2: Cadence's file pill and button row (`item2/`)

`item2-source-{dark,light}-{300,375,376,380,440,480}`. Before: a left-aligned line and a half-width Scansion Report on a second row at every width. After: the file name is a centered pill with "· the whole file" quiet beside it; up to 375px Measure again and Listen share a row and Scansion Report spans the next; from 376px (a 312px source well) all three share one row.

The three labels' own widths are 111, 56 and 121 px at every width (the harness's `natural`), so one row needs 304 px of well.

## Item 3: the Save session sheet keeps its footer in view (`item3/`)

`item3-save-{760,1240}x{600,1100}`, and `item3-save-scrolled-…` after twelve Tabs. Before: the whole sheet scrolls and Save sits below the fold even at 1100 px. After: the header and the footer stay; the middle scrolls in a well (`saveVisible: true`, `modalScrolls: false`, `bodyScrolls: true` at all four sizes). The Tab order is the same before and after.

## Item 4: loading states are obvious (`item4/`)

`item4-{memory,sessions,bookmarks,todos,reactions}-{760,1240}`, each screen opened with its read unanswered. Before: a small grey line top-left, with "No active memories yet.", "0 active", or `0` on every filter chip beside it. After: one centered, accented status with a spinner; the empty text and the counts are gone until the read lands (`empty: []`, `chips: []` for the memory browser; the to-dos and reactions filters show no counts).

## Item 5: the Open conversation pill clears the well (`item5/`)

`item5-{open,open-live,excerpt}-{760,1000,1240}`. Before: 0 px between the pill and the dashed well. After: 12 px for an open conversation; the excerpt's two pills keep their 16 px.

## Item 6: the notices box keeps one height (`item6/`)

`item6-notice-{1,43,47}-{1240x900,1240x700,760x900}`. The harness pages through notices 1, 2, 10, 20, 43, 45 and 47 and prints the box's height and the Next arrow's top. Before at 1240×900: heights from 425 to 760 px, the arrow moving between 617 and 785 px. After: 760 px and 785 px on every notice (644 px and 627 px at a 700 px editor).

The notices' own screenshots draw as broken images here: the harness passes no notice assets. The box's size doesn't depend on them.

## Item 7: Conversation settings keeps one height (`item7/`)

`item7-{behavior,advanced}-{1240x900,1240x700,760x900}`. The harness opens Conversation settings and prints each tab's height. Before at 1240×900: Behavior, About you and Memory 760 px, Pinned context 682 px, Advanced 546 px, with Advanced's three rows touching (0 px apart). After: every tab 760 px (644 px at a 700 px editor), each body scrolling in the room left, and Advanced's rows 12 px apart. "Before" here is this branch just before item 7.
