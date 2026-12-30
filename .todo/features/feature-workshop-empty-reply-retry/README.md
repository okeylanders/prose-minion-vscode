# Feature #94: When a Persona Sends an Empty Reply, Ask Once More

**Date Identified:** 2026-12-30
**Status:** New. E1–E8 open, each with a lean. A short ADR addendum first.
**Priority:** Medium–High. It ends a reply the persona had already done the work for.
**Origin:** Okey, 2026-12-30, after a persona looked up a report and some memories and then sent nothing. Okey talked it through with Astra. Astra's plan is the starting point here, checked against the code and the providers' docs.

## What happens today

Read on `release/v2.22.0`:

- A persona looks things up in several calls, then its last call comes back with no words. The thread shows **"The assistant returned no usable final response. Please try again."**
- **Nothing it looked up is lost.** The lookups stay in the persona's history, with a note that no reply was written (ADR 2026-07-10, addendum 2026-12-22b T9). The writer still has to type something to get it going again.
- **One kind of empty reply already recovers by itself:** one that held only a tool call the app can't use. `AgentRunEngine`'s `executeWithNativeCallRecovery` asks again with a short host message. A plain empty reply goes straight through the same function without a second try.
- **The log says only "completed with no visible final prose".** It leaves out why the model stopped and how many tokens it used.
- **The reply's usage line does keep the numbers.** Its table lists each call with its tokens out and cost, the empty one included.

## Idea

When a persona's reply comes back empty, the app asks once more by itself, with everything already gathered. The writer sees "Received an empty reply. Asking once more…" in the status line, and then the reply. Nothing extra appears in the thread.

## Where this differs from Astra's plan

**1. Don't require zero tokens and zero cost.** Astra would retry only an empty reply that ended normally, used zero tokens and cost nothing. Few would match:
- [OpenRouter waives the charge](https://openrouter.ai/docs/guides/features/zero-completion-insurance.md) for a reply with no output tokens only when the finish reason is **blank** or an **error**. One that ends normally is charged for its input.
- On the writer's own provider key, the provider can charge for the input whatever OpenRouter does.
- Claude's empty replies aren't zero tokens. Anthropic's [page on stop reasons](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons) describes them as 2 or 3 tokens, ended normally, most often right after tool results. That is this case's shape. (Known here from a search summary. Read the page before the ADR.)

**2. Don't send the same request again unchanged.** The same page says that doesn't help with Claude, because the model has already decided it's finished. It advises adding a short message that asks it to continue. The app's recovery for unusable tool calls already works that way.

Both are about providers' behavior in general. Which model sent the empty reply on 2026-12-30, and why, isn't known here.

## Open questions

| # | Question | Ada's lean |
|---|---|---|
| E1 | Which empty replies get a second try? | **One that finished and said nothing:** no words, no tool call. That covers a normal finish, and a blank finish with zero output tokens reported. What it cost doesn't matter. |
| E2 | Which don't? | **Stopped by the writer, partly shown, cut at the reply limit, refused or filtered, a network or provider error, or an ending the app can't identify** (no finish reason and no usage). Each keeps what it does now. |
| E3 | What is sent? | **Everything so far, plus one short host line** asking for the reply. The line isn't kept in history. The cached part of the conversation is unchanged, so most of the second call's input is read at the cache price where the model has one. |
| E4 | How many times? | **Once per reply,** counted apart from the tool-call corrections. Same model, speed and reasoning. |
| E5 | Where? | **Workshop persona replies, host and guest,** and the ones you start from a card, since they run the same way. Assistant tools, reports, helper drafts and searches stay as they are. |
| E6 | What does the writer see when it works? | **Only the status line, then the reply.** The usage table shows both calls and what each cost. The second one is listed as a **Correction**, which exists today, so saved sessions gain no new value. |
| E7 | And when the second is empty too? | **Better words first:** "Jill sent an empty reply twice. What Jill looked up is kept, so you can ask again." **Try again** and **Change model** buttons come as a second step: they're new controls on a saved turn. |
| E8 | What goes in the log? | **The finish reason, tokens out, thinking tokens, the provider's response id, what was decided and how it ended.** Never the text. |

## Rules to keep

- **ADR 2026-11-29's retry rule stands:** a network error, a general rate limit, a Stop, partial output or an unclear failure never sends a call again. A finished reply with nothing in it is a known outcome. The addendum names it as the one exception, beside Economy's fallback to Standard.
- **The engine names no feature.** The second try is a limit in the run policy, as corrections are.
- **Stop works between the two calls,** and a key change or a replaced room sends nothing.
- **Both calls are counted and shown** (ADR 2026-11-29 D6). A cost that isn't known stays unknown.
- **The host never writes words for the persona.** If both are empty, the turn says so as the app's own line.

## Size and order

Small. The change is in one function of the engine, a policy limit, a status line, the words and the log.

1. The second try, its status line, the better words and the log (E1–E6, E8, and E7's words).
2. **Try again** and **Change model** on the turn (the rest of E7).

## Completion criteria

- [ ] After three lookups, an empty final reply is followed by one more call that holds all three results, and its reply is the only one in the thread (test).
- [ ] A reply with 2 output tokens and no words gets the second try, and so does one with a blank finish and zero tokens (tests).
- [ ] Every ending in E2 sends nothing more (one test each).
- [ ] A second empty reply ends the run, keeps the lookups in history, and says so in the new words (test).
- [ ] The usage table shows both calls (test).
- [ ] The log line holds the finish reason and counts, and no text (test).
- [ ] Rewind across a reply that took two tries is exact (test).

## Related

- [ADR 2026-11-29](../../../docs/adr/2026-11-29-workshop-room-controls.md), under "D3. A provider option for speed, an existing option for reasoning": the retry rule
- ADR 2026-07-10 addenda of 2026-12-22 and 2026-12-22b (a reply with no words), and 2026-12-24 (correction counts)
- [Thinking spends the whole reply limit](../../archive/tech-debt/2026-12-22-thinking-spends-the-whole-reply-limit.md): the other empty reply, which has its own answer
- `packages/core/src/infrastructure/api/orchestration/AgentRunEngine.ts` (`executeWithNativeCallRecovery`), `AgentRunPolicies.ts` (`workshopHost`)
