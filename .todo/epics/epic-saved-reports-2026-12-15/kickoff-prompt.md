# Build and review kickoff · A · Saved reports

Read the [2.20 ground rules](../../releases/v2.20.0-bundle-ground-rules.md), [runway](../../releases/v2.20.0-bundle-runway.md), [sprint order](README.md) and `AGENTS.md` on release. Target `epic/saved-reports` for sprints. The release PR targets `release/v2.20.0`. Ada merges it.

**Decisions** · [#81 · F1–F12](../../features/feature-file-datastore/README.md)

## 00 · Decide the ownership before code

Write a new ADR under `docs/adr/` first. Map F1–F8 and F10–F12 through the three slices. Record exact JSON validation, how content and path identity differ, quarantine, staged publication, queue drain, deletion, session-only lifetime, and what a failed save tells the writer. Use Lightbox ADR 2026-10-19 D12, dictionary ADR 2026-10-14, read precedents in 2026-11-17 and paid planning in 2026-11-20. Keep F9's future kinds outside this build. Send the ADR for review before code.

## 01 · Save and reopen

- Compose one queued host store in `extension.ts` and expose through `CoreServices`. One immutable JSON per run in `prose-minion/reports/files/<file-slug>-<path-hash>/`. Stage privately and publish without overwrite. Do not overwrite unreadable records. With zero or multiple roots label storage session-only.
- Capture tool, model, time, relative file, origin, lines, exact analysed SHA-256, available usage/cost and Markdown. Freeze provenance before dispatch. Check the saved file or the recorded line span when reading. Label versions current or earlier, newest per tool by default. Retain every run until Delete. Do not follow renames.
- Exercise all Assistant completion paths and unchanged inherited file excerpts. Extend the Scansion-only configured path gate with each tool's own limits. Exclude pasted sourceless, supplied or prepended text. Test a file changed during the request. Honour default-on `proseMinion.reports.saveAutomatically`. A save failure leaves the analysis available.
- Use `SavedItemBrowserModal` for the file's count, dates, version label, Open and Delete. Okey approved the list and batch designs. The entry point is **Saved reports** with a count beside the file name for a whole file or editor selection in Assistant. Open the modal over Assistant. Recheck the selected file on every action.

### 01c · Storage availability

Follow up the [design check](../../releases/v2.20.0-design-check.md) before merging private reads. Verify that single-folder Remote, WSL, linked-ancestor and unsupported volumes can keep reports in the session. Explain the reason on the list. Keep real storage errors visible. Make the availability decision consistent for all producers and the future batch price. A passive read may not create project files. Bind Delete to the displayed Assistant source even when another file or no text editor is active.

## 02 · Discover without spending

Use group/path resolution and reauthorize IDs against current scope. Page catalog results and fit whole neutralized reports or entries to half the remaining window. Emit complete decodable continuations and avoid repeating an impossible request. Keep reads private, host/guest only, outside publication and sidecars. Reuse `DictionaryHistoryStore` for word/definition queries, file narrowing and entry reads. Read operations record nothing. A successful paid lookup or full entry records once as Workshop. Teach checking history first. Test cross-group access, missing or deleted ids, frozen prompts and prompt/native sync.

## 02b · Shared exclusive publication

Use the same synchronous `FileSystem.publishExclusive` operation as Create. Primary recovery is deferred. Exercise an occupied target, restoration and an unsupported provider. The report handler still owns preparation, validation, cleanup and session-only storage. Teach dictionary history to copy the file name exactly as recorded, whether or not a folder prefix is present.

## 03 · Batch after B lands

Verify against the merged run card. Use one `<prose-minion-report-batch>` trailer with tools and group, narrowed group, configured file or excerpt scopes. Display the files, tools, call count and approximate price. Replan on Run and reject any changed key before dispatch. Share room admission with searches and B. One request per tool per whole file. Never cut a file. Persist successes individually and keep them on Stop. Distinguish too large, failed, unsent and stopped work and actual reported charges. The thread receives one receipt by tool and the next writer message carries a short discovery hint. Exclude report bodies, Proofread, Craft Flags and a sidebar batch launcher.

## Review before release

A owns the new report store, Assistant completion, file input to `analysis.run`, dictionary integration and report reads. Coordinate composition with B and C and native fields with D. Slice 3 built on #481 after it merged into release and Okey approved the batch design. Include failing-then-passing regression cases, the [live pass](live-pass.md), help and before-field evidence where applicable. Report each head to the orchestrator.
