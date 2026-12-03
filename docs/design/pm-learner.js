/* Learner — The Storytelling Craft · Spread 05 logic. Needs icons.js + pm-widgets.js (+ pm-svt.js for the cross-link). */
const LR_CHAPTERS=[
 {n:'01',t:'Point of view, psychic distance, narrative authority'},
 {n:'02',t:'Character desire, obstacle, change, interiority'},
 {n:'03',t:'Scene, summary, show, and tell',ready:true},
 {n:'04',t:'Dialogue, subtext, beats, and silence'},
 {n:'05',t:'Tension, stakes, suspense, revelation'},
 {n:'06',t:'Description, imagery, motif, sensory selection'},
 {n:'07',t:'Pacing, paragraph movement, rhythm, emphasis'},
 {n:'08',t:'Structure at beat, scene, chapter, story scale'},
 {n:'09',t:'Revision strategies and diagnostic questions'}
];
const LR_QUAD=[
 {row:'summary',col:'told',cls:'a',k:'summary · told',ex:'She hadn\u2019t trusted him since the funeral.',no:'A year and a verdict in nine words. Fastest thing on the page.'},
 {row:'summary',col:'shown',cls:'a',k:'summary · shown',ex:'Eleven months of Sunday calls, each one shorter than the last.',no:'Compressed and still evidence. The quadrant writers forget exists.'},
 {row:'scene',col:'told',cls:'b',k:'scene · told',ex:'She smiled, pleased to see him.',no:'Real time, stated conclusion. Pays twice for one effect.'},
 {row:'scene',col:'shown',cls:'b',k:'scene · shown',ex:'She took the mug with her left hand and kept the right on the doorframe.',no:'One clock tick, no claim. Costs the most page.'}
];
const LR_LAYERS=[
 {n:'02',t:'How the choice actually gets made',cv:'3 questions',b:`<ul class="lr-bul">
  <li><b>What the beat is for.</b> A bridge wants compression; a destination wants scene time. Most flat pages are destinations written at bridge speed — or bridges handed a whole room.</li>
  <li><b>What the reader already believes.</b> Evidence is only worth its page count while the reader still needs convincing. Dramatising something already established reads as insistence.</li>
  <li><b>What the next paragraph needs.</b> A scene leaves the reader inside a moment; a summary leaves them holding a fact. Hand forward whichever the following paragraph can actually spend.</li></ul>`},
 {n:'03',t:'Where the maxim breaks',cv:'4 cautions',b:`<ul class="lr-bul">
  <li><b>&ldquo;Show, don\u2019t tell&rdquo; is a note about proportion</b>, not a law. It hardened into a maxim because one common failure — narrating conclusions instead of events — happens to be cured by that one move. The cure is not the principle.</li>
  <li><b>Telling is how a story travels.</b> Years, offstage deaths, the weather of a marriage. A book that refuses to tell is a book that cannot skip.</li>
  <li><b>A shown scene can still tell.</b> Full dramatisation with the conclusion stapled to the end of it pays twice for one effect — <i>she smiled, pleased to see him</i>.</li>
  <li><b>Unearned showing.</b> Dramatising a beat the story hasn\u2019t paid for gives the reader a slow room and nothing in it to want.</li></ul>`},
 {n:'04',t:'Diagnostics you can run on a page',cv:'4 questions',b:`<ul class="lr-bul">
  <li>Cover the last clause of every paragraph. Does the paragraph still deliver its fact?</li>
  <li>Count the sentences that could be true of any Tuesday that year. That is your summary, whatever it looked like.</li>
  <li>Find the conclusions. For each, ask what the reader would have inferred without it — and whether that inference is the one you want.</li>
  <li>Ask what page count each beat is being given, then ask whether the story pays that much anywhere else for something that matters as much.</li></ul>`}
];
const LR_SEN=[
 {t:'He set the mug down where her hand could reach it without asking.',k:'scene',kn:'scene',why:'single completed action · one clock tick · no duration marker',q:'What is this beat buying, and does the next paragraph spend it?'},
 {t:'She hadn\u2019t trusted him since the funeral.',k:'told',kn:'told conclusion',why:'stative verb + &ldquo;since&rdquo; span · a verdict, not an event',q:'Bridge or destination? A bridge can be told. A destination usually can\u2019t.'},
 {t:'For eleven months they had spoken twice a week about nothing.',k:'summary',kn:'summary',why:'iterative aspect + duration marker · many events, one clause',q:'Could this compression carry evidence as well as fact — is there one detail that would do both?'},
 {t:'\u201CYou kept the houseplants alive,\u201D he said.',k:'scene',kn:'scene',why:'direct speech · real time · dialogue tag',q:'What is he not saying, and does the line let the reader feel the omission?'},
 {t:'She smiled.',k:'told',kn:'told, inside scene',why:'scene clock, named gesture · conclusion stated, not rendered',q:'Full scene time and still telling — which is the whole point of the chapter: the two axes move independently.'},
 {t:'The kitchen still smelled of lilies.',k:'scene',kn:'scene',why:'sensory detail · present to the moment · no claim attached',q:'The funeral is in the room without being named. Does anything later need to name it?'},
 {t:'Grief, in his experience, arrived on a delay and stayed past its welcome.',k:'expo',kn:'exposition',why:'generalising present · narrator steps off the scene clock',q:'Whose authority is this, and has the narrator earned the right to generalise here?'}
];
const LR_DRILL='On the first Sunday she asked whether he had fixed the gutter. On the second she asked about the gutter and the boiler. In April she asked whether he was eating. By the end of May she was asking what the weather was doing in a town she had lived in for thirty years.';
const LR_ATTEMPT='By June she had stopped asking about the house. The spare key stayed on his ring, and the Sunday calls had shrunk to the weather in a town she knew better than he did.';
const LR_FEEDBACK=`<p>Your version keeps the turn and dates it, which is the hard part — <span class="cw-q">by June</span> does the work four sentences were doing. The noun that survives is the spare key, and it is carrying more than the gutter ever did.</p><p>Where it slips: nothing here is <i>told</i> that shouldn\u2019t be, but the last clause is doing a second job — it explains the joke instead of leaving it. Cut after <span class="cw-q">the weather</span> and the compression carries all of it.</p>`;
const LR_GEN=`<p>On your chapter three the ratio isn\u2019t the problem. The placement is. You summarise the two beats where the marriage actually turns, and you dramatise the drive to the hospital, which the reader had already assumed. Swap those budgets and nothing else needs touching.</p><p>The kitchen page is the clean case: five sentences of scene around <span class="cw-q">she hadn\u2019t trusted him since the funeral</span> — the one sentence you compressed is the one the chapter is about.</p>`;
const LR_CEIL=600;
const LR_KN={scene:'scene',summary:'summary',expo:'exposition',told:'told'};

function buildLearnerPanel(o){
  o=Object.assign({mode:'learn',banner:null,layers:[],flagged:[],selSen:null,attempt:'',feedback:false,gen:false,question:'',sel:[],live:true,onCommit:null,onLaunch:null},o);
  const S={mode:o.mode,layers:new Set(o.layers),flagged:new Set(o.flagged),selSen:o.selSen,
            attempt:o.attempt,feedback:o.feedback,gen:o.gen,question:o.question,sel:new Set(o.sel)};
  const root=document.createElement('div'); root.className='cw-panel lr-wide';
  if(o.live) root.appendChild(cwXBtn());
  root.insertAdjacentHTML('beforeend',`
    <div class="cw-eyebrow">Widget <span class="cw-rail oneshot">one-shot · optional</span> <span class="cw-stag">concept spring</span></div>
    <h2>${cwIc('book',{size:17,sw:1.8})} Learner — The Storytelling Craft</h2>
    <p class="cw-sub">An explorable craft textbook inside the Workshop. <b>Learn</b> a concept, <b>inspect</b> how it is operating in your passage, <b>practise</b> it on something bounded, and <b>bring</b> whatever was useful into the room. Reading costs the conversation nothing.</p>
    <div class="cw-bslot"></div>
    <div class="lr-shell">
      <aside class="lr-side">
        <div class="lr-pack"><span class="cap">Curriculum pack</span>
          <span class="nm">${cwIc('book',{size:13,sw:1.8})} The Storytelling Craft</span>
          <span class="v">craft-guides/ · pack v0.2 · 9 chapters</span>
          <div class="lr-alt"><b>Same shell, other pack:</b> Learner — English (grammar, usage, register)</div></div>
        <p class="lr-tocc" style="margin-top:14px">Contents</p>
        <div class="lr-toc"></div>
        <p class="lr-packnote">Chapters ship as versioned resources. Only <b>ch. 03</b> is authored in this spring — the rest are listed so the pack has honest state.</p>
      </aside>
      <div class="lr-main">
        <div class="lr-tabs"></div>
        <div class="lr-view"></div>
        <div class="lr-free">${cwIc('check',{size:13,sw:2.2})}<span><b>Nothing here is in the conversation.</b> Browsing, inspecting and practising are local — the room learns only what you deliberately bring.</span></div>
      </div>
    </div>
    <div class="cw-foot">
      <span class="cw-fnote"><span class="cw-count"></span>Committing is optional — a Learner session can end with nothing on the rail.</span>
      ${o.live?'<button class="cw-btn ghost lr-cancel">Close</button>':''}
      <button class="cw-btn primary lr-commit" disabled>${o.banner==='clone'?'Bring again as new turn':'Bring to the room'}</button>
    </div>`);
  const bslot=root.querySelector('.cw-bslot');
  if(o.banner==='seed') bslot.innerHTML=`<div class="cw-banner seed">${cwIc('sparkle',{size:13,sw:1.8})}<span><b>Opened at ch. 03 by Jill,</b> with your kitchen page loaded into <b>Inspect</b>. She picked the chapter; what comes back is yours.</span></div>`;
  if(o.banner==='clone') bslot.innerHTML=`<div class="cw-banner clone">${cwIc('refresh',{size:13,sw:1.8})}<span><b>Re-opened from a committed turn.</b> The lesson state came back with it — layers, flags, the drill. Bringing again creates a <b>new</b> turn at the head.</span></div>`;

  const toc=root.querySelector('.lr-toc'), tabs=root.querySelector('.lr-tabs'),
        view=root.querySelector('.lr-view'), commit=root.querySelector('.lr-commit');

  toc.innerHTML=LR_CHAPTERS.map(c=>`<button class="lr-ch${c.ready?' on':' dis'}"${c.ready?'':' title="Not authored in this spring"'}><span class="n">${c.n}</span><span>${c.t}</span></button>`).join('');

  /* ---------- candidates ---------- */
  const cands=()=>{
    const a=[{id:'frame',kind:'concept',nm:'The chapter frame',tx:'scene vs summary is time; showing vs telling is evidence \u2014 two axes, not one virtue'}];
    [...S.flagged].sort().forEach(i=>a.push({id:'obs-'+i,kind:'observation',nm:'Observation · sentence '+(i+1),tx:`\u201C${LR_SEN[i].t}\u201D \u2014 read as ${LR_SEN[i].kn}. ${LR_SEN[i].q}`}));
    if(S.attempt.trim()) a.push({id:'attempt',kind:'exercise',nm:'Compression drill · my attempt',tx:S.attempt.trim()});
    return a;
  };

  /* ---------- views ---------- */
  const vLearn=()=>`
    <div class="lr-chead"><span class="lr-kick">Chapter 03</span>
      <h3>Scene, Summary, Show, and Tell</h3>
      <p class="lr-one">Scene and summary are units of <b>time</b>. Showing and telling are units of <b>evidence</b>. They are two axes, not one virtue — and nearly every bad version of this lesson comes from folding one into the other.</p>
      <span class="lr-src auth">${cwIc('doc',{size:10,sw:1.9})} authored curriculum · craft-guides/scene-and-summary v0.2</span></div>
    <div class="lr-quad">
      <div class="lr-qhead"><span class="t">The two axes, crossed</span><span class="lr-src auth">authored</span></div>
      <div class="lr-qgrid">
        <span></span><span class="lr-qax col">told · stated</span><span class="lr-qax col">shown · evidenced</span>
        <span class="lr-qax">summary<br>compressed</span>
        ${LR_QUAD.filter(q=>q.row==='summary').map(q=>`<div class="lr-qcell ${q.cls}"><span class="k">${q.k}</span><span class="ex">${cwEsc(q.ex)}</span><span class="no">${q.no}</span></div>`).join('')}
        <span class="lr-qax">scene<br>real time</span>
        ${LR_QUAD.filter(q=>q.row==='scene').map(q=>`<div class="lr-qcell ${q.cls}"><span class="k">${q.k}</span><span class="ex">${cwEsc(q.ex)}</span><span class="no">${q.no}</span></div>`).join('')}
      </div>
      <p class="lr-qcap">no quadrant is the good one · the diagonal is not a quality gradient</p>
    </div>
    <div class="lr-layers">${LR_LAYERS.map(l=>`<div class="lr-lay${S.layers.has(l.n)?' open':''}" data-lay="${l.n}">
      <button class="lr-layh">${cwIc('chevRight',{size:13,sw:2})}<span class="n">${l.n}</span><span class="t">${l.t}</span><span class="cv">${l.cv}</span></button>
      <div class="lr-layb">${l.b}</div></div>`).join('')}</div>
    <div class="lr-ask">
      <button class="lr-askb" data-act="ask">${cwIc('sparkle',{size:13,sw:1.8})} Ask the room how this lands in <i>my</i> chapter three</button>
      ${S.gen?`<div class="lr-gen"><div class="gh"><span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · grounded in ch. 03 + your passage</span><span class="lr-src auth">not curriculum</span></div>${LR_GEN}</div>`:''}
    </div>`;

  const vInspect=()=>{
    const c={scene:0,summary:0,expo:0,told:0}; LR_SEN.forEach(s=>c[s.k]++);
    const s=S.selSen===null?null:LR_SEN[S.selSen];
    return `<div class="lr-chead"><span class="lr-kick">Inspect · your passage</span>
      <h3>Kitchen scene — 7 sentences</h3>
      <p class="lr-one">A deterministic scan tags each sentence by <b>time</b> and by <b>evidence</b>. Click a sentence to see what the scan saw and what the chapter would ask of it.</p></div>
    <div class="lr-legend"><span class="lr-lg scene"><i></i>scene</span><span class="lr-lg summary"><i></i>summary</span><span class="lr-lg expo"><i></i>exposition</span><span class="lr-lg told"><i></i>told conclusion</span>
      <span class="lr-src det" style="margin-left:auto">${cwIc('bars',{size:10,sw:2})} deterministic · no model call</span></div>
    <div class="lr-pass">${LR_SEN.map((x,i)=>`<span class="lr-sen ${x.k}${S.selSen===i?' on':''}" data-sen="${i}">${cwEsc(x.t)}</span>`).join(' ')}</div>
    <div class="lr-metrics">
      <span class="lr-met">sentences <b>7</b></span><span class="lr-met">scene <b>${c.scene}</b></span>
      <span class="lr-met">summary <b>${c.summary}</b></span><span class="lr-met">exposition <b>${c.expo}</b></span>
      <span class="lr-met">told conclusions <b>${c.told}</b></span><span class="lr-met">scene : summary <b>3 : 1</b></span>
      <span class="lr-met">flagged <b>${S.flagged.size}</b></span></div>
    <div class="lr-det">${s?`<div class="dh"><span class="kd ${s.k}">${s.kn}</span><span class="lr-src det">scan</span></div>
      <p class="why">${s.why}</p>
      <div class="dh" style="margin:11px 0 0"><span class="lr-src auth">${cwIc('doc',{size:10,sw:1.9})} authored · ch. 03 diagnostic</span></div>
      <p class="q">${s.q}</p>
      <button class="lr-flag${S.flagged.has(S.selSen)?' on':''}" data-act="flag">${cwIc('pin',{size:12,sw:1.8})} ${S.flagged.has(S.selSen)?'Flagged to bring':'Flag this for the room'}</button>`
      :'<p class="none">Select a sentence above.</p>'}</div>
    <p class="lr-honest"><b>What the scan cannot do:</b> it counts tense, aspect, duration markers and stative verbs. It can tell you a sentence is a told conclusion. It cannot tell you the sentence is wrong — that judgement is the chapter\u2019s, and yours.</p>`;
  };

  const vPractice=()=>`
    <div class="lr-chead"><span class="lr-kick">Practice · ch. 03</span>
      <h3>Two bounded experiments</h3>
      <p class="lr-one">Small, finishable, and thrown away unless you bring them. Neither one touches your manuscript.</p></div>
    <div class="lr-ex">
      <div class="eh"><span class="t">Drill 1 — Compression</span><span class="lr-src auth">authored exercise</span></div>
      <p class="pr">Four sentences of scene take a page to move eleven months. Compress them into <b>one or two sentences of summary</b> that keep the turn — she stops asking him about the house.</p>
      <div class="lr-seed">${cwEsc(LR_DRILL)}</div>
      <p class="pr" style="margin-bottom:6px"><b>Rubric</b> <span class="lr-src auth" style="margin-left:6px">authored</span></p>
      <ul class="lr-rub"><li>The turn survives — after your version, she has stopped asking.</li>
        <li>The compression is bounded: the reader knows how much time passed.</li>
        <li>At least one concrete noun survives.</li>
        <li>Nothing is claimed that the scene had not already earned.</li></ul>
      <textarea class="cw-in lr-att" placeholder="Your compression…">${cwEsc(S.attempt)}</textarea>
      <button class="lr-xbtn" data-act="check" style="background:transparent;border:1px dashed rgba(224,103,58,.5);color:var(--accent-hi)">${cwIc('sparkle',{size:12,sw:1.8})} Ask the room to read it against the rubric</button>
      ${S.feedback?`<div class="lr-gen"><div class="gh"><span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · graded against the authored rubric</span></div>${LR_FEEDBACK}</div>`:''}
    </div>
    <div class="lr-ex">
      <div class="eh"><span class="t">Drill 2 — Five distances</span><span class="lr-src auth">authored exercise</span><span class="cw-stag">cross-widget</span></div>
      <p class="pr">The chapter argues that a told beat is a <b>choice</b>. The playground is where you spend that argument on one sentence. Learner does not duplicate it — it hands it the beat.</p>
      <div class="lr-xlink"><span class="ic">${cwIc('eye',{size:15,sw:1.8})}</span>
        <span class="bt"><span class="nm">Show vs. Tell Playground <span class="cw-rail oneshot">one-shot</span></span>
          <span class="bl">Opens prefilled from this chapter. It arrives as a <b>draft</b> — nothing commits until you commit it there.</span>
          <span class="lr-xpre"><span class="k">beat:</span> &ldquo;She hadn\u2019t trusted him since the funeral.&rdquo;
<span class="k">position:</span> hinge <span class="k">· from:</span> Learner ch. 03 · drill 2
<span class="k">must survive:</span> the distrust is old and funeral-rooted</span>
          <button class="lr-xbtn" data-act="launch"${o.live?'':' disabled title="Launch is live in the flow demo (§1)"'}>${cwIc('branch',{size:12,sw:1.8})} Launch prefilled</button></span></div>
    </div>`;

  const vBring=()=>{
    const list=cands();
    return `<div class="lr-chead"><span class="lr-kick">Bring to the room</span>
      <h3>What the room gets</h3>
      <p class="lr-one">Everything else stays in the Learner. Pick what Jill should actually be working from — this rides <b>exactly one turn</b>, like any other one-shot artifact.</p></div>
    ${list.map(c=>`<button class="lr-cand${S.sel.has(c.id)?' sel':''}" data-cand="${c.id}"><span class="bx">${cwIc('check',{size:10,sw:3})}</span>
      <span class="bt"><span class="nm">${c.nm} <span class="lr-kind">${c.kind}</span></span><span class="tx">${cwEsc(c.tx)}</span></span></button>`).join('')}
    ${list.length<3?`<p class="lr-empty" style="margin-top:8px">Flag an observation in <b>Inspect</b>, or write something in <b>Drill 1</b>, and it shows up here as a candidate. An empty Learner session is a perfectly good session.</p>`:''}
    <div class="cw-field"><div class="cw-flabel">A question for the room <span class="src">optional</span></div>
      <input class="cw-in lr-qn" placeholder="e.g. is the funeral line a bridge or the destination?" value="${cwEsc(S.question)}"></div>
    <div class="lr-payload"><div class="cap"><span>What commits</span><span class="ceil"></span></div><div class="lr-pl"></div><div class="lr-meter"><i style="width:0"></i></div></div>`;
  };

  const VIEWS={learn:vLearn,inspect:vInspect,practice:vPractice,bring:vBring};
  const TABS=[['learn','Learn','concept, layered'],['inspect','Inspect','this passage'],['practice','Practice','bounded drills'],['bring','Bring','to the room']];

  const renderTabs=()=>{
    tabs.innerHTML=TABS.map(([k,n,s])=>{
      const badge = k==='bring' && S.sel.size ? `<span class="b">${S.sel.size}</span>` : (k==='inspect'&&S.flagged.size?`<span class="b">${S.flagged.size}</span>`:'');
      return `<button class="lr-tab${S.mode===k?' on':''}" data-mode="${k}"><span class="n">${n}${badge}</span><span class="s">${s}</span></button>`;
    }).join('');
  };
  const renderPayload=()=>{
    const pl=root.querySelector('.lr-pl'); if(!pl) return;
    const ceil=root.querySelector('.ceil'), meter=root.querySelector('.lr-meter');
    const map={}; cands().forEach(c=>map[c.id]=c);
    const picked=[...S.sel].filter(id=>map[id]);
    if(!picked.length && !S.question.trim()){
      pl.innerHTML='<span class="none">nothing selected — bringing stays off</span>'; ceil.textContent='';
      meter.classList.remove('over'); meter.firstElementChild.style.width='0'; commit.disabled=true; return;
    }
    let lines=['<span class="k">chapter:</span> 03 · scene, summary, show, and tell (pack v0.2)'];
    let plain='chapter: 03 scene, summary, show, and tell';
    picked.forEach(id=>{ const c=map[id]; lines.push(`<span class="d">·</span> <span class="k">${c.kind}:</span> ${cwEsc(c.tx)}`); plain+=' '+c.kind+' '+c.tx; });
    if(S.question.trim()){ lines.push(`<span class="k">question:</span> ${cwEsc(S.question.trim())}`); plain+=' '+S.question; }
    pl.innerHTML=lines.join('\n');
    const n=plain.length, over=n>LR_CEIL;
    ceil.textContent=`${n} / ${LR_CEIL} chars`; ceil.classList.toggle('over',over);
    meter.classList.toggle('over',over); meter.firstElementChild.style.width=Math.min(100,n/LR_CEIL*100)+'%';
    commit.disabled=!o.live;
    if(!o.live) commit.title='Bringing is live in the flow demo (§1)';
  };
  const renderFoot=()=>{
    const n=S.sel.size+(S.question.trim()?1:0);
    root.querySelector('.cw-count').textContent = n?`${n} to bring · `:'';
    if(S.mode!=='bring'){ commit.disabled=!o.live||!n; if(!o.live) commit.title='Bringing is live in the flow demo (§1)'; }
  };
  const render=()=>{ renderTabs(); view.innerHTML=VIEWS[S.mode](); renderPayload(); renderFoot(); };

  tabs.addEventListener('click',e=>{ const b=e.target.closest('[data-mode]'); if(!b) return; S.mode=b.dataset.mode; render(); });
  view.addEventListener('click',e=>{
    const lay=e.target.closest('.lr-layh');
    if(lay){ const k=lay.parentElement.dataset.lay; S.layers.has(k)?S.layers.delete(k):S.layers.add(k); lay.parentElement.classList.toggle('open'); return; }
    const sen=e.target.closest('[data-sen]');
    if(sen){ const i=+sen.dataset.sen; S.selSen=(S.selSen===i?null:i); render(); return; }
    const act=(e.target.closest('[data-act]')||{}).dataset;
    if(!act) { const c=e.target.closest('[data-cand]');
      if(c){ const id=c.dataset.cand; S.sel.has(id)?S.sel.delete(id):S.sel.add(id); render(); }
      return; }
    if(act.act==='flag'&&S.selSen!==null){ S.flagged.has(S.selSen)?(S.flagged.delete(S.selSen),S.sel.delete('obs-'+S.selSen)):S.flagged.add(S.selSen); render(); return; }
    if(act.act==='ask'){ const b=e.target.closest('.lr-askb'); if(b.classList.contains('busy')) return;
      b.classList.add('busy'); b.textContent='One model call…';
      setTimeout(()=>{ S.gen=true; render(); },900); return; }
    if(act.act==='check'){ const b=e.target.closest('[data-act="check"]'); if(b.classList.contains('busy')) return;
      const ta=view.querySelector('.lr-att'); S.attempt=ta?ta.value:S.attempt;
      b.classList.add('busy'); b.textContent='Reading it against the rubric…';
      setTimeout(()=>{ S.feedback=true; render(); },1000); return; }
    if(act.act==='launch'&&o.onLaunch){ o.onLaunch({attempt:S.attempt}); return; }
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
function mountLearnerFlow(id){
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
    <div class="cw-hint">Click <b>Widgets</b> — or Jill\u2019s chip below her message</div>`;
  const thread=host.querySelector('.cw-thread');
  const add=(who,html)=>{
    const m=document.createElement('div'); m.className='cw-msg '+who;
    m.innerHTML=(who==='jill'?`<div class="cw-who"><span class="dot"></span>Jill · persona</div>`:`<div class="cw-who">You</div>`)+`<div class="cw-body">${html}</div>`;
    thread.appendChild(m); thread.scrollTop=thread.scrollHeight; return m;
  };
  const open=opts=> cwOpen(buildLearnerPanel(Object.assign({live:true,onCommit:commitDraft,onLaunch:launchSvt},opts)));
  const openBrowser=()=> cwOpen(buildWidgetBrowser(w=>{ if(w.id==='learncraft') open({}); },true,['learncraft']),true);

  function launchSvt(){
    if(typeof buildSvtPanel!=='function') return;
    cwOpen(buildSvtPanel({live:true,banner:'learner',pos:2,onCommit:()=>{ cwClose(); add('you','Ran the funeral line at five distances from the drill — keeping the hinge version.'); }}));
  }

  function commitDraft(d){
    cwClose();
    const n=d.items.length+(d.question?1:0);
    const m=add('you',`Read ch. 03 — <span class="cw-q">scene, summary, show and tell</span>. Bringing back ${n} thing${n===1?'':'s'} I want you working from.`);
    const wrap=document.createElement('div'); wrap.className='cw-chipwrap';
    const chip=document.createElement('button'); chip.className='cw-chip';
    chip.innerHTML=`${cwIc('book',{size:13,sw:1.8})} Learner · ch. 03 <span class="m">${n} brought · re-open</span>`;
    chip.title='Presentation-only — the model never sees this chip';
    chip.addEventListener('click',()=> open(Object.assign({mode:'bring',banner:'clone'},d.state)));
    wrap.appendChild(chip); m.appendChild(wrap); thread.scrollTop=thread.scrollHeight;
    const t=document.createElement('div'); t.className='cw-msg jill';
    t.innerHTML=`<div class="cw-who"><span class="dot"></span>Jill · persona</div><div class="cw-typing"><i></i><i></i><i></i></div>`;
    setTimeout(()=>{ thread.appendChild(t); thread.scrollTop=thread.scrollHeight; },500);
    setTimeout(()=>{
      const obs=d.items.find(i=>i.kind==='observation'), att=d.items.find(i=>i.kind==='exercise');
      let r='Good — that\u2019s a frame I can work inside. ';
      if(obs) r+='Your flag is the right one: the funeral line is the chapter\u2019s destination and it\u2019s being paid for at bridge rates. ';
      if(att) r+='And your compression already proves you can do it — the spare key is doing what four sentences were doing. ';
      if(d.question) r+=`On your question — <i>${cwEsc(d.question)}</i> — I\u2019d say destination, and I\u2019d argue for it. `;
      r+='Want me to take the page again with the two budgets swapped?';
      t.querySelector('.cw-typing').outerHTML=`<div class="cw-body">${r}</div>`;
      thread.scrollTop=thread.scrollHeight;
    },2100);
  }

  add('you','My editor says chapter three is <span class="cw-q">\u201Call summary\u201D</span>. I don\u2019t know whether that\u2019s a real problem or just her taste.');
  const j=add('jill','It\u2019s a real distinction — just not the one she named. Summary isn\u2019t a fault, and about half of what she\u2019s reading as summary is actually <span class="cw-q">told scene</span>, which is a different repair. There\u2019s a chapter on exactly this, and I can load your kitchen page into it. Read it first; bring back only what you want me working from.');
  const reco=document.createElement('button'); reco.className='cw-reco';
  reco.innerHTML=`${cwIc('book',{size:13,sw:1.8})} Learner — The Storytelling Craft <span class="m">ch. 03 · your passage loaded</span>`;
  reco.addEventListener('click',()=> open({banner:'seed'}));
  j.querySelector('.cw-body').appendChild(reco);
  host.querySelector('.cw-wbtn').addEventListener('click',openBrowser);
  return {open,openBrowser};
}

function mountLearnerFrame(id,opts){
  document.getElementById(id).appendChild(buildLearnerPanel(Object.assign({live:false},opts)));
}
