# Workshop entries in Dictionary history

The first and third rows came from Workshop. The middle row came from the Dictionary tab and has no origin field. The image captures use the compiled sidebar, simulated VS Code theme colors and three invented entries. They do not contact a model.

| Width | Dark | Light |
| --- | --- | --- |
| 300 px | [Narrow history](dictionary-dark-300.png) | [Narrow history](dictionary-light-300.png) |
| 440 px | [History](dictionary-dark-440.png) | [History](dictionary-light-440.png) |

Build the extension from the repository root. With Playwright available to Node and Chromium installed, run the command below. Set `CHROMIUM_BIN` to use a system browser. An optional final argument selects another output folder.

```sh
node docs/pr-reviews/evidence/workshop-dictionary/dictionary.cjs
```

The check opens Dictionary and Lookup history from the actual sidebar. It requires three rows, two Workshop labels and no page errors in every theme and width. The host-side ledger and its adoption boundary are covered separately by the Dictionary and Workshop tests.
