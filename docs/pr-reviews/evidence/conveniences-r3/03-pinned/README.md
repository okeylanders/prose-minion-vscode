# Pinned room model picker

The room uses Claude Sonnet 4.5 with Fast and High. The Workshop setting is GPT-5. The fixture supplies Standard and Low as the model's saved run preferences. Both checked rows show the room's pin, and the notice explains the destination of a pick and the cache effect.

| VS Code host | 300 px | 440 px |
|---|---|---|
| Dark | [Room picker](dark-300.png) | [Room picker](dark-440.png) |
| Light | [Room picker](light-300.png) | [Room picker](light-440.png) |

The Workshop full tab uses its warm-dark production palette in both host themes. After each screenshot the browser changes Reasoning, Speed & price and the model. The harness checks that all three writes carry the initiating room revision to the pin route and that no global setting write occurs.

Run `node docs/pr-reviews/evidence/conveniences-r3/03-pinned.js [webview.js]` against the built webview bundle.
