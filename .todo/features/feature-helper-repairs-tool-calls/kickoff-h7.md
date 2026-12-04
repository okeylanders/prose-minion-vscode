# Kickoff: H7, the host line names only what landed

**From:** Ada, for Okey, 2026-12-04. Okey: "Yes hand H7 to Opus now."
**Feature:** [#71](README.md), decision H7. One slice, one PR.
**Branch:** `fix/workshop-trailer-host-line`, cut from `release/v2.18.0`. The PR targets `release/v2.18.0`, never `main`.

## The bug

A reply whose only content is trailers gets a line the host writes (`workshopTrailersOnlyReplyLine`, `packages/core/src/utils/workshopReplyControls.ts`). In `completeWorkshopRun` (`packages/core/src/application/services/workshop/WorkshopRunCompletion.ts`, the `kinds` object near line 337), most kinds are chosen from the frames the extractor *found*, not the ones that landed:

| Kind | Chosen from today |
|---|---|
| go-to, highlights | what landed (`goTo?.target`, `keepsHighlights`): already right |
| reaction | the reaction kept (`kept`): already right |
| memory, file edits, to-dos, context paths, Passage Search, Category Search | frames found (`controls.trailers.*`): **the bug** |

So a reply that was only a Passage Search frame dropped at settlement reads "Asked for a passage search." with no card, and the writer waits for a search that never comes. The same happens with "Proposed an edit to a project file.", "Proposed a project memory.", "Updated to-dos.", "Proposed context paths." and "Asked for a category search.". Okey has seen this in use: the persona says it's running a passage search, and nothing happens.

## The rule

**The bubble names only what landed.** A kind is named when the reply left something of it in the room:

- **memory:** a proposal card or a memory edit that was kept;
- **file edits:** a card, in any state the writer sees (a refused card still draws, so it counts);
- **to-dos:** a change that landed or is saving;
- **context paths:** the proposal card committed with the reply;
- **Passage Search / Category Search:** the request card kept.

Check each against what the reply's own settlement returned (the same values `WorkshopTrailerOutcomesRecord`'s builder counts as `cards` / `changes`), not against a second reading of the text.

- **A reply of nothing landed** reads `WORKSHOP_NO_MESSAGE_REPLY_LINE` ("Replied without a message."), which `workshopTrailersOnlyReplyLine` already returns when it has nothing to name.
- **The same rule applies to the reaction's `only` and `unlandedContent`** in that function: a reply of a kept reaction plus a dropped Passage Search is a reaction-only reply (the slim line), since the search left nothing.
- **Whether the host writes the display at all** (`hostWritesDisplay`) still reads the frames found: a reply of dropped trailers alone still gets a host line, never an empty bubble. Only the line's wording changes.
- **Retained history is unchanged.** `retainedWithoutTrailers` keeps the reply's intent ("Asked for a passage search."), as its comment says, and the persona hears of the drop through `<workshop-trailer-outcomes>`. Don't change retention.
- **Check the other completion paths** for the same pattern (`completeWorkshopEditOfferRun`, the results-delivery run, guest replies) and apply the rule wherever a host line names a trailer kind.
- **Saved sessions keep their stored lines.** No migration and no session codec change.

## Out of scope

The rest of #71: the in-thread warning, Try again, the helper, misspelled tags. Don't start them; another session will.

## Tests

- For each of the six kinds: a reply of only a dropped frame reads "Replied without a message.".
- Kept and dropped together: the line names only the kept kinds (e.g. a kept memory proposal plus a dropped Passage Search reads "Proposed a project memory.").
- A kept reaction plus a dropped trailer is a reaction-only reply.
- Retention still reads the intent line (pin it, so nobody "fixes" it later).
- Existing tests that assert a line for a dropped frame change on purpose; say which in the PR.

## Before the PR

- Run the repo's checks on what you changed: the touched test files, `npm test -- --runInBand` for `__tests__/architecture/`, lint and `tsc` for core.
- Add one bullet to `AGENTS.md`, under **Workshop Trailer Outcomes**: the host line names only what landed; retention keeps the intent.
- Logs carry kinds and counts only, as today.

## The review loop

1. Open the PR into `release/v2.18.0` with a body that follows the repo's PR template, if there is one.
2. **Tell Ada the PR is open:** `send_message` to `session_01UrwcesdFro8eFoEfYjoV9i`, with the PR's URL and head commit. Ada adds it to `.todo/releases/v2.18.0-review-queue.md` and starts the release reviewer.
3. The release reviewer (`session_01UrwcevpnjGfRewgXjruV3D`) comments on the PR, against this kickoff. Its verdict starts `Release review: APPROVED` or `Release review: CHANGES NEEDED`.
4. Fix what it asks, push, and wait for the next verdict. Its findings are information: if one is wrong, say why in a reply on the PR.
5. On `Release review: APPROVED` for the PR's **current head**, merge with a merge commit (AGENTS.md, Release branches), then tell Ada the merge commit.
