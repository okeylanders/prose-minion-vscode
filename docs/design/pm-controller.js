/* Prose Controller — spread logic. Needs icons.js + pm-widgets.js + pm-gravity.js (for coexistence). */
const PC_CHAPTERS=[
 {id:'diction',num:'01',name:'Diction & register',lesson:'Word choice sets the passage\u2019s social temperature before anything happens in it.',
  levers:[{id:'register',label:'Register',opts:['plain','conversational','literary','formal'],def:1},
          {id:'lean',label:'Root stock',hint:'gut words vs. borrowed polish',opts:['Anglo-Saxon','mixed','Latinate'],def:1}],
  exLever:'register',
  ex:['He said he was sorry. She looked at the window and didn\u2019t answer.',
      'He said sorry — actually said it out loud. She just kept looking at the window.',
      'He offered the apology like a coin he\u2019d kept warm all day. She studied the window and let it lie.',
      'He tendered his apology. She regarded the window and declined to respond.']},
 {id:'arch',num:'02',name:'Sentence architecture',lesson:'The shape of the sentence is the shape of the thought — what leans on what, and how far a breath has to carry.',
  levers:[{id:'length',label:'Length pattern',opts:['short','varied','long-arcing'],def:1},
          {id:'syntax',label:'Joinery',hint:'and-and-and vs. because-although',opts:['paratactic','mixed','hypotactic'],def:1}],
  exLever:'length',
  ex:['He said sorry. She didn\u2019t turn. The window held her.',
      'He said he was sorry. She didn\u2019t turn — just watched the window while the word sat between them, cooling.',
      'He said he was sorry, and because she did not turn, because the window kept her face for itself, the word had to cross the whole kitchen alone.']},
 {id:'rhythm',num:'03',name:'Rhythm & sound',lesson:'Prose has a pulse. Cadence is where the reader breathes; sound is what their inner ear hums.',
  levers:[{id:'cadence',label:'Cadence',opts:['clipped','balanced','flowing'],def:1},
          {id:'sound',label:'Sound play',hint:'assonance, alliteration, echo',opts:['off','subtle','forward'],def:0}],
  exLever:'cadence',
  ex:['Sorry, he said. She watched glass. Rain came on.',
      'He said he was sorry. She watched the rain arrive against the glass.',
      'He said he was sorry, and she let the rain answer for her, its long sentences running down the glass.']},
 {id:'density',num:'04',name:'Density',lesson:'Every modifier is a loan against the reader\u2019s attention. Decide the budget before you spend it.',
  levers:[{id:'mods',label:'Modifier budget',opts:['spare','measured','lush'],def:1},
          {id:'packing',label:'Lexical packing',hint:'air between the nouns',opts:['airy','mixed','packed'],def:1}],
  exLever:'mods',
  ex:['He apologized. She watched the window.',
      'He apologized quietly. She watched the darkening window.',
      'He apologized quietly, carefully, the words freighted and late; she watched the darkening, rain-scored window with a stillness that was itself an argument.']},
 {id:'fig',num:'05',name:'Figurative & sensory texture',lesson:'Figuration is voltage — rare arcs light the room; constant arcing is just noise.',
  levers:[{id:'figuration',label:'Figuration',opts:['literal','occasional','saturated'],def:1},
          {id:'senses',label:'Sense bias',hint:'which channels carry the scene',type:'multi',opts:['sight','sound','touch','smell & taste'],def:[0,1]}],
  exLever:'figuration',
  ex:['He said he was sorry. She kept looking at the window.',
      'He said he was sorry. The word landed like a plate set down too hard.',
      'The apology was a match struck in a wet room. She was the window: transparent, cold to the touch, showing him only weather.']},
 {id:'narr',num:'06',name:'Narrative handling',lesson:'Distance is the camera you can\u2019t admit to having. Choose where it stands, and how much it may summarize.',
  levers:[{id:'distance',label:'Distance',opts:['deep interior','close','middle','cinematic'],def:2},
          {id:'showtell',label:'Show : tell',opts:['scene only','mixed','summary allowed'],def:1}],
  exLever:'distance',
  ex:['Sorry. As if the word were a mop. As if the floor weren\u2019t still wet under everything they owned.',
      'He said he was sorry and she heard it, she just couldn\u2019t find anything in the room to do with it.',
      'He said he was sorry. She looked at the window and did not answer.',
      'The man at the table apologized. The woman at the window went on standing there, backlit, motionless.']},
 {id:'punct',num:'07',name:'Punctuation & emphasis',lesson:'Punctuation is stage direction the reader obeys without noticing. Italics are a hand on the shoulder — use both like you\u2019ll be billed.',
  levers:[{id:'palette',label:'Palette',opts:['bare','restrained','full'],def:1},
          {id:'fragments',label:'Fragments',opts:['none','sparing','welcome'],def:1}],
  exLever:'palette',
  ex:['He said he was sorry and he meant it this time. She watched the window.',
      'He said he was sorry, and meant it this time. She watched the window.',
      'He said — and he meant it, this time — that he was sorry; she watched the window.']}
];
const PC_PREVIEW='Sorry, he said. Once. She watched the glass take the rain, and whatever she did with the word, she did it somewhere he couldn\u2019t see.';
const pcDefaults=()=>{ const c={}; PC_CHAPTERS.forEach(ch=>ch.levers.forEach(l=>{ c[l.id]=Array.isArray(l.def)?[...l.def]:l.def; })); return c; };
const pcMoved=(l,v)=> JSON.stringify(v)!==JSON.stringify(l.def);
function pcChips(cfg){
  const chips=[];
  PC_CHAPTERS.forEach(ch=>ch.levers.forEach(l=>{
    const v=cfg[l.id];
    if(pcMoved(l,v)) chips.push(`${l.label.toLowerCase()}: ${Array.isArray(v)?v.map(i=>l.opts[i]).join('+'):l.opts[v]}`);
  }));
  return chips;
}

function buildControllerPanel(o){
  o=Object.assign({cfg:null, chapter:'diction', banner:null, mode:'install', preview:false, live:true, onCommit:null}, o);
  const cfg=Object.assign(pcDefaults(), o.cfg||{});
  let chap=o.chapter;
  const root=document.createElement('div'); root.className='cw-panel pc-wide';
  if(o.live) root.appendChild(cwXBtn());
  root.insertAdjacentHTML('beforeend',`
    <div class="cw-eyebrow">Widget <span class="cw-rail standing">standing · prose directive</span></div>
    <h2>${cwIc('sliders',{size:17,sw:1.8})} Prose Controller</h2>
    <p class="cw-sub">How the passage is <b>made</b> — Gravity chooses the words; this shapes the making. Seven craft chapters, each a teachable lever, not a slider bank. <b>Only the levers you move ride the rail.</b></p>
    <div class="cw-bslot"></div>
    <div class="pc-body"><div class="pc-chaps"></div><div class="pc-pane"></div></div>
    <div class="pc-recipe"><span class="cap">What commits</span><span class="pc-chips"></span></div>
    <button class="cw-gen ghost pc-pv">${cwIc('sparkle',{size:12,sw:1.8})} Preview the pass</button>
    <div class="pc-prevslot"></div>
    <div class="cw-foot">
      <span class="cw-fnote">${o.mode==='edit'?'Applies <b>between runs</b> and leaves a \u201Cshifted\u201D marker in the thread.':'Installs <b>between runs</b> — defaults ride free; nothing moved, nothing shipped.'}</span>
      ${o.live?'<button class="cw-btn ghost pc-cancel">Cancel</button>':''}
      <button class="cw-btn primary pc-commit" disabled>${o.mode==='edit'?'Apply between runs':'Install on passage'}</button>
    </div>`);
  const bslot=root.querySelector('.cw-bslot');
  if(o.banner==='seed') bslot.innerHTML=`<div class="cw-banner seed">${cwIc('sparkle',{size:13,sw:1.8})}<span><b>Recommended and prefilled by Jill.</b> Proposing is as far as a persona goes — standing state is always writer-committed.</span></div>`;
  if(o.banner==='edit') bslot.innerHTML=`<div class="cw-banner clone">${cwIc('refresh',{size:13,sw:1.8})}<span><b>Editing the live recipe.</b> One active directive per family — Apply swaps the standing frame between runs. Pre-commit tweaking is free; only the commit pays.</span></div>`;
  if(o.banner==='learner') bslot.innerHTML=`<div class="cw-banner clone">${cwIc('cap',{size:13,sw:1.8})}<span><b>Drafted from Learner — English, ch. 02.</b> A lesson may prefill the standing rail; it may never install on it. Nothing is on the passage until you press <b>Install</b>.</span></div>`;
  const chapsEl=root.querySelector('.pc-chaps'), pane=root.querySelector('.pc-pane'), commit=root.querySelector('.pc-commit'), pv=root.querySelector('.pc-pv'), prevslot=root.querySelector('.pc-prevslot');
  const chapMod=ch=> ch.levers.some(l=>pcMoved(l,cfg[l.id]));
  const renderChaps=()=>{
    chapsEl.innerHTML=PC_CHAPTERS.map(ch=>`<button class="pc-chap${ch.id===chap?' on':''}${chapMod(ch)?' mod':''}" data-ch="${ch.id}"><span class="num">${ch.num}</span><span class="n">${ch.name}</span><span class="dot"></span></button>`).join('');
  };
  const renderRecipe=()=>{
    const chips=pcChips(cfg);
    root.querySelector('.pc-chips').innerHTML=chips.length?chips.map(c=>`<span class="chip">${c}</span>`).join(''):'<span class="none">nothing moved — defaults ride free; commit stays off</span>';
    commit.disabled=!o.live||chips.length===0;
    if(!o.live) commit.title='Commit is live in the flow demo (§1)';
  };
  const renderPane=()=>{
    const ch=PC_CHAPTERS.find(c=>c.id===chap);
    let h=`<p class="pc-lesson">${ch.lesson}</p>`;
    ch.levers.forEach(l=>{
      const v=cfg[l.id];
      h+=`<div class="pc-lever"><div class="pc-ll">${l.label}${l.hint?`<span class="hint">${l.hint}</span>`:''}</div><div class="pc-seg" data-lever="${l.id}">${l.opts.map((op,i)=>`<button data-i="${i}"${(Array.isArray(v)?v.includes(i):v===i)?' class="on"':''}>${op}</button>`).join('')}</div></div>`;
    });
    const main=ch.levers.find(l=>l.id===ch.exLever);
    h+=`<div class="pc-ex"><div class="cap">the same beat · ${main.label.toLowerCase()}: ${main.opts[cfg[ch.exLever]]} · deterministic craft example, no model call</div><div class="txt">${ch.ex[cfg[ch.exLever]]}</div></div>`;
    pane.innerHTML=h;
  };
  chapsEl.addEventListener('click',e=>{ const b=e.target.closest('[data-ch]'); if(b){ chap=b.dataset.ch; renderChaps(); renderPane(); } });
  pane.addEventListener('click',e=>{
    const b=e.target.closest('.pc-seg [data-i]'); if(!b) return;
    const seg=b.closest('.pc-seg'), lid=seg.dataset.lever, i=+b.dataset.i;
    const lever=PC_CHAPTERS.flatMap(c=>c.levers).find(l=>l.id===lid);
    if(lever.type==='multi'){
      const v=cfg[lid]; const at=v.indexOf(i);
      if(at>=0){ if(v.length>1) v.splice(at,1); } else { v.push(i); v.sort(); }
    } else cfg[lid]=i;
    prevslot.innerHTML='';
    renderChaps(); renderPane(); renderRecipe();
  });
  pv.addEventListener('click',()=>{
    if(pv.classList.contains('busy')) return;
    pv.classList.add('busy'); pv.innerHTML='One fast model call…';
    setTimeout(()=>{ pv.classList.remove('busy'); pv.innerHTML=`${cwIc('refresh',{size:12,sw:1.8})} Preview again`;
      prevslot.innerHTML=`<div class="lg-preview"><div class="cap">one fast-tier call · whole recipe applied to the beat</div>\u201C${PC_PREVIEW}\u201D</div>`; },900);
  });
  if(o.preview){ prevslot.innerHTML=`<div class="lg-preview"><div class="cap">one fast-tier call · whole recipe applied to the beat</div>\u201C${PC_PREVIEW}\u201D</div>`; pv.innerHTML=`${cwIc('refresh',{size:12,sw:1.8})} Preview again`; }
  if(o.live){
    root.querySelector('.pc-cancel').addEventListener('click',cwClose);
    commit.addEventListener('click',()=> o.onCommit && o.onCommit({cfg:{...cfg, senses:[...cfg.senses]}, chips:pcChips(cfg)}));
  }
  renderChaps(); renderPane(); renderRecipe();
  return root;
}

/* ---------- live flow: two families, one rail ---------- */
function mountControllerFlow(id){
  const host=document.getElementById(id);
  host.innerHTML=`<div class="cw-thread"></div>
    <div class="lg-slot"></div>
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
    <div class="cw-hint">Gravity is already riding. Install the Controller via Jill\u2019s chip or <b>Widgets</b> — two strips, two kill switches, one rail</div>`;
  const thread=host.querySelector('.cw-thread'), slot=host.querySelector('.lg-slot');
  const state={ lg:{lens:'photography',weight:40,reach:2,metaphor:false}, pc:null };
  const add=(who,html)=>{
    const m=document.createElement('div'); m.className='cw-msg '+who;
    m.innerHTML=(who==='jill'?`<div class="cw-who"><span class="dot"></span>Jill · persona</div>`:`<div class="cw-who">You</div>`)+`<div class="cw-body">${html}</div>`;
    thread.appendChild(m); thread.scrollTop=thread.scrollHeight; return m;
  };
  const marker=(cls,text)=>{
    const m=document.createElement('div'); m.className='lg-marker '+cls;
    m.innerHTML=`<span class="d"></span>${text}`;
    thread.appendChild(m); thread.scrollTop=thread.scrollHeight;
  };
  const pcFmt=pc=> pc.chips.slice(0,2).join(' · ')+(pc.chips.length>2?` +${pc.chips.length-2}`:'');
  const renderStrips=()=>{
    let h='';
    if(state.lg) h+=`<div class="lg-active" data-fam="lg"><span class="pulse"></span><b>Lexical Gravity</b><span class="cfg">${lgFmt(state.lg)}</span><span class="sp"></span><button class="ed">Edit</button><button class="kill" title="Remove the directive">${cwIc('x',{size:11,sw:2})}</button></div>`;
    if(state.pc) h+=`<div class="lg-active" data-fam="pc"><span class="pulse"></span><b>Prose Controller</b><span class="cfg">${pcFmt(state.pc)}</span><span class="sp"></span><button class="ed">Edit</button><button class="kill" title="Remove the directive">${cwIc('x',{size:11,sw:2})}</button></div>`;
    slot.innerHTML=h;
    slot.querySelectorAll('.lg-active').forEach(el=>{
      const fam=el.dataset.fam;
      el.querySelector('.ed').addEventListener('click',()=> fam==='lg'?openLG():openPC({banner:'edit'}));
      el.querySelector('.kill').addEventListener('click',()=>{
        if(fam==='lg'){ state.lg=null; marker('kill','Lexical Gravity removed — the passage stops gravitating'); }
        else { state.pc=null; marker('kill','Prose Controller removed — the making returns to room defaults'); }
        renderStrips();
      });
    });
  };
  const openLG=()=> cwOpen(buildGravityPanel(Object.assign({live:true, mode:state.lg?'edit':'install', banner:state.lg?'edit':null, onCommit:lgCommit}, state.lg||{})));
  const openPC=(opts)=> cwOpen(buildControllerPanel(Object.assign({live:true, mode:state.pc?'edit':'install', cfg:state.pc?state.pc.cfg:null, onCommit:pcCommit}, opts)));
  const openBrowser=()=> cwOpen(buildWidgetBrowser(w=>{ if(w.id==='ctrl') openPC({}); if(w.id==='gravity') openLG(); }, true, ['ctrl','gravity']), true);
  function lgCommit(cfg){
    cwClose();
    if(state.lg){ const old=lgFmt(state.lg), nw=lgFmt(cfg); if(old!==nw) marker('shift',`shifted — ${old} → ${nw}`); }
    else marker('','Lexical Gravity installed — '+lgFmt(cfg));
    state.lg=cfg; renderStrips();
  }
  function pcCommit(pc){
    cwClose();
    if(state.pc){ state.pc=pc; renderStrips(); marker('shift',`recipe shifted — now ${pc.chips.slice(0,3).join(' · ')}${pc.chips.length>3?' …':''}`); return; }
    state.pc=pc; renderStrips();
    marker('',`Prose Controller installed — ${pc.chips.length} lever${pc.chips.length>1?'s':''} set`);
    const t=document.createElement('div'); t.className='cw-msg jill';
    t.innerHTML=`<div class="cw-who"><span class="dot"></span>Jill · persona</div><div class="cw-typing"><i></i><i></i><i></i></div>`;
    setTimeout(()=>{ thread.appendChild(t); thread.scrollTop=thread.scrollHeight; },500);
    setTimeout(()=>{
      t.querySelector('.cw-typing').outerHTML=`<div class="cw-body">Took the beat again under your recipe:<div class="lg-quote">${PC_PREVIEW}</div>Both directives are riding now — Gravity pulls the lexis, the Controller shapes the making. Each strip kills alone.</div>`;
      thread.scrollTop=thread.scrollHeight;
    },2100);
  }
  marker('','Lexical Gravity installed — Photography · 40% · 2°');
  add('you','The harbor beat is paced right now, but it still reads like a report — I want it closer and rougher.');
  const j=add('jill','That\u2019s not <i>what words</i> — Gravity\u2019s already pulling Photography at 40%. It\u2019s <span class="cw-q">how the passage is made</span>. Open the Prose Controller: close the distance, clip the cadence, starve the modifiers.');
  const reco=document.createElement('button'); reco.className='cw-reco';
  reco.innerHTML=`${cwIc('sliders',{size:13,sw:1.8})} Prose Controller <span class="m">prefilled · close / clipped / spare</span>`;
  reco.addEventListener('click',()=> openPC(state.pc?{banner:'edit'}:{banner:'seed', chapter:'narr', cfg:{distance:1,cadence:0,mods:0}}));
  j.querySelector('.cw-body').appendChild(reco);
  host.querySelector('.cw-wbtn').addEventListener('click',openBrowser);
  renderStrips();
  return {openPC};
}

function mountControllerFrame(id, opts){
  document.getElementById(id).appendChild(buildControllerPanel(Object.assign({live:false},opts)));
}
