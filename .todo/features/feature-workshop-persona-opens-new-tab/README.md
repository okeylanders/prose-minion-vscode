# Feature #93: A Persona Opens a New Tab and Starts the Conversation

**Date Identified:** 2026-12-30
**Status:** New. N1–N9 open, each with a lean. ADR first, shared with #92.
**Priority:** Medium
**Origin:** Okey, 2026-12-30:

> Let personas launch a new tab and seed the conversation and continue to communicate ( see 1 ) if needed.

"1" is [#92](../feature-workshop-personas-talk-across-tabs/README.md): personas in different tabs talk to each other.

## What happens today

Read on `release/v2.22.0`:

- **Only the writer opens a tab:** New Workshop Tab, Branch from here, or opening a saved session. A persona can offer a link to a saved session (#70), and nothing opens until it's pressed.
- **Branch copies everything.** The new tab starts with the whole conversation up to that point, with its cost on every message.
- **A fresh tab starts empty.** For a side quest the writer picks the host, sets the excerpt, adds the files and explains the task again by hand.

## Idea

You're deep in Chapter 5 with Jill, and a tangent comes up. You say "take that to a new tab", or Jill suggests it. Jill's reply ends with a card that shows what the new tab will start with: who hosts it, the excerpt and files, and the opening message Jill wrote for it. You can change any of it. One press opens the tab and starts the conversation. Chapter 5 stays clean, and Jill can check in with the new tab later.

It's a helper you can see: a side conversation with its own window, that you can read, join, stop or close.

## Open questions

| # | Question | Ada's lean |
|---|---|---|
| N1 | Does the tab open by itself? | **No, a card and a press.** It starts a paid call and adds a tab to your window. |
| N2 | What does the new tab start with? | **A brief, not a copy:** the host, the excerpt (this one, another file, or none), context files by name, and an opening message. For a copy of the conversation there's already Branch. |
| N3 | Can you edit it first? | **Yes.** The opening message is a text box on the card, and the host and files can be changed or removed. |
| N4 | Does pressing it send the message? | **Yes: "Open and start," with the price.** A second button, "Open only", leaves the message in the new tab's composer for you to send. |
| N5 | Does the new tab take you there? | **No.** It opens beside this one and you stay where you are. The card then links to it, and says when it has answered. |
| N6 | Who hosts it? | **Whoever Jill suggests, Jill herself included.** It uses this tab's model unless you pick another on the card. |
| N7 | Does the new tab know where it came from? | **Yes.** Its first message says "Started by Jill, from *Chapter 5*". Its persona can read that tab's last turns, as #90 allows, and with #92 can ask it questions. |
| N8 | How does the result come back? | **With #92, the new tab's persona reports back when it's done.** Until then, "see what they found" already works through #90. |
| N9 | How many? | **One tab a reply, and up to 3 at work from the same conversation.** A tab opened this way can't open another at first. |

## Rules to keep

- **The new tab is an ordinary Workshop tab:** its own room, unsaved until you save it, under Unsaved Sessions if you close it with work in it.
- **The host builds it, not the model.** The persona names a persona, a configured file or the excerpt. Each is checked as a persona's file requests are now, never a free path.
- **One paid approval,** compared again at the press (ADR 2026-12-29's rule).
- **The seed is delivered once.** The tab-opening and seeding rules for Branch and seeds apply (ADR 2026-11-25 D8, ADR 2026-10-19 D11), so a slow or closed tab never gets the message twice.
- **Pinned context** is added as in any new conversation, and the card says so.
- **Logs** carry counts and outcomes. Never the brief, a file name or a tab's name.

## Size and order

Medium. It's useful without #92, because #90 lets either tab read the other. So it could come first:

1. **Open a tab with a brief** (this note, N1–N7 and N9).
2. **One question, one answer between tabs** (#92's first version).
3. **Rounds, and reporting back by itself** (#92's second version, and N8).

One ADR covers both features, since the card, the price and the trust rules are shared.

## Completion criteria

- [ ] A persona's reply can end with a card for a new tab, and nothing opens or is sent before the press (tests).
- [ ] The new tab starts with the host, excerpt, files and message shown on the card, as the writer edited them (tests, and a check in a real VS Code window with a stand-in model).
- [ ] The first tab stays in front, and its card links to the new one (tests).
- [ ] The card and the new tab's first message survive a save and reopen (tests, with a fixture from before them).
- [ ] A tab that fails to open, or is closed at once, charges nothing twice and says what happened (tests).
- [ ] Help explains it, and the personas' instructions match the code (sync test).

## Related

- [#92, personas talk across tabs](../feature-workshop-personas-talk-across-tabs/README.md), [#90, a persona sees open tabs](../feature-workshop-persona-sees-open-tabs/README.md)
- [Side Quests](../feature-workshop-side-quests/README.md): a detour inside one tab. This is the second-tab way, started by the persona.
- [Workshop Subagents](../feature-workshop-subagents/README.md) and [the research agent](../feature-workshop-research-agent/README.md): a hidden helper thread. This is the visible one, and may be enough.
- ADR 2026-11-25 D5 and D8, ADR 2026-10-19 D11, ADR 2026-09-30 §7
- `apps/vscode-extension/src/application/WorkshopRoomRegistry.ts` (`acquire`), `providers/WorkshopPanelProvider.ts`, `packages/core/src/application/services/workshop/WorkshopSessionPersistenceCoordinator.ts` (`installBranch`)
