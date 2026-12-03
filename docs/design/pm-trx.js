/* Topic Relationship Explorer — Spread 08 logic. Needs icons.js + pm-widgets.js; reuses lr- and cvx- styles. */
const TRX_PASSAGE='He set the mug down where her hand could reach it without asking. She hadn\u2019t trusted him since the funeral. \u201CYou kept the houseplants alive,\u201D he said. She smiled. \u201CSomebody had to.\u201D';
const TRX_CEIL=700;
const TRX_RELS=['names','illuminates','complicates','contradicts','reframes'];
const TRX_POSTURES=[
 {k:'illuminate',n:'Illuminate',s:'the topic reads the passage',line:'The gentlest posture, and the default. Contacts say what the frame sees in these lines. Expect names and illuminates.'},
 {k:'test',n:'Test',s:'the passage reads the topic',line:'The evidence runs the other way: the scene becomes a check on the theory. Use it when you suspect the frame, not the writing. Expect contradicts.'},
 {k:'collide',n:'Collide',s:'neither yields',line:'Contacts staged as arguments — what the frame insists on, what the passage refuses. The most model-dependent posture, and the one the distortion block earns its keep in.'}];
const TRX_TOPICS={
 jung:{k:'jung',label:'Jung \u2014 persona, shadow, individuation',chip:'Jung',
  reading:{g:'canonical',t:'For this passage Jung is alive at one seam: the persona \u2014 the face assembled for company \u2014 and what wearing one costs in a room where grief is still resident. The rest of the apparatus can stay in the bag.'},
  contacts:[
   {id:'j1',concept:'the persona',rel:'names',g:'canonical',span:'She smiled.',
    reading:'Jung\u2019s persona is precisely a smile that is put on rather than felt \u2014 the mask assembled for company. The passage performs the concept without knowing it; the two words are the whole theory in miniature.'},
   {id:'j2',concept:'projection',rel:'complicates',g:'canonical',span:'She hadn\u2019t trusted him since the funeral.',
    reading:'What she cannot yet hold about the loss may be assigned to him to carry. Jung would ask what, exactly, he has been made custodian of \u2014 a harder question than whether the distrust is fair.'},
   {id:'j3',concept:'ritual & vessel',rel:'illuminates',g:'extrapolated',span:'He set the mug down where her hand could reach it without asking.',
    reading:'Care enacted as ritual: the offered vessel as a container for what can\u2019t be said. This extends Jung rather than quoting him \u2014 the symbol-reading is his habit of mind, not his text, and the tag says so.'},
   {id:'j4',concept:'individuation',rel:'reframes',g:'contested',span:'\u201CSomebody had to.\u201D',
    reading:'Duty language standing guard over the self. Read this way the line is where her individuation stalls \u2014 the task done instead of the grief met. Jungians would argue about this reading; that is what the tag means.'}],
  distort:[
   {id:'jd1',t:'Jung reads inward; this scene runs between two people. A strictly Jungian pass privatises her distrust into her own psyche and lets him off the page \u2014 while the passage keeps insisting on the mug, the room, the other person.'},
   {id:'jd2',t:'The vocabulary is heavier than the prose. Import the frame, not the words \u2014 one \u201Cshadow\u201D named on this page would break the register the chapter has been keeping.'}],
  question:'If the smile is persona, who is it for \u2014 him, or herself? The passage doesn\u2019t decide. Does the chapter need to?',
  further:['Winnicott \u2014 the capacity to be alone','ritual & liminality (van Gennep)','attachment & bereavement (Bowlby)'],
  ask:{q:'Would Jung read the mug as his gesture, or theirs?',cite:'cites contact 3',
   a:'Neither, quite \u2014 he would read it as the relationship\u2019s. The mug is placed <i>where her hand could reach it without asking</i>: contact 3\u2019s vessel, offered into shared space rather than handed across it. The gesture belongs to the marriage\u2019s old choreography; what has changed is whether she will still step into it. Which is why the untouched mug, if you keep it untouched, is doing psychological work.'}},
 grief:{k:'grief',label:'accepted grief psychology',chip:'grief psychology',
  reading:{g:'canonical',t:'This passage sits closer to continuing-bonds and task-centred models than to the stage model most readers will bring to it. Its grief is chronic, practical and relational \u2014 which the literature now describes better than the folklore does.'},
  contacts:[
   {id:'g1',concept:'the five-stage model',rel:'contradicts',g:'contested',span:'She hadn\u2019t trusted him since the funeral.',
    reading:'Eleven months of flat line, not a sequence with an exit. The stage model is culturally accepted and empirically thin \u2014 the tag is doing real work here \u2014 and the passage quietly refutes its shape.'},
   {id:'g2',concept:'continuing bonds',rel:'names',g:'canonical',span:'\u201CYou kept the houseplants alive,\u201D he said.',
    reading:'The dead persist as obligations to living things. The houseplants are the bond, maintained \u2014 the line names the theory more precisely than the theory names itself.'},
   {id:'g3',concept:'instrumental grieving',rel:'illuminates',g:'canonical',span:'\u201CSomebody had to.\u201D',
    reading:'Task-shaped mourning \u2014 doing instead of expressing. Read this way the line is her grieving style, not a deflection from grief; the difference decides whether the chapter treats her as avoidant.'},
   {id:'g4',concept:'disenfranchised grief',rel:'complicates',g:'extrapolated',span:'He set the mug down where her hand could reach it without asking.',
    reading:'His loss has no standing in this room \u2014 caretaking is the only channel it is allowed. The concept usually covers socially unrecognised mourners; extending it to him inside the scene is a reading, and tagged as one.'}],
  distort:[
   {id:'gd1',t:'A clinical frame wants to diagnose. The moment a character \u201Chas\u201D a grieving style, the prose starts treating her as a case \u2014 the frame is for the writer\u2019s understanding, never for the page\u2019s vocabulary.'}],
  question:'Whose grief is this scene actually about? The psychology reads her; the choreography is all his.',
  further:['dual process model (Stroebe & Schut)','Worden\u2019s four tasks','disenfranchised grief (Doka)'],
  ask:{q:'Is \u201CSomebody had to\u201D avoidance?',cite:'cites contact 3',
   a:'The task literature would say no \u2014 contact 3\u2019s instrumental style is a way of grieving, not a way around it. Avoidance would be the houseplants dead.'}},
 thin:{k:'thin',label:'my grandmother\u2019s theory of weather',chip:'grandmother\u2019s weather'}
};
const TRX_WITHHELD={concept:'the anima',rel:'illuminates',span:'She turned the mug in her hands.',why:'span not found verbatim in the passage \u2014 card withheld · slot 3 of 5 · the claim had no address'};
const trxStrip=s=>s.replace(/<[^>]+>/g,'');

function buildTrxPanel(o){
  o=Object.assign({state:'input',topic:'jung',mode:'dossier',posture:'illuminate',scope:'whole',banner:null,withheld:false,
    flagged:[],dAcc:[],selSpan:null,askQ:'',asked:false,askKept:false,question:'',sel:[],live:true,onCommit:null},o);
  const S={state:o.state,topic:o.topic,mode:o.mode,posture:o.posture,scope:o.scope,flagged:new Set(o.flagged),dAcc:new Set(o.dAcc),
    selSpan:o.selSpan,askQ:o.askQ,asked:o.asked,askKept:o.askKept,question:o.question,sel:new Set(o.sel)};
  const root=document.createElement('div'); root.className='cw-panel trx-wide';
  if(o.live) root.appendChild(cwXBtn());
  root.insertAdjacentHTML('beforeend',`
    <div class="cw-eyebrow">Widget <span class="cw-rail oneshot">one-shot · optional</span> <span class="cw-stag">concept spring</span></div>
    <h2>${cwIc('link',{size:17,sw:1.8})} Topic Relationship Explorer</h2>
    <p class="cw-sub">Name a topic \u2014 a thinker, a framework, a body of knowledge \u2014 and derive its <b>relationship to the passage on the desk</b>: typed points of contact, each anchored to verbatim text and graded by how grounded the reading is, plus where the lens would misread you. Reading the dossier costs the conversation nothing.</p>
    <div class="cw-bslot"></div>
    <div class="trx-seedwrap"></div>
    <div class="trx-refwrap" hidden></div>
    <div class="trx-main" hidden>
      <div class="trx-run"></div>
      <div class="lr-tabs" style="margin-top:11px"></div>
      <div class="lr-view"></div>
      <div class="lr-free">${cwIc('check',{size:13,sw:2.2})}<span><b>Nothing here is in the conversation.</b> Deriving, tracing and asking are local \u2014 the room learns only what you deliberately bring.</span></div>
    </div>
    <div class="cw-foot">
      <span class="cw-fnote"><span class="cw-count"></span>Bringing is optional \u2014 a dossier read and left behind is a good session.</span>
      ${o.live?'<button class="cw-btn ghost trx-cancel">Close</button>':''}
      <button class="cw-btn primary trx-commit" disabled>${o.banner==='clone'?'Bring again as new turn':'Bring to the room'}</button>
    </div>`);
  const bslot=root.querySelector('.cw-bslot');
  if(o.banner==='seed') bslot.innerHTML=`<div class="cw-banner seed">${cwIc('sparkle',{size:13,sw:1.8})}<span><b>Recommended and prefilled by Jill.</b> She proposed the topic and the posture \u2014 she cannot derive, flag or bring for you. Choosing what the frame is allowed to say about your scene is the point.</span></div>`;
  if(o.banner==='clone') bslot.innerHTML=`<div class="cw-banner clone">${cwIc('refresh',{size:13,sw:1.8})}<span><b>Re-opened from a committed turn.</b> The dossier came back with its state \u2014 flags, cautions, the exchange. Spans were re-verified against the passage on hydrate; bringing again creates a <b>new</b> turn at the head.</span></div>`;

  const seed=root.querySelector('.trx-seedwrap'), refw=root.querySelector('.trx-refwrap'), main=root.querySelector('.trx-main'),
        run=root.querySelector('.trx-run'), tabs=root.querySelector('.lr-tabs'), view=root.querySelector('.lr-view'),
        commit=root.querySelector('.trx-commit');
  const T=()=>TRX_TOPICS[S.topic];

  /* ---------- seed ---------- */
  const renderSeed=()=>{
    const p=TRX_POSTURES.find(x=>x.k===S.posture);
    seed.innerHTML=`<div class="cvx-body" style="margin-top:13px">
      <div class="l">
        <div class="cw-field" style="margin-top:0"><div class="cw-flabel">Topic <span class="src">free text \u2014 the widest input any widget takes</span></div>
          <input class="cw-in trx-topic" value="${cwEsc(S.state==='refused'?TRX_TOPICS.thin.label:(S.topic==='thin'?TRX_TOPICS.thin.label:T().label))}" placeholder="a thinker · a framework · a tradition · a discipline">
          <div class="trx-recent"><span class="cap">try</span><button class="trx-rc" data-rc="jung">Jung</button><button class="trx-rc" data-rc="grief">accepted grief psychology</button><button class="trx-rc dis" title="Not authored in this spread \u2014 the real widget takes any topic">Heschel on the prophets</button></div></div>
        <div class="cw-field"><div class="cw-flabel">Posture \u2014 how topic and passage meet</div>
          <div class="cvx-steps">${TRX_POSTURES.map(x=>`<button class="cvx-step${x.k===S.posture?' on':''}" data-post="${x.k}"><span class="n">${x.n}</span><span class="s">${x.s}</span></button>`).join('')}</div>
          <p class="cvx-line">${p.line}</p></div>
      </div>
      <div class="r">
        <div class="cw-field" style="margin-top:0"><div class="cw-flabel">Passage <span class="cvx-src">from excerpt · kitchen scene</span> <span class="cvx-pov">POV: close third · his</span></div>
          <div class="cw-ctx">${cwEsc(TRX_PASSAGE)}</div>
          <div class="cvx-opts" style="margin-top:8px"><button class="cvx-opt${S.scope==='whole'?' on':''}" data-scope="whole">whole passage</button><button class="cvx-opt${S.scope==='sub'?' on':''}" data-scope="sub">sub-excerpt</button></div>
          <p class="cvx-line" style="font-style:normal;font-size:10.5px;color:var(--faint)">${S.scope==='sub'?'Select the span on the desk first \u2014 contacts must then quote from inside it. The evidence field narrows with the scope; the topic doesn\u2019t.':'Every contact must quote this text verbatim \u2014 the span check is what anchors a wide-open topic to your actual sentences.'}</p></div>
      </div></div>
    <button class="cw-gen">${cwIc('sparkle',{size:14,sw:1.8})} Derive the relationship</button>
    <div class="cw-seam">deterministic scaffold · one model call returns one ordered dossier · ask costs a small call · browsing costs nothing</div>`;
  };
  seed.addEventListener('click',e=>{
    const ps=e.target.closest('[data-post]'); if(ps){ S.posture=ps.dataset.post; renderSeed(); return; }
    const sc=e.target.closest('[data-scope]'); if(sc){ S.scope=sc.dataset.scope; renderSeed(); return; }
    const rc=e.target.closest('[data-rc]'); if(rc){ seed.querySelector('.trx-topic').value=TRX_TOPICS[rc.dataset.rc].label; return; }
    const g=e.target.closest('.cw-gen');
    if(g&&!g.classList.contains('busy')){
      const v=(seed.querySelector('.trx-topic').value||'').toLowerCase();
      g.classList.add('busy'); g.innerHTML='One model call \u2014 the dossier arrives block by block\u2026';
      setTimeout(()=>{
        g.classList.remove('busy');
        if(/weather|grandmother/.test(v)){ S.state='refused'; }
        else { S.topic=/grief|psycholog/.test(v)?'grief':'jung'; S.state='dossier'; S.mode='dossier'; }
        render();
      },1000);
    }
  });

  /* ---------- refusal ---------- */
  const renderRef=()=>{
    refw.innerHTML=`<div class="trx-ref">
      <div class="gh"><span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · block 1 of 5 · the dossier stopped itself</span><span class="trx-g none">grounding: none</span></div>
      <p><b>No contacts were derived.</b> \u201C${cwEsc(TRX_TOPICS.thin.label)}\u201D isn\u2019t grounded in a shared body of thought \u2014 there is no canon to be canonical about, so points of contact would be improvisation dressed as scholarship.</p>
      <p>Two honest ways forward: <b>hand over the material</b> \u2014 paste a paragraph of it and it will be read alongside the passage, labelled as <i>yours</i> rather than as canon \u2014 or take a nearby topic that is groundable:</p>
      <div class="trx-recent"><button class="trx-rc" data-rc2="weather as omen in fiction">weather as omen in fiction</button><button class="trx-rc" data-rc2="folk knowledge as craft material">folk knowledge &amp; superstition as craft material</button></div></div>`;
  };
  refw.addEventListener('click',e=>{ const b=e.target.closest('[data-rc2]'); if(b) seed.querySelector('.trx-topic').value=b.dataset.rc2; });

  /* ---------- candidates ---------- */
  const cands=()=>{
    const t=T(), a=[{id:'reading',kind:'frame',nm:'The reading',tx:t.reading.t}];
    t.contacts.filter(c=>S.flagged.has(c.id)).forEach(c=>a.push({id:'c-'+c.id,kind:'contact',nm:'Contact · '+c.concept,tx:`\u201C${c.span}\u201D \u2014 ${c.rel} [${c.g}] \u2014 ${c.reading}`}));
    t.distort.filter(d=>S.dAcc.has(d.id)).forEach(d=>a.push({id:'d-'+d.id,kind:'caution',nm:'Distortion · carried as caution',tx:d.t}));
    a.push({id:'dq',kind:'question',nm:'The dossier\u2019s question',tx:t.question});
    if(S.asked&&S.askKept) a.push({id:'ask',kind:'exchange',nm:'Ask · the exchange',tx:(S.askQ||t.ask.q)+' \u2014 '+trxStrip(t.ask.a)});
    return a;
  };

  /* ---------- views ---------- */
  const conCard=c=>`<div class="trx-con" data-con="${c.id}">
    <div class="hd"><span class="cn">${c.concept}</span><span class="trx-rel ${c.rel}">${c.rel}</span><span class="trx-g ${c.g}">${c.g}</span><span class="trx-chk">${cwIc('check',{size:9,sw:3})} span verified</span></div>
    <span class="sp">${cwEsc(c.span)}</span>
    <p class="rd">${c.reading}</p>
    <div class="ft"><button class="lr-flag${S.flagged.has(c.id)?' on':''}" data-flag="${c.id}">${cwIc('pin',{size:12,sw:1.8})} ${S.flagged.has(c.id)?'Flagged to bring':'Flag for the room'}</button></div></div>`;
  const withCard=()=>`<div class="trx-with">
    <div class="hd"><span class="cn">${TRX_WITHHELD.concept}</span><span class="trx-rel ${TRX_WITHHELD.rel}">${TRX_WITHHELD.rel}</span></div>
    <span class="sp">${cwEsc(TRX_WITHHELD.span)}</span>
    <span class="why">${cwIc('x',{size:9,sw:2.6})} ${TRX_WITHHELD.why}</span></div>`;
  const disRow=d=>`<div class="trx-dis"><span class="tx">${d.t}</span><button class="lr-flag${S.dAcc.has(d.id)?' on':''}" data-dis="${d.id}">${cwIc('pin',{size:12,sw:1.8})} ${S.dAcc.has(d.id)?'Flagged':'Flag as caution'}</button></div>`;

  const vDossier=()=>{
    const t=T(); const cards=t.contacts.map(conCard);
    if(o.withheld) cards.splice(2,0,withCard());
    return `<div class="lr-chead"><span class="lr-kick">Dossier · ${S.posture} posture</span>
      <h3>${cwEsc(t.label)}</h3>
      <p class="lr-one">${t.reading.t}</p>
      <span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · one call · grounding declared per block</span> <span class="trx-g ${t.reading.g}">${t.reading.g}</span></div>
    <div class="cw-mgh" style="margin-top:14px"><span class="t">Points of contact</span><hr><span class="t" style="color:var(--faint);letter-spacing:.06em">${t.contacts.length} returned${o.withheld?' · 1 withheld':''} · order as generated · none ranked</span></div>
    ${cards.join('')}
    <div class="trx-dish">${cwIc('scale',{size:13,sw:1.8})} Where the lens distorts <span class="lr-src gen" style="text-transform:none;letter-spacing:.02em;font-weight:400">required block \u2014 a dossier without one fails validation</span></div>
    ${t.distort.map(disRow).join('')}
    <div class="lr-gen" style="margin-top:13px"><div class="gh"><span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · the dossier\u2019s question</span><span class="cw-stag">a frame, not a verdict</span></div><p style="font-style:italic">${t.question}</p></div>
    <div class="trx-fur"><span class="cap">further</span>${t.further.map(f=>`<span class="trx-rc dis" title="a suggestion for a new run \u2014 never a link that generates on click">${f}</span>`).join('')}</div>`;
  };

  const traceHtml=()=>{
    const t=T(); let segs=[],pos=0;
    t.contacts.map(c=>({c,i:TRX_PASSAGE.indexOf(c.span)})).filter(m=>m.i>=0).sort((a,b)=>a.i-b.i).forEach(m=>{
      if(m.i>pos) segs.push(cwEsc(TRX_PASSAGE.slice(pos,m.i)));
      segs.push(`<span class="trx-span ${m.c.rel}${S.selSpan===m.c.id?' on':''}" data-span="${m.c.id}">${cwEsc(m.c.span)}</span>`);
      pos=m.i+m.c.span.length;
    });
    if(pos<TRX_PASSAGE.length) segs.push(cwEsc(TRX_PASSAGE.slice(pos)));
    return segs.join('');
  };
  const vTrace=()=>{
    const t=T(), c=S.selSpan?t.contacts.find(x=>x.id===S.selSpan):null;
    return `<div class="lr-chead"><span class="lr-kick">Trace · contacts on the passage</span>
      <h3>Where the topic actually touches</h3>
      <p class="lr-one">Each card\u2019s span, drawn on the passage itself. <b>That a contact points at real text is checked; what it says about the text is generated.</b> Click a span for its reading.</p></div>
    <div class="lr-legend">${TRX_RELS.map(r=>`<span class="lr-lg trx-lg ${r}"><i></i>${r}</span>`).join('')}<span class="lr-src det" style="margin-left:auto">${cwIc('bars',{size:10,sw:2})} spans verified · deterministic</span></div>
    <div class="lr-pass">${traceHtml()}</div>
    <div class="lr-det">${c?`<div class="dh"><span style="font-size:12.5px;font-weight:650;color:var(--text)">${c.concept}</span><span class="trx-rel ${c.rel}">${c.rel}</span><span class="trx-g ${c.g}">${c.g}</span><span class="lr-src det">span verified</span></div>
      <p class="why">verbatim match · ${c.span.length} chars · slot ${t.contacts.indexOf(c)+1} of ${t.contacts.length}</p>
      <p class="q">${c.reading}</p>
      <button class="lr-flag${S.flagged.has(c.id)?' on':''}" data-flag="${c.id}">${cwIc('pin',{size:12,sw:1.8})} ${S.flagged.has(c.id)?'Flagged to bring':'Flag for the room'}</button>`
      :'<p class="none">Select a highlighted span above.</p>'}</div>
    <p class="lr-honest"><b>Why the check matters:</b> the model may be wrong about ${cwEsc(t.chip)} \u2014 grounding tags carry that risk visibly. It is not allowed to be wrong about what the passage says: a claim without a verbatim address was withheld before this screen rendered.</p>`;
  };

  const vAsk=()=>{
    const t=T();
    return `<div class="lr-chead"><span class="lr-kick">Ask · bounded follow-up</span>
      <h3>One question at the seam</h3>
      <p class="lr-one">A follow-up runs against the dossier and the passage \u2014 one small call, one bounded answer that must <b>cite a contact by number or decline</b>. The exchange stays local unless you flag it.</p></div>
    <div class="lr-ex"><div class="eh"><span class="t">Your question</span><span class="lr-src det">${cwIc('bars',{size:10,sw:2})} scoped to dossier + passage · nothing else</span></div>
      <input class="cw-in trx-askq" placeholder="e.g. ${cwEsc(t.ask.q)}" value="${cwEsc(S.askQ)}">
      <button class="lr-xbtn" data-act="ask" style="margin-top:10px">${cwIc('sparkle',{size:12,sw:1.8})} Ask the seam \u2014 one small call</button>
      ${S.asked?`<div class="lr-gen"><div class="gh"><span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · ${t.ask.cite}</span></div><p>${t.ask.a}</p>
        <button class="lr-flag${S.askKept?' on':''}" data-act="askflag" style="margin-top:9px">${cwIc('pin',{size:12,sw:1.8})} ${S.askKept?'Exchange flagged to bring':'Flag this exchange'}</button></div>`:''}</div>
    <p class="lr-honest"><b>Bounds:</b> one question in flight · answer \u2264 600 chars · must cite a contact or say it can\u2019t · thrown away with the session unless flagged. This is deliberately not a chat \u2014 the room is the chat.</p>`;
  };

  const vBring=()=>{
    const list=cands();
    return `<div class="lr-chead"><span class="lr-kick">Bring to the room</span>
      <h3>What the room gets</h3>
      <p class="lr-one">The dossier stays here. Pick what Jill should actually work from \u2014 it rides <b>exactly one turn</b>, like any other one-shot artifact.</p></div>
    ${list.map(c=>`<button class="lr-cand${S.sel.has(c.id)?' sel':''}" data-cand="${c.id}"><span class="bx">${cwIc('check',{size:10,sw:3})}</span>
      <span class="bt"><span class="nm">${c.nm} <span class="lr-kind">${c.kind}</span></span><span class="tx">${cwEsc(c.tx)}</span></span></button>`).join('')}
    ${list.length<3?`<p class="lr-empty" style="margin-top:8px">Flag a contact in <b>Dossier</b> or <b>Trace</b>, or a distortion as a caution, and it shows up here as a candidate.</p>`:''}
    <div class="cw-field"><div class="cw-flabel">A question for the room <span class="src">optional · yours, not the dossier\u2019s</span></div>
      <input class="cw-in trx-qn" placeholder="e.g. can we keep the persona reading without the word ever appearing?" value="${cwEsc(S.question)}"></div>
    <div class="lr-payload"><div class="cap"><span>What commits</span><span class="ceil"></span></div><div class="lr-pl"></div><div class="lr-meter"><i style="width:0"></i></div></div>`;
  };

  const VIEWS={dossier:vDossier,trace:vTrace,ask:vAsk,bring:vBring};
  const TABS=[['dossier','Dossier','the relationship, typed'],['trace','Trace','contacts on the passage'],['ask','Ask','one bounded follow-up'],['bring','Bring','to the room']];
  const renderTabs=()=>{
    tabs.innerHTML=TABS.map(([k,n,s])=>{
      const flags=S.flagged.size+S.dAcc.size;
      const badge = k==='bring'&&S.sel.size?`<span class="b">${S.sel.size}</span>` : (k==='dossier'&&flags?`<span class="b">${flags}</span>`:'');
      return `<button class="lr-tab${S.mode===k?' on':''}" data-mode="${k}"><span class="n">${n}${badge}</span><span class="s">${s}</span></button>`;
    }).join('');
  };
  const renderRun=()=>{
    run.innerHTML=`<span class="tp">${cwEsc(T().label)}</span><span class="mono">posture: ${S.posture}</span><span class="mono">scope: ${S.scope==='whole'?'whole passage':'sub-excerpt'}</span><span class="lr-src gen">generated · one call</span><button class="cw-btn ghost trx-redo">${cwIc('refresh',{size:11,sw:1.8})} Re-derive</button>`;
  };
  const renderPayload=()=>{
    const pl=root.querySelector('.lr-pl'); if(!pl) return;
    const ceil=root.querySelector('.ceil'), meter=root.querySelector('.lr-meter');
    const map={}; cands().forEach(c=>map[c.id]=c);
    const picked=[...S.sel].filter(id=>map[id]);
    if(!picked.length&&!S.question.trim()){
      pl.innerHTML='<span class="none">nothing selected \u2014 bringing stays off, and the dossier is thrown away</span>'; ceil.textContent='';
      meter.classList.remove('over'); meter.firstElementChild.style.width='0'; commit.disabled=true; return;
    }
    let lines=[`<span class="k">topic:</span> ${cwEsc(T().label)}`,`<span class="k">posture:</span> ${S.posture} · spans verified against the passage`];
    let plain=T().label+' '+S.posture;
    picked.forEach(id=>{ const c=map[id]; lines.push(`<span class="d">·</span> <span class="k">${c.kind}:</span> ${cwEsc(c.tx)}`); plain+=' '+c.kind+' '+c.tx; });
    if(S.question.trim()){ lines.push(`<span class="k">question:</span> ${cwEsc(S.question.trim())}`); plain+=' '+S.question; }
    pl.innerHTML=lines.join('\n');
    const n=plain.length, over=n>TRX_CEIL;
    ceil.textContent=`${n} / ${TRX_CEIL} chars`; ceil.classList.toggle('over',over);
    meter.classList.toggle('over',over); meter.firstElementChild.style.width=Math.min(100,n/TRX_CEIL*100)+'%';
    commit.disabled=!o.live;
    if(!o.live) commit.title='Bringing is live in the flow demo (§1)';
  };
  const renderFoot=()=>{
    const n=S.sel.size+(S.question.trim()?1:0);
    root.querySelector('.cw-count').textContent=(S.state==='dossier'&&n)?`${n} to bring · `:'';
    if(S.mode!=='bring'||S.state!=='dossier'){ commit.disabled=!o.live||!n||S.state!=='dossier'; if(!o.live) commit.title='Bringing is live in the flow demo (§1)'; }
  };
  const render=()=>{
    seed.hidden=S.state==='dossier'; refw.hidden=S.state!=='refused'; main.hidden=S.state!=='dossier';
    if(S.state!=='dossier') renderSeed();
    if(S.state==='refused') renderRef();
    if(S.state==='dossier'){ renderRun(); renderTabs(); view.innerHTML=VIEWS[S.mode](); renderPayload(); }
    renderFoot();
  };

  run.addEventListener('click',e=>{ if(e.target.closest('.trx-redo')){ S.state='input'; render(); } });
  tabs.addEventListener('click',e=>{ const b=e.target.closest('[data-mode]'); if(b){ S.mode=b.dataset.mode; render(); } });
  view.addEventListener('click',e=>{
    const f=e.target.closest('[data-flag]');
    if(f){ const id=f.dataset.flag; S.flagged.has(id)?(S.flagged.delete(id),S.sel.delete('c-'+id)):S.flagged.add(id); render(); return; }
    const d=e.target.closest('[data-dis]');
    if(d){ const id=d.dataset.dis; S.dAcc.has(id)?(S.dAcc.delete(id),S.sel.delete('d-'+id)):S.dAcc.add(id); render(); return; }
    const sp=e.target.closest('[data-span]');
    if(sp){ S.selSpan=(S.selSpan===sp.dataset.span?null:sp.dataset.span); render(); return; }
    const actEl=e.target.closest('[data-act]'); const act=actEl?actEl.dataset.act:null;
    if(act==='ask'){ const b=e.target.closest('[data-act="ask"]'); if(b.classList.contains('busy')) return;
      const inp=view.querySelector('.trx-askq'); S.askQ=inp?inp.value:S.askQ;
      b.classList.add('busy'); b.textContent='One small call \u2014 must cite or decline\u2026';
      setTimeout(()=>{ S.asked=true; render(); },900); return; }
    if(act==='askflag'){ S.askKept=!S.askKept; if(!S.askKept) S.sel.delete('ask'); render(); return; }
    const c=e.target.closest('[data-cand]');
    if(c){ const id=c.dataset.cand; S.sel.has(id)?S.sel.delete(id):S.sel.add(id); render(); }
  });
  view.addEventListener('input',e=>{
    if(e.target.classList.contains('trx-askq')) S.askQ=e.target.value;
    if(e.target.classList.contains('trx-qn')){ S.question=e.target.value; renderPayload(); renderFoot(); }
  });
  if(o.live){
    root.querySelector('.trx-cancel').addEventListener('click',cwClose);
    commit.addEventListener('click',()=>{
      const map={}; cands().forEach(c=>map[c.id]=c);
      const items=[...S.sel].filter(id=>map[id]).map(id=>map[id]);
      o.onCommit&&o.onCommit({items,question:S.question.trim(),topic:S.topic,
        state:{state:'dossier',topic:S.topic,posture:S.posture,flagged:[...S.flagged],dAcc:[...S.dAcc],asked:S.asked,askKept:S.askKept,askQ:S.askQ,sel:[...S.sel],question:S.question}});
    });
  }
  render();
  return root;
}

/* ---------- live flow ---------- */
function mountTrxFlow(id){
  const host=document.getElementById(id);
  host.innerHTML=`<div class="cw-thread"></div>
    <div class="cw-composer">
      <div class="cw-cinput">Continue with Jill\u2026</div>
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
    <div class="cw-hint">Click <b>Widgets</b> \u2014 or Jill\u2019s chip below her message</div>`;
  const thread=host.querySelector('.cw-thread');
  const add=(who,html)=>{
    const m=document.createElement('div'); m.className='cw-msg '+who;
    m.innerHTML=(who==='jill'?`<div class="cw-who"><span class="dot"></span>Jill · persona</div>`:`<div class="cw-who">You</div>`)+`<div class="cw-body">${html}</div>`;
    thread.appendChild(m); thread.scrollTop=thread.scrollHeight; return m;
  };
  const open=opts=> cwOpen(buildTrxPanel(Object.assign({live:true,onCommit:commitDraft},opts)));
  const openBrowser=()=> cwOpen(buildWidgetBrowser(w=>{ if(w.id==='trx') open({}); },true,['trx']),true);

  function commitDraft(d){
    cwClose();
    const t=TRX_TOPICS[d.topic], n=d.items.length+(d.question?1:0);
    const m=add('you',`Derived how <span class="cw-q">${cwEsc(t.chip)}</span> relates to the kitchen scene \u2014 bringing back ${n} thing${n===1?'':'s'} I want in the room.`);
    const wrap=document.createElement('div'); wrap.className='cw-chipwrap';
    const chip=document.createElement('button'); chip.className='cw-chip';
    chip.innerHTML=`${cwIc('link',{size:13,sw:1.8})} Topic · ${cwEsc(t.chip)} <span class="m">${n} brought · re-open</span>`;
    chip.title='Presentation-only \u2014 the model never sees this chip';
    chip.addEventListener('click',()=> open(Object.assign({mode:'bring',banner:'clone'},d.state)));
    wrap.appendChild(chip); m.appendChild(wrap); thread.scrollTop=thread.scrollHeight;
    const ty=document.createElement('div'); ty.className='cw-msg jill';
    ty.innerHTML=`<div class="cw-who"><span class="dot"></span>Jill · persona</div><div class="cw-typing"><i></i><i></i><i></i></div>`;
    setTimeout(()=>{ thread.appendChild(ty); thread.scrollTop=thread.scrollHeight; },500);
    setTimeout(()=>{
      const con=d.items.find(i=>i.kind==='contact'), cau=d.items.find(i=>i.kind==='caution'), dq=d.items.find(i=>i.id==='dq');
      let r='Good \u2014 a dossier I can argue with. ';
      if(con) r+=`The flag is the right one: <span class="cw-q">\u201CShe smiled.\u201D</span> as persona is the strongest contact \u2014 the page performs the concept without naming it. `;
      if(cau) r+='And I\u2019ll hold the caution: the frame comes into the room, the vocabulary stays outside it. ';
      if(dq) r+='On the dossier\u2019s question \u2014 who the smile is for \u2014 I\u2019d keep the passage undecided and make the <i>chapter</i> decide. ';
      if(d.question) r+=`On yours \u2014 <i>${cwEsc(d.question)}</i> \u2014 yes, and that\u2019s the discipline: the reading shapes my next pass, the word never lands on the page. `;
      r+='Want me to take the beat again with the persona reading in view?';
      ty.querySelector('.cw-typing').outerHTML=`<div class="cw-body">${r}</div>`;
      thread.scrollTop=thread.scrollHeight;
    },2100);
  }

  add('you','Something in this scene wants a bigger frame than craft notes. I keep thinking about the Jung I read years ago \u2014 how would his ideas even <span class="cw-q">relate</span> to what\u2019s happening in this kitchen?');
  const j=add('jill','That\u2019s a real seam, and it deserves better than me monologuing about archetypes. Let me derive the relationship properly \u2014 typed points of contact between his frame and your actual sentences, each graded by how grounded the reading is, plus where the lens would misread you. Read it first; bring back only what you want me working from.');
  const reco=document.createElement('button'); reco.className='cw-reco';
  reco.innerHTML=`${cwIc('link',{size:13,sw:1.8})} Topic Relationship Explorer <span class="m">prefilled · Jung · illuminate</span>`;
  reco.addEventListener('click',()=> open({banner:'seed'}));
  j.querySelector('.cw-body').appendChild(reco);
  host.querySelector('.cw-wbtn').addEventListener('click',openBrowser);
  return {open,openBrowser};
}

function mountTrxFrame(id,opts){
  document.getElementById(id).appendChild(buildTrxPanel(Object.assign({live:false},opts)));
}
