# Kickoff: `transcript.todos` paging (#55, to-dos only, for 2.18)

**Written:** 2026-12-07, by Ada (idea inbox), at Okey's request: "the starter prompt for 55 (just the todos) to go into 2.18."
**Scope:** the to-dos part of [#55](README.md) only. Search and the catalog page in a later round.
**Suggested model:** Opus 5.5, high effort (the 2.18 bundle lanes ran there).

Paste everything below the line into a new session on `okeylanders/prose-minion-vscode`.

---

You're implementing paging for the Workshop personas' `transcript.todos` recall read, for the 2.18 release. This is a slice of feature #55. Read `.todo/features/feature-workshop-session-search-pages/README.md` first: decisions SP1–SP5 there stand. Read `AGENTS.md` too, especially **Workshop Session Recall**, **Workshop To-do Status** and **Alpha Development Guidelines**.

## Why

The writer has 147 saved Workshop sessions and about 40 open to-dos. A persona asked for them and got 14, with "The scan reached the 57 newest of your 147 saved sessions before it hit its reading budget."

- **`transcript.todos` opens each session file whole,** newest first, within `PROMPT_BUDGETS.workshopTranscriptRecall.readSourceBytes` (64 MiB).
- **Sessions average about 1.1 MB,** so a read stops at about 57 sessions, well inside the 200-session window (`sessionWindow`).
- **Nothing lets the persona continue.** Sessions 58–147 are never read.

The writer's own **Sessions → To-dos…** screen (#68) already pages through every session. It is unaffected; leave it alone.

## Branch and release rules

- **Base:** cut your branch from `release/v2.18.0`. If your session assigns a branch name, use that name, but base it on `release/v2.18.0`.
- **PR target:** `release/v2.18.0`, never `main`.
- **Review:** the release reviewer session reviews it. Once your PR is open, message the idea-inbox session (`session_01UrwcesdFro8eFoEfYjoV9i`) with the PR number and head branch, so it can add the review-queue row and wake the reviewer. If you can't send that message, tell Okey.
- **Merge:** after the queue row exists, you merge with a merge commit once the reviewer's PR comment reads `Release review: APPROVED` for your PR's current head. A push after approval needs a fresh approval.
- **Keep `AGENTS.md` a symlink** to `.ai/central-agent-setup.md`: edit the target. Check with `git ls-tree HEAD AGENTS.md` (mode `120000`).

## What to build

### 1. Pages run until a bound stops them (SP5)

A page reads sessions newest first, from where the last page stopped, until one of these stops it:

- the byte budget (`readSourceBytes`, per page, as now);
- the session window (`sessionWindow`, 200 per page);
- the to-do limit (`todoItems`, 60 shown per page; see §3).

The next page starts at the first session this page didn't open, whichever bound stopped it. A page that stopped at the byte budget never continues from the next window.

### 2. The continuation is a cursor, not a position

**Sessions are ordered by `updatedAt`** (`newestFirst` in `WorkshopRecallCorpusSelection.ts`). The file listing sorts by file name, a creation stamp, but candidates are re-sorted by last save. So a session saved between two pages jumps to the front, and a numeric offset would repeat one session and skip another.

**Lean: a keyset cursor.** The continuation names the last session the page covered (its `updatedAt` and session id), and the next page takes the sessions strictly after it in newest-first order, from a fresh listing. Record the exact form in the ADR amendment. It must hold to these rules:

- **Host-written, copied whole.** The persona never builds a cursor. The next page's whole call is written exactly when a later session exists, repeating every filter, and it decodes as written.
- **Validated and bounded by the codec.** A malformed cursor is refused with a closed reason (for example `invalid-continuation`), never read loosely.
- **A session saved since the walk began is disclosed, never silently skipped.** Carry the walk's start (for example the newest `updatedAt` page 1 saw) in the cursor. A later page counts sessions saved after it ("1 session was saved after this list began; ask again from the start to include it"). Their to-dos may have changed anyway, so asking again is the honest answer.
- **Every continuation makes progress.** A session too large for a fresh page's whole budget is counted as not readable and passed. A test follows every continuation to the end and fails on a loop.

If you find a simpler form that keeps every rule, take it and record why. Don't use `<page>N` alone as the cursor: it's a position.

### 3. Paging past 60 to-dos

**A page ends at the last whole session whose shown to-dos fit in `todoItems`.** Status, source and persona filters apply before counting. A session with no matching to-do still counts as covered.

**One session with more than 60 matching to-dos** shows its first 60. The cursor then carries a to-do position within that session, checked against its `updatedAt`. If that session was saved meanwhile, it restarts from its first to-do, and the result says so.

The test: no to-do is repeated or skipped across pages when nothing is saved meanwhile.

### 4. The fields that choose sessions keep their meaning

- **`<recent>N`** bounds the whole walk: pages continue within the newest N matching sessions.
- **`<session>`** reads one session. It pages only by §3.
- **`<match>` and `<persona>`** filter every page alike. The continuation repeats them.

### 5. The result says what it covered

For example: "Sessions 1–57 of 147, newest first; stopped at the reading budget." Positions are computed from the page's fresh listing, for display only.

- **Replace the renderer's coverage lines** in `WorkshopRecallTodoList.ts` ("past this call's reading budget", "older past …") with the covered range, the bound that stopped the page, and the continuation.
- **Keep the existing honest counts:** unreadable, unidentified, sessions without matching to-dos, and the to-do item omissions.
- **Optional (#73's T5, a one-liner):** the last page may point the writer to **Sessions → To-dos…** for the full list.

## Where it lives

- **Service:** `recall/WorkshopTranscriptRecallService.ts`, `todos()`. The file is 490 lines, so move the to-do read into its own recall module rather than growing it past 500. A new `recall/` module joins `WORKSHOP_RECALL_MODULES` in `boundaries.test.ts`.
- **Selection:** `recall/WorkshopRecallCorpusSelection.ts` (437 lines, `todoCandidates`). It takes the cursor and returns the page's sessions.
- **Loading:** `recall/WorkshopRecallTodoCorpus.ts` (`loadWorkshopTodoDocuments`). Cached documents cost no bytes.
- **Storage:** `infrastructure/storage/WorkshopSessionStoreTodoCorpus.ts` (the listing and whole-file reads).
- **Rendering:** `recall/WorkshopRecallTodoList.ts` and `recall/WorkshopRecallTodosOperation.ts` (card metadata: add the page's covered range and stop reason as counts).
- **Codec:** `WorkshopTranscriptRecallXmlCodec.ts` (485 lines, `todos()`). Split the to-dos validation into its own module, as `WorkshopTranscriptReactionsXmlCodec.ts` was split.
- **Native calls:** add the new field to `WORKSHOP_NATIVE_CALL_FIELDS` (`WorkshopNativeToolCallTranslator.ts`). Its test holds each field to the codec's policy.
- **Budgets:** `shared/constants/promptBudgets.ts` (`workshopTranscriptRecall`). No new number unless the cursor needs a length bound.

## Prompt, ADR, help, AGENTS.md

- **Grammar:** the `transcript.todos` paragraph in `resources/system-prompts/workshop-personas/transcript-recall-capability.md`. Teach the continuation as "follow the next call exactly as written", as the reactions and search paragraphs do. `__tests__/architecture/transcriptRecallPromptSync.test.ts` must decode every taught form and every continuation the renderer writes.
- **ADR:** add "Amendment 2026-12-07 — to-dos page" to `docs/adr/2026-10-05-workshop-session-transcript-recall.md`, after the two 2026-12-03 amendments. Record the cursor's form, the stop rules, §3 and the saved-meanwhile disclosure.
- **Help:** a sentence in `resources/help/workshop.md` saying a persona's to-do list continues across pages. If `help/index.json` or the version tables need it, run `node apps/vscode-extension/scripts/generate-help-tables.js` and `npm test -- --runInBand helpReferenceSync.test.ts`.
- **AGENTS.md** (edit `.ai/central-agent-setup.md`): under **Workshop Session Recall**, extend the **One saved-session window** bullet with the paging rule and the cursor.
- **The #55 note:** tick the to-dos criteria you met, and say that search and the catalog remain.

## Tests

- 147 sessions of about 1.1 MB each are covered in three pages (57, 57, 33, or whatever the budget gives), each continuing from the first session the last didn't open.
- No to-do is repeated or skipped across pages, with nothing saved meanwhile.
- A session saved between pages: no repeat, and the later page discloses it.
- The session-window bound (more than 200 small sessions) and the byte bound each continue correctly.
- More than 60 to-dos across sessions, and more than 60 in one session, including that session saved mid-walk.
- `<recent>`, `<match>`, `<persona>` and `<session>` with paging.
- A malformed or edited cursor is refused with its closed reason.
- Every continuation decodes as written and makes progress (follow to the end).
- The open room stays out of every page.
- Logs carry counts and closed outcomes only: never a session title, to-do text or file name.

## Don't change

- `transcript.search` and `transcript.catalog`: their paging is #55's next round.
- The writer's To-dos screen (#68) and its pager.
- The search index format, and the legacy-identity reads past 500 files (#55's D2, deferred to 2.19). Sessions without an index file are rare: the index dates from 2026-07. A continuation page must still terminate, and must say so if identifying such files used up its budget.
- `sessionWindow`, `readSourceBytes` and `todoItems` values.

## Before you push

Run `npm test` (or at least the recall, codec, prompt-sync, boundaries and native-call suites), `npm run build`, and lint. Give the PR body a short "What a persona sees" example: page 1's coverage line and its continuation.
