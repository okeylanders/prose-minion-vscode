# Feature #92: Personas in Different Tabs Talk to Each Other

**Date Identified:** 2026-12-30
**Status:** New. X1–X10 open, each with a lean. ADR first.
**Priority:** Medium
**Origin:** Okey, 2026-12-30:

> Let personas in one tab talk to personas in another open tab.

Its partner is [#93](../feature-workshop-persona-opens-new-tab/README.md): a persona opens a new tab, and the two keep talking through this.

## What happens today

Read on `release/v2.22.0`:

- **A persona can read another open tab, and only read it** (#90, ADR 2026-10-05's amendment of 2026-12-29). It never hears back.
- **The writer is the messenger.** To get tab B's opinion into tab A, the writer copies text across, or asks A to read B after asking B the question by hand.
- **Each tab runs on its own.** Two tabs can each have a reply in progress. Each has its own model, history, file and Stop.
- **The host can already send a persona a message that isn't the writer's:** a directed run (`WorkshopDirectedRun`: an edit offer's press, a search's results, Try again). It runs like any message, and is undone if it isn't kept.

## Idea

You ask Jill in tab A: "check with Sam in the Chapter 5.7 tab whether Alice knows about the key yet." Jill writes the question. It arrives in Sam's tab, marked as Jill's. Sam answers there, with everything Sam knows about that chapter. The answer comes back to Jill's tab, and Jill carries on with it. If one answer isn't enough, they can go a few rounds.

## Open questions

| # | Question | Ada's lean |
|---|---|---|
| X1 | Who decides that a message goes? Each one is a paid call in the other tab. | **You approve a conversation, not each message.** Jill's reply ends with a card: who she wants to ask, where, the question, the most messages it may take, and about what it costs. One press starts it. It then runs by itself until it's answered, the limit is reached, or you press Stop. |
| X2 | Can it skip the card when you asked for it in so many words? | **Not at first.** The price depends on how long the other tab's history is, which you can't see from here. A setting to skip the card can follow once we've seen real costs. |
| X3 | Do the messages show in the other tab's thread? | **Yes, in both.** They're part of Sam's conversation from then on, marked "From Jill, in *Side quest*". Otherwise Sam would forget it happened, and you'd find a persona that knows things its thread doesn't show. |
| X4 | Who answers? | **The other tab's host,** or a guest there if Jill names one. |
| X5 | How long can they go on? | **Up to 6 messages in one approval,** counting both sides. Either persona can end it sooner by saying it's done. Then Jill sums up for you in tab A. |
| X6 | What if the other tab is busy? | **It waits its turn.** A reply there finishes first, and so does a message you send there. Your unsent text is never touched. After a few minutes the wait ends, and Jill is told there was no answer. |
| X7 | Is Jill stuck while she waits? | **No.** Her reply ends with the request, and the answer arrives later as its own message, as a search's results do. You can keep talking in tab A. |
| X8 | How much does a persona trust the other? | **As a colleague, never as you.** The other persona's message can't approve anything: file edits, new files, paid searches and to-do changes still wait for your press, in the tab where they were asked for. |
| X9 | What goes along with the message? | **Only the text the persona wrote.** If Sam needs more, Sam can read the last turns of tab A, as #90 allows. |
| X10 | Which tabs? | **Open, loaded tabs in this window,** saved or unsaved, as in #90. Two tabs at a time: a tab that's answering can't start asking a third. |

## Rules to keep

- **Money:** nothing is sent without your press at a shown price. The cost counts both tabs, and each reply shows its own, as it does now.
- **Stop works in either tab,** and stops both.
- **The other tab's room is changed only by whole messages,** through its own room, behind its own gate (ADR 2026-11-25). Nothing half-sent is kept if a run is stopped or fails.
- **Private stays private.** A private exchange in one tab never goes along.
- **A message is quoted evidence** in the prompt, with the frame markers encoded, as recall does.
- **Session files:** new fields are optional, exact and forward-only, with a fixture from before them (ADR 2026-07-30).
- **Logs** carry ids, counts and outcomes. Never a tab's name or a message.

## What's hard about it

- **Two rooms, one exchange.** Every way a tab can change midway needs an answer: New, Open, Rewind, close, a reload from disk, a key change.
- **Rewind.** Rewinding tab A past the exchange can't unsay it in tab B. The lean: each tab's thread is its own, and Rewind changes only the tab you're in. The confirm says so.
- **The price is a guess.** The number of rounds isn't known, and each round costs more as the history grows. The card says "up to 6 messages, about $0.30", and the run stops at the approved amount.

## Size and order

Large, ADR first. A first version is one question and one answer. Rounds come second.

## Completion criteria

- [ ] From tab A, a persona asks the host of tab B one question, and the answer reaches tab A (tests, and a check in a real VS Code window with a stand-in model).
- [ ] Nothing is sent before the press. The run stops at its message limit and its approved amount (tests).
- [ ] Both threads show the exchange, survive a save and reopen, and say who spoke from where (tests).
- [ ] A busy, closed, replaced or rewound tab ends the exchange in plain words, with nothing half-kept (tests).
- [ ] No message from another tab can approve an edit, a file, a search or a to-do change (tests).
- [ ] Help explains it, and the personas' instructions match the code (sync test).

## Related

- [#90, a persona sees open tabs](../feature-workshop-persona-sees-open-tabs/README.md) and ADR 2026-10-05, T1–T8: finding a tab, its id, and reading it
- [#93, a persona opens a new tab](../feature-workshop-persona-opens-new-tab/README.md)
- [Workshop Subagents](../feature-workshop-subagents/README.md): the hidden version of the same wish
- ADR 2026-11-25 (Workshop tabs), ADR 2026-11-20 D19–D21 (a card that runs, then delivers), ADR 2026-12-29 (one approval for every paid send)
- `packages/core/src/application/services/workshop/openTabs/WorkshopOpenTabs.ts`, `application/handlers/domain/workshop/WorkshopRouteContracts.ts` (`WorkshopDirectedRun`), `WorkshopPaidRunSlot.ts`, `savedScreens/WorkshopOpenRoomTodos.ts` (one room acting in another through its own gate)
