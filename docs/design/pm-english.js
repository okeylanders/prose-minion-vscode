/* Learner — English · Spread 06 logic. Same shell as pm-learner.js, different pack.
   Needs icons.js + pm-widgets.js (+ pm-controller.js for the cross-rail handoff). */
const EN_CHAPTERS=[
 {n:'01',t:'Parts of speech and phrase structure'},
 {n:'02',t:'Clauses, coordination, and subordination',ready:true},
 {n:'03',t:'Tense, aspect, mood, voice, agreement'},
 {n:'04',t:'Modifiers, referents, and ambiguity'},
 {n:'05',t:'Punctuation as grammar and as rhetoric'},
 {n:'06',t:'Rhetorical figures, sound, and emphasis'},
 {n:'07',t:'Register, dialect, and deliberate departure'}
];
const EN_SHAPES=[
 {nm:'left-branching',sub:'suspensive · main clause last',
  ex:'When he came back from the funeral, <span class="mc">the house was exactly as she had left it</span>.',
  no:'<b>Buys</b> suspension — the reader carries the front matter until the sentence pays. <b>Costs</b> patience, and a main clause that can get lost if the front runs long.'},
 {nm:'right-branching',sub:'cumulative · main clause first',
  ex:'<span class="mc">The house was exactly as she had left it</span>, the key still in his hand, the boiler ticking somewhere under the floor.',
  no:'<b>Buys</b> momentum and forgiveness — it can run for a page without straining. <b>Costs</b> emphasis: everything after the main clause is decoration unless you earn otherwise.'},
 {nm:'mid-branching',sub:'interrupted · main clause split',
  ex:'<span class="mc">The house</span>, when he finally came back to it, <span class="mc">was exactly as she had left it</span>.',
  no:'<b>Buys</b> enactment — the interruption <i>is</i> the delay it describes. <b>Costs</b> two commas of working memory; three in a row reads as fussiness.'}
];
const EN_RUNGS=[
 {k:'rule',lb:'rule',ex:'Subject and verb agree in number.',co:'<b>Breaking it costs</b> comprehension and credibility, in every register, including dialogue that isn\u2019t doing it on purpose.'},
 {k:'conv',lb:'convention',ex:'A restrictive clause takes <i>that</i>, and no comma.',co:'<b>Breaking it costs</b> a copyeditor\u2019s pencil, not a misreading. Widely varied in speech, in British usage, and in half the novels on the shelf.'},
 {k:'house',lb:'house style',ex:'Serial comma. Hyphenated compound modifiers. <i>Toward</i>, not <i>towards</i>.',co:'<b>Breaking it costs</b> consistency and nothing else. Pick one, write it down, and stop relitigating it at 2am.'},
 {k:'choice',lb:'choice',ex:'Comma splice for pace. Fragment. Opening with <i>And</i>.',co:'<b>Breaking it costs</b> nothing — <i>if</i> it reads as deliberate. Once a page is voice; five times a page is an accident with a theory.'}
];
const EN_LAYERS=[
 {n:'02',t:'Choosing between coordination and subordination',cv:'3 questions',b:`<ul class="lr-bul">
  <li><b>What is the news?</b> Subordination is a ranking: the main clause is what the sentence is <i>for</i>, everything else is the frame around it. If the news is buried in a <i>when</i>-clause, the sentence is arguing against you.</li>
  <li><b>Are these really equals?</b> <i>And</i> claims parity. Three coordinated clauses in a row say the events are interchangeable — sometimes exactly right, often just the order they occurred to you.</li>
  <li><b>How long is the reader holding something open?</b> Every fronted clause and every interruption is a debt the sentence has to repay. Short front matter, long tail: safe. Long front matter, buried main clause: a rewrite.</li></ul>`},
 {n:'03',t:'Traps that are real, and traps that aren\u2019t',cv:'4 entries',b:`<ul class="lr-bul">
  <li><b>Not rules:</b> the split infinitive, the stranded preposition, the sentence that opens with <i>And</i> or <i>But</i>. Eighteenth-century imports from Latin grammar, enforced by people who were misinformed with great confidence. <span class="en-rtag choice">choice</span></li>
  <li><b>Real, because it misreads:</b> the dangling modifier. <i>Walking into the kitchen, the lilies were overwhelming.</i> The reader assigns the participle to the nearest available subject, and now the flowers are walking. <span class="en-rtag rule">rule</span></li>
  <li><b>Real, because it misreads:</b> agreement lost across a long subject. <i>The row of jars along the back of the shelf were dusty.</i> The verb agrees with <i>row</i>; four words of scenery made you forget. <span class="en-rtag rule">rule</span></li>
  <li><b>Genuinely disputed:</b> singular <i>they</i>, <i>which</i> for restrictive clauses, <i>hopefully</i> as a sentence adverb. The pack labels these <span class="en-rtag conv">convention</span> and states both sides rather than pretending one is settled.</li></ul>`},
 {n:'04',t:'Diagnostics you can run on a page',cv:'4 questions',b:`<ul class="lr-bul">
  <li>Underline every main clause. If they are all in the same place in the sentence, that\u2019s your rhythm problem, not your word choice.</li>
  <li>Count the <i>and</i>s that join whole clauses. Ask of each one whether the two halves really rank equally.</li>
  <li>Find every participle. Name the subject the reader will attach it to — out loud, without looking at what you meant.</li>
  <li>Read the last six words of each paragraph. That is the position the reader remembers; check that the sentence architecture puts something there worth remembering.</li></ul>`}
];
const EN_SENT=[
 [{t:'When he came back from the funeral,',k:'sub',kn:'subordinate clause · temporal',why:'subordinator &ldquo;when&rdquo; + finite verb · fronted \u2192 the sentence is left-branching',conf:'hi',q:'The reader carries this for four beats before the sentence pays. Is the wait doing work?'},
  {t:'the house was exactly as she had left it,',k:'main',kn:'main clause',why:'finite verb, no subordinator · carries the assertion',conf:'hi',q:'This is the news. Does the architecture put it where the reader is listening?'},
  {t:'and',k:'conj',kn:'coordinator',why:'joins two main clauses as equals',conf:'hi',q:'Coordination claims both halves rank the same. Do they?'},
  {t:'he stood in the doorway with the key still in his hand,',k:'main',kn:'main clause · coordinated',why:'second finite main clause · joined by &ldquo;and&rdquo;, not subordinated',conf:'hi',q:'Subordinate this one and the house becomes the frame. Which of the two is the sentence about?'},
  {t:'listening for the boiler.',k:'nonfin',kn:'non-finite clause · participial',why:'&minus;ing participle, no subject of its own · attachment is inferred, never marked',conf:'amb',
   readings:[{h:'reading 1 · by intention',t:'…he stood in the doorway … listening for the boiler. The participle attaches to <i>he</i> — almost certainly what you wrote.'},
             {h:'reading 2 · by proximity',t:'…with the key still in his hand, listening for the boiler. The nearest noun is <i>his hand</i>, so a fast reader gets a listening hand before they correct themselves.'}],
   q:'A participle takes whatever subject the reader hands it. Is the nearest noun the one you meant?'}],
 [{t:'The boiler did not start,',k:'main',kn:'main clause',why:'finite verb · complete assertion, terminated by a comma',conf:'hi',q:'Nothing to answer here — this half is doing its job.'},
  {t:'he waited anyway.',k:'main',kn:'main clause · spliced',why:'two finite main clauses joined by a comma with no coordinator \u2192 comma splice',conf:'hi',rung:'choice',
   q:'The splice buys speed and a shrug. In a cover letter it costs you the reader\u2019s confidence; here it may be exactly the voice you want.'}]
];
const EN_DRILL='The house was exactly as she had left it, the key still in his hand, the boiler ticking somewhere under the floor.';
const EN_ATTEMPT='With the key still in his hand, the boiler ticking somewhere under the floor, the house was exactly as she had left it.';
const EN_FEEDBACK=`<p>The shape is right: two fronted absolutes, main clause last, no fact lost, and the front matter stays inside one breath. Against the rubric, that\u2019s three of four.</p><p>The fourth is the brief. You were asked to make <span class="cw-q">the boiler</span> arrive last, and what arrives last is the house — the boiler is now buried in the front matter where the reader is still holding everything open. If the boiler is the news, subordinate the house to it.</p>`;
const EN_GEN=`<p>Across the chapter you write about eight right-branching sentences for every left-branching one, which is why the prose reads fast and why the paragraph endings all land the same way — main clause, then decoration, then a comma-spliced afterthought.</p><p>It isn\u2019t a fault at the sentence level; every one of them is well made. It\u2019s a fault at the paragraph level, and it only shows up when four of them sit together.</p>`;
const EN_CEIL=600;
const EN_KIND={main:'main',sub:'subordinate',nonfin:'non-finite',conj:'coordinator'};

function buildEnglishPanel(o){
  o=Object.assign({mode:'learn',banner:null,layers:[],flagged:[],selSpan:null,attempt:'',feedback:false,gen:false,question:'',sel:[],live:true,onCommit:null,onLaunch:null},o);
  const S={mode:o.mode,layers:new Set(o.layers),flagged:new Set(o.flagged),selSpan:o.selSpan,
           attempt:o.attempt,feedback:o.feedback,gen:o.gen,question:o.question,sel:new Set(o.sel)};
  const spanOf=id=>{ const [a,b]=id.split(':'); return EN_SENT[+a][+b]; };
  const root=document.createElement('div'); root.className='cw-panel lr-wide en-wide';
  if(o.live) root.appendChild(cwXBtn());
  root.insertAdjacentHTML('beforeend',`
    <div class="cw-eyebrow">Widget <span class="cw-rail oneshot">one-shot · optional</span> <span class="cw-stag">concept spring</span></div>
    <h2>${cwIc('cap',{size:17,sw:1.8})} Learner — English</h2>
    <p class="cw-sub">A field guide to how English works, standing next to the manuscript. Same four modes as the craft pack — <b>learn</b>, <b>inspect</b>, <b>practise</b>, <b>bring</b> — and the same promise: reading costs the conversation nothing. Not a red-pen tribunal: every entry says whether it is a rule, a convention, a house style, or a choice.</p>
    <div class="cw-bslot"></div>
    <div class="lr-shell">
      <aside class="lr-side">
        <div class="lr-pack"><span class="cap">Curriculum pack</span>
          <span class="nm">${cwIc('cap',{size:13,sw:1.8})} Working English</span>
          <span class="v">english-guides/ · pack v0.1 · 7 chapters</span>
          <div class="lr-alt"><b>Same shell, other pack:</b> The Storytelling Craft (scene, POV, dialogue)</div></div>
        <p class="lr-tocc" style="margin-top:14px">Contents</p>
        <div class="lr-toc"></div>
        <p class="lr-packnote">Only <b>ch. 02</b> is authored in this spring. Disputed usage is labelled, never quietly decided.</p>
      </aside>
      <div class="lr-main">
        <div class="lr-tabs"></div>
        <div class="lr-view"></div>
        <div class="lr-free">${cwIc('check',{size:13,sw:2.2})}<span><b>Nothing here is in the conversation.</b> Browsing, parsing and drilling are local — the room learns only what you deliberately bring.</span></div>
      </div>
    </div>
    <div class="cw-foot">
      <span class="cw-fnote"><span class="cw-count"></span>Committing is optional — a Learner session can end with nothing on the rail.</span>
      ${o.live?'<button class="cw-btn ghost lr-cancel">Close</button>':''}
      <button class="cw-btn primary lr-commit" disabled>${o.banner==='clone'?'Bring again as new turn':'Bring to the room'}</button>
    </div>`);
  const bslot=root.querySelector('.cw-bslot');
  if(o.banner==='seed') bslot.innerHTML=`<div class="cw-banner seed">${cwIc('sparkle',{size:13,sw:1.8})}<span><b>Opened at ch. 02 by Jill,</b> with the two sentences you asked about loaded into <b>Inspect</b>. She picked the chapter; what comes back is yours.</span></div>`;
  if(o.banner==='clone') bslot.innerHTML=`<div class="cw-banner clone">${cwIc('refresh',{size:13,sw:1.8})}<span><b>Re-opened from a committed turn.</b> Layers, flags and the drill came back with it. Bringing again creates a <b>new</b> turn at the head.</span></div>`;
  if(o.banner==='library') bslot.innerHTML=`<div class="cw-banner clone">${cwIc('book',{size:13,sw:1.8})}<span><b>Opened cold from the Learning door</b> — no selection, so <b>Inspect</b> is offering the passage on the desk instead. Same surface, same state, different entrance.</span></div>`;

  const toc=root.querySelector('.lr-toc'), tabs=root.querySelector('.lr-tabs'),
        view=root.querySelector('.lr-view'), commit=root.querySelector('.lr-commit');
  toc.innerHTML=EN_CHAPTERS.map(c=>`<button class="lr-ch${c.ready?' on':' dis'}"${c.ready?'':' title="Not authored in this spring"'}><span class="n">${c.n}</span><span>${c.t}</span></button>`).join('');

  const cands=()=>{
    const a=[{id:'frame',kind:'concept',nm:'The chapter frame',tx:'coordination claims parity; subordination ranks \u2014 the main clause is what the sentence is for'}];
    [...S.flagged].sort().forEach(id=>{ const s=spanOf(id);
      a.push({id:'obs:'+id,kind:s.rung?'usage note':'observation',nm:(s.rung?'Usage note · ':'Observation · ')+(s.kn.split(' · ').slice(1).join(' · ')||s.kn),
        tx:`\u201C${s.t.replace(/,$/,'')}\u201D \u2014 ${s.kn}${s.rung?` · rung: ${s.rung}, not error`:''}${s.conf==='amb'?' · attachment ambiguous, the parser did not choose':''}. ${s.q.replace(/<[^>]+>/g,'')}`});
    });
    if(S.attempt.trim()) a.push({id:'attempt',kind:'exercise',nm:'Re-branching drill · my attempt',tx:S.attempt.trim()});
    return a;
  };

  const vLearn=()=>`
    <div class="lr-chead"><span class="lr-kick">Chapter 02</span>
      <h3>Clauses, coordination, and subordination</h3>
      <p class="lr-one">A sentence\u2019s architecture is a claim about what depends on what. <b>Coordination</b> says <i>these are equals</i>; <b>subordination</b> says <i>this is the frame, that is the news</i>. The reader obeys the claim whether or not you meant to make one.</p>
      <span class="lr-src auth">${cwIc('doc',{size:10,sw:1.9})} authored curriculum · english-guides/clauses v0.1</span></div>
    <div class="lr-quad">
      <div class="lr-qhead"><span class="t">Where the main clause sits</span><span class="lr-src auth">authored</span></div>
      <div class="en-shapes">${EN_SHAPES.map(s=>`<div class="en-shape"><div class="sh"><span class="nm">${s.nm}</span><span class="sub">${s.sub}</span></div><span class="ex">${s.ex}</span><span class="no">${s.no}</span></div>`).join('')}</div>
      <p class="en-mccap">underlined = main clause · no shape is the correct one; each is a different offer to the reader</p>
    </div>
    <div class="lr-quad" style="margin-top:10px">
      <div class="lr-qhead"><span class="t">The authority ladder</span><span class="lr-src auth">authored · every entry in the pack carries a rung</span></div>
      <div class="en-lad">${EN_RUNGS.map(r=>`<div class="en-rung ${r.k}"><span class="lb">${r.lb}</span><span class="bt"><span class="ex">${r.ex}</span><span class="co">${r.co}</span></span></div>`).join('')}</div>
      <p class="en-mccap">the parser can locate a construction · only the ladder can say what breaking it costs · nothing in this pack is marked &ldquo;wrong&rdquo; without a rung</p>
    </div>
    <div class="lr-layers">${EN_LAYERS.map(l=>`<div class="lr-lay${S.layers.has(l.n)?' open':''}" data-lay="${l.n}">
      <button class="lr-layh">${cwIc('chevRight',{size:13,sw:2})}<span class="n">${l.n}</span><span class="t">${l.t}</span><span class="cv">${l.cv}</span></button>
      <div class="lr-layb">${l.b}</div></div>`).join('')}</div>
    <div class="lr-ask">
      <button class="lr-askb" data-act="ask">${cwIc('sparkle',{size:13,sw:1.8})} Ask the room how this reads across <i>my</i> chapter</button>
      ${S.gen?`<div class="lr-gen"><div class="gh"><span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · grounded in english-guides/clauses v0.1</span><span class="lr-src auth">not curriculum</span></div>${EN_GEN}</div>`:''}
    </div>`;

  const vInspect=()=>{
    const flat=EN_SENT.flat(), c={main:0,sub:0,nonfin:0}, amb=flat.filter(s=>s.conf==='amb').length;
    flat.forEach(s=>{ if(c[s.k]!==undefined) c[s.k]++; });
    const s=S.selSpan?spanOf(S.selSpan):null;
    return `<div class="lr-chead"><span class="lr-kick">Inspect · your passage</span>
      <h3>Two sentences, five clauses</h3>
      <p class="lr-one">A deterministic parse marks clause boundaries and function. Where the structure is genuinely ambiguous it <b>says so and shows both readings</b> rather than picking one and sounding sure.</p></div>
    <div class="lr-legend"><span class="lr-lg scene"><i></i>main clause</span><span class="lr-lg summary"><i></i>subordinate</span><span class="lr-lg told"><i></i>non-finite</span>
      <span class="lr-src det" style="margin-left:auto">${cwIc('bars',{size:10,sw:2})} deterministic parse · no model call</span></div>
    ${EN_SENT.map((sen,si)=>`<div class="en-parse">${sen.map((sp,i)=>`<span class="en-span ${sp.k}${S.selSpan===si+':'+i?' on':''}" data-span="${si}:${i}">${cwEsc(sp.t)}${sp.conf==='amb'?'<span class="u">?</span>':''}</span>`).join(' ')}</div>`).join('')}
    <div class="lr-metrics">
      <span class="lr-met">finite clauses <b>${c.main+c.sub}</b></span><span class="lr-met">main <b>${c.main}</b></span>
      <span class="lr-met">subordinate <b>${c.sub}</b></span><span class="lr-met">non-finite <b>${c.nonfin}</b></span>
      <span class="lr-met">branch profile <b>L → R</b></span><span class="lr-met">ambiguous <b>${amb}</b></span>
      <span class="lr-met">flagged <b>${S.flagged.size}</b></span></div>
    <div class="lr-det">${s?`<div class="dh"><span class="kd ${s.k==='main'?'scene':s.k==='sub'?'summary':'told'}">${s.kn}</span>
      <span class="en-conf ${s.conf}">${s.conf==='hi'?'parse certain':'attachment ambiguous · 2 readings'}</span>
      ${s.rung?`<span class="en-rtag ${s.rung}">rung: ${s.rung}</span>`:''}</div>
      <p class="why">${s.why}</p>
      ${s.readings?`<ul class="en-read">${s.readings.map(r=>`<li><b>${r.h}</b>${r.t}</li>`).join('')}</ul>
      <p class="en-nopick">the parser does not choose between them · proximity and intention disagree, and only you know which one you wrote</p>`:''}
      <div class="dh" style="margin:11px 0 0"><span class="lr-src auth">${cwIc('doc',{size:10,sw:1.9})} authored · ch. 02 diagnostic</span></div>
      <p class="q">${s.q}</p>
      <button class="lr-flag${S.flagged.has(S.selSpan)?' on':''}" data-act="flag">${cwIc('pin',{size:12,sw:1.8})} ${S.flagged.has(S.selSpan)?'Flagged to bring':'Flag this for the room'}</button>`
      :'<p class="none">Select a clause above. The one marked <b style="color:var(--pink)">?</b> is where the parse is unsure.</p>'}</div>
    <p class="lr-honest"><b>What the parse cannot do:</b> it reports structure, not intent, and it never upgrades a guess into a finding. A construction it can name — splice, dangler, fronted clause — is still only a construction until the <b>authority ladder</b> says what breaking it would cost you.</p>`;
  };

  const vPractice=()=>`
    <div class="lr-chead"><span class="lr-kick">Practice · ch. 02</span>
      <h3>Two bounded experiments</h3>
      <p class="lr-one">Answerable exercises with authored rubrics. Nothing here touches your manuscript, and nothing is recorded unless you bring it.</p></div>
    <div class="lr-ex">
      <div class="eh"><span class="t">Drill 1 — Re-branching</span><span class="lr-src auth">authored exercise</span></div>
      <p class="pr">Recast the sentence below as <b>left-branching</b>, so that <b>the boiler</b> is what arrives last. Keep every fact; add none.</p>
      <div class="lr-seed">${cwEsc(EN_DRILL)}</div>
      <p class="pr" style="margin-bottom:6px"><b>Rubric</b> <span class="lr-src auth" style="margin-left:6px">authored</span></p>
      <ul class="lr-rub"><li>The main clause lands at the end.</li>
        <li>No fact is lost, and none is invented.</li>
        <li>The front matter stays inside one breath.</li>
        <li>The boiler is the thing the sentence arrives at.</li></ul>
      <textarea class="cw-in lr-att" placeholder="Your recast…">${cwEsc(S.attempt)}</textarea>
      <button class="lr-xbtn" data-act="check" style="background:transparent;border:1px dashed rgba(224,103,58,.5);color:var(--accent-hi)">${cwIc('sparkle',{size:12,sw:1.8})} Ask the room to read it against the rubric</button>
      ${S.feedback?`<div class="lr-gen"><div class="gh"><span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · graded against the authored rubric</span></div>${EN_FEEDBACK}</div>`:''}
    </div>
    <div class="lr-ex">
      <div class="eh"><span class="t">Drill 2 — Live with the other shape for a while</span><span class="lr-src auth">authored exercise</span><span class="cw-stag">crosses rails</span></div>
      <p class="pr">A drill fixes one sentence. If the diagnosis is that <i>every</i> sentence branches the same way, the repair is a <b>standing</b> one — which is the Controller\u2019s rail, not the Learner\u2019s.</p>
      <div class="lr-xlink"><span class="ic">${cwIc('sliders',{size:15,sw:1.8})}</span>
        <span class="bt"><span class="nm">Prose Controller · ch. 02 <span class="cw-rail standing">standing</span></span>
          <span class="bl">Opens with the levers <b>drafted, not installed</b>. Learner explains a lever and what it costs; only you can put it on the rail.</span>
          <span class="lr-xpre"><span class="k">chapter:</span> 02 · sentence architecture
<span class="k">joinery:</span> hypotactic <span class="k">· length:</span> long-arcing
<span class="k">from:</span> Learner — English ch. 02 · drill 2 · <b>uninstalled</b></span>
          <button class="lr-xbtn" data-act="launch"${o.live?'':' disabled title="Launch is live in the flow demo (§1)"'}>${cwIc('branch',{size:12,sw:1.8})} Open the draft in the Controller</button></span></div>
    </div>`;

  const vBring=()=>{
    const list=cands();
    return `<div class="lr-chead"><span class="lr-kick">Bring to the room</span>
      <h3>What the room gets</h3>
      <p class="lr-one">Everything else stays in the Learner. This rides <b>exactly one turn</b> — a question or an observation, never a standing instruction about how to write.</p></div>
    ${list.map(c=>`<button class="lr-cand${S.sel.has(c.id)?' sel':''}" data-cand="${c.id}"><span class="bx">${cwIc('check',{size:10,sw:3})}</span>
      <span class="bt"><span class="nm">${c.nm} <span class="lr-kind">${c.kind}</span></span><span class="tx">${cwEsc(c.tx)}</span></span></button>`).join('')}
    ${list.length<3?`<p class="lr-empty" style="margin-top:8px">Flag a clause in <b>Inspect</b>, or write a recast in <b>Drill 1</b>, and it shows up here. An empty English session is a perfectly good session.</p>`:''}
    <div class="cw-field"><div class="cw-flabel">A question for the room <span class="src">optional</span></div>
      <input class="cw-in lr-qn" placeholder="e.g. is the splice reading as voice or as a mistake?" value="${cwEsc(S.question)}"></div>
    <div class="lr-payload"><div class="cap"><span>What commits</span><span class="ceil"></span></div><div class="lr-pl"></div><div class="lr-meter"><i style="width:0"></i></div></div>`;
  };

  const VIEWS={learn:vLearn,inspect:vInspect,practice:vPractice,bring:vBring};
  const TABS=[['learn','Learn','concept, layered'],['inspect','Inspect','parse this passage'],['practice','Practice','bounded drills'],['bring','Bring','to the room']];
  const renderTabs=()=>{
    tabs.innerHTML=TABS.map(([k,n,s])=>{
      const badge = k==='bring'&&S.sel.size?`<span class="b">${S.sel.size}</span>`:(k==='inspect'&&S.flagged.size?`<span class="b">${S.flagged.size}</span>`:'');
      return `<button class="lr-tab${S.mode===k?' on':''}" data-mode="${k}"><span class="n">${n}${badge}</span><span class="s">${s}</span></button>`;
    }).join('');
  };
  const renderPayload=()=>{
    const pl=root.querySelector('.lr-pl'); if(!pl) return;
    const ceil=root.querySelector('.ceil'), meter=root.querySelector('.lr-meter');
    const map={}; cands().forEach(c=>map[c.id]=c);
    const picked=[...S.sel].filter(id=>map[id]);
    if(!picked.length&&!S.question.trim()){
      pl.innerHTML='<span class="none">nothing selected — bringing stays off</span>'; ceil.textContent='';
      meter.classList.remove('over'); meter.firstElementChild.style.width='0'; commit.disabled=true; return;
    }
    let lines=['<span class="k">topic:</span> 02 · clauses, coordination, and subordination (english@0.1)'];
    let plain='topic: 02 clauses, coordination, and subordination';
    picked.forEach(id=>{ const c=map[id]; lines.push(`<span class="d">·</span> <span class="k">${c.kind}:</span> ${cwEsc(c.tx)}`); plain+=' '+c.kind+' '+c.tx; });
    if(S.question.trim()){ lines.push(`<span class="k">question:</span> ${cwEsc(S.question.trim())}`); plain+=' '+S.question; }
    pl.innerHTML=lines.join('\n');
    const n=plain.length, over=n>EN_CEIL;
    ceil.textContent=`${n} / ${EN_CEIL} chars`; ceil.classList.toggle('over',over);
    meter.classList.toggle('over',over); meter.firstElementChild.style.width=Math.min(100,n/EN_CEIL*100)+'%';
    commit.disabled=!o.live;
    if(!o.live) commit.title='Bringing is live in the flow demo (§1)';
  };
  const renderFoot=()=>{
    const n=S.sel.size+(S.question.trim()?1:0);
    root.querySelector('.cw-count').textContent=n?`${n} to bring · `:'';
    if(S.mode!=='bring'){ commit.disabled=!o.live||!n; if(!o.live) commit.title='Bringing is live in the flow demo (§1)'; }
  };
  const render=()=>{ renderTabs(); view.innerHTML=VIEWS[S.mode](); renderPayload(); renderFoot(); };

  tabs.addEventListener('click',e=>{ const b=e.target.closest('[data-mode]'); if(!b) return; S.mode=b.dataset.mode; render(); });
  view.addEventListener('click',e=>{
    const lay=e.target.closest('.lr-layh');
    if(lay){ const k=lay.parentElement.dataset.lay; S.layers.has(k)?S.layers.delete(k):S.layers.add(k); lay.parentElement.classList.toggle('open'); return; }
    const sp=e.target.closest('[data-span]');
    if(sp){ const id=sp.dataset.span; if(spanOf(id).k==='conj') return; S.selSpan=(S.selSpan===id?null:id); render(); return; }
    const act=(e.target.closest('[data-act]')||{}).dataset;
    if(!act){ const c=e.target.closest('[data-cand]');
      if(c){ const id=c.dataset.cand; S.sel.has(id)?S.sel.delete(id):S.sel.add(id); render(); }
      return; }
    if(act.act==='flag'&&S.selSpan){ S.flagged.has(S.selSpan)?(S.flagged.delete(S.selSpan),S.sel.delete('obs:'+S.selSpan)):S.flagged.add(S.selSpan); render(); return; }
    if(act.act==='ask'){ const b=e.target.closest('.lr-askb'); if(b.classList.contains('busy')) return;
      b.classList.add('busy'); b.textContent='One model call…'; setTimeout(()=>{ S.gen=true; render(); },900); return; }
    if(act.act==='check'){ const b=e.target.closest('[data-act="check"]'); if(b.classList.contains('busy')) return;
      const ta=view.querySelector('.lr-att'); S.attempt=ta?ta.value:S.attempt;
      b.classList.add('busy'); b.textContent='Reading it against the rubric…'; setTimeout(()=>{ S.feedback=true; render(); },1000); return; }
    if(act.act==='launch'&&o.onLaunch){ o.onLaunch(); return; }
  });
  view.addEventListener('input',e=>{
    if(e.target.classList.contains('lr-att')) S.attempt=e.target.value;
    if(e.target.classList.contains('lr-qn')){ S.question=e.target.value; renderPayload(); renderFoot(); }
  });
  if(o.live){
    root.querySelector('.lr-cancel').addEventListener('click',cwClose);
    commit.addEventListener('click',()=>{
      const map={}; cands().forEach(c=>map[c.id]=c);
      const items=[...S.sel].filter(id=>map[id]).map(id=>map[id]);
      o.onCommit&&o.onCommit({items,question:S.question.trim(),state:{layers:[...S.layers],flagged:[...S.flagged],attempt:S.attempt,feedback:S.feedback,gen:S.gen,sel:[...S.sel],question:S.question}});
    });
  }
  render();
  return root;
}

/* ---------- live flow ---------- */
function mountEnglishFlow(id){
  const host=document.getElementById(id);
  host.innerHTML=`<div class="cw-thread"></div>
    <div class="cw-composer">
      <div class="cw-cinput">Continue with Jill…</div>
      <div class="cw-crow">
        <button class="cw-sq" title="Attach">+</button>
        <div class="cw-acts">
          <button class="cw-abtn" title="Conversation settings"><svg viewBox="0 0 16 16" width="14" height="14" fill="none"><path d="M8 1.5L14.5 8 8 14.5 1.5 8 8 1.5z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"></path></svg><b>Balanced</b><span class="sub">FULL</span></button>
          <button class="cw-abtn">${cwIc('grid',{size:14,sw:1.7})}Tools</button>
          <button class="cw-abtn cw-wbtn" title="Open a widget">${cwIc('sparkle',{size:14,sw:1.8})}Widgets</button>
          <button class="cw-send">${cwIc('send',{size:15,sw:1.6})}</button>
        </div>
      </div>
    </div>
    <div class="cw-hint">Click <b>Widgets</b>, or Jill\u2019s chip — the <b>Learning</b> door is drawn in §5</div>`;
  const thread=host.querySelector('.cw-thread');
  const add=(who,html)=>{
    const m=document.createElement('div'); m.className='cw-msg '+who;
    m.innerHTML=(who==='jill'?`<div class="cw-who"><span class="dot"></span>Jill · persona</div>`:`<div class="cw-who">You</div>`)+`<div class="cw-body">${html}</div>`;
    thread.appendChild(m); thread.scrollTop=thread.scrollHeight; return m;
  };
  const open=opts=> cwOpen(buildEnglishPanel(Object.assign({live:true,onCommit:commitDraft,onLaunch:launchCtrl},opts)));
  const openBrowser=()=> cwOpen(buildWidgetBrowser(w=>{ if(w.id==='learnen') open({}); },true,['learnen']),true);

  function launchCtrl(){
    if(typeof buildControllerPanel!=='function') return;
    cwOpen(buildControllerPanel({live:true,chapter:'arch',banner:'learner',cfg:{syntax:2,length:2},
      onCommit:d=>{ cwClose(); add('you',`Installed the sentence-architecture draft from the lesson — <span class="cw-q">${d.chips.join(' · ')}</span>.`); }}));
  }

  function commitDraft(d){
    cwClose();
    const n=d.items.length+(d.question?1:0);
    const m=add('you',`Read ch. 02 — <span class="cw-q">clauses and subordination</span>. Bringing back ${n} thing${n===1?'':'s'}.`);
    const wrap=document.createElement('div'); wrap.className='cw-chipwrap';
    const chip=document.createElement('button'); chip.className='cw-chip';
    chip.innerHTML=`${cwIc('cap',{size:13,sw:1.8})} Learner · English ch. 02 <span class="m">${n} brought · re-open</span>`;
    chip.title='Presentation-only — the model never sees this chip';
    chip.addEventListener('click',()=> open(Object.assign({mode:'bring',banner:'clone'},d.state)));
    wrap.appendChild(chip); m.appendChild(wrap); thread.scrollTop=thread.scrollHeight;
    const t=document.createElement('div'); t.className='cw-msg jill';
    t.innerHTML=`<div class="cw-who"><span class="dot"></span>Jill · persona</div><div class="cw-typing"><i></i><i></i><i></i></div>`;
    setTimeout(()=>{ thread.appendChild(t); thread.scrollTop=thread.scrollHeight; },500);
    setTimeout(()=>{
      const usage=d.items.find(i=>i.kind==='usage note'), obs=d.items.find(i=>i.kind==='observation');
      let r='Right — and now we\u2019re arguing about the same thing in the same words. ';
      if(usage) r+='On the splice: keep it. It\u2019s a choice, it reads as one here, and the sentence before it is long enough to want the shrug. ';
      if(obs) r+='The participle is the one I\u2019d actually move — proximity is doing something you didn\u2019t ask it to. ';
      if(d.question) r+=`To your question — <i>${cwEsc(d.question)}</i> — voice, at this frequency. Twice more on the page and it\u2019s a habit. `;
      r+='Want me to take the next page with the branching varied and nothing else touched?';
      t.querySelector('.cw-typing').outerHTML=`<div class="cw-body">${r}</div>`;
      thread.scrollTop=thread.scrollHeight;
    },2100);
  }

  add('you','Is <span class="cw-q">\u201CThe boiler did not start, he waited anyway\u201D</span> wrong? My old teacher would have bled on it.');
  const j=add('jill','It\u2019s a comma splice, and it isn\u2019t wrong — it\u2019s a <span class="cw-q">choice</span> your teacher had a house rule about. The more useful question is the sentence above it, which is doing something with a participle that I don\u2019t think you meant. There\u2019s a chapter on both, with your two sentences parsed inside it.');
  const reco=document.createElement('button'); reco.className='cw-reco';
  reco.innerHTML=`${cwIc('cap',{size:13,sw:1.8})} Learner — English <span class="m">ch. 02 · your sentences parsed</span>`;
  reco.addEventListener('click',()=> open({banner:'seed',mode:'inspect',selSpan:'1:1'}));
  j.querySelector('.cw-body').appendChild(reco);
  host.querySelector('.cw-wbtn').addEventListener('click',openBrowser);
  return {open,openBrowser};
}

function mountEnglishFrame(id,opts){
  document.getElementById(id).appendChild(buildEnglishPanel(Object.assign({live:false},opts)));
}
