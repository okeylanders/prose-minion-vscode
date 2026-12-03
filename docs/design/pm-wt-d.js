window.WT_SECTIONS = window.WT_SECTIONS || [];
window.WT_SECTIONS.push({id:"s06",nav:"Service Ownership",num:"06",html:`
<p class="kick">06 · Service Ownership <span class="q">— who owns which decision</span></p>
<h2>The credential-independent runtime</h2>
<p class="lede">Doc 01 shows what each layer does per turn; this doc names what each service <b>owns</b> across the whole lifetime — and how the offline-capable engine design keeps a missing API key from ever touching conversation state.</p>
<h3>The four-way decomposition</h3>
<div class="facts">
<div class="fact"><b>ConversationManager — conversation state.</b><span>Histories, system prompts, archives, import/export, ids, active-run leases, budgets. Really a <i>store</i>: one <code>Map&lt;conversationId, ConversationContext&gt;</code>, no selected conversation, no credentials, no provider, no knowledge that its conversations share a Workshop room.</span></div>
<div class="fact"><b>AgentRunEngine — run one turn.</b><span>Reads history, calls the provider, handles capabilities / streaming / cancellation, commits the completed turn atomically. Long-lived and process-stable: it survives credential outages; only its provider attachment changes.</span></div>
<div class="fact"><b>AIResourceManager — provider access.</b><span>Credentials, model selection, provider client, availability. Attaches and detaches the OpenRouter client on the same long-lived engine as keys come and go. Knows nothing about conversations.</span></div>
<div class="fact"><b>AssistantToolService — product façade.</b><span>Assembles prompts and run policies, routes dialogue / prose / Workshop operations, and translates typed engine failures into product UX. Deliberately unchanged by the runtime fix — a consumer of the seam, not part of it.</span></div>
</div>
<h3>Offline mode <span class="hx">the invariant</span></h3>
<div class="callout key"><span class="ic">◆</span><span class="bd"><b>Missing credentials pause inference; they never invalidate persisted room or conversation state.</b> The original damage came from coupling the engine's <i>lifetime</i> to the API key — a keyless launch meant no engine, which meant no reachable conversation state. The fix keeps one stable engine alive regardless of keys.</span></div>
<div class="seq">
<div class="legend"><span><b>ARM</b> AIResourceManager</span><span><b>ARE</b> AgentRunEngine</span><span><b>ATS</b> AssistantToolService</span><span><b>W</b> Workshop</span></div>
<div class="sx"><span class="who">launch, no key</span><span class="msg">ARM provides the same long-lived assistant ARE — provider slot empty. Hydration, export, reset, and checkpoints all work normally.</span></div>
<div class="sx"><span class="who">W <i>→</i> ARE</span><span class="msg">writer sends a message → ARE checks its provider slot</span></div>
<div class="sx"><span class="who">ARE</span><span class="msg"><b>unavailable</b> → throw typed "agent unavailable" <b>before</b> mutating history</span></div>
<div class="sx"><span class="who">ATS <i>→</i> W</span><span class="msg">translates to the missing-key UX; the attempted run is abandoned as a <b>transient error</b> — never a recorded user or assistant turn</span></div>
<div class="sx"><span class="who">key added</span><span class="msg">ARM attaches a real client to that <b>same</b> ARE</span></div>
<div class="sx"><span class="who">W <i>→</i> ARE</span><span class="msg">next message continues the existing history — no rehydration, no new ids, no CM handoff</span></div>
</div>
<div class="callout warn"><span class="ic">▲</span><span class="bd"><b>The non-negotiable condition:</b> the offline engine and the online engine must be the <b>same instance</b>. A temporary offline engine replaced by a fresh real engine would recreate the stale-conversation-id bug in a different hat.</span></div>
<h3>Session vs. conversation <span class="hx">the domain nouns</span></h3>
<p>A <b>Workshop session</b> is the collaborative room; a <b>conversation</b> is one participant's private model-memory thread. A session can exist with zero conversations (fresh, offline, or degraded-restored); a conversation can never represent the room. The rule:</p>
<div class="callout key"><span class="ic">◆</span><span class="bd"><b>The session owns association and lifetime</b> — which conversations belong to the room, which participant each is attached to, when one is retired. <b>The store owns transcript integrity</b> — messages, system prompt, budgets, leases. Neither learns the other's vocabulary.</span></div>
<table class="tbl"><tr><th>Session only</th><th>Conversation only</th></tr>
<tr><td>Session identity + title · shared visible turn ledger · host/guest/tool roster · composer target · guest tombstones · per-participant catch-up cursors · excerpt, todos, widgets, directives</td><td>Runtime conversation id · system prompt · model-facing message history (incl. hidden catch-up frames) · context-budget measurement · agent-fetched context sources · artifact counter · transcript transaction lease</td></tr></table>
<p>The overlap is one interaction updating both records: a writer message to Agnes lands as a room turn (display text, persona, audience, widget refs) <i>and</i> as a model-facing message in Agnes's conversation (framing, catch-up, capabilities). Related, never identical — neither ledger can replace the other.</p>
<h3>One store, many conversations</h3>
<p>There is one shared assistant conversation store holding host + guests + tool sidecars concurrently; the roster in <code>WorkshopSessionService</code> maps each participant to an id pointing into it. Switching the composer target selects an id — nothing switches identity, nothing reloads from disk. On session reset the store survives: bindings clear, entries delete only after the fresh <code>current.json</code> writes successfully (rollback protection), and new conversations are created lazily on the next turn.</p>
<h3>Checkpoint = two-part snapshot</h3>
<p>One session JSON bundles <code>{ workshop: … }</code> (room aggregate) + <code>{ conversations: [host, guest:&lt;persona&gt;, tool:&lt;tool&gt;] }</code> (retained archives) — both halves describing the same committed moment. The store never opens the file; <code>WorkshopSessionPersistenceCoordinator</code> owns snapshot coherence and <code>WorkshopSessionStore</code> owns disk I/O (validation, recovery, atomic writes). Restore imports all archives at once, mints fresh runtime ids, and rebinds them to the roster — system prompts rebuilt fresh per doc 02.</p>
`});
