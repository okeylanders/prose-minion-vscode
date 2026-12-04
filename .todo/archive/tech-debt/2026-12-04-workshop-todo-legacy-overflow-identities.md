# Bound legacy session reads during Workshop to-do discovery

**Resolved December 4, 2026.** [Release review R9-1](https://github.com/okeylanders/prose-minion-vscode/pull/379#issuecomment-7398421773)

To-do recall lists up to 500 named files. It used to hydrate older sessions that lacked a search index to detect copied session IDs. Older files with a valid index still establish identity through their metadata, including in archives larger than two listing windows.

Older unindexed saves share a separate 256 KiB allowance within the ordinary source-byte budget. At most one additional listing window of these saves can be inspected, and each must fit in 16 KiB. Only their outer scalar fields reach the JSON parser. Nested Workshop state and conversation archives are skipped. An older copy disqualifies its matching listed ID even if that ID is cached. An unrelated identifiable legacy file leaves the listed sessions available.

If an older identity cannot be checked, recall withholds the potentially ambiguous to-dos and reports how many older files remain unchecked. Re-saving an older unindexed session refreshes its ordinary search index. Regression coverage is in `packages/core/src/__tests__/infrastructure/storage/WorkshopSessionStoreTodoCorpus.test.ts`.
