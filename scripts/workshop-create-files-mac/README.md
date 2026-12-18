# Workshop new files on a Mac

Before merging [#484](https://github.com/okeylanders/prose-minion-vscode/pull/484), Okey runs this check on his Mac and sends the result for the exact pull request revision. It exercises [File Edits D16–D20](../../docs/adr/2026-11-05-workshop-persona-file-edits.md). A Linux pass or a simulated Windows refusal cannot establish APFS or Finder behavior.

## Start in Terminal

Use a normal account with a local APFS startup disk, Git access to the repository, Node.js and npm, and the signed stable **Visual Studio Code.app** in **Applications**. Use Terminal on the Mac. Allow several minutes for the tests and up to 20 minutes for the Finder steps.

The block makes a temporary shallow clone in a private folder under `/private/tmp`. The short path leaves room for VS Code’s local sockets. It leaves the current branch, working files, extensions and profile alone. It downloads the review revision and locked npm dependencies, then builds a fixture extension locally. The extension runs against an empty temporary project. It has no persona, account, prompt or model call. It sends **two uniquely named synthetic notes to your real Trash**. Leave other items there. Never empty Trash, replace an item, grant extra access or trust another folder for this check.

```bash
(
  set -eu
  scratch="$(mktemp -d /private/tmp/pm-review-XXXXXXXX)"
  printf 'Keep this temporary folder until the check is done\n%s\n' "$scratch"
  git clone --depth 1 --single-branch --branch sprint/workshop-create-files-02-cards \
    https://github.com/okeylanders/prose-minion-vscode.git "$scratch/review"
  cd "$scratch/review"
  git rev-parse HEAD
  npm ci --ignore-scripts --no-audit --no-fund --cache "$scratch/npm-cache"
  TMPDIR="$scratch" node scripts/workshop-create-files-mac/run.cjs
)
```

Compare the printed commit with the head of #484. A different head needs a separate result. A launch failure, unexpected folder, trust prompt or missing note means stop and report the step. If the second window loses focus, bring the **Extension Development Host** to the front. Its dialogs are titled **Workshop file check**.

## Finder steps

1. Finder should show **Leave-in-place.md** inside **supporting**. Open Trash and find the exact **Alice-drag-…md** name in the first dialog. Drag just that note beside **Leave-in-place.md**. Confirm in the development window. The kit checks the original bytes and file identity after the move.
2. In Trash select the **Alice-restore-…md** name shown next. Try **Put Back**. The original private holding folder has already been removed. If Finder offers to recreate missing folders, allow this only for that exact temporary note. If Put Back is absent or cannot restore it, choose **Unavailable** in the development window. The kit recreates only this attempt's private folder, then asks you to try again.
3. If Put Back still fails, choose **Unavailable** again. The kit opens the temporary **out** folder and asks you to drag the note beside **Leave-in-place.txt**. This checks reveal separately. The result stays incomplete.
4. Verify Finder selects the exact **Alice-restore-…md** note in **out** after Workshop checks its identity and requests reveal. A second arrival at the public name must survive. Confirm the selection only if it is correct. Leave both notes in place. If Finder recreated folders with broader permissions, the check withholds reveal and reports that condition.

Cancel if Finder asks to replace anything. The kit never enumerates Trash, automates Finder, reads unrelated items, or requests permanent deletion. A cancelled run can leave a generated note in Trash. Leave it there if you are unsure which item it is.

## Send the result

Copy only **D20 result to share** from Terminal. The same text is saved in `summary.txt` under the printed run folder. It includes the commit, macOS, architecture, volume, case behavior, editor and runtime versions and completed observations. A failure prints **INCOMPLETE** and the step. If Terminal stops earlier, send the last step and a short description. Keep local file paths, screenshots of Trash, raw test output and editor logs private.

The PR stays open until Okey reports success for the proposed code. The kit cannot merge anything. Once finished, close only the test windows. In Finder use **Go → Go to Folder** with the first printed temporary path. Verify the unique `pm-review-` name and its contents before moving that folder to Trash. No cleanup of other folders is needed.

## What each result covers

| Check | Evidence |
|---|---|
| 22 focused Jest suites | The actual filesystem plus controlled races and failures. Checks include the shared publication contract, partial writes, a swapped stage, a changed parent, a competing mkdir, exchange before first open, and retained folders. |
| Guarded removal | The suites substitute a populated directory at rename, race a second file into rollback, dirty a buffer during removal and exercise blocked restore, late children, missing Trash, failed acknowledgement, verified reveal and unrelated build files. They control the provider reply. |
| Room and card | The suites cover all eight groups, settings, paths, checkpoints, saved and rolling rooms, pre-field records, duplicate actions, room replacement, recovery, export, retry, prompt, composition and help. The Windows refusal uses a simulated platform. |
| Restricted Mode | A separate fresh VS Code profile must refuse staging before any project write. |
| Desktop provider | A second isolated profile disables workspace trust only for its empty fixture. Actual VS Code APIs, the creation service, resolver, receipt store, editor and filesystem handle synthetic files. The fixture supplies settings and checkpoint answers. Two synchronized workers race 125 pairs of complete 16,000-byte stages through the same publication port. |
| APFS and Finder | The desktop checks cover case and Unicode aliases, redirects, permissions, bytes, catalog exclusion, hidden dirty text, open, Trash and repeated removal. Your Finder observations verify recovery, original names and authenticated reveal. |

The [integrated release walkthrough](../../.todo/epics/epic-workshop-create-files-2026-12-15/live-pass.md) still covers the complete writer experience. Windows file creation remains disabled.
