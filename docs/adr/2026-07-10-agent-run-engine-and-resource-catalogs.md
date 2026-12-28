# ADR 2026-07-10: Agent-Run Engine and Resource Catalog Policies

**Status:** Accepted (amended 2026-07-11; addendum 2026-12-22, thinking allowance)
**Date:** 2026-07-10
**Extends:** [ADR 2026-06-16 — Monorepo Ports and Adapters](2026-06-16-monorepo-ports-and-adapters.md), [ADR 2026-07-09 — Workshop Persona Host, Tool Sidecars, and Capabilities](2026-07-09-workshop-persona-hosted-conversations.md)
**Epic:** [Assistant as a Full Editor Tab](../../.todo/archive/epics/epic-workshop-editor-tab-2026-07-03/epic-workshop-editor-tab-2026-07-03.md)

## Context

`AIResourceOrchestrator` currently contains separate guide, context-resource,
plain/retained, and retained-continuation flows. Their lifecycle and streaming
mechanics overlap, while resource policy is distributed across individual
services. `AIResourceManager` can also rebuild every scope when a sibling
service initializes, making the active generation difficult to reason about.

The resulting behavior is valid in many individual paths but hard to audit:
reviewers cannot answer which flow a caller uses, which resources the model may
request, who owns cleanup, or whether a retained conversation survives an
unrelated initialization.

## Decision

### One lifecycle owner

`AIResourceManager` alone initializes and rebuilds resource bundles, at
activation and genuine configuration changes. Bundles expose an observable
generation identity. Services bind to the manager-owned generation; they do not
rebuild all scopes during their own initialization or request handling.

### One internal initial-run engine

Extract shared initial-run mechanics behind an explicit `RunPolicy`: streaming,
retention, cancellation, capability rounds, output visibility, and cleanup.
Keep direct retained continuation explicit because it has different history
semantics.

During branch-local migration, current public methods may delegate to the new
engine so callers can move in small reviewed steps. They are temporary adapters,
not compatibility API: migrate every Assistant, Dictionary, Category Search,
Context, and Workshop caller and delete the old duplicated methods before the
06A integration branch merges into `epic/workshop-editor-tab`.

### Capability adapters and resource catalogs

Each capability has a typed adapter that describes its catalog, validates a
request, fulfills only allow-listed content, formats model evidence, and
declares its limit behavior. Guide and project-context capability adapters are
the first implementations; Dictionary and persona file-read follow only after
the seam is proven.

Do not merge all available resources into one giant agent list. Callers choose
an explicit resource-catalog policy, for example `guides`, `projectContext`, or
`none`, with configured project groups and bounded item counts. Settings remain
the source of truth for project-context groups; the engine owns enumeration,
validation, provenance, and delivery mechanics.

### One uniform XML capability-request transport

The provider-neutral capability wire is one well-formed XML envelope. The
initial resource-read request is:

```xml
<prose-minion-tool-call name="resource.read">
  <paths>
    <path>scene-example-guides/campfire-stories.md</path>
  </paths>
</prose-minion-tool-call>
```

A capability request must be the entire assistant response (apart from
whitespace). The host parses it with a standards-compliant XML parser, validates
the typed operation and arguments, executes only the route's allow-listed
capability, and returns bounded evidence before asking the model to continue.
Malformed XML, multiple roots/calls, or prose before or after the root are not
executable and never stream as raw user-visible output.

`RunPolicy` continues to select the resource catalog. The model requests
`resource.read` paths from the one catalog it was explicitly shown; it does not
choose a catalog, cross a resource boundary, or receive every project resource.
No model-specific capability matching or provider-native function-calling
transport is required for this decision. A provider-native adapter may be added
later behind the same typed request/result boundary, but XML is the primary
cross-model wire.

### Visibility

Candidate tool requests are buffered until exact validation succeeds. Raw
requests and full loaded file contents become host/model evidence and
structured artifacts, not visible chat by default. The writer sees compact,
attributed artifacts (safe display path, category, bounded size, and reason)
and can explicitly inspect more content when product UI permits it.

## Consequences

- Every caller has a reviewable route: caller → policy → catalog → retention →
  visible artifact → cleanup owner.
- Sidebar and Workshop share the same lifecycle/capability mechanics while
  retaining intentional differences in resource scope.
- Persona file reading and dictionary capability work have a safe extension
  seam and one XML transport rather than becoming new special-case loops.
- The 06B branch has deliberate migration churn, but no legacy façade remains
  when it integrates.

## Amendment 2026-07-11: Tolerant Parsing, Shared Gate, Per-Turn Loop

Live-run hardening on the 06A branch (verified against Sonnet and Haiku)
refined three parts of this decision.

### Strict prompt, tolerant parse (Postel boundary)

The original rule — "a capability request must be the entire assistant
response (apart from whitespace)" — is retained as the *prompt-side*
contract but relaxed at the *parser*. Faster models (Haiku) emitted valid,
allow-listed calls garnished with a narrated preamble or a Markdown fence,
were rejected on the garnish alone, and exhausted their single correction
turn. The codec now discards everything before the first protocol marker
plus one trailing fence close, then strictly SAX-parses the remaining tail
as exactly one tool-call document. Any content after the closing tag still
rejects, so protocol markup quoted mid-prose remains non-executable, and
allow-list authorization is unchanged. Instructions keep demanding one bare
XML document; the correction turn is reserved for genuinely invalid requests.

### Shared request gate

Allow-list inspection and correction wording were extracted into a shared
`ResourceRequestGate` (codec + displayed-catalog allow-list + parameterized
correction instruction). Capability adapters compose a gate and keep only
catalog assembly, fulfillment, evidence, and provenance. New capabilities —
including Sprint 07 persona operations where path allow-listing applies —
compose a gate rather than re-implementing this arithmetic.

### The capability loop becomes a per-turn concern (Sprint 07 direction)

The original decision kept "direct retained continuation explicit because it
has different history semantics." That asymmetry is now the limiting shape:
the bounded capability loop lives only in the initial run, so a retained
persona cannot invoke anything on follow-up turns. The locked direction for
Sprint 07:

- `start()` establishes the conversation, the capability contract (protocol
  instruction and catalog enter history once, not per turn), and the policy.
- Every turn — initial or follow-up — runs the same bounded loop: parse →
  validate → fulfill → continue, with the capability budget **resetting per
  user turn**. There is no unbounded "open" mode; long conversations get
  renewable per-turn budgets with the existing forced-final backstop.
- A policy with `maxCapabilityRounds: 0` makes a follow-up turn degenerate to
  exactly the current history-only continuation, so the unification subsumes
  `continueConversation` rather than adding a third mode.
- Capability rounds (valid request → fulfill) and correction turns (invalid
  request → retry) remain separate bounded policy numbers: a model burning
  corrections is confused, a model burning rounds is thorough, and logs must
  distinguish the two.

## Implementation Note 2026-07-12: Typed Operations and Transactional Turns

Sprint 07 implemented the per-turn direction by generalizing
`AgentCapability` from a path-list contract to a typed request/rejection pair.
Resource adapters still compose `ResourceRequestGate`; the Workshop adapter
uses a closed discriminated operation union and calls injected application
services directly.

Initial and retained turns now share one execution path. Intermediate assistant
calls and host evidence are accumulated in a working transcript and committed
to `ConversationManager` only with successful final prose. This preserves the
atomic cancellation/error semantics required by retained Workshop pending
frames while allowing completed visible capability artifacts to survive
honestly.

The tolerant preamble/fence behavior remains specific to `resource.read`, where
it was validated against live provider drift. Workshop persona operations use
the Sprint 07 trust-boundary rule instead: exactly one bare XML root, with
mixed prose, fences, duplicate roots, and quoted excerpt injections rejected.
Both transports continue to share the same root marker and engine visibility
guard without weakening either operation's validation policy.

## Addendum 2026-12-22: Thinking gets its own allowance

**Status:** Accepted (2026-12-22, the 2.21 orchestrator). Lane H of 2.21 ([README](../../.todo/epics/epic-thinking-allowance-2026-12-22/README.md)).
**Amends:** [ADR 2026-10-21](2026-10-21-draft-edit-engine-and-document-write-back.md) (Amendment 2026-10-27, reasoning levels), in T4 only.

OpenRouter counts thinking and the visible reply against one `max_tokens`.
Every caller sends its reply ceiling as that number, so thinking is paid for
out of the reply. A writer can be billed for a report with no words in it.

### What the wire says (live check, 2026-12-22)

One run per row unless stated, through `AIResourceManager`,
`AssistantToolService`, the engine and the client, on an invented scene of
about 240 words. Rows marked * changed only `max_tokens` and `reasoning` on
the outgoing request. Craft Steering unless named.

| Model | Sent | Ceiling | Thinking | Output | Finish |
|---|---|---|---|---|---|
| Sonnet 5.5 | nothing (catalog not read yet) | 10,000 | 10,000 | 10,000 | `length`, empty |
| Sonnet 5.5 | effort `low` (8 runs: 7 tools and a sidecar) | 10,000 | 0 in each | 2,916 to 7,313 | `stop` |
| Sonnet 5.5 | effort `low` * | 40,000 | 0 | 7,362 | `stop` |
| Sonnet 5.5 | effort `medium` * | 60,000 | 0 | 8,736 | `stop` |
| Sonnet 5.5 | effort `high` * | 40,000 | 12,752 | 22,091 | `stop` |
| Sonnet 5.5 | effort `high` * | 60,000 | 13,773 | 23,139 | `stop` |
| Sonnet 5.5, Style | effort `high` * | 60,000 | 8,063 | 14,320 | `stop` |
| Sonnet 5.5 | budget 4,000 * | 14,000 | 14,000 | 14,000 | `length`, empty |
| Sonnet 5.5 | budget 1,024 * | 11,024 | 11,024 | 11,024 | `length`, empty |
| Haiku 5.5 | nothing | 10,000 | 6,784 | 10,000 | `length`, cut |
| Haiku 5.5 | budget 1,024 * | 11,024 | 9,703 | 11,024 | `length`, cut |
| Haiku 5.5 | effort `low` * | 18,000 | 0 | 5,173 | `stop` |
| Haiku 5.5 | effort `none` * | 10,000 | 0 | 6,779 | `stop` |
| Opus 5 | nothing | 10,000 | 4,196 | 10,000 | `length`, cut |
| Gemini 3.8 Flash | effort `low` | 10,000 | 0 | 5,155 | `stop` |
| Gemini 3.8 Flash | budget 4,000 * | 14,000 | 554 | 6,854 | `stop` |
| GPT-6.2 Sol, Decision Points | effort `low` | 10,000 | 0 | 3,160 | `stop` |
| Sonnet 5.5, persona reply | nothing | 10,000 | 1,260 | 2,147 | `stop` |
| Sonnet 5.5, persona reply | effort `low` | 10,000 | 0 | 859 | `stop` |

Then each default pass and the Dictionary, on their default settings:

| Call | Sent | Thinking | Result |
|---|---|---|---|
| Dictionary, standard entry (Haiku 5.5) | nothing, 10,000 | 2,262 | `length`, cut off |
| Dictionary, fast blocks (Haiku 5.5) | nothing, 3,500 each | 0 to 1,106 a block | 16 of 16 finished |
| Proofread, short scene, 2 runs (Haiku 5.5) | budget 1,024 | 472; 308 | finished |
| Proofread, 1,398-word chapter | budget 1,024 | 2,335 over 2 chunks | finished |
| the same | effort `low` * | 1,903 over 2 chunks | finished |
| Craft Flags, short scene (Sonnet 5.5) | budget 4,000 | 1,099 over 4 calls | finished |
| Craft Flags, the chapter, 2 runs | budget 4,000 | 3,689; 3,969 over 4 calls | finished, 3 and 2 flags |
| the same, 2 runs | effort `medium` * | 941; 1,102 over 4 calls | finished, 5 and 7 flags |

Last, "Say hi." with `max_tokens` of 26,000 and of 50,000 to seven models
whose own output limit is 4,096 or 8,192: six accepted both, two of them with
a window smaller than the number sent. The seventh was rate-limited.

What follows from it:

1. **The empty report needs a cold catalog, or bad luck.** An always-reasoning
   model with no saved effort is sent its lowest one, but only once the
   catalog has been read. Before that nothing is sent and the provider uses
   its own default, `high` for Sonnet 5.5. The same happens when the endpoint
   read fails. Lane F saw one `low` run spend 10,000 tokens thinking; none of
   these did, so that is possible and its rate is unknown.
2. **Optional thinking is affected with a warm catalog.** The app sends
   nothing for a model that can turn thinking off, and Haiku 5.5 and Opus 5
   then think. Haiku's catalog row has no `default_enabled`, so its absence
   can't be read as "off". Haiku is the Dictionary's default.
3. **`reasoning.max_tokens` does not cap thinking on the Claude 5.5 models.**
   Draft Edit's request shape would have made an empty report dearer.
   Proofread (`light`, Haiku) and Craft Flags (`standard`, Sonnet) send that
   shape by default. **Neither was cut off in these runs.** Proofread did
   think past its budget on the chapter, about 1,170 tokens a chunk against
   1,024. So T4 is preventive: it fixes the shape before a hard passage
   finds it, and the runs show it costs neither pass thinking it needs.
4. **Nothing on the wire guarantees the reply's share.** Effort decides how
   much a model thinks. Room decides whether the reply survives it. At `high`,
   20,000 more tokens of room added about 1,000 of thinking.

### The map

"Affected" means thinking can take the reply's room. Every scope below
except the last three takes the picker's effort (`modelRunPreferences`).

| Call | Ceiling sent | Affected |
|---|---|---|
| Assistant tools, and Scansion's report | `maxTokens` (10,000) | Yes, seen |
| Workshop host, guest and directed replies | `maxTokens` | Yes; thinking seen, room left over |
| Tool sidecars, their synthesis, `analysis.run` | `maxTokens` | Yes; the sidecar finished at `low` |
| Report batches | `maxTokens` | Yes. A cut report is already `failed`, never saved |
| Context assistant | `maxTokens` | Yes |
| Dictionary: standard and full entry | `maxTokens` | Yes, seen on the default model |
| Dictionary: fast blocks | 3,500; topic 6,000 | Exposed; all 16 finished |
| Gesture Playground | 50,000; 8,000 menu only or more | Yes; least for the full run |
| Creative Variations; Show vs. Tell | 45,000; 16,000 | Yes |
| Lexical Gravity build; preview | 24,000; 5,000 with `low` fixed | Yes |
| Category Search | 7,500 a batch | Yes |
| Passage Search reads; organizing pass | 12,000; 4,000 | Yes |
| Lightbox | 12,000 a group | Yes |
| Cadence Listen | 8,000 plus its own reserve | Partly: its `high` reserve, 12,000, is under what was measured |
| Proofread; Craft Flags | 4,000; 8,000, plus a budget | Exposed, not seen: the budget isn't a cap, but every run finished |
| Helper | 1,000 to 1,500, `off` | Only for an always-reasoning model, which gets the `light` budget |

### T1. A caller's `maxTokens` is the reply; thinking is added to it

`AgentRunOptions` gains `thinkingAllowance`, in tokens. The engine sends
`maxTokens + thinkingAllowance` as `max_tokens`. That is its only new rule: it
names no feature, model or setting.

- The allowance comes with the reasoning choice it belongs to.
  `completionPreferences` (every scope) and `workshopPersonaAdmission` return
  it beside `reasoning`, so each caller that already spreads or freezes a
  completion choice carries it, plan keys included.
- A caller that sends its own `reasoning` and adds nothing gets nothing.
  Lexical Gravity's preview asks the shared rule for its `low`.

### T2. How large: one table, by effort

`PROMPT_BUDGETS.reasoning.allowance`, read only by `ReasoningRequest.ts`:

| Effort | Allowance |
|---|---|
| `none`, or a model that doesn't reason | 0 |
| `minimal`, `low` | 8,000 |
| `medium` | 16,000 |
| `high` | 40,000 |
| `xhigh`, `max` | 64,000 |

- **Why `high` is 40,000.** It is about three times what a 240-word scene
  used. It also fits the models OpenRouter turns an effort into a budget for:
  `high` takes 80% of the ceiling, and 80% of 50,000 leaves the default reply
  its 10,000. `medium` (50%) and `low` (20%) leave more than that.
- **Known limit.** On those models `xhigh` and `max` take 95%, and a reply
  ceiling well over 10,000 loses its margin at `high`. No allowance fixes that.
- Cadence Listen's private reserve table goes. It reads this one.

### T3. Which effort: what is sent, else what the provider will use

The rule reads `reasoning.mandatory`, `supported_efforts`, `default_effort`
and `default_enabled` from the catalog, never the endpoint read.

| Model | Sent, when the writer picked nothing | Allowance |
|---|---|---|
| Always reasons | its lowest effort, as today | that effort's |
| Can turn thinking off | nothing, as today | its `default_effort`'s, unless `default_enabled` is `false` |
| Doesn't reason | nothing | 0 |
| Unknown to the catalog, or the wait timed out | nothing | `high`'s |

- **An effort the writer picked is always sent as picked,** a room's pin
  included, and when nothing can be read. The picker offered it because the
  model listed it, and dropping it would let the model think at its default. The allowance follows it. `none` gets 0.
- **A run waits for the catalog.** `captureRunPreferences` awaits the shared
  catalog read (8 seconds at most, and a failure is remembered) before it
  chooses, so a first press after startup sends `low` rather than nothing.
  The saved choice is captured before the wait. A Stop during it ends the run
  at once with nothing sent, in the engine and in a Workshop run alike.
- **An effort needs only the catalog.** The endpoint list is read for a saved
  Economy or Fast tier, and for any saved tier on a routed id (`:nitro`,
  `:floor`), whose price is in no other place.
- **An unreadable endpoint list no longer drops the effort** of a model the
  catalog describes.
- **Unknown gets `high`'s, because this is the case that emptied reports.**
  Sonnet 5.5's own default is `high`. No effort is guessed for a model we
  can't describe. OpenRouter accepted ceilings far over a model's limit, so
  the generous number is the safe one.

### T4. Draft Edit's levels become efforts where a budget isn't honored

`reasoningRequest(level, replyTokens)` stays the one rule for a level, and
takes the model's catalog facts. `light`, `standard` and `deep` send `low`,
`medium` and `high`, with T2's allowance, when the catalog lists that effort
and doesn't state `supports_max_tokens: true`. Otherwise the numeric budget is
sent as before. `off` is unchanged. Proofread, Craft Flags and the helper all
call it, so all three are fixed there.

### T5. The context window: an allowance never makes a request too large

*Corrected 2026-12-22 (lane I). This said "an allowance never costs a request
its place", which holds for the window and not for a low balance: see T11.*


- The preflight, the withheld-evidence check and every planner's fit still
  test the reply's ceiling alone. A request that fitted still fits.
- At each call the engine trims the allowance to what is left: the window's
  free tokens, and the model's output limit (its top provider's, in the
  catalog) less the reply. It can reach 0.
- The room offered to a capability read subtracts the trimmed allowance, and
  never more than half of what is free, so evidence isn't sized into it and a
  small window still leaves room for a read.
- **A caller's timeout is its reply's time.** The engine adds 10 ms for each
  token of the allowance, since the live runs wrote 4 to 15 ms a token. A
  Dictionary block that still runs past its time loses that block alone, and
  isn't sent twice. The helper keeps its short clocks: a slow draft is a quiet
  failure there.

### T6. Prices shown before a run

An allowance is room, not a forecast, so it is never priced whole. One helper
gives a call's typical thinking as `PROMPT_BUDGETS.reasoning.typicalShare`, a
quarter, of its allowance: 2,000 at `low`, 4,000 at `medium`, 10,000 at
`high`. Its basis is the Sonnet 5.5 runs above: three at `high` used 20%, 32%
and 34% of the allowance, one at `medium` and nine at `low` used none.

- **A run can cost more than its price, and the writer is told.** Every price
  that asks for a go-ahead says `THINKING_PRICE_NOTE`, "Thinking can cost more
  than shown.": report batches, Passage and Category Search, Craft Flags' and
  Draft Edit's confirmations, Listen and the Lightbox. Its form in the
  Lightbox's one-line costs is "thinking can cost more".

- Each planner adds it to the output it prices today, and its key covers it: the Lightbox, Passage
  Search, Craft Flags, Proofread and Listen to a typical reply; Category
  Search and report batches to the reply's ceiling.
- **A report batch's approved plan** covers the allowance, through its
  preferences, in its fingerprint. A changed effort or allowance needs a new
  press. An open quote from before the update isn't kept, so nothing migrates.
- Prices stay "≈", never a cap. A bill still comes from reported usage,
  through `describeInferenceCharges`. Nothing about cost words changes.

### T7. A reply that is still all thinking says so

When a call ends at the ceiling with no visible text, the engine's reply is a
host line (`replySource: 'host-fallback'`), not the truncation notice under an
empty report. With thinking reported:

> The model spent 18,000 of its 18,000 output tokens thinking and reached its
> limit before it wrote a reply. Lower its Reasoning in the model picker,
> raise Max Tokens in settings, or choose another model.

- The words are one function, `noReplyAtCeilingNotice`, beside
  `AGENT_RUN_TRUNCATED_NOTICE`. Only the surfaces that show a reply as text
  show it, and Max Tokens is their ceiling. Widgets, searches and the Lightbox
  read the raw reply and keep their own words for one at its limit. Draft Edit
  keeps `draftEditCeilingRejection`.
- **It is never saved as a report.** `SavedReports.completed` already requires
  a provider reply that finished with `stop`; a test pins it for this case.
- There is no automatic retry. A second paid call is the writer's to make.

### T8. "Max tokens" means the reply's length

The setting's description, the Settings overlay and help say so, and that
thinking gets its own room and is billed on top. The default stays 10,000.

### After the fix, live

One run each on shipped defaults, the same scene, nothing changed on the
wire. The first six started before the catalog had been read.

| Call | Sent | Thinking | Output | Finish |
|---|---|---|---|---|
| Craft Steering (Sonnet 5.5) | effort `low`, 18,000 | 0 | 7,912 | `stop` |
| Style (Sonnet 5.5) | effort `low`, 18,000 | 0 | 5,333 | `stop` |
| Decision Points (Sonnet 5.5) | effort `low`, 18,000 | 0 | 5,964 | `stop` |
| Verbs & Vitality (Sonnet 5.5) | effort `low`, 18,000 | 0 | 3,814 | `stop` |
| Restraint & Resonance (Sonnet 5.5) | effort `low`, 18,000 | 0 | 3,445 | `stop` |
| Persona reply (Sonnet 5.5) | effort `low`, 18,000 | 0 | 857 | `stop` |
| Dictionary, standard entry (Haiku 5.5) | nothing, 26,000 | 1,596 | 8,516 | `stop` |
| Craft Steering on Haiku 5.5 (not a default) | nothing, 26,000 | 6,688 | 15,416 | `stop` |
| Proofread (Haiku 5.5) | effort `low`, 12,000 | 290 | 454 | finished |
| Craft Flags (Sonnet 5.5), 4 calls | effort `medium`, 24,000 each | 361 | 603 | finished |

### Failure paths

| Case | What happens |
|---|---|
| Catalog unreachable | No effort sent, `high`'s allowance, the request goes out |
| Small window or output limit | The allowance shrinks, to 0 if it must |
| Model overruns the allowance | A cut reply keeps today's notice; an empty one gets T7's line |
| Effort or catalog changes mid-run | The run keeps the choice it captured |

### Tests

- The wire's `max_tokens` and `reasoning` for a model that always reasons, one
  that can turn it off (listed on, off and unstated), one that doesn't reason
  and one unknown; for a picked effort and a pin; and from a cold catalog.
- Trimming by window and by output limit, and that a request that fitted
  without an allowance is still sent.
- Each frozen plan (batch, Lightbox, Passage, Category) carries the allowance
  and changes its key with it.
- Draft Edit's levels on a listed-effort model, a budget model and an unknown.
- The all-thinking line, streamed and not, and that no report is saved.

### Logs

Counts only: an allowance trimmed at a call, beside its reply's ceiling.


## Addendum 2026-12-22b: When a reply is still all thinking

**Status:** Accepted (2026-12-22, the 2.21 orchestrator). Lane I of 2.21, the three follow-ups from #517's release review.
**Amends:** T5 and T7 above.

T7 made an all-thinking reply say so. It was still treated as a reply after
that: kept in history as the assistant's own words, synthesized for a second
charge, quoted to guests, and saved by the Dictionary.

### T9. What history holds

The run decides, through `replySource: 'host-fallback'`. No reader matches
text.

| Run | Retained history | The thread |
|---|---|---|
| Persona reply, synthesis, guest reply, direct message to a tool | The exchange, with `AGENT_RUN_NO_REPLY_NOTE` in the reply's place | The host's line, its cost, `noMessage` |
| A tool run the writer started | Nothing. Its conversation is discarded | The same |
| Search results, Try again | Nothing | Nothing: rolled back, and the error line says why |
| An edit offer | Nothing, as before | Nothing, as before |

- **The note is one fixed constant:** "[Note from the app, not a reply: no
  reply was written to the message above.]" The engine writes it for every
  host-written fallback, and names no feature.
- **Why not hold nothing for a persona.** The message carried the room's
  catch-up, attachments, context updates and any files read, and each is
  recorded as delivered. Dropping the exchange would mean sending them all
  again. A new conversation would be empty, and the archive needs whole
  user/assistant pairs.
- **A model that repeats the note is not taken for the host.** Its reply is
  `provider`, so its turn carries no `noMessage` and is kept as it was written.
- **A tool run makes no synthesis call.** There is nothing to synthesize, and
  the follow-up conversation of an earlier report by that tool is left as it
  was. Before this, a failed run replaced it.
- **Rewind.** A tool turn with `noMessage` committed no history, so it carries
  no retained-history mark and its tool's earlier marks stand
  (`workshopRetainedHistoryKeyForCommitTurn` says so). A cut before it, at it
  or after it is exact. A persona's turn is marked as any reply is.
- **`noMessage`** (optional, exact, `true`) was for a reply whose only reaction
  was dropped. It now means "the host wrote this turn's words", and is also
  allowed on a tool's report or direct reply. No `schemaVersion` bump; an older
  build refuses a session holding it on a tool turn.
- **Everyone else in the room** reads a `noMessage` turn in the host's words
  ("Workshop: Jill sent no reply here."), never the line as that participant's.
  Export and recall show it as an event.
- **A directed run is held until adopted.** Search results and Try again now
  use `deferRetention`, as an edit offer does, so a run rolled back for any
  reason leaves nothing in history. The card or the warning can be pressed
  again; a capability card that run left behind doesn't count as the room
  moving on.
- **A persona's own `analysis.run` or dictionary call** that comes back all
  thinking is a failed result, never a report or an entry.

A session saved before this keeps any line it already holds in its history.

### T10. The Dictionary

- A `host-fallback` lookup is never recorded in the history.
- A fast block that comes back all thinking is a failed block. It isn't sent
  again: a second one would most likely think as long.
- A block's ceiling is fixed, so its words name the Reasoning setting or
  another model, never Max Tokens. The entry says which sections are missing,
  and why, beside the result and outside the text that is saved.

### T11. A low balance: the message names the settings, and nothing is retried

OpenRouter [reserves each request's cost up front](https://openrouter.ai/docs/api/reference/limits#in-flight-spending-budget),
from `max_tokens`. An allowance raises that reserve, most of all for parallel
calls. A prepaid account with a low balance can be refused with a `402` for a
run it could have paid for. This follows from their documentation. It hasn't
been seen.

When a call that carried an allowance is refused, the message says the
reserve includes room for thinking, and to add credits, lower Reasoning or
lower Max Tokens.

*Amended 2026-12-25.* Max Tokens is named only when the call's ceiling came
from that setting, since lowering it can't change a fixed one. The caller says
so with `AgentRunOptions.maxTokensIsSetting`, and one that says nothing gets
words without it. T7's line for an empty reply and the notice on a cut-off one
follow the same rule.

*Corrected 2026-12-25.* "Nothing is retried" is the engine's rule. The
Dictionary resends a failed fast block once, unless it ran past its time, and that
includes a `402`. The refused try cost nothing, and the resend asks for the
same thinking room, so neither reason below applies to it.

**Why no retry without the allowance.** The model may think through the whole
reply and bill for it, which is the bug this ADR's addendum fixed, on an
account that is nearly empty. On a priced run it would also send a request
the writer didn't approve.

### T12. The chosen speed's output limit

With Economy or Fast chosen, thinking room is trimmed to that speed's output
limit (`getModelRunTokenLimits`), since those pools are small. A limit that
can't hold the reply itself is ignored, for the reason below.

**Standard and Automatic keep the model's top limit, on purpose.** That
function returns the *smallest* limit among a speed's endpoints, which is
right for a priced plan and wrong here: OpenRouter already skips an endpoint
that can't hold the length, and one tiny endpoint would leave no room at all.
From the free catalog on 2026-12-22:

| Model | Standard endpoints | Smallest | Largest |
|---|---|---|---|
| `openai/gpt-oss-120b` | 18 | 4,096 | 117,964 |
| `openai/gpt-oss-20b` | 10 | 8,192 | 117,964 |
| `google/gemma-4-31b-it` | 19 | 8,192 | 262,141 |
| `moonshotai/kimi-k3.1-pro` | 38 | 32,768 | 1,048,575 |

With a 10,000-token reply, the first three would get no thinking room.

### Risks

- **A low balance is refused sooner** (T11).
- **A rolled-back directed run's charge isn't in the thread.** It is in the
  window's token counter and last-request price, as a failed edit offer's is.
- **A Scansion report that is all thinking** still shows its measurements to
  the writer, and the persona isn't told of them.

### Tests

- The next request's messages after an all-thinking persona reply, tool run
  and direct follow-up; streamed and not.
- Cuts before, at and after an unmarked tool turn, with and without an earlier
  report; a session holding one saved and opened.
- Search results and Try again rolled back, then pressed again.
- A `402` with and without an allowance, on a mocked transport.
- A Standard model with one tiny endpoint, and a Fast one with a low limit.

## Addendum 2026-12-24: A correction budget that starts again

**Problem.** A persona turn may make up to `callsPerTurn` (15) capability
calls, but had one correction for all of them. In one run, the fourth
`help.*` call was sound but for a stray `</>` after it, and took the
correction. Two calls later a `reports.catalog` request left out its group.
With nothing left, the run ended on the host's line, and the model was never
told what was wrong. Four good results went unanswered.

**Decision** (Okey, 2026-12-24).

- **`maxCorrectionTurns` counts corrections in a row.** It starts again once a
  capability request has been read and answered. An answer that refuses or
  finds nothing counts: a correction is about a request's form, and that one
  was readable.
- **`maxCorrectionTurnsPerRun` bounds the whole run.** It is optional. Absent,
  it equals `maxCorrectionTurns`, so the count never starts again.
- **Only `workshopHost` names one:** 1 in a row, 3 a run. Hosts and guests run
  under it. The two-round policies are unchanged.
- **A rejected final reply spends the same two counts** (ADR 2026-11-10 D5).
- **The empty-turn recovery for native calls** keeps its own count.

**Consequence.** A confused model can cost two more calls a turn than before.
Two rejections with nothing answered between them still end the run.
