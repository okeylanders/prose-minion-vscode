# Recovering a stalled primary Workshop save

[Workshop Tabs D9 and D9a](../../../adr/2026-11-25-workshop-tabs.md) describe the recovery decision and [the live pass](../../../../.todo/epics/epic-workshop-tab-recovery-2026-12-15/live-pass.md) covers the integrated extension.

## Save notice and confirmation

The production webview ran in Playwright Chromium with a disposable Alice conversation. At each size, Escape and Cancel sent no recovery message. Confirm sent one request with a request id, an offer id and the room revision. The copy-only offer and success message also rendered at each size.

| Full tab | Save notice | Confirmation |
| --- | --- | --- |
| Light, 760 px | [Notice](rolling-light-760-notice.png) | [Confirm](rolling-light-760-confirm.png) |
| Dark, 760 px | [Notice](rolling-dark-760-notice.png) | [Confirm](rolling-dark-760-confirm.png) |
| Light, 1240 px | [Notice](rolling-light-1240-notice.png) | [Confirm](rolling-light-1240-confirm.png) |
| Dark, 1240 px | [Notice](rolling-dark-1240-notice.png) | [Confirm](rolling-dark-1240-confirm.png) |

[Copy only](rolling-light-760-copy.png) and [resumed autosave](rolling-dark-1240-success.png) show the two outcomes. The browser harness supplied the host messages. The following disk tests checked the writer.

## Crash and retry

Running the [process-death regression](../../../../apps/vscode-extension/src/__tests__/platform/vscode/primaryRollingGuard.test.ts) against the preceding coordinator and store with the new test writer failed at the missing recovery offer. The same case passed with recovery enabled. Two confirmations settled once. Workshop preserved the old checkpoint in a fresh UUID slot, kept the newer work in Sessions, retried the ordinary save and restored the next edit after reload.

On Linux x64 an independent writer suspended under the OS lock excluded recovery. Killing it freed the guard and left the original bytes and temporary intact. A writer suspended outside the guard lost its token. It could change neither a successor’s checkpoint nor its index or claim. Tests also changed the root, owner, private directory, checkpoint bytes, room, offer age and local copy. A failed read-back kept the stalled claim, and retry reused the verified copy.

## Review follow-up

[Astra’s first-publication finding](../../2026-12-15-pr-478-astra-3c5c3bb.md) reproduced with a writer exiting just after the hard link was created. The original publisher left two names without an owner-bound stage. Protocol `native-2` names that stage with the owner token. After confirmation, both names retained the same bytes when interrupted again just before claim retirement. Reopening and confirming the changed evidence resumed autosave. Arbitrary aliases and a third name remained copy-only.

A real paid search started before confirmation also reproduced the reported admission gap. Recovery now shares file sync’s live run check and refuses a run that starts during verification. A dropped bookmark in the original, the latest work in Sessions or the saved UUID copy previously passed a normalized comparison. The three cases now stop before settlement. Ordinary autosave preserves undecodable and partially recovered originals too.

## Packaged extension

The E01 VSIX had 387 files and 20,374,379 bytes. The E02 VSIX measured at `3c5c3bbd` from `npm run package --workspace prose-minion` had 396 files and 20,554,384 bytes, an increase of 180,005 bytes. The extension version stayed at 2.19.0 for release prep.

The app pins `fs-native-extensions` 1.5.5 under Apache 2.0. The npm archive matched the lockfile SHA-512. The VSIX carried the exact six binaries, both Apple privacy manifests and the license. Those nine files totaled 470,339 bytes, or 170,901 compressed bytes before ZIP headers. The build checks the host’s import paths and every shipped file against the dependency.

| Binary | x64 bytes | arm64 bytes |
| --- | ---: | ---: |
| Linux | 35,248 | 39,096 |
| macOS | 40,072 | 73,544 |
| Windows | 137,728 | 132,096 |

The packaged Linux x64 binary passed the two-process tests under Node 18.20.8 and VS Code 1.148.0’s Node 24.22.1. In a separate Extension Development Host on Linux x64, opening Workshop from the extracted VSIX loaded the bundled binary and produced a schema 2 checkpoint, summary and permanent guard with no leftover claim. The local test used a fresh profile and disposable workspace with workspace trust disabled. Windows, macOS and Linux arm64 received byte checks only. Unavailable native support, Node-API below 9, remote providers and legacy claims retain copy-only recovery.
