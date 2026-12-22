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

**Status:** Proposed. Lane H of 2.21 ([README](../../.todo/epics/epic-thinking-allowance-2026-12-22/README.md)).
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
   shape by default.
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
| Dictionary: standard and full entry | `maxTokens` | Yes, on the default model |
| Dictionary: fast blocks | 3,500; topic 6,000 | Yes, on the default model |
| Gesture Playground | 50,000; 8,000 menu only or more | Yes; least for the full run |
| Creative Variations; Show vs. Tell | 45,000; 16,000 | Yes |
| Lexical Gravity build; preview | 24,000; 5,000 with `low` fixed | Yes |
| Category Search | 7,500 a batch | Yes |
| Passage Search reads; organizing pass | 12,000; 4,000 | Yes |
| Lightbox | 12,000 a group | Yes |
| Cadence Listen | 8,000 plus its own reserve | Partly: its `high` reserve, 12,000, is under what was measured |
| Proofread; Craft Flags | 4,000; 8,000, plus a budget | Yes, unless Proofread is `off`: the budget isn't honored |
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
| Unknown to the catalog | nothing | `medium`'s |

- **An effort the writer picked is always sent as picked,** a room's pin
  included. The allowance follows it. `none` gets 0.
- **A run waits for the catalog.** `captureRunPreferences` awaits the shared
  catalog read (8 seconds at most, and a failure is remembered) before it
  chooses, so a first press after startup sends `low` rather than nothing.
- **An unreadable endpoint list no longer drops the effort** of a model the
  catalog describes.
- Unknown gets `medium`'s and not `high`'s, because a ceiling far over an
  unlisted model's own limit might be refused. One call over a listed limit
  (26,000 against 16,000) was accepted.

### T4. Draft Edit's levels become efforts where a budget isn't honored

`reasoningRequest(level, replyTokens)` stays the one rule for a level, and
takes the model's catalog facts. `light`, `standard` and `deep` send `low`,
`medium` and `high`, with T2's allowance, when the catalog lists that effort
and doesn't state `supports_max_tokens: true`. Otherwise the numeric budget is
sent as before. `off` is unchanged. Proofread, Craft Flags and the helper all
call it, so all three are fixed there.

### T5. The context window: an allowance never costs a request its place

- The preflight, the withheld-evidence check and every planner's fit still
  test the reply's ceiling alone. A request that fitted still fits.
- At each call the engine trims the allowance to what is left: the window's
  free tokens, and the route's output limit less the reply. It can reach 0.
- The room offered to a capability read does subtract the allowance, so
  evidence isn't sized into it.

### T6. Prices shown before a run

An allowance is room, not a forecast, so it is never priced whole. One helper
gives a call's typical thinking as a quarter of its allowance: 2,000 at `low`,
4,000 at `medium`, 10,000 at `high`. These are estimates, close to what was
measured at `high` and above it at `low`.

- Each planner adds it to the output it prices today: the Lightbox, Passage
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

> The model spent all 18,000 of its output tokens thinking and wrote no reply.
> Lower its Reasoning in the model picker, raise Max tokens
> (`proseMinion.maxTokens`), or choose another model.

- The words are one function beside `AGENT_RUN_TRUNCATED_NOTICE`. A caller
  whose ceiling is its own (widgets, searches, the Lightbox) omits the Max
  tokens clause. Draft Edit keeps `draftEditCeilingRejection`.
- **It is never saved as a report.** `SavedReports.completed` already requires
  a provider reply that finished with `stop`; a test pins it for this case.
- There is no automatic retry. A second paid call is the writer's to make.

### T8. "Max tokens" means the reply's length

The setting's description, the Settings overlay and help say so, and that
thinking gets its own room and is billed on top. The default stays 10,000.

### Failure paths

| Case | What happens |
|---|---|
| Catalog unreachable | No effort sent, `medium`'s allowance, the request goes out |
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

Counts only: the reply ceiling, the allowance as sent, reported thinking.
