# Stop reading oversized cadence requests earlier

**Priority** Low (release review C-3). **Status** Resolved in [PR #349](https://github.com/okeylanders/prose-minion-vscode/pull/349).

Cadence now supplies its 64 KiB file limit to the scope reader. A group with an oversized member is refused before any body read. For individually admissible files the aggregate guard still reports the actual decoded UTF-8 total before scanning.

The scope reader admits up to 100 sources at 1 MiB each. It sizes the files, reads them, decodes strict UTF-8 and records unreadable sources. Cadence then adds the byte lengths of the surviving text and refuses a total above 65,536 bytes before loading the pronunciation table. The release review identified a 40-chapter group of roughly 600 KB as a case where reading and decoding the remaining chapters does unnecessary work. The cost is file I/O and decoding before refusal. [Release finding C-3](https://github.com/okeylanders/prose-minion-vscode/pull/345#issuecomment-7323083681)

## Follow-up

Measure file reads and decoded bytes for that case. Evaluate stopping as soon as the confirmed readable-text subtotal exceeds the existing cadence budget. By-value text already supplies an exact quantity. Deduplicate named files by host identity and charge the excerpt and each Selected Text attachment separately, using only the captured slice when clipped. A catalog or stat size can be stale, a file can be unreadable or invalid UTF-8, and decoding removes an initial UTF-8 BOM. A listed raw size alone cannot establish the final readable-text total. Preserve the existing pre-read protection for individual oversized files and the actual-byte recheck if a file grows.

Extend `WorkshopMeasureCadenceLimit.test.ts` with an exactly-at-limit decoded file prefixed by a BOM, invalid UTF-8, overlapping group/path scopes, clipped text, and files that shrink or grow after listing. For a confirmed excess, assert that subsequent files and the dictionary are never read. Report an exact total only when all contributing bodies are known. If reading stops early, identify the confirmed subtotal or observed source size and the 65,536-byte limit, without exposing paths or claiming an omission count for unread files. Verify admitted calls retain their existing source order, readable and omitted counts, receipts and partial status. [Scope reader](../../packages/core/src/application/services/projectScopes/ProjectScopeFiles.ts) · [Admission tests](../../packages/core/src/__tests__/infrastructure/api/services/measurement/WorkshopMeasureCadenceLimit.test.ts)
