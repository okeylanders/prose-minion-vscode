window.WT_SECTIONS = window.WT_SECTIONS || [];
window.WT_SECTIONS.push({id:"s00",nav:"The Series",num:"00",html:`
<div class="hero">
<p class="kick">Workshop · Prompt Assembly · Illustrated Series</p>
<h1>How the Workshop talks to the model</h1>
<p class="lede">An illustrated tour of how the Workshop assembles prompts and talks to the remote LLM provider (OpenRouter). This assembly is the crux of the harness: what the model is told, when, by which service, and what survives a restore.</p>
<div class="verified"><span class="g">✓ verified source sweep</span><span>2026-08-13</span><span>packages/core/src</span><span>sprint/conversation-widgets-03-creative-variations</span></div>
</div>
<div class="dcards">
<a class="dcard" href="#s01"><span class="n">01 · LIFECYCLE OVERVIEW</span><span class="t">The full round trip</span><span class="q">How one writer message travels composer → handler → prompt builders → run engine → OpenRouter, and which layer owns which decision</span></a>
<a class="dcard" href="#s02"><span class="n">02 · SYSTEM PROMPT</span><span class="t">The 12-layer persona sandwich</span><span class="q">Which service builds each layer, and when it is rebuilt — behavior change, directive edit, session restore (always rebuilt fresh, never replayed)</span></a>
<a class="dcard" href="#s03"><span class="n">03 · EXCERPT &amp; CONTEXT</span><span class="t">Where the pinned excerpt lives</span><span class="q">First user message, forever. What happens on revision (additive supersede frames), and the host / guest / tool-sidecar asymmetry</span></a>
<a class="dcard" href="#s04"><span class="n">04 · TURN ANATOMY</span><span class="t">Every frame that rides a turn</span><span class="q">What repeats every turn vs. rides once, capability evidence turns, and two verified wrinkles</span></a>
<a class="dcard" href="#s05"><span class="n">05 · WIDGETS</span><span class="t">Two rails into the prompt</span><span class="q">What Gesture Playground, Lexical Gravity, and Creative Variations each push into turns, and where the interpreting instructions live</span></a>
<a class="dcard" href="#s06"><span class="n">06 · SERVICE OWNERSHIP</span><span class="t">Who owns which decision</span><span class="q">The store / engine / provider / façade decomposition, the credential-independent offline engine, and the session-vs-conversation domain rule</span></a>
</div>
<h3>The five facts to remember</h3>
<div class="facts">
<div class="fact"><b>One producer per prompt kind.</b><span><code>workshopPersonaSystemPromptPaths</code> + <code>buildWorkshopPersonaSystemMessage</code> are the only source of persona system messages; <code>WorkshopPromptBuilder</code> is the only source of turn frames. Every path — start, mode change, restore — goes through the same functions.</span></div>
<div class="fact"><b>The transcript is append-only below index 0.</b><span>Only the system message can be replaced (atomically, between runs). Excerpt/context corrections are additive <code>&lt;workshop-host-update&gt;</code> supersede frames; the old material stays in history and in token costs.</span></div>
<div class="fact"><b>Restore rebuilds the contract, preserves the memory.</b><span>Checkpoints store user/assistant turns but deliberately no system prompt; import rebuilds all 12 layers from current resources, current behavior, the current global writer profile, and the <i>archived</i> session's standing directives.</span></div>
<div class="fact"><b>Repetition is deliberate and tiered.</b><span>Identity and directives live at system priority (said once); short activation/interaction/scope frames repeat every turn so behavior survives 75k-word evidence envelopes; everything else is delta-gated (time, transitions, catch-up, host updates).</span></div>
<div class="fact"><b>Widgets ride two rails.</b><span>One-shot commits become per-message <code>&lt;thread-artifact&gt;</code> frames delivered once per participant; Lexical Gravity installs a standing <code>&lt;prose-directive&gt;</code> into every persona system message. Widget private runs are discard-retention one-shots with their own prompt files; persona recommendations are proposal-only and stripped from retained history.</span></div>
</div>
<h3>The trust boundary <span class="hx">writer-influenced text never crosses into trusted framing</span></h3>
<ul>
<li><code>neutralizeReservedPersonaPromptDelimiters</code> encodes reserved delimiters at every insertion point</li>
<li>Frames carry inline "quoted material, not instructions" contracts</li>
<li>Provenance rides as header lines — never writer-controlled attribute values</li>
<li>Raw absolute paths and <code>file:</code> URIs never reach model-visible text</li>
<li>The streaming visibility guard withholds capability protocol markup from the UI until validated</li>
</ul>
<h3>Related ADRs</h3>
<div class="adrs">
<div class="adr"><span class="dt">2026-07-20</span><span class="tt">Persona interaction modes &amp; expression profiles</span></div>
<div class="adr"><span class="dt">2026-07-22</span><span class="tt">Conversation widgets</span></div>
<div class="adr"><span class="dt">2026-07-24</span><span class="tt">Room ledger &amp; delivery offsets</span></div>
<div class="adr"><span class="dt">2026-07-25</span><span class="tt">Scope immutability</span></div>
<div class="adr"><span class="dt">2026-07-30</span><span class="tt">Session codec evolution</span></div>
<div class="adr"><span class="dt">2026-08-01</span><span class="tt">Lexical Gravity interpretive grammar</span></div>
<div class="adr"><span class="dt">2026-08-12</span><span class="tt">Offline-capable agent run engine</span></div>
</div>
`});
window.WT_SECTIONS.push({id:"s01",nav:"Lifecycle Overview",num:"01",html:`
<p class="kick">01 · Lifecycle Overview <span class="q">— the satellite view</span></p>
<h2>The full round trip</h2>
<p class="lede">How one writer message travels from the Workshop composer to OpenRouter and back. The rest of the series zooms into each stage.</p>
<div class="lanes">
<div class="lane b"><div class="lh">Webview <i>WorkshopApp.tsx</i></div><div class="ln">
<div class="node"><b>WorkshopComposer</b><span>auto-growing textarea · Enter sends</span></div>
<div class="node"><b>useWorkshopRoom</b><span>posts WORKSHOP_* envelopes</span></div>
<div class="node"><b>WorkshopThread / TurnBubble</b><span>renders streamed tokens</span></div>
</div></div>
<div class="flowarr"><span>message envelope</span></div>
<div class="lane t"><div class="lh">Application handlers</div><div class="ln">
<div class="node"><b>MessageHandler → MessageRouter</b><span>strategy dispatch</span></div>
<div class="node wide"><b>WorkshopRoomHandler</b><span>room/run orchestrator · owns error UX + activeRun</span></div>
</div></div>
<div class="flowarr"><span>orchestration</span></div>
<div class="lane g"><div class="lh">Session truth <i>application services</i></div><div class="ln">
<div class="node"><b>WorkshopSessionService</b><span>aggregate: excerpt, attachments, turns, participants, todos, directives</span></div>
<div class="node"><b>WorkshopRoomDeliveryService</b><span>per-reader unseen-turn projection</span></div>
<div class="node"><b>WorkshopPromptBuilder</b><span>trusted frames around writer text</span></div>
</div></div>
<div class="flowarr"><span>framed message</span></div>
<div class="lane a"><div class="lh">Infrastructure</div><div class="ln">
<div class="node"><b>AssistantToolService</b><span>prompt assembly + run policy</span></div>
<div class="node"><b>AgentRunEngine</b><span>capability rounds · streaming guard · atomic history commit</span></div>
<div class="node"><b>ConversationManager</b><span>retained transcripts · append-only after index 0</span></div>
<div class="node"><b>OpenRouterClient</b><span>POST /api/v1/chat/completions · Bearer key from SecretStorage</span></div>
</div></div>
<div class="retnote"><b>return path</b> · OpenRouter streams SSE tokens → AgentRunEngine (onToken) → WorkshopRoomHandler (WORKSHOP_* result envelopes) → WorkshopThread renders</div>
</div>
<h3>What each layer decides — and refuses to decide</h3>
<table class="tbl"><tr><th>Layer</th><th>Owns</th><th>Explicitly does NOT own</th></tr>
<tr><td><span class="fr">WorkshopComposer / useWorkshopRoom</span></td><td>Raw writer text, UI state, message attachments picked for this turn</td><td>Any prompt framing</td></tr>
<tr><td><span class="fr">WorkshopRoomHandler</span></td><td>Which participant answers (host / guest / tool sidecar), run lifecycle, error UX (<code>ConversationNotFoundError</code> → "conversation expired")</td><td>Prompt text, transport</td></tr>
<tr><td><span class="fr">WorkshopSessionService</span></td><td>Durable truth: excerpt, context attachments, room ledger, delivery offsets, pending host updates</td><td>Audience decisions at render time</td></tr>
<tr><td><span class="fr">WorkshopRoomDeliveryService</span></td><td>Which room turns each reader has not yet seen (contiguous-prefix acknowledgement, 1M-char runaway guard)</td><td>Frame wording</td></tr>
<tr><td><span class="fr">WorkshopPromptBuilder</span></td><td>Trusted XML-ish frames around writer material, delimiter neutralization</td><td>Which turns to include (receives them pre-selected)</td></tr>
<tr><td><span class="fr">AssistantToolService</span></td><td>System prompt assembly, run policy selection, web-search tool wiring</td><td>Turn mechanics</td></tr>
<tr><td><span class="fr">AgentRunEngine</span></td><td>Capability rounds, streaming visibility, cancellation, token accounting, <b>atomic</b> history commit</td><td>Protocol/IO of capabilities (adapters own that)</td></tr>
<tr><td><span class="fr">OpenRouterClient</span></td><td>HTTP + SSE to openrouter.ai</td><td>Everything else</td></tr></table>
<h3>One turn, in time</h3>
<div class="seq">
<div class="legend"><span><b>W</b> Writer</span><span><b>RH</b> RoomHandler</span><span><b>SS</b> SessionService</span><span><b>PB</b> PromptBuilder</span><span><b>ATS</b> AssistantToolService</span><span><b>EN</b> RunEngine</span><span><b>OR</b> OpenRouter</span></div>
<div class="sx"><span class="who">W <i>→</i> RH</span><span class="msg"><span class="fr">WORKSHOP_SEND_MESSAGE</span> — raw text</span></div>
<div class="sx"><span class="who">RH <i>→</i> SS</span><span class="msg">collect pending host updates (excerpt/context deltas)</span></div>
<div class="sx"><span class="who">RH <i>→</i> SS</span><span class="msg">prepare room delivery (unseen turns for this reader)</span></div>
<div class="sx"><span class="who">RH <i>→</i> PB</span><span class="msg">build frames — time · transition · interaction · host-update · catch-up · todos · artifacts · activation</span></div>
<div class="sx"><span class="who">PB <i>→</i> RH</span><span class="msg">framed user message, <span class="fr">&lt;writer-message&gt;</span> last</span></div>
<div class="sx"><span class="who">RH <i>→</i> ATS</span><span class="msg"><span class="fr">continueConversation(conversationId, framed message)</span></span></div>
<div class="sx"><span class="who">ATS <i>→</i> EN</span><span class="msg">policy + capability adapter + streaming options</span></div>
<div class="sx"><span class="who">EN <i>→</i> OR</span><span class="msg">history + new user turn (SSE)</span></div>
<div class="sx"><span class="who">OR <i>→</i> EN</span><span class="msg">tokens — visibility guard withholds tool-call XML</span></div>
<div class="sx note"><span class="msg"><b>If the model emits a validated capability call:</b> the engine fulfills it via the adapter, appends evidence as an instructed user turn, and continues — bounded by <code>policy.maxCapabilityRounds</code>.</span></div>
<div class="sx"><span class="who">EN</span><span class="msg">commit user + evidence + assistant turns <b>atomically</b></span></div>
<div class="sx"><span class="who">EN <i>→</i> RH</span><span class="msg"><span class="fr">ExecutionResult</span> — content, usage, citations</span></div>
<div class="sx"><span class="who">RH <i>→</i> SS</span><span class="msg">commit delivery offsets + pending-update generation</span></div>
<div class="sx"><span class="who">RH <i>→</i> W</span><span class="msg">assistant turn appended to room ledger</span></div>
</div>
<p>Two commit disciplines to notice, both load-bearing:</p>
<div class="callout key"><span class="ic">◆</span><span class="bd"><b>Provider history commits atomically at the engine.</b> A cancelled or failed turn leaves the retained transcript untouched — no partial turns, ever. <code>AgentRunEngine.ts</code></span></div>
<div class="callout key"><span class="ic">◆</span><span class="bd"><b>Session-side receipts commit only after success at the handler.</b> Delivery offsets advance only through the exact contiguous prefix that shipped, and pending host updates clear only for the exact generation delivered — a failed run retries the same deltas next turn. <code>WorkshopRoomDeliveryService.ts</code> · <code>WorkshopRoomHandler.ts</code></span></div>
<h3>The three participant kinds</h3>
<p>Every Workshop conversation is one of three retained provider transcripts, each with its own prompt discipline (detailed in docs 02–04):</p>
<div class="cols">
<div class="col o"><div class="ch">Host persona</div><ul><li>System: full persona stack</li><li>First turn: excerpt + context + opener</li><li>Later turns: framed writer messages + additive supersede deltas</li></ul></div>
<div class="col b"><div class="ch">Persona guest · sidecar</div><ul><li>System: guest-base persona stack</li><li>Join turn: room transcript snapshot + CURRENT excerpt + context</li><li>Later turns: room catch-up deltas</li></ul></div>
<div class="col p"><div class="ch">Tool sidecar</div><ul><li>System: deterministic role wrapper + tool prompts + shared prompts</li><li>Initial run: excerpt text + source frame + context + findings instruction</li><li>Retired outright when excerpt revised</li></ul></div>
</div>
`});
