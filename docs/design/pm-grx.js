/* Genre Relationship Explorer — Spread 09 logic. Needs icons.js + pm-widgets.js; reuses lr-, cvx- and trx- styles. */
const GRX_CH={title:'Chapter Three',paras:48,words:6100};
const GRX_CEIL=700;
const GRX_DIMS=['diction & register','rhythm & pacing','subject & topic','structure & convention','imagery & motif','reader promise'];
const GRX_STANCES=['matches','departs','subverts'];
const GRX_SURVEY=[
 {id:'lit',g:'literary fiction · domestic realism',aff:.82,sig:9,ready:false,
  why:'Interiority carried by objects; the scene/summary interplay; the sentence treated as a unit of meaning.'},
 {id:'noir',g:'quiet domestic noir',aff:.44,sig:5,ready:true,
  why:'A wrong at the center, approached obliquely; information withheld on purpose; domestic space treated as evidence.'},
 {id:'mem',g:'grief memoir · autofiction',aff:.37,sig:4,ready:false,
  why:'Time organised around a death; the flat, competent voice of the recently bereaved.'},
 {id:'rom',g:'second-chance romance',aff:.18,sig:2,ready:false,
  why:'Two estranged people and a kitchen \u2014 the furniture matches; the reader promise doesn\u2019t.'}];
const GRX_NOIR={g:'quiet domestic noir',aff:.44,position:'borrows the withholding, refuses the reveal',
 verdict:'The chapter is in a working relationship with noir, not a marriage: it borrows the genre\u2019s withholding and refuses the genre\u2019s reveal. That combination is a real position \u2014 worth holding on purpose rather than by accident.',
 tells:[
  {id:'t1',dim:'subject & topic',stance:'matches',par:12,span:'She hadn\u2019t trusted him since the funeral.',
   exp:'A wrong sits at the center and is approached obliquely; the domestic sphere is treated as a crime scene \u2014 rooms and objects testify.',
   note:'The distrust functions as the unnamed wrong. The chapter withholds the way noir withholds \u2014 by letting furniture do the testifying.'},
  {id:'t2',dim:'diction & register',stance:'matches',par:11,span:'He set the mug down where her hand could reach it without asking.',
   exp:'Flat affect, concrete nouns, no lyric relief; feeling displaced onto procedure.',
   note:'Procedure carrying feeling \u2014 this sentence could sit in a noir unedited. The register match is the strongest signal in the survey.'},
  {id:'t3',dim:'rhythm & pacing',stance:'departs',par:30,span:'By June she had stopped asking about the house.',
   exp:'Short declaratives tightening toward disclosure; scenes end on turned cards.',
   note:'The chapter releases its tension into summary instead of tightening it toward a reveal \u2014 grief pacing, not case pacing.'},
  {id:'t4',dim:'reader promise',stance:'subverts',par:14,span:'Somebody had to.',
   exp:'A truth will surface, and surfacing it will cost somebody something.',
   note:'The line sits exactly where noir would place a payoff \u2014 and refuses to disclose. The withholding is kept; the promise is declined. This is the tell that defines the chapter\u2019s position.'},
  {id:'t5',dim:'structure & convention',stance:'departs',par:2,span:'For eleven months they had spoken twice a week about nothing.',
   exp:'Scene-heavy; information doled out per scene the way evidence arrives per interview.',
   note:'Summary does the distributing here. Noir structure would dramatise the eleven months; the chapter compresses them into one clause.'}],
 friction:[
  {id:'f1',t:'Reading for noir will pressure the chapter toward disclosure. A genre that promises a surfaced truth keeps asking the funeral to be a secret rather than a loss \u2014 and this chapter\u2019s engine is grief, not concealment.'},
  {id:'f2',t:'Tells are population statistics, not laws. Where the chapter departs it isn\u2019t failing noir \u2014 it is declining it. The dossier grades resemblance, never quality.'}],
 question:'The chapter borrows noir\u2019s withholding without promising noir\u2019s reveal. Does the reader know which contract they\u2019re in by page three \u2014 and do you want them to?',
 neighbors:['domestic suspense','kitchen-sink realism','the quiet novel']};

function buildGrxPanel(o){
  o=Object.assign({state:'input',mode:'survey',banner:null,flagged:[],fAcc:[],selCell:null,question:'',sel:[],addWarn:null,pinOn:false,live:true,onCommit:null},o);
  const S={state:o.state,mode:o.mode,flagged:new Set(o.flagged),fAcc:new Set(o.fAcc),selCell:o.selCell,question:o.question,sel:new Set(o.sel),addWarn:o.addWarn,pinOn:o.pinOn};
  const root=document.createElement('div'); root.className='cw-panel grx-wide';
  if(o.live) root.appendChild(cwXBtn());
  root.insertAdjacentHTML('beforeend',`
    <div class="cw-eyebrow">Widget <span class="cw-rail oneshot">one-shot · optional</span> <span class="cw-stag">concept spring</span></div>
    <h2>${cwIc('cards',{size:17,sw:1.8})} Genre Relationship Explorer</h2>
    <p class="cw-sub">Survey a <b>whole chapter</b> for the genres it is already in conversation with, then take one apart tell by tell \u2014 the genre\u2019s expectation against the chapter\u2019s span-anchored evidence, across the dimensions that define a genre. It grades <b>resemblance, never quality</b>: matches, departs, and subverts are all findings.</p>
    <div class="cw-bslot"></div>
    <div class="grx-seed"></div>
    <div class="grx-main" hidden>
      <div class="grx-run"></div>
      <div class="lr-tabs" style="margin-top:11px"></div>
      <div class="lr-view"></div>
      <div class="lr-free">${cwIc('check',{size:13,sw:2.2})}<span><b>Nothing here is in the conversation.</b> Surveying, deriving and browsing are local \u2014 the room learns only what you deliberately bring.</span></div>
    </div>
    <div class="cw-foot">
      <span class="cw-fnote"><span class="cw-count"></span>Bringing is optional \u2014 knowing your shelf-neighbors is worth the session by itself.</span>
      ${o.live?'<button class="cw-btn ghost grx-cancel">Close</button>':''}
      <button class="cw-btn primary grx-commit" disabled>${o.banner==='clone'?'Bring again as new turn':'Bring to the room'}</button>
    </div>`);
  const bslot=root.querySelector('.cw-bslot');
  if(o.banner==='seed') bslot.innerHTML=`<div class="cw-banner seed">${cwIc('sparkle',{size:13,sw:1.8})}<span><b>Recommended by Jill,</b> with chapter three on the desk. She proposed the survey; she has not run it \u2014 spending is always your press, and choosing which genre to interrogate is the interesting part.</span></div>`;
  if(o.banner==='clone') bslot.innerHTML=`<div class="cw-banner clone">${cwIc('refresh',{size:13,sw:1.8})}<span><b>Re-opened from a committed turn.</b> The survey and the derived dossier came back with their state \u2014 spans re-verified against the chapter on hydrate. Bringing again creates a <b>new</b> turn at the head.</span></div>`;

  const seed=root.querySelector('.grx-seed'), main=root.querySelector('.grx-main'), run=root.querySelector('.grx-run'),
        tabs=root.querySelector('.lr-tabs'), view=root.querySelector('.lr-view'), commit=root.querySelector('.grx-commit');
  const derived=()=>S.state==='dossier';

  /* ---------- seed ---------- */
  const renderSeed=()=>{
    seed.innerHTML=`<div class="cw-field" style="margin-top:13px"><div class="cw-flabel">Chapter <span class="cvx-src">from the desk · whole chapter, not a selection</span> <span class="cvx-pov">POV: close third · his</span></div>
      <div class="grx-src"><span class="ic">${cwIc('doc',{size:15,sw:1.7})}</span>
        <span class="bt"><span class="nm">${GRX_CH.title}</span>
          <span class="mt">${GRX_CH.paras} paragraphs · ${GRX_CH.words.toLocaleString()} words · funeral \u2192 kitchen \u2192 eleven months</span>
          <span class="bl">Too large to paste into a panel, which is the point: the chapter stays on the desk, the survey reads it there, and everything the widget claims about it must come back with a \u00b6 address.</span></span></div></div>
    <button class="cw-gen">${cwIc('search',{size:14,sw:1.8})} Survey the chapter for its genres</button>
    <div class="cw-seam">deterministic scaffold · one survey call, then one derivation per genre (cached) · browsing costs nothing · nothing runs on open</div>`;
  };
  seed.addEventListener('click',e=>{
    const g=e.target.closest('.cw-gen');
    if(g&&!g.classList.contains('busy')){
      g.classList.add('busy'); g.innerHTML='One survey call \u2014 candidates arrive with their signals\u2026';
      setTimeout(()=>{ S.state='shelf'; S.mode='survey'; render(); },1000);
    }
  });

  /* ---------- candidates ---------- */
  const cands=()=>{
    if(!derived()) return [];
    const a=[{id:'verdict',kind:'frame',nm:'The verdict',tx:GRX_NOIR.verdict}];
    GRX_NOIR.tells.filter(t=>S.flagged.has(t.id)).forEach(t=>a.push({id:'c-'+t.id,kind:'tell',nm:'Tell · '+t.dim,tx:`\u00b6${t.par} \u201C${t.span}\u201D \u2014 ${t.stance} · ${t.note}`}));
    GRX_NOIR.friction.filter(f=>S.fAcc.has(f.id)).forEach(f=>a.push({id:'d-'+f.id,kind:'caution',nm:'Friction · carried as caution',tx:f.t}));
    a.push({id:'dq',kind:'question',nm:'The dossier\u2019s question',tx:GRX_NOIR.question});
    return a;
  };
  /* pin-eligible subset: a position you've actually taken */
  const pinCands=()=>{
    if(!derived()) return {holds:[],cautions:[]};
    return {holds:GRX_NOIR.tells.filter(t=>t.stance==='subverts'&&S.sel.has('c-'+t.id)),
            cautions:GRX_NOIR.friction.filter(f=>S.sel.has('d-'+f.id))};
  };
  const pinElig=()=>{const p=pinCands();return p.holds.length+p.cautions.length>0;};

  /* ---------- views ---------- */
  const vSurvey=()=>`
    <div class="lr-chead"><span class="lr-kick">Survey · ${GRX_SURVEY.length} candidates</span>
      <h3>The genres this chapter is in conversation with</h3>
      <p class="lr-one">Affinity is the model\u2019s claim, stated as one \u2014 the number is a hypothesis, not a measurement. The tells are what you can check: derive a genre and every claim comes back with a \u00b6 address. <b>Low affinity is drawn, not hidden</b> \u2014 a near-miss is information.</p>
      <span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · one survey call · affinity claimed, spans checked</span></div>
    <div class="grx-shelf">${GRX_SURVEY.map(s=>{
      const on=derived()&&s.id==='noir';
      return `<button class="grx-gc${on?' on':''}${s.ready?'':' dis'}" data-genre="${s.id}"${s.ready?'':' title="Not authored in this spread \u2014 the real widget derives any surveyed genre"'}>
        <div class="hd"><span class="nm">${s.g}</span><span class="grx-affv">${s.aff.toFixed(2)}</span></div>
        <div class="grx-aff"><i style="width:${Math.round(s.aff*100)}%"></i></div>
        <p class="why">${s.why}</p>
        <span class="sig">${s.sig} signal spans · ${on?'derived \u2014 open in Dossier':'derive \u2192 one call'}</span></button>`;}).join('')}</div>
    <div class="grx-add"><input class="cw-in grx-addin" placeholder="Add a genre the survey missed \u2014 e.g. ghost story"><button class="lr-xbtn" data-act="add" style="margin-top:0">${cwIc('plus',{size:12,sw:2})} Survey it</button></div>
    ${S.addWarn==='broad'?`<div class="cvx-warn" style="margin-top:8px">${cwIc('x',{size:13,sw:2})}<span class="gr"><b>Too broad to be a shelf.</b> \u201CFiction\u201D is a medium-level category \u2014 a survey against it would match everything and mean nothing. Name a shelf, not a library; or let the survey propose them.</span></div>`:''}
    ${S.addWarn==='na'?`<div class="cvx-warn" style="margin-top:8px">${cwIc('refresh',{size:13,sw:1.8})}<span class="gr"><b>Not authored in this spread.</b> The real widget surveys any named genre \u2014 added ones get the same affinity honesty as proposed ones, including a low number.</span></div>`:''}
    <p class="lr-honest"><b>What the survey cannot do:</b> it cannot tell you what the chapter should be. Four candidates is a description of the neighborhood, not a recommendation to move.</p>`;

  const vDossier=()=>{
    if(!derived()) return `<p class="lr-empty" style="margin-top:12px">Derive a genre from the <b>Survey</b> shelf first \u2014 one call, cached for the session.</p>`;
    const t=GRX_NOIR;
    return `<div class="lr-chead"><span class="lr-kick">Dossier · affinity ${t.aff.toFixed(2)} claimed</span>
      <h3>${t.g}</h3>
      <p class="lr-one">${t.verdict}</p>
      <span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · one call · every evidence span carries a \u00b6 address</span></div>
    <div class="cw-mgh" style="margin-top:14px"><span class="t">The tells</span><hr><span class="t" style="color:var(--faint);letter-spacing:.06em">${t.tells.length} of 6 dimensions returned · none ranked</span></div>
    ${t.tells.map(x=>`<div class="grx-tell" data-tell="${x.id}">
      <div class="hd"><span class="grx-dim">${x.dim}</span><span class="grx-st ${x.stance}">${x.stance}</span><span class="trx-chk">${cwIc('check',{size:9,sw:3})} span verified · \u00b6${x.par}</span></div>
      <div class="grx-two">
        <div class="grx-side exp"><span class="cap">the genre expects</span><p>${x.exp}</p></div>
        <div class="grx-side ev"><span class="cap">the chapter answers · \u00b6${x.par}</span><p>${cwEsc(x.span)}</p></div>
      </div>
      <p class="rd">${x.note}</p>
      <div class="ft"><button class="lr-flag${S.flagged.has(x.id)?' on':''}" data-flag="${x.id}">${cwIc('pin',{size:12,sw:1.8})} ${S.flagged.has(x.id)?'Flagged to bring':'Flag for the room'}</button></div></div>`).join('')}
    <div class="trx-dish">${cwIc('scale',{size:13,sw:1.8})} Where the genre pushes back <span class="lr-src gen" style="text-transform:none;letter-spacing:.02em;font-weight:400">required block \u2014 a dossier that only flatters fails validation</span></div>
    ${t.friction.map(f=>`<div class="trx-dis"><span class="tx">${f.t}</span><button class="lr-flag${S.fAcc.has(f.id)?' on':''}" data-dis="${f.id}">${cwIc('pin',{size:12,sw:1.8})} ${S.fAcc.has(f.id)?'Flagged':'Flag as caution'}</button></div>`).join('')}
    <div class="lr-gen" style="margin-top:13px"><div class="gh"><span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated · the dossier\u2019s question</span><span class="cw-stag">a frame, not a verdict</span></div><p style="font-style:italic">${t.question}</p></div>
    <div class="trx-fur"><span class="cap">neighbors</span>${t.neighbors.map(n=>`<span class="trx-rc dis" title="a suggestion for the next survey \u2014 never a link that generates on click">${n}</span>`).join('')}</div>`;
  };

  const vMap=()=>{
    if(!derived()) return `<p class="lr-empty" style="margin-top:12px">Derive a genre first \u2014 the map draws that genre\u2019s tells across the chapter.</p>`;
    const hits={}; GRX_NOIR.tells.forEach(t=>hits[t.par]=t);
    const c=S.selCell&&hits[S.selCell]?hits[S.selCell]:null;
    return `<div class="lr-chead"><span class="lr-kick">Map · ${GRX_CH.paras} paragraphs</span>
      <h3>Where the tells land in the chapter</h3>
      <p class="lr-one">The whole chapter as a ribbon \u2014 one cell per paragraph, lit where a tell touches, colored by stance. This is Trace at chapter scale: the text doesn\u2019t fit on screen, so its <b>shape</b> does. Click a lit cell.</p></div>
    <div class="lr-legend">${GRX_STANCES.map(s=>`<span class="lr-lg grx-lg ${s}"><i></i>${s}</span>`).join('')}<span class="lr-src det" style="margin-left:auto">${cwIc('bars',{size:10,sw:2})} \u00b6 addresses verified · deterministic</span></div>
    <div class="grx-map">${Array.from({length:GRX_CH.paras},(_,i)=>{const p=i+1,h=hits[p];
      return `<span class="grx-cell${h?' hit '+h.stance:''}${S.selCell===p?' on':''}"${h?` data-cell="${p}" title="\u00b6${p} · ${h.dim} · ${h.stance}"`:` title="\u00b6${p}"`}></span>`;}).join('')}</div>
    <div class="lr-det">${c?`<div class="dh"><span style="font-size:12.5px;font-weight:650;color:var(--text)">\u00b6${c.par}</span><span class="grx-dim">${c.dim}</span><span class="grx-st ${c.stance}">${c.stance}</span><span class="lr-src det">span verified</span></div>
      <p class="q" style="margin-top:0">${cwEsc(c.span)}</p>
      <p class="why" style="margin-top:8px">${c.note}</p>
      <button class="lr-flag${S.flagged.has(c.id)?' on':''}" data-flag="${c.id}">${cwIc('pin',{size:12,sw:1.8})} ${S.flagged.has(c.id)?'Flagged to bring':'Flag for the room'}</button>`
      :'<p class="none">Select a lit paragraph above.</p>'}</div>
    <p class="lr-honest"><b>What the ribbon shows that cards can\u2019t:</b> distribution. Five tells clustered in the first third would mean the chapter opens in genre and walks away from it \u2014 here they spread, which is its own finding.</p>`;
  };

  const vBring=()=>{
    const list=cands();
    if(!derived()) return `<p class="lr-empty" style="margin-top:12px">Nothing to bring yet \u2014 derive a genre and flag what lands.</p>`;
    return `<div class="lr-chead"><span class="lr-kick">Bring to the room</span>
      <h3>What the room gets</h3>
      <p class="lr-one">The survey and the dossier stay here. Pick what Jill should work from \u2014 it rides <b>exactly one turn</b>, like any other one-shot artifact.</p></div>
    ${list.map(c=>`<button class="lr-cand${S.sel.has(c.id)?' sel':''}" data-cand="${c.id}"><span class="bx">${cwIc('check',{size:10,sw:3})}</span>
      <span class="bt"><span class="nm">${c.nm} <span class="lr-kind">${c.kind}</span></span><span class="tx">${cwEsc(c.tx)}</span></span></button>`).join('')}
    ${list.length<3?`<p class="lr-empty" style="margin-top:8px">Flag a tell in <b>Dossier</b> or <b>Map</b>, or a friction as a caution, and it shows up here as a candidate.</p>`:''}
    <div class="cw-field"><div class="cw-flabel">A question for the room <span class="src">optional · yours, not the dossier\u2019s</span></div>
      <input class="cw-in grx-qn" placeholder="e.g. can we keep the withholding without ever promising a reveal?" value="${cwEsc(S.question)}"></div>
    <div class="lr-payload"><div class="cap"><span>What commits · one turn</span><span class="ceil"></span></div><div class="lr-pl"></div><div class="lr-meter"><i style="width:0"></i></div></div>
    ${(()=>{const p=pinCands(),elig=pinElig(),on=S.pinOn&&elig;
      return `<div class="grx-pin${on?' on':''}">
      <div class="hd"><button class="grx-pintg${on?' on':''}${elig?'':' dis'}" data-act="pin"${elig?'':' title="Pin a position you\u2019ve taken, not a vibe"'}>${cwIc('pin',{size:12,sw:1.8})} ${on?'Pinning the position':'Also pin the position'}</button><span class="cw-rail standing">standing · until unpinned</span></div>
      ${!elig?`<p class="ex"><b>Needs a commitment first.</b> Pinning requires a <b>subverted</b> tell or an accepted <b>caution</b> in the selection \u2014 you pin a position you\u2019ve taken, not a genre you resemble.</p>`
      :!on?`<p class="ex">The one-turn payload above still rides as-is. Pinning <b>additionally</b> holds the position \u2014 the verdict, subverted tells, accepted cautions \u2014 as a standing influence on every turn, with its own visible chip. What never pins: the affinity number, unflagged tells, anything phrased as \u201Cmore noir\u201D.</p>`
      :`<div class="grx-pinls"><span class="k">position:</span> ${GRX_NOIR.position}\n${p.holds.map(t=>`<span class="k">hold:</span> \u00b6${t.par} \u201C${cwEsc(t.span)}\u201D \u2014 ${t.dim} \u2014 subverted on purpose; never restore the payoff`).join('\n')}${p.cautions.length?'\n':''}${p.cautions.map(f=>`<span class="k">caution:</span> ${f.t}`).join('\n')}</div><span class="nv">no affinity number · no dial · unpinning is its own visible event</span>`}
    </div>`;})()}`;
  };

  const VIEWS={survey:vSurvey,dossier:vDossier,map:vMap,bring:vBring};
  const TABS=[['survey','Survey','the shelf of candidates'],['dossier','Dossier','one genre, tell by tell'],['map','Map','tells across the chapter'],['bring','Bring','to the room']];
  const renderTabs=()=>{
    tabs.innerHTML=TABS.map(([k,n,s])=>{
      const flags=S.flagged.size+S.fAcc.size;
      const badge = k==='bring'&&S.sel.size?`<span class="b">${S.sel.size}</span>` : (k==='dossier'&&flags?`<span class="b">${flags}</span>`:'');
      return `<button class="lr-tab${S.mode===k?' on':''}" data-mode="${k}"><span class="n">${n}${badge}</span><span class="s">${s}</span></button>`;
    }).join('');
  };
  const renderRun=()=>{
    run.innerHTML=`<span class="tp">${GRX_CH.title}</span><span class="mono">${GRX_CH.paras} \u00b6 · ${GRX_CH.words.toLocaleString()} w</span><span class="mono">survey: ${GRX_SURVEY.length} candidates</span>${derived()?`<span class="mono">derived: quiet domestic noir</span>`:''}<span class="lr-src gen">generated</span><button class="cw-btn ghost grx-redo">${cwIc('refresh',{size:11,sw:1.8})} Re-survey</button>`;
  };
  const renderPayload=()=>{
    const pl=root.querySelector('.lr-pl'); if(!pl) return;
    const ceil=root.querySelector('.ceil'), meter=root.querySelector('.lr-meter');
    const map={}; cands().forEach(c=>map[c.id]=c);
    const picked=[...S.sel].filter(id=>map[id]);
    if(!picked.length&&!S.question.trim()){
      pl.innerHTML='<span class="none">nothing selected \u2014 bringing stays off, and the survey and dossier are thrown away</span>'; ceil.textContent='';
      meter.classList.remove('over'); meter.firstElementChild.style.width='0'; commit.disabled=true; return;
    }
    let lines=[`<span class="k">genre:</span> ${GRX_NOIR.g} · affinity ${GRX_NOIR.aff.toFixed(2)} (claimed)`,`<span class="k">chapter:</span> ${GRX_CH.title} · \u00b6 addresses verified`];
    let plain=GRX_NOIR.g+' '+GRX_CH.title;
    picked.forEach(id=>{ const c=map[id]; lines.push(`<span class="d">·</span> <span class="k">${c.kind}:</span> ${cwEsc(c.tx)}`); plain+=' '+c.kind+' '+c.tx; });
    if(S.question.trim()){ lines.push(`<span class="k">question:</span> ${cwEsc(S.question.trim())}`); plain+=' '+S.question; }
    pl.innerHTML=lines.join('\n');
    const n=plain.length, over=n>GRX_CEIL;
    ceil.textContent=`${n} / ${GRX_CEIL} chars`; ceil.classList.toggle('over',over);
    meter.classList.toggle('over',over); meter.firstElementChild.style.width=Math.min(100,n/GRX_CEIL*100)+'%';
    commit.disabled=!o.live;
    if(!o.live) commit.title='Bringing is live in the flow demo (\u00a71)';
  };
  const renderFoot=()=>{
    const n=S.sel.size+(S.question.trim()?1:0);
    root.querySelector('.cw-count').textContent=(derived()&&n)?`${n} to bring · `:'';
    commit.innerHTML=(S.pinOn&&pinElig())?'Bring + Pin the position':(o.banner==='clone'?'Bring again as new turn':'Bring to the room');
    if(S.mode!=='bring'||!derived()){ commit.disabled=!o.live||!n||!derived(); if(!o.live) commit.title='Bringing is live in the flow demo (\u00a71)'; }
  };
  const render=()=>{
    seed.hidden=S.state!=='input'; main.hidden=S.state==='input';
    if(S.state==='input') renderSeed();
    else { renderRun(); renderTabs(); view.innerHTML=VIEWS[S.mode](); renderPayload(); }
    renderFoot();
  };

  run.addEventListener('click',e=>{ if(e.target.closest('.grx-redo')){ S.state='input'; render(); } });
  tabs.addEventListener('click',e=>{ const b=e.target.closest('[data-mode]'); if(b){ S.mode=b.dataset.mode; render(); } });
  view.addEventListener('click',e=>{
    const g=e.target.closest('[data-genre]');
    if(g&&!g.classList.contains('dis')){
      if(derived()){ S.mode='dossier'; render(); return; }
      if(g.classList.contains('busy')) return;
      g.classList.add('busy'); g.querySelector('.sig').textContent='One call \u2014 deriving the dossier\u2026';
      setTimeout(()=>{ S.state='dossier'; S.mode='dossier'; render(); },1000); return;
    }
    const f=e.target.closest('[data-flag]');
    if(f){ const id=f.dataset.flag; S.flagged.has(id)?(S.flagged.delete(id),S.sel.delete('c-'+id)):S.flagged.add(id); render(); return; }
    const d=e.target.closest('[data-dis]');
    if(d){ const id=d.dataset.dis; S.fAcc.has(id)?(S.fAcc.delete(id),S.sel.delete('d-'+id)):S.fAcc.add(id); render(); return; }
    const cell=e.target.closest('[data-cell]');
    if(cell){ const p=+cell.dataset.cell; S.selCell=(S.selCell===p?null:p); render(); return; }
    const actEl=e.target.closest('[data-act]'); const act=actEl?actEl.dataset.act:null;
    if(act==='pin'){ if(pinElig()){ S.pinOn=!S.pinOn; render(); } return; }
    if(act==='add'){ const inp=view.querySelector('.grx-addin'); const v=(inp?inp.value:'').trim().toLowerCase();
      if(!v) return;
      S.addWarn=/^(fiction|literature|literary|a novel|novel|prose)$/.test(v)?'broad':'na'; render(); return; }
    const c=e.target.closest('[data-cand]');
    if(c){ const id=c.dataset.cand; S.sel.has(id)?S.sel.delete(id):S.sel.add(id); render(); }
  });
  view.addEventListener('input',e=>{
    if(e.target.classList.contains('grx-qn')){ S.question=e.target.value; renderPayload(); renderFoot(); }
  });
  if(o.live){
    root.querySelector('.grx-cancel').addEventListener('click',cwClose);
    commit.addEventListener('click',()=>{
      const map={}; cands().forEach(c=>map[c.id]=c);
      const items=[...S.sel].filter(id=>map[id]).map(id=>map[id]);
      const p=pinCands();
      const pin=(S.pinOn&&pinElig())?{position:GRX_NOIR.position,holds:p.holds,cautions:p.cautions}:null;
      o.onCommit&&o.onCommit({items,question:S.question.trim(),pin,
        state:{state:'dossier',flagged:[...S.flagged],fAcc:[...S.fAcc],sel:[...S.sel],question:S.question,pinOn:S.pinOn}});
    });
  }
  render();
  return root;
}

/* ---------- live flow ---------- */
function mountGrxFlow(id){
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
  const strip=document.createElement('div'); strip.className='grx-pinstrip'; strip.hidden=true;
  host.insertBefore(strip, host.querySelector('.cw-composer'));
  const add=(who,html)=>{
    const m=document.createElement('div'); m.className='cw-msg '+who;
    m.innerHTML=(who==='jill'?`<div class="cw-who"><span class="dot"></span>Jill · persona</div>`:`<div class="cw-who">You</div>`)+`<div class="cw-body">${html}</div>`;
    thread.appendChild(m); thread.scrollTop=thread.scrollHeight; return m;
  };
  const open=opts=> cwOpen(buildGrxPanel(Object.assign({live:true,onCommit:commitDraft},opts)));
  const openBrowser=()=> cwOpen(buildWidgetBrowser(w=>{ if(w.id==='grx') open({}); },true,['grx']),true);

  function showPin(d){
    strip.hidden=false;
    strip.innerHTML=`<span class="ic">${cwIc('pin',{size:13,sw:1.8})}</span><span class="bt"><b>Pinned · the noir position</b><span class="m">rides every turn · ${d.pin.position} · ${d.pin.holds.length} hold · ${d.pin.cautions.length} caution</span></span><button class="unpin">Unpin</button>`;
    strip.title='Standing influence \u2014 the same rail as Lexical Gravity and Prose Controller';
    strip.querySelector('.unpin').addEventListener('click',()=>{
      strip.hidden=true;
      const ev=add('you','<span class="cw-event">unpinned · the noir position \u2014 standing influence removed, visible to the room</span>');
      ev.querySelector('.cw-who').remove();
    });
  }
  function commitDraft(d){
    cwClose();
    const n=d.items.length+(d.question?1:0);
    const m=add('you',`Surveyed chapter three\u2019s genres and took <span class="cw-q">quiet domestic noir</span> apart tell by tell \u2014 bringing back ${n} thing${n===1?'':'s'}${d.pin?', <b>and pinning the position</b>':''}.`);
    if(d.pin) showPin(d);
    const wrap=document.createElement('div'); wrap.className='cw-chipwrap';
    const chip=document.createElement('button'); chip.className='cw-chip';
    chip.innerHTML=`${cwIc('cards',{size:13,sw:1.8})} Genre · noir <span class="m">${n} brought · re-open</span>`;
    chip.title='Presentation-only \u2014 the model never sees this chip';
    chip.addEventListener('click',()=> open(Object.assign({mode:'bring',banner:'clone'},d.state)));
    wrap.appendChild(chip); m.appendChild(wrap); thread.scrollTop=thread.scrollHeight;
    const ty=document.createElement('div'); ty.className='cw-msg jill';
    ty.innerHTML=`<div class="cw-who"><span class="dot"></span>Jill · persona</div><div class="cw-typing"><i></i><i></i><i></i></div>`;
    setTimeout(()=>{ thread.appendChild(ty); thread.scrollTop=thread.scrollHeight; },500);
    setTimeout(()=>{
      const tell=d.items.find(i=>i.kind==='tell'), cau=d.items.find(i=>i.kind==='caution'), dq=d.items.find(i=>i.id==='dq');
      let r='Now you have an answer for the agent \u2014 and a better one than a shelf name. ';
      if(tell) r+=`<span class="cw-q">Subverts</span> is the finding that matters: \u201CSomebody had to.\u201D sits where noir pays off and declines to \u2014 that\u2019s your contract with the reader, stated in three words. `;
      if(cau) r+='The caution rides with me: I read for resemblance, and I won\u2019t push you toward the reveal. ';
      if(dq) r+='On the dossier\u2019s question \u2014 I\u2019d want page three to whisper the contract, not state it. ';
      if(d.question) r+=`On yours \u2014 <i>${cwEsc(d.question)}</i> \u2014 yes: withholding is a technique, the reveal is a promise, and you only owe what you promised. `;
      if(d.pin) r+=`And the position is <span class="cw-q">pinned</span> \u2014 from here on I hold \u00b614\u2019s refusal as yours on purpose, every turn, until you unpin it. `;
      r+='Want me to check what page three is currently promising?';
      ty.querySelector('.cw-typing').outerHTML=`<div class="cw-body">${r}</div>`;
      thread.scrollTop=thread.scrollHeight;
    },2100);
  }

  add('you','An agent asked me what shelf this book sits on and I went blank. I honestly don\u2019t know what genre chapter three is \u2014 or whether it\u2019s <span class="cw-q">failing</span> one.');
  const j=add('jill','Wrong question \u2014 there\u2019s a better one available. You don\u2019t pick a shelf; you derive the relationships. Let me survey the chapter for the genres it\u2019s already in conversation with, then take the interesting one apart tell by tell: where you match, where you depart, and where you\u2019re subverting on purpose. \u201CFailing a genre\u201D isn\u2019t something that surface can even say.');
  const reco=document.createElement('button'); reco.className='cw-reco';
  reco.innerHTML=`${cwIc('cards',{size:13,sw:1.8})} Genre Relationship Explorer <span class="m">prefilled · chapter three · survey ready</span>`;
  reco.addEventListener('click',()=> open({banner:'seed'}));
  j.querySelector('.cw-body').appendChild(reco);
  host.querySelector('.cw-wbtn').addEventListener('click',openBrowser);
  return {open,openBrowser};
}

function mountGrxFrame(id,opts){
  document.getElementById(id).appendChild(buildGrxPanel(Object.assign({live:false},opts)));
}
