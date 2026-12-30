# ADR 2026-12-15 — Saved reports for a manuscript file

**Proposed for 2.20** · [Feature 81](../../.todo/features/feature-file-datastore/README.md) · [Epic](../../.todo/epics/epic-saved-reports-2026-12-15/README.md) · [Acceptance checks](../../.todo/epics/epic-saved-reports-2026-12-15/live-pass.md)

A writer runs Fresh on Alice’s chapter, edits a paragraph and opens a new room.
The persona can find the earlier report without buying another one. The writer
can tell which text it describes. Running two tools on ten chapters makes
at most twenty analysis calls and leaves one receipt in the room.

| Slice | Decisions | Effect |
| --- | --- | --- |
| 01 · Save and reopen | F1–F4, F10, F12 · D1–D5 | Save a copy of a successful file analysis. Keep every version until Delete. |
| 02 · Discover | F6–F8 · D6–D8 | Give hosts and guests four private reads. Record successful paid Workshop lookups in the existing history. |
| 03 · Batch | F5 · D9–D11 | Reuse the run controls from feature 82 after they land in `release/v2.20.0`. The writer authorizes the priced plan. |
| All three | F11 · D12–D13 | Protect writer data, preserve older saves and test failures at each boundary. |
| [Addendum 2026-12-16](#addendum-2026-12-16--the-reports-tab-86-phase-1) · Reports tab | #86 phase 1 · R1–R12 | Every saved report in the project in the Workshop’s saved-items screen: paged by file, searched by name and text, opened and deleted by the writer. |

The sixteen ids in `WORKSHOP_TOOL_CATALOG` define the reports, including
Scansion as an Assistant tool. F9’s other kinds, measures, Proofread, Craft
Flags and a sidebar batch launcher stay outside this decision.

## What the current code allows

At `a53fb108a` the following details constrain the design.

- [AnalysisHandler](../../packages/core/src/application/handlers/domain/AnalysisHandler.ts)
  posts both stream completion and a compatibility result for one run.
  Its Cadence route passes a label and a first line to the writing tool.
  [AssistantToolService](../../packages/core/src/infrastructure/api/services/analysis/AssistantToolService.ts)
  can return refusals and partial output as results. Saving on a message
  or treating every resolved promise as success would create false versions.
- [WorkshopAnalysisInputs](../../packages/core/src/application/services/workshop/WorkshopAnalysisInputs.ts)
  retains `workshopSource` even on prepend. The
  [XML codec](../../packages/core/src/application/services/workshop/WorkshopCapabilityXmlCodec.ts)
  and [persona dispatch](../../packages/core/src/application/services/workshop/WorkshopPersonaCapability.ts)
  independently restrict a configured path to Scansion. Dispatch precedes
  evidence settlement, which can substitute a refusal.
- [ProjectScopeFiles](../../packages/core/src/application/services/projectScopes/ProjectScopeFiles.ts)
  deduplicates across scopes by host identity. Its current byte limit can
  refuse an entire plan for one large file. Batch needs a per-file outcome.
- [DictionaryHistoryStore](../../packages/core/src/infrastructure/storage/DictionaryHistoryStore.ts)
  loads through the same queue for reads and writes. First load can rename
  malformed history. Persona discovery must leave those bytes in place.

## Slice 01 · A report belongs to one source and one run

### D1. One store in the window

`extension.ts` constructs one `SavedReportStore` and its application service
and passes the service through `CoreServices` to the Assistant and every room.
The service verifies inputs, decides eligibility and compares revisions.
The store owns a pure codec, file layout, a serial queue, enumeration,
open by identity, deletion and shutdown. A read port exposes only list and
get to persona adapters. Only the writer’s route can ask for deletion.
Use the platform ports and the core barrel. Keep VS Code out of core.

With one eligible workspace folder, use that root and a canonical, case-preserving,
slash-separated relative path from the host. Reject absolute paths, dot or
empty segments, traversal, links and escapes at the source and store.
Hash the UTF-8 relative path with SHA-256. Store each run under

```text
prose-minion/reports/files/<file-slug>-<path-hash>/<id>.json
```

The bounded, filesystem-safe slug helps the writer browse. Derive the folder
from the verified path on every operation. Check the full hash and path.
Two files with the same basename or identical text stay separate. A moved
workspace retains its reports. Renaming a file leaves its reports under its
old path. Never search by digest to follow a rename.

With zero or several roots, keep reports in the host window’s memory and say
**Session only** on save, list and batch. The host assigns an opaque key
to each verified file identity in that window, including its root when
present. Without a workspace, the host verifies the editor’s file directly.
A label alone cannot establish identity. A session record holds that key,
a fresh report id and the analysis metadata, digest, span and Markdown.
It has no `relativePath` or `formatVersion`. Never invent a relative path.

Only the host keeps the key and its mapping to the file. For Open and
Delete the view sends the report id. The host checks it against the key
for the file in view. Neither the key nor the absolute locator leaves the
host. Reopening a tab keeps these entries until the window ends. Bind a run
to its workspace and storage mode at dispatch. A root change invalidates
pending access. Never copy an old session into a newly opened project.

#### D1a. Decide storage before use (A01c, 2026-12-15)

One window store owns one decision per workspace generation. Its addresses
carry that decision through capture, count, list, read, delete and batch
planning. Replacing the workspace retires its source references, pending
authority and session keys. Never migrate records or merge histories
across modes. The next window starts fresh.

Use the VS Code adapter to check the provider and the nearest existing
directory of the report tree. Require a trusted writable local file
provider and safe ancestors. A known local filesystem with hard links
can be identified from native volume metadata. Where metadata cannot
prove support, a private probe can check publication and collision using
the shared exclusive link primitive in the OS temporary directory on the
same volume, outside the project. Use random names and no manuscript data.
No passive read may write in the project. Never probe on an automatic
saving opt-out. Where proof requires a probe, an opt-out reader can
inspect prior project history without granting publication. Settle the
one decision on opt-in or explicit batch planning before accepting any
save and refresh a displayed count if the storage changed.
Keep actual publication checks even after a successful capability check.

Remote windows including WSL, linked workspace ancestors, unsupported
providers and unproved volumes use **Session only**. Give a short reason
in the browser and announce session storage once per generation. Allow
verified sources below such a workspace while still rejecting links
inside it. Preserve URI scheme and authority for remote sources and
require host evidence. Never reopen a virtual URI as a local file. Without
a safe source identity, decline capture. Never send paths or provider
exceptions as reasons.

Use the exact directory-entry spelling of each local source component,
including case and normalization. Resolve aliases only against the actual
host entry. Distinct entries stay distinct. Existing Format 1 records at
that spelling need no migration. Leave any previously split history
untouched. Include workspace and provider identity in session keys.

Test the same decision across simultaneous operations, restart, changed
roots, opt-out, unsupported volumes and Remote. Exercise list and delete
with no active text editor, and verify real failures after admission
still reach the writer. Check short-lived private files and concurrent
destinations on an actual local filesystem.

### D2. The on-disk record is exact

Only persistent reports use the Format 1 disk codec and require a path
relative to the workspace folder. Each file is a strict UTF-8 JSON object.
The following keys are required unless marked optional. All nested objects
have closed keys too. Reject missing, duplicate, extra, ill-typed or
inconsistent fields and unknown formats. Check byte bounds before and
after reading. Check the encoded record with the production decoder
before staging.

| Key | Admitted value |
| --- | --- |
| `formatVersion`, `id` | Literal integer 1 and a host-minted canonical UUID matching the filename. Mint a fresh id even at the same millisecond and on unchanged text. |
| `toolId`, `origin`, `createdAt` | `isWorkshopToolId`, one of `assistant`, `workshop`, `batch`, and a valid UTC timestamp that round-trips through `toISOString()`. |
| `model` | `requestedModelId` and `servedModelIds` from the run. Nonblank id and list of nonblank ids, empty list when the provider omitted that information. Capture the requested model from the actual engine. |
| `relativePath`, `sha256` | Verified path matching the enclosing folder and 64 lowercase hex digits for the exact analysis input. |
| `selection` (optional) | `startLine`, `endLine`, `startCharacter`, `length`. Positive one-based inclusive lines in order, zero-based UTF-16 column and positive UTF-16 length. Use safe integers. Omission means whole file. |
| `unsaved` (optional) | Literal `true` when the verified editor input differed from the corresponding saved bytes at capture. Older records omit it. |
| `usage` (optional) | Reported `promptTokens`, `completionTokens`, `totalTokens` with optional `cachedTokens`, `cacheWriteTokens`, `requestCount`. Nonnegative safe integers, positive request count when present. |
| `costUsd` (optional) | Finite, nonnegative provider charge. Keep a reported zero and omit unknown or estimated charges. |
| `markdown` | Nonblank final Markdown as returned, including the host’s completed Scansion sections. |

Keep source text, context, absolute URIs, room transcripts and credentials
out of the record. The report itself may quote the manuscript. Help must
say that project files can travel with git.

### D3. Freeze the exact input before dispatch

Hash the UTF-8 bytes of the actual excerpt string before prompt wrapping.
Preserve case, whitespace, normalization and line endings. Keep source
identity, range, digest, origin and tool together through completion.
A later editor selection, model setting or file read cannot replace them.

- Verify the Assistant’s `excerptSource.uri` against a host-authorized file
  and exact whole text or selection. The display path, a whitespace-folded
  search hit and `lineLayoutVerified` alone prove nothing. For a partial
  line use the host’s exact range or a unique exact match on the stated
  lines. Count a selected line break on the line it ends. Skip
  ambiguous, manually altered, cleared and sourceless excerpts. A Cadence
  snapshot needs its own verified file provenance to qualify.
- In `analysis.run` allow one configured `<path group="…">` in place of
  the excerpt fields for every catalog id. Keep context modes intact.
  Use the [configured analysis reader](../../packages/core/src/application/services/workshop/WorkshopAnalysisPath.ts)
  and both admission checks. Resolve one unambiguous configured file through
  `ProjectScopeFiles`. Check strict UTF-8, bytes before and after read,
  nonempty text, character and word limits and the tool’s own preflight.
  Preserve Scansion’s measurement and tighter limits. Reject an oversized
  configured file before spending. Never truncate it.
- An inherited whole file or editor selection must be the unchanged,
  verified pinned input. Require `inherit` and exact evidence of its source
  and span. A manual, head-truncated, supplied, replaced, omitted or
  prepended excerpt cannot produce a file report. Keep the ordinary
  analysis path available when a source cannot be proved.

On list or read, reread the saved text once per source for that operation.
For a selection extract exactly the recorded span and verify its line
bounds. Show **current** only on a matching digest. A mismatch means
**from unsaved text** for an input marked unsaved and **from an earlier
version** otherwise. Preserve the date. A subsequent matching save takes
precedence over the unsaved flag. If comparison is impossible,
say the saved source could not be checked and never claim current.
Editing elsewhere can leave a selection current. A change during inference
leaves a valid earlier report. Returning to identical text restores current.

### D4. Save once and preserve the original result

`proseMinion.reports.saveAutomatically` defaults on for both automatic
producers. A User setting of false takes precedence over any workspace
setting. A project can also opt out. Check both at capture and publication so switching
it off during a run prevents the copy. It leaves earlier reports accessible.
The batch writer’s explicit Run is separate consent to store results.

Use one completion hook for Dialogue, Prose and all fourteen writing tools.
Capture the canonical tool id from the request. Enqueue once for a completed,
nonempty provider result. Ignore stream chunks and duplicate UI events.
In Workshop carry the pending copy beside prepared evidence and enqueue
only after successful `adoptPersonaReport` for this turn. A cancelled,
failed, partial, refused, late or preflight-replaced result writes nothing.
Preserve Assistant display, Copy, `SAVE_RESULT` and dated Markdown export,
and the ordinary in-thread report. No queue failure can turn a completed
analysis into a failed run.

Follow [Lightbox D12](2026-10-19-lightbox-inspiration-board.md) for new files.

1. Queue a detached copy. Stage it in a private random directory on the
   same volume. Recheck workspace, containment and consent at the commit
   point, immediately before exclusive publication.
2. Only successful publication counts. A competing final name stays intact.
   Retry a confirmed collision with a fresh id and matching encoded bytes
   under a bounded retry count. Fail closed on ambiguous I/O. Remove only
   this attempt’s own staging file when safe. Ignore leftover stages on open.
3. Quarantine unreadable, misplaced and future-format files in place. Count
   them separately. Never repair, overwrite or delete them. Other valid
   versions stay readable. A failed listing must say it failed.
4. A failed save reports **Couldn’t save this report. The result is still
   available.** Offer the existing Copy or Save where available. Batch has
   its own storage failure count. Keep the queue usable after rejection.
5. Stop producers before draining accepted writes and deletes. Join
   [extension shutdown](../../apps/vscode-extension/src/application/extensionShutdown.ts)
   alongside the other drains even if session flush fails. Closing a view
   cannot revoke an already accepted save.

On a trusted local workspace the [VS Code adapter](../../apps/vscode-extension/src/platform/vscode/prepareLocalFile.ts)
uses [the shared publication operation](2026-12-15-exclusive-file-publication.md)
for both volume-probe links, each new report and restoration of a verified
deletion claim. Keep all directory, descriptor and byte checks with the
report adapter. Pass the bound `FileSystem.publishExclusive` to these
operations and call it synchronously. A provider can
precheck `overwrite: false` and then rename over a competing version.
Check the workspace root and its ancestors for links. Hold the descriptor
through commit and cleanup, verifying the name, file identity and exact
bytes before each change. D1a handles unsupported storage before dispatch.
After admission, a failed save stays a visible error. Never mask permissions,
disk exhaustion, corrupt data or a new link by switching stores. Preserve
abandoned stages and recovery claims. Document project ignore patterns
for these directories. Never sweep another writer’s files.
A same-user process changing paths between native system calls can still
race these checks. The private directory and identity checks protect
against ordinary concurrent writers. They cannot isolate a hostile process
running under the same account.

#### D4a. Say when automatic saving is off (2026-12-24)

A finished Assistant report with saving off used to vanish without a word,
while a batch's Run, which has its own consent, kept adding files. The
writer could not tell an opt-out from a fault.

- `source` and `list` answers carry `savesAutomatically`, read as they are
  sent. A change of the setting posts `saving`, which moves neither the
  binding nor an open browser.
- While it is off, the sidebar says **Automatic saving is off.** beside
  **Saved reports**, with **Open setting**. The press shows the setting in
  the host's own settings (`ShellService.openSetting`) and writes nothing,
  since the user or the workspace level may be the one that is off.
- Each finished analysis that is not saved logs its origin and one closed
  reason: `saving-off`, `no-source`, `source-unavailable`, `text-mismatch`
  or `result-incomplete`. Never a path, a label or text.

#### D4b. Read a chosen file again at each run, and say when a report wasn't saved (2026-12-29)

**Choose file** read a file once. The sidebar kept that text, across
restarts too, so a tool ran, and was paid for, on an old version. The report
then failed D3's check, and only a log line said so. Okey found it by asking
why automatic saving had stopped.

**The reload**

- A run on a whole chosen file, unedited in the box, reads the file again
  first: Dialogue, Prose, every writing tool and Generate context. A
  selection, a found passage and an edited excerpt are never reloaded: their
  lines may have moved, or the text is the writer's own.
- The sidebar asks at the press (`reload`, on Choose file's own route) and
  sends the run only when the answer arrives. The host reads through Choose
  file's bounded, checked read. The remembered URI is a claim, as in D5a. It
  must be exactly the URI the host would issue for that path, inside an open
  local folder, with no link on the way.
- The answer's text is what the box shows and what the run sends, and D3
  checks that same text against the file. A file that changes again after
  the reload is an honest "not saved".
- An edit, another excerpt, a cleared source or Stop before the answer drops
  the run. Nothing is sent, and a late answer changes nothing. Each of the
  two kinds of run (an analysis, a context brief) waits for its own read, and
  its own Stop ends only that one. A
  file still being chosen when a run is pressed wins too, once it arrives.
- A file that can't be read, or is empty, sends nothing. The sidebar says why
  and keeps the text, and × still lets the writer run on it.
- A changed file is said in one line. So are unsaved editor changes, which a
  run leaves out because it reads the saved file, as Choose file does.
- Each of these lines sits beside the button it answers: under the tool
  buttons, or in the context brief's box. In a narrow sidebar the excerpt is
  scrolled out of view there, and a refusal nobody sees is the quiet failure
  this section is about. What the writer did to the excerpt is said at the
  excerpt.

**The words**

- A finished analysis that isn't saved says so beside the result, with one
  phrase per reason from one table
  (`shared/constants/reportNotSavedWords.ts`), in the sidebar and the
  Workshop alike. A failed save is one of the reasons.
- Automatic saving being off isn't said beside each result: the writer turned
  it off. The sidebar says it once (D4a), and so does the Workshop's Reports
  tab now, with **Open setting**. The tab's page answer carries `savingOff`
  and a change of the setting posts `saving`, which leaves the list as read.
- Text with no file to save against (pasted, typed, from an untitled
  document, or supplied by a persona)
  says nothing. Neither does a host line shown in a report's place, such as a
  missing API key: there was no report.
- Edited text, and a found passage whose lines don't match, are
  `text-mismatch` in the log too. They were `no-source`, which reads as
  pasted text. An excerpt cut to fit is `excerpt-cut`.
- A pinned excerpt keeps its file's byte-order mark and reading the file drops
  it, so such a chapter's reports never matched. The check now drops it from
  both.
- The sidebar takes the line only for the result on screen, and keeps it with
  that result. In the Workshop it is `reportNotSaved` on the report's turn:
  optional, exact and forward-only. It isn't exported, recalled or told to a
  persona.
- The Workshop's excerpt keeps its versions on purpose, so nothing there
  reloads by itself. **Re-read from file** still updates it.

**A writer's own Tools run saves too.** D4 named only a persona's run, so a
report from the Workshop's Tools window was never saved, though help said it
was. It now goes through the same capture before dispatch and the same save
after its report is adopted.

### D5. The writer owns Open and Delete

Use `SavedItemBrowserModal` for **Saved reports** on the file in view.
List the valid total, dates, tool and version labels. Order newest first
by timestamp with id as a deterministic tie-break. Default to the newest
per tool and offer **all versions** with paging. No retention cap or
content deduplication. Opening a row shows its Markdown as a snapshot.
Neither Open nor Delete runs an analysis or changes the source file.

Correlate replies to request and source. Only a host-issued id for that
source and the observed record revision can address a delete. For a
persistent record, claim the file at its turn in the queue under a
new private directory. Decode the file and check its revision first.
Compare the claimed bytes with that exact file before unlinking.
If the move throws after taking effect, look for the same file in the
claim and restore it by exclusive link. Count pending recovery directories
separately when listing. Leave their contents private.
Delete only the matching claim. On mismatch or failure restore without
overwrite. Preserve a blocked claim for explicit recovery and report the
failure. A missing or busy record refreshes the list. Never remove a
replacement, sibling or folder. A session delete checks the same identity
in memory. Refresh the count and latest versions after success.

#### D5a. A remembered excerpt survives a restart (2026-12-24)

The sidebar persists its excerpt with the reference the host issued, but
the host keeps references in memory. After a restart, or a change of
workspace folders, the reference named nothing and a readable file was
called unavailable.

- The `source` request also carries the excerpt's own file URI
  (`excerptUri`). The host reads it only when it no longer knows the
  reference. A live reference always wins, and a request with no excerpt
  ignores it.
- It is a claim, never an address. It passes the checks every source
  passes: a plain local file URI or a known provider's, inside an open
  folder, a regular file with no link on the way. With no folder open it
  must be the active editor's file. Anything else is **File unavailable**.
- This narrows the earlier rule that no URI crosses in this protocol. The
  same URI already goes with every Assistant analysis, and it gives no
  reach past the open workspace. Every later request still names only the
  host's source key, row id and revision, and no answer carries a URI.
- A whole file comes back with its name over the dimmed text, as it was
  chosen (2026-12-28). The view is read from the persisted source: its
  `wholeFile` mark, while its lines are still verified. An edit unverifies
  them, so an edited excerpt comes back as plain text.

#### D5b. The save-failed warning waits for a save (2026-12-25)

The warning in the Assistant's list says the latest report couldn't be saved.
Any refresh used to clear it, so deleting a report in the Reports tab did too.
Only a later save on that file clears it now, or moving to another file. A
save that lands while the file is being looked up sends no refresh, so the
`source` answer says how it went (`lastSave`).

#### D5c. An opened report reads like a result (2026-12-28)

The Assistant's viewer printed a report's Markdown as plain text. It now
draws it as the Assistant draws its own result, in the same box, through the
shared sanitized `MarkdownRenderer`: no image loads and no script runs.

- **Copy and Save** sit in the box's corner and stay there while the report
  scrolls. They use the result's own routes (`COPY_RESULT`, `SAVE_RESULT`)
  and tool names, so a saved copy is a new numbered file under
  `prose-minion/assistant/`. The saved report itself never changes.
- **A saved report keeps no excerpt or context.** Copy takes the report
  alone. A saved copy's header says what was read (the whole file or the
  lines), when, and that neither text was kept.
- **The dialog covers the sidebar's status and error lines,** so the viewer
  says what became of a press. An answer is taken only while its report is
  still open.
- Saving opens the new file, as it does for a result. When the list follows
  the active editor, that is a change of file, and the viewer closes.

## Slice 02 · Discovery is private and free

### D6. Scope every report read

Hosts and guests use `resource.catalog` or `resource.search` to find a
chapter. The following calls illustrate the closed grammar. Each is a
separate request.

```xml
<prose-minion-tool-call name="reports.catalog"><group>chapters</group></prose-minion-tool-call>
<prose-minion-tool-call name="reports.catalog"><path group="chapters">alice/06.md</path><page>2</page></prose-minion-tool-call>
```

- `reports.catalog` takes one group or one configured path. A group lists
  its files with reports and their counts. A file lists id, tool, date,
  span if present and standing. Show the latest per tool by default.
  An optional `<versions>all</versions>` on a path exposes the full history.
- `reports.read` takes one or more distinct `<id>` elements from the file
  catalog. Use an opaque reference binding group, path hash and record id.
  Treat every component as untrusted. Resolve the group’s current listing,
  match the hash to one source and check that pair through
  [resolveConfiguredResource](../../packages/core/src/application/services/ConfiguredResourceLookup.ts).
  Derive the location from the authorized file. For persistent reports
  check record id, path and folder again. For session reports verify the
  record id against that file’s host-only key. A rootless editor file
  has no configured group and stays outside persona discovery. No id
  gives permission to read a filesystem path.
- Apply that same resolver to catalog entries. Share one root-aware
  `listGroupFiles` result per group across an operation’s ids. Check current
  workspace and scope again before delivery. In a multi-root workspace,
  take one fresh authoritative listing per affected group for that final
  check. A browse catalog can merge namesakes from two folders, including a
  duplicate that appeared while the first file was being read. Reject missing, ambiguous, cross-group,
  unverified, removed, deleted and malformed targets without disclosing
  out-of-scope details. Never reuse a previous room’s authorization.
  The writer can still open a local report outside configured groups.

**Review amendment, 2026-12-15.** Reject leading or trailing whitespace
in a saved report `<path>` or a dictionary `<file>` at the shared codec.
Trimming could address another file. Accept internal spaces as written
and preserve them in page continuations. For names with whitespace at
the edges, use the unfiltered listing or the writer’s browser.

The configured catalog returns filesystem paths. A Remote or WSL extension
host that exposes a file-scheme root can use that identity with session
storage. A virtual workspace URI requires its original provider, authority
and path. Decline a path-only lookup when a virtual root could own the
same file, even alongside a local namesake. A distinct file-scheme folder
remains eligible. The writer can still use the original verified URI in
the Assistant browser.

### D7. Use the existing dictionary history

```xml
<prose-minion-tool-call name="dictionary.history"><query>rabbit</query><file>alice/06.md</file></prose-minion-tool-call>
<prose-minion-tool-call name="dictionary.entry"><id>dict-hist-1797300000000-3b506176-80f2-4d78-9952-709ae632718d</id></prose-minion-tool-call>
```

`dictionary.history` pages newest first. Query and file are independently
optional. Union the existing folded word matches with `searchDefinitions`
hits by id, preserve history order and intersect with the recorded relative
file name when supplied. Use exactly the label stored by the lookup.
Even with multiple folders, both `alice/06.md` and `Novel/alice/06.md` can
occur. Never infer a folder or drop one. A file filter never opens a file. An entry with
no recorded file cannot match it. `dictionary.entry` reads whole entries by
distinct repeated id through `get`. Keep source URIs off the wire.
Check for deletion or eviction. Teach history before a new paid lookup.

Extend [dictionary history D2, D4, D10–D11](2026-10-14-dictionary-lookup-history.md).
Reuse the window’s one ledger, queue, 500-entry cap, change notifications
and durability rules. Give persona reads a nonmutating first load. On bad
history leave the original untouched and report unavailable. Reserve the
existing set-aside and write path for a later authorized mutation.
Neither read adds, clears, renames or refreshes an entry.

Keep dictionary history in memory for a virtual folder. A bare path
could point to a local namesake. Bind the ledger to the original provider
URI as well as the path, including in a multi-root workspace. Decline
access when the identity cannot be verified or changes during an operation.
A Remote or WSL extension host with a file-scheme workspace keeps using
its verified filesystem.

**Review amendment, 2026-12-15.** The workspace folder event invalidates
both stores immediately, even on a round trip to the same folders. Reset
the dictionary location, provider scope, entries and durability flags on
its existing queue, after any already committed write finishes. Notify
the open views to request a fresh snapshot. The next operation loads the
new project or starts a fresh session history. Never transfer old entries
or pending lookups to it. A lookup started before the switch can still
return its answer to the writer. Its history authorization expires on
the switch. The dictionary file format stays the same.

A pending **Clear history** confirmation in a multi-root window could
otherwise erase the saved history of the last folder left open. Attach
the workspace generation to the popup’s list. Echo that generation
on Clear and Delete, and decline stale or unstamped requests before
touching the ledger. Reset the popup’s confirmation, search and history
navigation on a new generation, even when the next list is nonempty or
shares ids with the previous one. The generation stays in memory.

Call `record` once when the Workshop adopts a successful paid
`dictionary.lookup` or `dictionary.full-entry` result.
Use the typed entry outcome or complete block result, actual request
options and context, reported models and final Markdown. Map to standard
or fast respectively. Do not infer a file from the active editor.
Add optional `origin` with the sole new value `workshop` through the
ledger codec, copies, summaries and popup. Absence reads as the existing
tab origin. Cancelled, failed or rejected calls, repeated rendering and
session replay add nothing. A storage failure preserves the paid answer.

### D8. Bound evidence and keep continuations usable

Follow [lens and help D16–D25](2026-11-17-everyday-conveniences-round-two.md)
and [evidence settlement](2026-11-27-capability-evidence-window.md).

- Use per-turn adapters behind `WorkshopPersonaCapability`. Register the
  operations, artifact kinds, native fields, closed codecs, prompts,
  labels, refusal words and boundary lists together. Native translation
  only emits XML. Reject unknown or mixed fields. Keep host and guest
  prompts in sync and preserve already frozen contracts.
- Keep all four reads out of tool sidecars, publication, manifests and
  Read in. Use the ordinary private capability card and round limits.
  No provider call, paid lookup, automatic follow-up or change to
  the store belongs to discovery.
- *Amended 2026-12-24:* a rejected saved-record request is corrected as other
  requests are. The persona and its card are told the field when the
  operation's grammar has it, never a name the persona made up. A
  `reports.catalog` request with no group is told both places the group can
  go. The repair helper is asked, under `proseMinion.workshop.toolCallRepair`,
  with every path, label, query and id as a placeholder; that call is the
  correction's, not discovery's. It can fix a request's form but never adds a
  value the persona left out.
- Put item, byte and fallback limits in `PROMPT_BUDGETS`. Parse pages
  with `workshopCapabilityPage`. Count before paging. Emit the complete
  escaped next call with page incremented and all filters preserved only
  when another page exists. Report the last page on overrun.
- Neutralize reserved delimiters and frame all returned text as evidence.
  Fit whole reports or entries in request order with
  `fitWorkshopWholeItemsToWindow`, including escaped metadata, notices and
  continuation in the cost. Spend at most half the remaining known input
  window. With unknown window use a bounded per-turn fallback allowance.
  Skip oversized items so smaller ones can fit. Offer a complete call for
  deferred ids only when it advances. A single impossible item gets a
  reason and no identical retry. Keep the engine’s final preflight and
  record only the evidence that settles.

## Slice 03 · A writer-approved batch

### D9. Settle the request before the reply commits

A host or guest may end a reply with one trailer.

```xml
<prose-minion-report-batch>
  <toolId>stock-and-signature</toolId>
  <toolId>fresh</toolId>
  <group match="alice/book-two/*.md">chapters</group>
</prose-minion-report-batch>
```

Admit one through sixteen distinct catalog ids and one or more scopes
under [Passage Search D16–D17](2026-11-20-passage-search.md). Accept
`<group>` with optional `match`, `<path group="…">` or `<excerpt/>`.
An excerpt must identify a verified complete pinned file. Explain when
a selection, manual excerpt or truncated pin cannot supply a whole-file
target. Never widen a selection silently or invent a source.

Use the existing trailer extraction, redaction, reserved frames and typed
drop outcomes on both reply paths. Settle names against one authoritative
listing and the shared `ContextGroupNarrowing` rules. An extra frame,
unknown tool, unsafe pattern, ambiguous file or incomplete inventory
receives its own reason. Only a valid request commits a card. Settlement
performs no inference, file-body read or pricing.

### D10. Bind the price to the call inputs

Wait for feature 82’s controls and room admission to reach the release.
Follow [Passage Search D2a and D3a](2026-11-20-passage-search.md) for the
consent sequence. The batch owner builds its own plan.

1. Estimate resolves scopes anew and deduplicates by host file identity.
   Reuse the authoritative enumeration in `ProjectScopeFiles`. Separate
   enumeration from bounded reads so an oversized source can yield an
   outcome for each affected tool while other files continue. Preserve
   existing search refusal semantics. Read each source once per plan.
2. Form ordered file/tool pairs. Prepare each eligible request with that
   tool’s actual Assistant prompt, model, options, ceilings and preflight.
   Include measured input for Scansion. Show files, tools, skipped pairs,
   chargeable call count, storage mode and approximate price (≈ $…).
   Explain that actual charges may vary. If a price cannot be established,
   leave Run unavailable and offer a new estimate.
3. The host issues a `planKey` covering the request, scopes, workspace,
   storage mode, file identities, hashes or exclusion reasons, pinned
   version, ordered pairs, rendered requests, model, options, limits and
   pricing basis. Run names the card and key. Replan before any send.
   A changed key returns a fresh estimate and requires another press.
   A refusal sends nothing. Execute only the checked plan’s frozen inputs.
4. Share one room slot with searches and document runs. Check operation
   kind, card turn, request id, room revision and open-room instance at
   admission, Stop, progress, receipt and release. Reject duplicate Run
   and stale commands. Release by identity on every exit. A replaced
   room cannot receive an old result or lose its own slot to a late exit.

Estimate prices the rendered input and the requested output allowance
at the selected rates. Apply the narrowest known model and route context
and the effective output ceiling. Include tier, route limits, price and
provider generation in the comparison. A free model can quote zero.
Missing rates leave Run unavailable. The host retains a fingerprint of
the checked plan and a random key. A fresh plan supplies the actual inputs.

### D11. Save successes as they settle

Use one provider request per eligible pair, whole file, with no automatic
retry, continuation or organizing pass. Each success independently awaits
D4 publication with batch origin. Keep a per-pair outcome and actual usage
on the host. A tool can refuse a file another tool can analyze.

Stop, loss of provider authority, replacement or Close ends new dispatch.
Signal in-flight calls. Preserve all accepted saves and drain them.
A started document run keeps feature 82’s lifetime. Searches retain
their existing cancellation and held-result rules.

For each tool the planned count equals the sum of **saved**, **save
failed**, `too-large`, **failed**, **stopped in flight** and **unsent**.
Record dispatched calls separately. Count a reported charge once even on
failure or Stop. When any charge is unknown, label the known subtotal and
the unknown count. Never substitute estimated cost for actual usage.

Settle one host receipt on the originating card with counts by tool,
failures, oversized pairs, stop status, storage mode and reported cost.
The ordinary thread gets no batch Markdown. On the next writer message
to the requesting persona, include one short host line about saved results
and `reports.catalog` / `reports.read`. Consume it on committed delivery.
Omit the discovery claim when nothing saved. Never initiate another turn.
A failed receipt checkpoint cannot roll back individual report files or
automatically replay paid work.

## Compatibility, tradeoffs and proof

### D12. Keep the three storage contracts separate

Report format 1 starts empty in older projects. Ignore existing dated
Markdown exports. Do not import Lightbox boards or change their codec.
Older dictionary entries without attribution remain readable. Test the
optional field through load, copy, summary, delete and reload.

Follow [session codec evolution](2026-07-30-workshop-session-codec-evolution.md).
Keep `schemaVersion` at 2. Extend closed artifact lists for private reads.
Use exact optional fields on the owning turn for the batch request, typed
trailer outcomes, terminal receipt and delivery marker. Check ownership,
request references and count conservation. Derive running state solely
from the host. Persist no plan, provider handle, running flag or batch
body. Reopening, Rewind and Branch never dispatch or resend consumed hints.
An unsettled request needs a fresh estimate and explicit consent. Named
checkpoints go through `WorkshopNamedSessionLock`.

A delivered receipt references the committed writer turn. A cut that
removes that turn keeps only a consumed marker on the receipt so a
branch or rewind cannot reissue the hint.

Test authentic pre-field named and rolling fixtures for each addition.
Reject malformed additions and leave unreadable originals intact. Older
builds can refuse newer sessions. Stop writers and preserve the project’s
reports, history and sessions before rollback. Restore a compatible copy
or reopen with a compatible reader. Never strip fields to force a load.

Per-run JSON costs space and listing time. It avoids rewriting a shared
index, preserves concurrent saves and isolates a bad version. Page the
display and scan bounded groups without an implicit retention cap.
A content-only key would merge distinct chapters. A room-owned store
would lose results on replacement. Sharing admission keeps pricing and
Stop consistent while each feature owns its distinct persistence and
cancellation rules.

### D13. Evidence required before release

Log only host-generated ids, tool ids, counts and closed outcomes. Never
log a raw exception, report, excerpt, path, label, query or lookup word.
Use invented Alice fixtures and assert absence of sentinels in every log.

| Slice | Regression witnesses |
| --- | --- |
| 01 | Drive all sixteen tools through the three Assistant paths and configured chat calls. Assert one copy for each successful eligible run, none on disable, refusal, cancellation, stale adoption, sourceless paste or prepend. Hold a request during an edit. Check partial lines, CRLF, edits inside and outside, same text at two paths and rename. |
| 01 | Race two stores at the same timestamp and a competitor at rename. Fail staging, commit and deletion. Preserve corrupt, future and replaced records. Check root changes, two roots with the same filename, count after Delete, restart and drain during failed session flush. |
| 01 | Without a workspace, save reports for two editor files with the same name. Open and delete by id. Reject an id for the other file. Assert zero disk writes and no absolute path or host key in Saved reports messages. Closing the window clears both mappings. |
| 02 | Walk every page, decode every emitted hint and fit hostile Markdown, a single huge item and mixed sizes. Test guest, sidecar, publication, scope removal, stale ids, malformed first load and eviction. Assert zero writes and provider sends for reads and one row per successful paid operation. Check native/XML parity and frozen prompts. |
| 03 | Change text, model, scope, price or room during planning. Assert zero stale sends. Race search, document and batch presses. Stop mid-run, fail one write, mix billed failure with missing usage, close and replace a room, then verify counts, saved copies, one receipt and one hint without bodies. |
| All | Keep failing-then-passing regressions, codec fixtures, boundary lists, prompt and help sync, full tests, lint, typecheck, build and CI. Include light and dark browser evidence at sidebar and tab widths and the linked live pass. |

Okey reviews the list and batch HTML before their respective UI work.
Update help, generated setting tables and agent guidance with implementation.
This record precedes those changes.

## Addendum 2026-12-16 · The Reports tab (#86 phase 1)

**Proposed for 2.21** · [Feature 86](../../.todo/features/feature-workshop-library-screen/README.md) (phase 1: D1–D13 and Okey’s decisions of 2026-12-15) · [Design](../../.todo/features/feature-workshop-library-screen/design.html) · [Epic](../../.todo/epics/epic-workshop-reports-tab-2026-12-16/README.md)

A writer opens **Sessions → Saved reports…** in the Workshop. A fourth tab,
**Reports**, lists every saved report in the project, grouped by file. The
writer searches “pepper”, finds the chapter by name and a Fresh report that
mentions it, opens it, and deletes an older version. No model is called and
no manuscript or session changes.

This addendum adds a whole-project, writer-only view over the store of
D1–D5. It changes nothing a producer, a persona read or a batch does.
The sidebar’s per-file browser (D5) stays as it is. Decision numbers here
are R1–R12, so they don’t collide with this ADR’s D1–D13 or #86’s.

| | Decision |
| --- | --- |
| R1 | One route owner per Workshop panel over the window’s one `SavedReports` |
| R2 | Five request actions and one push, by request id and observed revision |
| R3 | A walk over the report tree, a page of files at a time |
| R4 | Rows carry no body and no host path |
| R5 | Open, Copy and the earlier version’s pointer |
| R6 | Delete is D5’s, bound to the walk |
| R7 | Open file re-proves the path at the press |
| R8 | Search: names in the webview, report text on the host (replaces #86’s D9) |
| R9 | Bounds live in `PROMPT_BUDGETS.savedReportsBrowser` |
| R10 | Session only lists this window’s reports in #81’s words |
| R11 | Logs, persistence and the cost line |
| R12 | Stated limits and witnesses |

### R1. One route owner per panel, one service per window

`WorkshopReportBrowserHandler` (`handlers/domain/workshop/`) owns the tab’s
routes. It is a composed Workshop route owner: `WorkshopSliceComposition`
builds one per Workshop panel and it joins `WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES`.
It is handed `CoreServices.savedReports`, the window’s one `SavedReports`
that `extension.ts` already builds (D1). No handler constructs a store,
a service or a reader.

The handler holds the panel’s walk (R3) and the ids, revisions and file
keys it issued. A walk belongs to the webview that asked for it and to the
store’s workspace generation, never to a room: a report belongs to a file,
not a session (#86 D8), so no request carries `roomRevision` and no route
registers behind the session-operation gate. Delete changes a report file,
never a session.

The service gains a read-only browse surface beside `list`, `open` and
`delete`: a walk’s listing and page (R3) and the text search (R8). The
store gains the enumeration they need: the report tree’s folder names, one
folder’s records decoded against the path they claim, and the session
store’s entries with their host-held labels. `savedReportFolder` stays the
only code that builds a report folder’s path. The sidebar’s
`SavedReportsHandler`, its messages and the producers do not change.

The store’s publication files (`publishProjectFile.ts`, `ProjectFilePath.ts`,
`prepareLocalFile.ts`, `reportStorage.ts`) need no change for this tab.
If an implementation finds otherwise, it waits for the file-permissions
fix to land in release first.

### R2. The routes

One request type, `WORKSHOP_SAVED_REPORTS_REQUEST`, and one reply type,
`WORKSHOP_SAVED_REPORTS_REPLY`. Every request carries a webview-minted
`requestId` (1–128 characters of `[A-Za-z0-9_-]`); a request without one is
ignored, and a malformed one answers `failed`. Every answer echoes it, and
the webview takes only the answer it still waits for.

| Action | Carries | Answers |
| --- | --- | --- |
| `page` | `walkKey` (`null` starts a walk) | the next page of files (R3), or `expired` |
| `open` | `walkKey`, `id`, `revision` | the report’s Markdown and fresh standing (R5), or `record-changed` |
| `delete` | `walkKey`, `id`, `revision` | `deleted`, or `record-changed` (R6) |
| `open-file` | `walkKey`, `fileKey` | `opened`, or `file-unavailable` (R7) |
| `search` | `walkKey`, `query`, optional `continueFrom` | ids, snippets, rows for files not yet paged in, and coverage (R8) |
| `cancel` | optional `only` (`page` or `search`) | nothing; it aborts the page and search in flight, or only the one named |

`walkKey`, `fileKey` and every row’s `id` and `revision` are host-minted or
host-issued. The webview names a report only by an id and revision this
walk sent it, and a file only by a key this walk sent it. A key from
another walk, or a revision the walk did not issue, answers `expired` or
`record-changed` and reads nothing.

One page and one search may be in flight per webview: a newer request of
the same action, or `cancel`, aborts the older, which answers nothing. A
page never aborts a search, nor a search a page, so Load more during a
search leaves the search running; the walk reads them one at a time.
Only rows a page or a search actually sent carry authority: a record a
search read without a hit stays a cache, never openable or named as the
current one (PR #504 review).

The host also pushes `{ kind: 'refresh', reason }`, never correlated:

- `workspace` when `SavedReports` reports `source-changed` (a workspace or
  storage-mode change). The walk is expired; the tab starts a new one.
- `saved` or `deleted-elsewhere` when a report lands or another view
  deletes one. The walk stays as read, and the tab offers **Refresh**,
  which starts a new walk. It never reorders what the writer is reading.

### R3. A walk over the report tree

A walk is the host’s record of one look at the store: the folders it
listed, how far it has read, and the rows it issued.

**Project storage** (the store’s decision is `project` or `deferred`;
D1a’s rule that a passive read never probes and never writes holds):

1. Starting a walk lists `prose-minion/reports/files/` once. Only a
   directory whose name is a slug, `-` and 64 lowercase hex digits is a
   file’s folder; anything else is skipped and not counted. At most
   `listedFiles` folders are kept; a listing cut there says so (R8’s
   coverage words) and the tab’s coverage line counts it.
2. Each kept folder is stat’ed once and the walk orders them by
   modification time, newest first, name as the tie-break. The time is a
   hint for which files to read first, never a claim about their reports.
3. **A page reads records, with a checkpoint inside a folder.** When the
   walk first reaches a folder (by a page or a search, R8) it lists that
   folder’s record names once, sorted, and keeps that snapshot for the
   rest of the walk. Its position is a folder and a record within it. A
   page stops before a record that would take it past `pageRows` rows or
   past `pageBytes` (the record’s size, from its stat, before it is read),
   and after it has reached `filesPerPage` files. A page always reads at
   least one record, or finishes one empty folder, so it always moves.
   The next page resumes at the next record, so a chapter with more
   versions than a page holds is read across pages, every record once.
   The byte bound binds the read itself: a record that grew between its
   stat and its read is deferred, never counted past the bound (PR #503
   P2-2). A folder keeps at most `recordsPerFolder` names; the rest are
   counted as not listed, never read (P3-4). A folder that can't be listed
   is counted and passed over; it never ends the walk (P2-1). A file the
   page finishes gets its terminal update even when its last records were
   gone, so it never stays partial (P3-3).
4. Each record is read and decoded exactly as `list` reads it: bounded
   bytes, the production decoder, the id matching the file name. It is
   decoded against the `relativePath` it claims and kept only when
   `savedReportFolder` of that path is its folder. Since the folder’s name
   holds the path’s digest, every kept record of a folder names the same
   file. Anything else is counted as unreadable, never named and never
   touched. Recovery claims are counted when the folder is listed. A
   record in the snapshot that is gone by its turn was deleted: it is
   skipped, not counted.
5. The file’s saved text is read once per file per walk, when the walk
   first keeps one of its records, within `fileExcerpt.bytes`, and every
   later record of that file is judged against the same text (D3). A file
   over the bound, absent or unreadable gives every row `unavailable`
   standing.

**What stays fixed until Refresh.** The walk is consistent from the first
read of each folder:

- The folder list is fixed when the walk starts. A file whose first report
  is saved later waits for Refresh.
- A folder’s record names are fixed when the walk first reaches it. A
  report saved to a file the walk has reached waits for Refresh. One saved
  to a listed file the walk hasn’t reached yet appears when it does.
- A record deleted elsewhere after the snapshot is skipped at its turn;
  one already issued answers `record-changed` to Open and Delete.

**Session storage:** one page holds every report this window’s store
keeps under the current generation, each file once. The store keeps, per
session key, the label it showed when the report was saved (a workspace
folder’s name and relative path, or the file’s name with no folder). The
label leaves the host; the key and the file do not (D1).

A page’s answer:

- `files`: per file, its `fileKey`, `displayPath`, `available` (R7), its
  rows newest first, and `partial` while its folder is read across pages.
  A file’s later parts carry the same `fileKey`; the webview merges rows by
  file key and id. Show and Version (#86 D3) and the “N earlier versions”
  disclosure (D4) are the webview’s, over what it holds; the chips’ counts
  count what the walk has read, and a partial file says some of its
  reports are still to be read.
- coverage: `filesRead`, `filesListed`, `listingCut`, `unreadable`,
  `recoveryNeeded`, and `done`.
- `durability` and, in session storage, `sessionReason` (R10).

A walk expires when the store’s workspace generation moves, its storage
decision changes, the panel is disposed, or a newer walk starts in the
same webview. An expired walk answers `expired` to every action.

### R4. What a row carries

`id`, `revision`, `fileKey`, `toolId`, `origin`, `createdAt`, the model
label, `selection` lines when present, `costUsd` when known, and
`standing` (`current`, `earlier`, `unsaved`, `unavailable`, D3’s words).
Never Markdown, a snippet of it, a digest, a root, an absolute path, a URI
or a session key. A file’s `displayPath` is the workspace-relative path
(project) or the host label (session).

### R5. Open

`open` re-reads the record through the store’s queue and answers only when
its revision is the one the walk issued, with standing worked out again
from the file’s text. The Markdown is drawn read-only in the Workshop’s
text sheet, sanitized as every rendered Markdown is, with **Copy**,
**Open file** and **Delete** (#86 D6). Copy hands the Markdown the sheet
holds to the Workshop's existing copy route (`COPY_RESULT`), as every other
Copy in the Workshop does; it names nothing else. An earlier version’s answer names the walk’s
newest `current` row of the same tool on the same file when the walk holds
one, so the sheet can offer it; otherwise it offers nothing.

### R6. Delete

`delete` runs `SavedReports.delete` with the walk’s issued revision. The
“still viewing” check is the walk’s: not expired, same generation, the row
still issued. Everything after it is D5: the claim, the byte comparison,
the restore on mismatch, `record-changed` for a missing or busy record.

On `deleted` the handler stops issuing that row and the tab drops it and
recounts. On `record-changed` the tab says so on the row and offers
**Refresh**.

The tab’s rows use the shared row’s confirm (#86 D7). `SavedItemRow`
gains one opt-in that draws the delete utility without Rename. Without
it the row’s markup is as it was, and the Bookmarks, To-dos, Reactions and
sessions tests run unchanged.

### R7. Open file

A page’s `available` is checked when the folder is read: the file stands
at `root/relativePath` as a regular file with no link inside the root
(`inspectWorkspaceResource`). In session storage it is the file the key
names. An unavailable file keeps its reports; Open file stays focusable
with `aria-disabled` and says why (#86 D11). Renames are not followed.

`open-file` checks again at the press, the same way, and opens through
`ShellService.openFileInEditor`. A file gone since the page answers
`file-unavailable`, and the tab marks it.

### R8. Search

This replaces #86’s D9 (Okey, D-Q4: “text and names”).

**Names, in the webview.** The search box filters the rows the webview
holds by file path and tool name, folded with
`shared/utils/foldedTextSearch.ts`, plain substring. No message is sent.

**Report text, on the host.** After a pause in typing, the webview posts
`search` with the query. The host:

- refuses no query: a non-string answers `failed`, and the text is folded
  and clipped to `queryCharacters`. An empty folded query answers no
  matches without reading;
- never builds a pattern from the query: folded substring search,
  `findFoldedMatches`, as the dictionary history’s definitions search;
- searches the walk's **whole listing**, not only the files paged in so
  far: the listed folders in the walk's order (R3), records in each
  folder's snapshot order, each decoded exactly as a page decodes it. A
  record the walk already issued is re-read through the store's queue; a
  folder the walk hasn't reached is listed now and its snapshot kept, so
  pages and searches see the same records. It keeps its own position, a
  folder and a record, and stops before a record that would take it past
  `searchReports` reports or `searchBytes` bytes (the record's size from
  its stat). It always reads at least one record, so it always moves;
- takes a body only when its revision is the walk's, or, for a folder read
  by the search, the one it just decoded; a record that changed or no
  longer reads is counted, never named;
- answers each matching report’s `id` with at most `snippetsPerReport`
  snippets (before, hit, after), each at most `snippetCharacters`, cut on
  whole code points with an ellipsis, by the dictionary history’s snippet
  rule, moved into a shared helper both call;
- answers a match from a folder the tab hasn't paged in **with its row and
  its file** (R4: `fileKey`, `displayPath`, `available`), and issues them
  to the walk, so the hit can be drawn and Open, Delete and Open file work
  on it. Standing is worked out for that file as a page would (R3 step 5),
  once per file per walk. When the tab later pages that folder in, the page
  sends the same `fileKey`, ids and revisions, and the webview merges rows
  by id;
- answers coverage: `filesSearched` of `filesListed`, `reportsSearched`,
  `changed`, `unreadable`, and `stopped` (`reports` or `bytes`) when it
  stopped short of the listing's end. A search that stopped short also
  answers a `continueFrom` token, host-held and bound to the walk and the
  folded query; the tab's **Search further** posts `search` with it and
  the host carries on from the next record under fresh bounds, so every
  record is searched once and a chapter with more versions than one
  search reads is finished by the next.

The tab shows a row matched by name, by text, or both. Its coverage line
says what the text search covered: every listed file (“Searched the
reports on all 112 files.”), or, when it stopped short, how many and why
(“Searched the reports on 64 of 112 files. Search further”). A listing cut
at `listedFiles` says so too.

Only the pending answer is taken: a newer query, clearing the box, closing
the tab or a new walk drops the wait, and the host aborts the older scan
(a cleared box sends `cancel` with `only: 'search'`).
Nothing of the search is persisted.

### R9. Bounds

`PROMPT_BUDGETS.savedReportsBrowser`, one table, read by the walk, the
search and the tab’s words:

| Field | Bound | What it limits |
| --- | --- | --- |
| `listedFiles` | 5 000 | file folders a walk lists |
| `filesPerPage` | 40 | files a page reads |
| `recordsPerFolder` | 5 000 | record names a walk keeps of one file's folder |
| `pageRows` | 2 000 | rows a page carries |
| `pageBytes` | 32 MiB | report bytes a page reads |
| `queryCharacters` | 100 | folded query characters searched |
| `searchReports` | 500 | report bodies one search reads |
| `searchBytes` | 32 MiB | report bytes one search reads |
| `snippetsPerReport` | 2 | snippets per matching report |
| `snippetCharacters` | 240 | characters per snippet |

Every bound is strict: a page or a search stops before the record that
would cross it. A single record stays within `MAX_REPORT_BYTES`, under
`pageBytes` and `searchBytes`, and a page or a search always reads at
least one record, so a large report never stalls a walk.

### R10. Session only

In session storage (#86 D13) the tab says “Session only.” and the reason in
the words the sidebar uses (`sessionHint`), moved into one shared table
both read, then “Closing this window clears these reports.” It lists what
this window’s store holds for the current generation. A changed workspace
starts empty (D1a).

### R11. Logs, persistence and the cost line

- **Logs** carry the action, host-minted ids, counts (files listed and read,
  rows, unreadable, recovery, reports scanned, matches, bytes) and closed
  outcomes. Never a query or its length beyond a count, a snippet, Markdown,
  a path, a display path, a file name, a label, or a cost tied to a report.
  A thrown error is not logged.
- **Persistence:** the tab persists Show and Version per window, as the
  other tabs persist their filters. Group by starts on File each time the
  screen opens, as every saved-item tab's grouping does (the shared
  browser owns it). Never a query, a row, a snippet, a key or a walk.
- **The cost line** is drawn by one function both the sidebar’s row and the
  tab’s row call, today’s words (“Cost unavailable”, “<$0.0001”, the
  price). Lane B’s cost-words helper replaces that one function.

### R12. Stated limits and witnesses

**Limits.**

- Files are read in the order of their folders’ modification time, so a
  file whose newest report is older can be read before one whose newest is
  newer. Rows are newest first within what has been read.
- The text search covers the walk's whole listing within its bounds
  (R8). The name filter and the Show and Version chips cover only the
  rows the webview holds: the files paged in, plus files a text search
  answered with a hit. The coverage line says how many files are paged
  in.
- A report saved after a walk starts is in it only when its file’s folder
  had not yet been reached (R3, What stays fixed). Otherwise it waits for
  Refresh.
- Newest per tool on a file still partial (R3) is the newest read so far;
  the file says some of its reports are still to be read.
- Renames are not followed (D1).
- A walk past `listedFiles` folders never reads the rest; the tab says how
  many were listed.
- The host's directory read returns every name of the tree or of a folder
  before `listedFiles` or `recordsPerFolder` applies; the bounds limit what
  a walk keeps and reads, not that one listing.
- The webview starts a fresh walk once when an answer says the walk
  expired; a second in a row stops with words and waits for Refresh.

**Witnesses**, beside D13’s:

- Paging: every page of a tree larger than one page, each bound reached
  alone, a listing past `listedFiles`, coverage counts conserved across
  pages. One chapter whose versions exceed the row, byte and report bounds
  at once: every row arrives once across pages, and every hit once across
  Search further, with no page or search past a bound.
- Snapshot: a report saved between pages to a file not yet reached
  appears; one saved to a file already reached does not until Refresh;
  both in paging and in search.
- Trust: misplaced, mixed-path, future-format, corrupt and recovery
  folders counted and left byte for byte; a forged `walkKey`, `fileKey`,
  id or revision reads nothing; no answer holds a path, root, key or body.
- Walk lifetime: a workspace change, a storage switch, disposal and a
  newer walk each expire it; a stale page answer is dropped.
- Delete: D5’s races through the tab’s route; other tabs’ row markup and
  tests unchanged.
- Search: folding of case and accents, a query of regular-expression
  characters read literally, clipping, a stale answer dropped, a hit in a
  folder not yet paged in answered with its row and then opened and
  deleted, the same ids when that folder is paged in later, stopping at
  each bound with its coverage, Search further resuming without skipping
  or repeating a folder, a token from another walk or query refused, a
  changed record skipped, no body in any answer, no query or snippet in
  any log.
- Session only: two files, the reason words, nothing on disk.
- Boundaries: new modules join the closed lists, under 500 lines, no
  `vscode` in core.
