# Runway: the Searched well (slice 0)

Checked against `release/v2.18.0` at `d46757f` (merged into the epic on 2026-12-04).

## Where the note's "What exists" no longer matches

- **Read in lists more than file reads and file history.** It shows every
  manifest row a participant fetched on its own: `resource`, `tool-evidence`,
  `dictionary`, `transcript`, `memory` and `history`
  (`utils/workshop/contextSources.ts`, `READ_IN_KINDS`). Its rows come from
  the host's inference-context manifest (`contextBudget.sources`), not the
  turn ledger, and it is the chat target's alone.
- **A session search is its own card turn,** not a card inside the reply:
  `recordCapabilityArtifact` appends an assistant `tool_run` turn with
  artifact `transcript_search` and `capability.operation ===
  'transcript.search'`. Its metadata keeps `outcome` (`searched`,
  `unavailable`, `unknown-session`), `matchedHits` and `sessionCount`, but
  not the query: the query survives only inside `capability.requestSummary`
  (`"…" in this conversation`). The well uses that summary as the ask.
- **A session search adds no manifest row,** so it is not in Read in today.
- **"Ran" has one durable proof for paid searches:** the delivery receipt
  on the persona's adopted reply (`passageSearchDelivery`,
  `categorySearchDelivery`, each naming `cardTurnId`). `ready` (held, unsent)
  and `running` live only in the room handler's holder and the card's `view`,
  which is derived per send and refused in saved sessions. A run that was
  never sent is not in the ledger.
- **Read in's rows are a manifest, not a ledger projection,** so "derived
  host-side as Read in's rows are" means: built in the session service from
  the whole ledger and sent on the snapshot, as the bookmarks' summaries are
  (`WorkshopBookmarkLedger.summaries`, with `inWindow`).
- **No authentic fixture holds a search.** `workshop-session-v2-before-*`
  files predate Passage Search or carry no delivery. Slice 1 generates one
  from the real service and codec before any feature code lands.

## The shape (recorded in [ADR 2026-11-03 D11](../../../docs/adr/2026-11-03-workshop-wayfinding.md#amendment-2026-12-04-a-searched-well-under-read-in))

```ts
// shared/types/messages/workshop/searched.ts
type WorkshopSearchedRow = (
  | { kind: 'passage-search'; instances: number; files: number }
  | { kind: 'category-search'; words: number; occurrences: number; files: number }
  | { kind: 'session-search'; hits: number; sessions: number }
) & {
  turnId: string;      // the card: the request reply, or the session-search card
  ask: string;         // one line, cut by the host at askCharacters with "…"
  at: number;          // when it ran
  personaId: WorkshopPersonaId;
  byLabel: string;     // the persona's display label
  inWindow: boolean;   // the snapshot's `turns` holds `turnId`
};
// WorkshopSessionSnapshot.searched?: { rows: WorkshopSearchedRow[]; omitted: number }
```

A snapshot field, not a session field: nothing persisted changes.

## Files the well touches

| File | Change |
|---|---|
| `shared/types/messages/workshop/searched.ts` (new) | Row type, kinds |
| `shared/constants/workshopSearched.ts` (new) | `WORKSHOP_SEARCHED_LIMITS` (`rows`, `askCharacters`) |
| `shared/types/messages/workshop/session.ts`, `index.ts` | Optional `searched` on the snapshot; barrel |
| `application/services/workshop/session/WorkshopSearchedRows.ts` (new) | The pure projection over the ledger |
| `application/services/workshop/WorkshopSessionService.ts` | `getSnapshot` adds `searched` |
| `presentation/webview/hooks/domain/workshop/useWorkshopSearched.ts` (new) | Holds the rows from session state; empty persistence |
| `presentation/webview/components/workshop/WorkshopSearchedPanel.tsx` (new) | The well |
| `presentation/webview/components/workshop/WorkshopRail.tsx` | Renders it under Read in |
| `presentation/webview/WorkshopApp.tsx` | Routes session state; row press goes through the bookmarks' open path |
| Workshop rail styles | Row styles beside Read in's |
| `resources/help/workshop.md` | The well's paragraph |
| `AGENTS.md` | A short section |

Not touched: reply trailers, run completion (lane B), the session codec.
