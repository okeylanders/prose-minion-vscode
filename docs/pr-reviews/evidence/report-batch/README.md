# Workshop report batch

Playwright ran the production webview bundle in local Chromium. A simulated VS Code host supplied fictional sessions, prices, progress and receipts. The checks exercised the webview message boundary without running VS Code, making paid calls or saving reports.

| Card state | Width (px) | Light | Dark |
| --- | ---: | --- | --- |
| Estimate | 760 | [Light](estimate-light-760.png) | [Dark](estimate-dark-760.png) |
| Estimate | 1240 | [Light](estimate-light-1240.png) | [Dark](estimate-dark-1240.png) |
| Changed | 760 | [Light](changed-light-760.png) | [Dark](changed-dark-760.png) |
| Running | 1240 | [Light](running-light-1240.png) | [Dark](running-dark-1240.png) |
| Stopped | 760 | [Light](stopped-light-760.png) | [Dark](stopped-dark-760.png) |
| Stopped | 1240 | [Light](stopped-light-1240.png) | [Dark](stopped-dark-1240.png) |
| Unpriced | 1240 | [Light](unpriced-light-1240.png) | [Dark](unpriced-dark-1240.png) |
| Cancelled | 760 | [Light](cancelled-light-760.png) | [Dark](cancelled-dark-760.png) |

## Checks in both themes and widths

1. Jill proposed two tools for three files. The webview requested one estimate and waited for consent. Enter on Run sent the displayed plan key for six requests at $0.29.
2. The simulated host excluded one oversized file for Fresh and returned five requests at $0.24. A second Enter on Run sent the replacement key. The narrow fixture used session storage and the wide fixture used project storage.
3. Enter on Stop targeted the active request and disabled further presses. The receipt showed three saved reports, one size exclusion, one stopped call, one unsent call, $0.14 reported and one unknown charge. It offered no repeat action.
4. Switching rooms to Cliff with the same turn ID triggered a new estimate. Missing pricing hid Run. A keyboard price check returned a valid zero price and enabled Run. Enter on Cancel closed the proposal without sending another Run.

The card and thread fit without horizontal scrolling at each step. Chromium reported no page errors. The [card and hook tests](../../../../packages/core/src/__tests__/presentation/webview/components/workshop/reportBatch/WorkshopReportBatchCard.test.tsx) also cover locked estimates, stale callbacks, repeated presses and Stop during preparation.
