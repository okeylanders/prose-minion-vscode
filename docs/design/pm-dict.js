/* Writer's Dictionary — Spread 10 logic. Needs icons.js + pm-widgets.js; reuses lr-, cvx- and trx- styles. */
const DW_PHRASE='eyes stretched wide';
const DW_SRC='Drafts/chapter-1.5.md';
const DW_CTX='Can you give me a menu of options for something other than wide eyed. maybe describe the face in anticipation. Micah is an athlete about to speak in tongues for the first time. Nate is looking at him about to go into the threshold. Here\u2019s what I have so far > He looked startled. His eyes stretched wide allowing a moment to happen.';
const DW_CTXW=165, DW_CTXMAX=500, DW_MAXW=6;
const DW_CHARS=9240, DW_WORDS=1430, DW_CEIL=700;

const DW_SENSES=[
 {n:'Involuntary autonomic response',s:'startle · shock',
  def:'Reflexive maximal opening triggered by the sympathetic nervous system.',
  ex:'Her eyes stretched wide before her mind caught up with the sound.',
  syn:['flew open','snapped open','sprang wide','went round','blew open','flared','shot wide','startled open','bulged','gaped'],
  ant:['narrowed','slitted','hooded','clenched shut'],
  nu:'Emphasises speed and lack of control \u2014 the body knows before the character does.'},
 {n:'Awe · receptive wonder',s:'sustained',
  def:'Sustained opening in the presence of something overwhelming or sacred.',
  ex:'His eyes stretched wide, drinking in the light as if sight alone weren\u2019t enough.',
  syn:['opened to it','went luminous','brimmed wide','dilated','unshuttered','drank in','rounded with wonder','held open','fixed wide'],
  ant:['glazed over','dulled','drooped','averted','shuttered'],
  nu:'Duration is the tell \u2014 awe holds the eyes open; shock merely throws them open.'},
 {n:'Anticipation at a threshold',s:'liminal readiness',hit:true,
  def:'The face preparing to receive \u2014 eyes open ahead of an event, making room for it.',
  ex:'His eyes stretched wide, allowing a moment to happen.',
  syn:['braced open','waited wide','made room','cleared','went vacant with readiness','hung open','suspended','poised','primed','stilled wide'],
  ant:['flinched','winced','screwed shut','guarded','recoiled'],
  nu:'The rarest and most literary sense \u2014 your excerpt already occupies it. The eyes become a doorway, not a reaction.'}];

const DW_VOICES=[
 ['Academic theorist','His palpebral aperture reached maximal dilation \u2014 a textbook orienting response.'],
 ['Hardboiled detective','His eyes went big and white, like a man watching his own verdict come in.'],
 ['Lyrical poet','His eyes unlatched like shutters before a storm of light.'],
 ['Battlefield commander','Eyes up, whites showing \u2014 the kid had seen it before we heard it.'],
 ['Revival preacher','His eyes flew open like the tomb on the third day!'],
 ['Child narrator','His eyes got so big I thought they\u2019d fall out and roll away.'],
 ['Weary nurse','His eyes went wide the way they do right before the body decides something for you.'],
 ['Sports announcer','Look at his eyes \u2014 he sees the whole field opening up!'],
 ['Villainous mastermind','That widening of the eyes \u2014 delicious. The precise moment comprehension arrives too late.'],
 ['AI concierge','Ocular aperture increased 40%. Emotional state: high arousal, valence undetermined.'],
 ['Whimsical fae guide','Oh, his eyes flung their little doors open, inviting the wonder in!'],
 ['Teen slangster','Bro\u2019s eyes were doing the most right now.']];

const DW_GRAD=['narrowed','open','widened','rounded','stretched wide','blown wide','bulging','straining from their sockets'];

const DW_MENUS=[
 {h:'The eyes, without \u201Cwide\u201D',lines:[
  'His eyes cleared, the way they did at the top of a jump.',
  'His pupils blew dark, fixed on nothing Nate could see.',
  'His gaze went past Jasper \u2014 past the room.',
  'His eyes unfocused, then locked, like a lens finding range.',
  'Something behind his eyes stood up.']},
 {h:'The whole face in anticipation',lines:[
  'His face opened.',
  'His jaw slackened, then set \u2014 the look he wore in the blocks before the gun.',
  'His face emptied of everything but readiness.',
  'His expression stilled, the way water stills before it boils.',
  'His lips parted around a breath he didn\u2019t take.',
  'Every muscle in his face let go at once.']},
 {h:'Nate\u2019s read',rec:'recommended for your POV',lines:[
  'Nate had seen that face before \u2014 on the line, half a second before the whistle. But never aimed at heaven.',
  'It wasn\u2019t fear on Micah\u2019s face. It was the look of a receiver tracking a ball no one else had thrown yet.',
  'Micah looked startled \u2014 no. Summoned.']}];

const chips=(a,c)=>`<div class="dw-chips">${a.map(x=>`<span class="dw-chip${c?' '+c:''}">${cwEsc(x)}</span>`).join('')}</div>`;
const dwRow=(k,v)=>`<div class="dw-row"><span class="k">${k}</span><span class="v">${v}</span></div>`;

const DW_SECTIONS=[
 {id:'def',t:'Definition',k:'definition',body:()=>`<p>A descriptive phrase indicating that the eyelids have pulled maximally open, exposing more sclera and iris \u2014 signalling shock, awe, terror, revelation, or intense receptivity.</p>
  <p>Distinct from the fossilised compound <i>wide-eyed</i> in that <b>\u201Cstretched\u201D foregrounds effort and strain</b>, as if the face were forced open by something arriving from within or without.</p>`},
 {id:'pron',t:'Pronunciation',k:'pronunciation',body:()=>`<div class="dw-rows">
  ${dwRow('IPA','<span class="dw-pill">/a\u026Az str\u025Bt\u0283t wa\u026Ad/</span>')}
  ${dwRow('phonetic','<i>EYEZ strecht WYDE</i>')}
  ${dwRow('syllables','3 \u2014 <i>eyes \u00b7 stretched \u00b7 wide</i>')}
  ${dwRow('stress','Two heavy stresses bookending a consonant-dense middle \u2014 naturally percussive')}
  ${dwRow('audio cue','The cluster in <i>stretched</i> (/str\u025Bt\u0283t/) is one of English\u2019s densest; it slows the mouth, mimicking effortful opening')}</div>`},
 {id:'pos',t:'Parts of speech',k:'pos',body:()=>`<div class="dw-rows">
  ${dwRow('primary','<b>Noun phrase + past participle + adverbial complement</b> \u2014 functions as an absolute construction (<i>His eyes stretched wide, he watched\u2014</i>) or as a full clause (<i>His eyes stretched wide.</i>)')}
  ${dwRow('verb reading','<i>stretched</i> can also be read as active past tense \u2014 a useful ambiguity for suggesting agency against involuntary reaction')}</div>`},
 {id:'senses',t:'Sense explorer',k:'senses \u00d7 3',body:()=>DW_SENSES.map((s,i)=>`<div class="dw-sense${s.hit?' hit':''}">
  <div class="sh"><span class="sn">${i+1}</span><span class="st">${s.n}</span><span class="dw-chip">${s.s}</span>${s.hit?'<span class="tag">your excerpt is here</span>':''}</div>
  <p style="margin:0">${s.def}</p>
  <p class="dw-ex">${cwEsc(s.ex)}</p>
  <div class="dw-rows">${dwRow('synonyms',chips(s.syn))}${dwRow('antonyms',chips(s.ant,'ant'))}</div>
  <p class="dw-nu">${s.nu}</p></div>`).join('')},
 {id:'reg',t:'Register & connotation',k:'register',body:()=>`<div class="dw-rows">
  ${dwRow('register','<i>Literary-neutral</i> \u2014 \u201Cstretched\u201D elevates it slightly above conversational <i>wide-eyed</i>')}
  ${dwRow('valence','Context-dependent: terror, ecstasy and revelation all wear this face')}</div>
  <div class="dw-bars">${[['intensity',80],['vulnerability',80],['physicality',90]].map(([l,v])=>`<div class="dw-bar"><span class="l">${l}</span><span class="tr"><i style="width:${v}%"></i></span><span class="v">${v}%</span></div>`).join('')}</div>
  <p class="dw-nu">Sliders are the model\u2019s read of the phrase, not a measurement of your sentence \u2014 they exist to be compared against the register you are already writing in.</p>`},
 {id:'tex',t:'Narrative texture',k:'texture',body:()=>`<div class="dw-rows">
  ${dwRow('sensory',chips(['visual (primary)','proprioceptive strain','exposure']))}
  ${dwRow('mood levers',chips(['liminality','possession','surrender','revelation','the body outpacing the mind']))}
  ${dwRow('symbolism','Windows thrown open; the self made permeable; witnessing against seeing; sclera as exposed whiteness \u2014 defencelessness')}
  ${dwRow('genre','Standard in horror and thriller (overused there); rarer and more potent in literary and spiritual fiction, where openness reads as <b>receptivity</b> rather than fear')}</div>`},
 {id:'col',t:'Collocations & idioms',k:'collocations',body:()=>`<div class="dw-rows">
  ${dwRow('collocations',chips(['eyes stretched wide with\u2026','stretched wide in the dark','stretched impossibly wide']))}
  ${dwRow('idioms',chips(['wide-eyed innocence','whites of his eyes'])+chips(['eyes like saucers \u2014 clich\u00e9','avoid'],'avoid'))}
  ${dwRow('refresher','Replace \u201Ceyes like saucers\u201D with function-based description \u2014 what the eyes are <b>doing</b> (making room, tracking, refusing to blink) rather than how big they are')}</div>`},
 {id:'morph',t:'Morphology & family',k:'morphology',body:()=>`<div class="dw-rows">
  ${dwRow('core verb','<i>stretch</i> \u2192 stretches, stretching, stretched')}
  ${dwRow('family',chips(['wide-eyed (adj.)','widen','widening','wide-open']))}
  ${dwRow('coinages',chips(['wide-blown','strain-wide','awe-wide'],'coin')+'<span style="font-family:var(--mono);font-size:9.5px;color:var(--faint)">coinage territory \u2014 one per book, at most</span>')}</div>`},
 {id:'voice',t:'Character voice variations',k:'voices \u00d7 12',body:()=>`<div class="dw-voices">${DW_VOICES.map(([r,l])=>`<div class="dw-voice"><span class="r">${r}</span><span class="l">${cwEsc(l)}</span></div>`).join('')}</div>
  <p class="dw-nu">Twelve registers on one beat. None is a suggestion for your page \u2014 the set exists so the register you want becomes visible by contrast.</p>`},
 {id:'sound',t:'Soundplay & rhyme',k:'soundplay',body:()=>`<div class="dw-rows">
  ${dwRow('rhymes <i>wide</i>',chips(['tide','ride','collide','divide','inside','astride']))}
  ${dwRow('slant <i>stretched</i>',chips(['wretched','etched','fetched','sketched']))}
  ${dwRow('alliterative',chips(['stretched','still','strained','struck','straining']))}
  ${dwRow('meter','Scans as <b>stress\u2013stress\u2013stress</b> with a consonant jam in the middle \u2014 it physically slows reading speed, which is useful for a suspended moment')}</div>`},
 {id:'trans',t:'Translations & cognates',k:'translations \u00b7 verify',body:()=>`<div class="dw-rows">
  ${dwRow('french','<i>les yeux \u00e9carquill\u00e9s</i> \u2014 the canonical idiom; strong')}
  ${dwRow('spanish','<i>los ojos desorbitados</i> (lit. \u201Cout of orbit\u201D \u2014 vivid) \u00b7 <i>ojos muy abiertos</i> (neutral)')}
  ${dwRow('german','<i>weit aufgerissene Augen</i> (lit. \u201Ctorn wide open\u201D \u2014 harsher than the English)')}
  ${dwRow('japanese','\u76ee\u3092\u898b\u958b\u3044\u305F (<i>me o mihiraita</i>, deliberate) \u00b7 \u76ee\u3092\u4e38\u304f\u3057\u305F (<i>me o maruku shita</i>, rounded \u2014 surprise)')}
  ${dwRow('nuance','German and Spanish encode the <b>violence</b> of the opening; Japanese distinguishes deliberate from reflexive. English readers infer that from context.')}</div>
  <div class="dw-refuse" style="background:rgba(226,178,74,.06);border-color:rgba(226,178,74,.3)">${cwIc('scale',{size:13,sw:1.8})}<span class="tx"><b>Lowest-confidence block in the report.</b> Register across languages is where a dictionary call is most likely to be smoothly wrong. Verify before any of it reaches a page.</span></div>`},
 {id:'watch',t:'Usage watchpoints',k:'watchpoints',body:()=>`<div class="dw-rows">
  ${dwRow('overuse','Eye-widening is among the most-used physical beats in commercial fiction. Ration it \u2014 once per scene at most.')}
  ${dwRow('ambiguity','Wide eyes read as <b>fear</b> by default. If you mean awe or readiness, anchor it with a second beat: breath, stillness, hands.')}
  ${dwRow('\u201Cstretched\u201D','Can tip into grotesque or body-horror in the wrong tonal frame.')}
  ${dwRow('your line','<b>The gerund trap.</b> <i>\u201Cstretched wide allowing a moment to happen\u201D</i> needs a comma or a restructure \u2014 as written, the participle dangles.')}</div>`},
 {id:'grad',t:'Semantic gradient',k:'gradient',body:()=>`<div class="dw-grad">${DW_GRAD.map((g,i)=>`${i?'<span class="dw-garrow">\u2192</span>':''}<span class="dw-gstep${g==='stretched wide'?' on':''}">${g}</span>`).join('')}</div>
  <p class="dw-nu">A ladder of intensity, not of quality. Your phrase sits one rung above <i>rounded</i> and well below the body-horror end.</p>`},
 {id:'focus',t:'Special focus \u2014 Micah at the threshold',k:'context-conditional',body:()=>`<p>Your scene is <b>pre-utterance anticipation</b>: an athlete\u2019s body coiling before speech that isn\u2019t his. Two craft notes, then the menus.</p>
  <div class="dw-rows">
  ${dwRow('craft note 1','You already have a superb athletic frame (<i>knees dropped into the count before a jump</i>). Lean into sports-body vocabulary for the face \u2014 readers will feel the continuity.')}
  ${dwRow('craft note 2','Nate is the viewpoint, so describe what Nate <b>reads</b>, not only what Micah displays.')}</div>
  ${DW_MENUS.map(m=>`<div class="dw-mh"><span class="t">${m.h}</span>${m.rec?`<span class="rec">${m.rec}</span>`:''}<hr></div>
  <div class="dw-lines">${m.lines.map(l=>`<div class="dw-line">${cwEsc(l)}</div>`).join('')}</div>`).join('')}
  <div class="dw-pick"><span class="cap">strongest fit for your passage</span>
  <p class="q">He looked startled \u2014 no, summoned. His face opened, making room for whatever was coming through.</p>
  <p class="why">Keeps your \u201Callowing a moment to happen\u201D instinct, fixes the dangling participle, and sharpens Nate\u2019s act of interpretation \u2014 which sets up \u201CHis tongue is on fire. Nate didn\u2019t know how he knew.\u201D</p></div>
  <p class="dw-nu">This block exists only because you supplied context. Without it the report stops at the gradient.</p>`},
 {id:'adv',t:'AI advisory notes',k:'required',body:()=>`<ul class="dw-adv">
  <li>Translations are simplified \u2014 verify register for German and Japanese before either reaches the page.</li>
  <li>The <b>Special Focus</b> alternatives are creative inference tuned to your excerpt\u2019s athletic and charismatic-worship registers \u2014 test them against your book\u2019s established voice.</li>
  <li>Frequency claims about eye-widening in commercial fiction reflect general corpus familiarity, not a cited study.</li>
  <li>Nothing in this report has been checked against your manuscript. It is a reference document, not a reading of your chapter.</li></ul>`}];

const DW_THIN=['voice','trans'];
/* a withheld block must reduce the count, not just the list */
const DW_THINW=250, DW_THINC=1620;
const dwWords=t=>t?DW_WORDS-DW_THINW:DW_WORDS;
const dwChars=t=>t?DW_CHARS-DW_THINC:DW_CHARS;

/* ---------- the report card ---------- */
function dictReportEl(o){
  o=Object.assign({tier:'std',open:['def','senses'],thin:false,saved:false,forThread:false,compact:false},o);
  const S={open:new Set(o.open),saved:o.saved,copied:false};
  const secs=()=>DW_SECTIONS.filter(s=>!(o.thin&&DW_THIN.includes(s.id)));
  const el=document.createElement('div'); el.className='dw-report';
  const draw=()=>{
    const list=secs();
    el.innerHTML=`<div class="dw-rhead"><span class="bt"><span class="kick">Writer\u2019s Dictionary \u00b7 report</span>
      <span class="ph">${cwEsc(DW_PHRASE)}</span>
      <span class="mt">${list.length} of ${DW_SECTIONS.length} sections \u00b7 ${dwWords(o.thin).toLocaleString()} words \u00b7 ${o.tier==='fast'?'fast tier (experimental)':'standard tier'} \u00b7 one call</span></span>
      <span class="dw-acts"><button class="dw-ab dw-copy${S.copied?' on':''}" title="Copy the report as markdown">${cwIc(S.copied?'check':'copy',{size:13,sw:1.8})}</button>
      <button class="dw-ab dw-save${S.saved?' on':''}" title="Save to the project as a resource file">${cwIc(S.saved?'check':'save',{size:13,sw:1.8})}</button></span></div>
    <div class="dw-idx">${DW_SECTIONS.map(s=>{const thin=o.thin&&DW_THIN.includes(s.id);
      return `<button class="dw-ic${thin?' thin':''}${S.open.has(s.id)?' on':''}" data-jump="${s.id}"${thin?' disabled title="Thinned by the fast tier \u2014 re-run on the standard tier for this section"':''}>${s.t.split(' \u2014 ')[0].toLowerCase()}</button>`;}).join('')}</div>
    <div class="dw-body">${list.map((s,i)=>`<div class="dw-sec${S.open.has(s.id)?' open':''}" data-sec="${s.id}">
      <button class="dw-sech"><span class="n">${String(i+1).padStart(2,'0')}</span><span class="t">${s.t}</span><span class="k">${s.k}</span>${cwIc('chevRight',{size:13,sw:2})}</button>
      <div class="dw-secb">${s.body()}</div></div>`).join('')}
      ${o.thin?`<div class="dw-refuse" style="background:rgba(226,178,74,.06);border-color:rgba(226,178,74,.3)">${cwIc('bolt',{size:13,sw:1.8})}<span class="tx"><b>Two sections came back thin on the fast tier</b> \u2014 voices and translations are withheld rather than half-filled. Withheld by name is the same rule every other widget uses on a failed block.</span></div>`:''}
      ${S.saved?`<div class="dw-saved">${cwIc('check',{size:13,sw:2.2})}<span>Saved to the project \u2014 <span class="p">resources/dictionary/eyes-stretched-wide.md</span> \u00b7 a file, never a standing influence</span></div>`:''}
      ${o.compact?'':`<div class="dw-weight"><div class="cap"><span>what rides \u00b7 one turn</span><span class="amt">${dwChars(o.thin).toLocaleString()} chars \u00b7 \u2248${Math.round(dwChars(o.thin)/DW_CEIL)}\u00d7 the one-shot ceiling</span></div>
        <div class="dw-wbar"><i style="width:${(DW_CEIL/dwChars(o.thin)*100).toFixed(1)}%"></i><i class="rest" style="width:${(100-DW_CEIL/dwChars(o.thin)*100).toFixed(1)}%"></i></div>
        <p class="no">Every other one-shot widget curates down to a <b>${DW_CEIL}-char ceiling</b>. A reference document can\u2019t be curated without becoming a different thing, so this widget has <b>no ceiling \u2014 it has a disclosure</b>: the whole report rides exactly one turn, and the cost is stated before you press, not after.${o.thin?' Two withheld sections make this report <b>lighter than a standard one</b> \u2014 the figure follows the blocks that actually returned.':''} Re-asking is a re-run, never a re-ship.</p></div>`}</div>`;
  };
  el.addEventListener('click',e=>{
    const h=e.target.closest('.dw-sech');
    if(h){ const id=h.closest('[data-sec]').dataset.sec; S.open.has(id)?S.open.delete(id):S.open.add(id); draw(); return; }
    const j=e.target.closest('[data-jump]');
    if(j){ const id=j.dataset.jump; S.open.has(id)?S.open.delete(id):S.open.add(id); draw(); return; }
    if(e.target.closest('.dw-copy')){ S.copied=true; draw(); setTimeout(()=>{S.copied=false;draw();},1400); return; }
    if(e.target.closest('.dw-save')){ S.saved=!S.saved; draw(); }
  });
  draw();
  return el;
}

/* ---------- panel ---------- */
function buildDictPanel(o){
  o=Object.assign({state:'input',tier:'std',phrase:DW_PHRASE,ctx:DW_CTX,over:false,open:['def','senses'],banner:null,live:true,onRun:null},o);
  const S={state:o.state,tier:o.tier,phrase:o.phrase,ctx:o.ctx,over:o.over};
  const root=document.createElement('div'); root.className='cw-panel dw-wide';
  if(o.live) root.appendChild(cwXBtn());
  root.insertAdjacentHTML('beforeend',`
    <div class="cw-eyebrow">Widget <span class="cw-rail oneshot">one-shot \u00b7 report</span> <span class="cw-stag">concept spring</span></div>
    <h2>${cwIc('dict',{size:17,sw:1.8})} Writer\u2019s Dictionary</h2>
    <p class="cw-sub">Look one word or phrase up and get <b>the whole lexical field back as a document</b> \u2014 senses, register, texture, collocations, voices, soundplay, watchpoints, and (only if you supply context) a menu tuned to your scene. One call, no curation: <b>the report is the artifact</b>.</p>
    <div class="cw-bslot"></div>
    <div class="dw-input"></div>
    <div class="dw-out" hidden></div>
    <div class="cw-foot">
      <span class="cw-fnote"><span class="cw-count"></span>The only press that spends is <b>Run</b> \u2014 and it lands the report in the room in the same motion.</span>
      ${o.live?'<button class="cw-btn ghost dw-cancel">Close</button>':''}
    </div>`);
  const bslot=root.querySelector('.cw-bslot');
  if(o.banner==='seed') bslot.innerHTML=`<div class="cw-banner seed">${cwIc('sparkle',{size:13,sw:1.8})}<span><b>Recommended and prefilled by Jill.</b> She seeded the phrase from your selection and pasted your own question as context \u2014 both editable, and neither has been run.</span></div>`;
  if(o.banner==='clone') bslot.innerHTML=`<div class="cw-banner clone">${cwIc('refresh',{size:13,sw:1.8})}<span><b>Re-opened from a committed turn.</b> The inputs came back; the report did not \u2014 a dictionary answer is never re-shipped from cache into a new turn. Running again is a <b>new</b> call and a new turn at the head.</span></div>`;

  const inp=root.querySelector('.dw-input'), out=root.querySelector('.dw-out');
  const wc=s=>s.trim()?s.trim().split(/\s+/).length:0;

  const renderInput=()=>{
    const pw=wc(S.phrase), over=pw>DW_MAXW, cw2=S.ctx===DW_CTX?DW_CTXW:wc(S.ctx);
    inp.innerHTML=`<div class="cw-field"><div class="cw-flabel">Target word or phrase <span class="src">${DW_MAXW} words max</span></div>
      <div class="dw-srcline">${cwIc('doc',{size:11,sw:1.8})}<b>Source: ${DW_SRC}</b> \u00b7 seeded from the editor selection</div>
      <input class="cw-in dw-ph" value="${cwEsc(S.phrase)}">
      <div class="dw-cap"><span class="n${over?' over':''}">${pw} / ${DW_MAXW} words</span><span class="why">a phrase, not a passage \u2014 the schema describes a lexical item</span></div></div>
    ${over?`<div class="dw-refuse">${cwIc('x',{size:13,sw:2})}<span class="tx"><b>That\u2019s a passage, not a lexical item.</b> Past six words there is no dictionary entry to write \u2014 the report would quietly become a critique. For a sentence-length beat use the <b>Gesture Playground</b> or <b>Show vs. Tell</b>; for a field of diction use <b>Lexical Gravity</b>. Run is off until the phrase fits.</span></div>`:''}
    <div class="cw-field"><div class="cw-flabel">Optional context <span class="src">tailors examples, register and the focus block</span></div>
      <textarea class="cw-in dw-ctx" rows="4" placeholder="What is the scene doing? Who is in it, and whose eyes are we behind?">${cwEsc(S.ctx)}</textarea>
      <div class="dw-cap"><span class="n${cw2>DW_CTXMAX?' over':''}">${cw2} / ${DW_CTXMAX} words</span><span class="why">${cw2?'context supplied \u2014 the report will carry a Special Focus block':'no context \u2014 the report stops at the semantic gradient'}</span></div></div>
    <div class="dw-runs">
      <button class="dw-run dw-std"${over?' disabled':''}><span class="n">${cwIc('search',{size:13,sw:1.9})} Run Dictionary Lookup</span><span class="m">standard tier \u00b7 ~12s \u00b7 all 15 sections</span></button>
      <button class="dw-run fast dw-fast"${over?' disabled':''}><span class="n">${cwIc('bolt',{size:13,sw:1.8})} Experimental: Run Lookup [Fast]</span><span class="m">fast tier \u00b7 ~4s \u00b7 thin sections are withheld, not filled</span></button></div>
    <div class="dw-lands">${cwIc('send',{size:13,sw:1.8})}<span><b>Pressing Run posts the report to the room.</b> There is nothing to curate here, so there is no second commit button \u2014 the honesty lives before the press: one call, up to ${DW_CHARS.toLocaleString()} characters, one turn.</span></div>
    <div class="cw-seam">no deterministic scaffold \u00b7 one model call \u00b7 sections stream in schema order and validate per block</div>`;
  };
  const renderOut=()=>{
    out.innerHTML=`<div class="dw-strip"><span class="tp">${cwEsc(DW_PHRASE)}</span>
      <span class="mono">${S.tier==='fast'?'fast tier \u00b7 experimental':'standard tier'}</span>
      <span class="mono">${S.tier==='fast'?DW_SECTIONS.length-DW_THIN.length:DW_SECTIONS.length} sections returned</span>
      <span class="lr-src gen">${cwIc('bot',{size:10,sw:1.9})} generated</span>
      <button class="cw-gen ghost dw-redo">${cwIc('refresh',{size:11,sw:1.8})} New lookup</button></div>`;
    out.appendChild(dictReportEl({tier:S.tier,thin:S.tier==='fast',open:o.open}));
    out.insertAdjacentHTML('beforeend',`<div class="lr-free">${cwIc('check',{size:13,sw:2.2})}<span><b>This is the copy that landed in the thread.</b> Reading, expanding, copying and saving are local \u2014 the room already has the report, and nothing you do here spends again.</span></div>`);
  };
  const render=()=>{
    inp.hidden=S.state!=='input'; out.hidden=S.state==='input';
    if(S.state==='input') renderInput(); else renderOut();
    root.querySelector('.cw-count').textContent=S.state==='input'?'':'posted \u00b7 ';
  };
  inp.addEventListener('input',e=>{
    if(e.target.classList.contains('dw-ph')){ S.phrase=e.target.value; const c=e.target.selectionStart; renderInput();
      const f=inp.querySelector('.dw-ph'); f.focus(); try{f.setSelectionRange(c,c);}catch(err){} return; }
    if(e.target.classList.contains('dw-ctx')) S.ctx=e.target.value;
  });
  inp.addEventListener('click',e=>{
    const b=e.target.closest('.dw-run'); if(!b||b.disabled||b.classList.contains('busy')) return;
    const fast=b.classList.contains('fast');
    b.classList.add('busy'); b.querySelector('.m').textContent=fast?'one fast call\u2026':'one call \u2014 fifteen sections, in order\u2026';
    setTimeout(()=>{ S.tier=fast?'fast':'std'; S.state='report'; render();
      if(o.live&&o.onRun) o.onRun({tier:S.tier,phrase:S.phrase,ctx:S.ctx}); }, fast?700:1150);
  });
  out.addEventListener('click',e=>{ if(e.target.closest('.dw-redo')){ S.state='input'; render(); } });
  if(o.live) root.querySelector('.dw-cancel').addEventListener('click',cwClose);
  render();
  return root;
}

/* ---------- live flow ---------- */
function mountDictFlow(id){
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
    m.innerHTML=(who==='jill'?`<div class="cw-who"><span class="dot"></span>Jill \u00b7 persona</div>`:`<div class="cw-who">You</div>`)+`<div class="cw-body">${html}</div>`;
    thread.appendChild(m); thread.scrollTop=thread.scrollHeight; return m;
  };
  const open=opts=> cwOpen(buildDictPanel(Object.assign({live:true,onRun:posted},opts)));
  const openBrowser=()=> cwOpen(buildWidgetBrowser(w=>{ if(w.id==='dict') open({}); },true,['dict']),true);

  function posted(d){
    cwClose();
    const m=add('you',`Looked up <span class="cw-q">\u201C${cwEsc(DW_PHRASE)}\u201D</span> \u2014 with the threshold scene as context. Full report below.`);
    const card=document.createElement('div'); card.className='dw-tcard';
    const head=document.createElement('button'); head.className='dw-tch';
    head.innerHTML=`<span class="ic">${cwIc('dict',{size:15,sw:1.8})}</span><span class="bt"><span class="nm">Writer\u2019s Dictionary \u00b7 <i>${cwEsc(DW_PHRASE)}</i></span>
      <span class="m">${d.tier==='fast'?DW_SECTIONS.length-DW_THIN.length:DW_SECTIONS.length} sections \u00b7 ${dwWords(o.thin).toLocaleString()} words \u00b7 rides this turn, then it\u2019s history</span></span><span class="ex">Expand</span>`;
    const body=document.createElement('div'); body.className='dw-tbody';
    body.appendChild(dictReportEl({tier:d.tier,thin:d.tier==='fast',open:['senses','focus'],compact:true}));
    head.addEventListener('click',()=>{ card.classList.toggle('open'); head.querySelector('.ex').textContent=card.classList.contains('open')?'Collapse':'Expand'; });
    card.appendChild(head); card.appendChild(body); m.querySelector('.cw-body').appendChild(card);
    const wrap=document.createElement('div'); wrap.className='cw-chipwrap';
    const chip=document.createElement('button'); chip.className='cw-chip';
    chip.innerHTML=`${cwIc('dict',{size:13,sw:1.8})} Writer\u2019s Dictionary <span class="m">same inputs \u00b7 look up again</span>`;
    chip.title='Presentation-only \u2014 re-opens the inputs, never the cached report';
    chip.addEventListener('click',()=> open({banner:'clone',state:'input'}));
    wrap.appendChild(chip); m.appendChild(wrap); thread.scrollTop=thread.scrollHeight;
    const ty=document.createElement('div'); ty.className='cw-msg jill';
    ty.innerHTML=`<div class="cw-who"><span class="dot"></span>Jill \u00b7 persona</div><div class="cw-typing"><i></i><i></i><i></i></div>`;
    setTimeout(()=>{ thread.appendChild(ty); thread.scrollTop=thread.scrollHeight; },500);
    setTimeout(()=>{
      let r=`Read it. Two things matter for your page. <b>Sense three</b> \u2014 anticipation at a threshold \u2014 is the one you\u2019re already writing, which is why \u201Cwide\u201D feels wrong: it\u2019s the fear sense by default, and you want the doorway. And the watchpoint on your own line is fair \u2014 <i>\u201Cstretched wide allowing a moment to happen\u201D</i> dangles.`;
      if(d.tier==='fast') r+=` The fast tier skipped voices and translations; neither was load-bearing here.`;
      r+=` I\u2019d take <span class="cw-q">\u201CHe looked startled \u2014 no, summoned. His face opened, making room for whatever was coming through.\u201D</span> and stay in Nate\u2019s read, since he\u2019s the one who has to not-know how he knows. Want me to take the paragraph that way?`;
      ty.querySelector('.cw-typing').outerHTML=`<div class="cw-body">${r}</div>`;
      thread.scrollTop=thread.scrollHeight;
    },2100);
  }

  add('you','\u201CHis eyes stretched wide allowing a moment to happen.\u201D I know that\u2019s not right and I don\u2019t know what I\u2019m reaching for. Micah is about to speak in tongues for the first time and Nate is watching him go into it.');
  const j=add('jill','Before I rewrite anything \u2014 that\u2019s a <span class="cw-q">lookup</span>, not a revision. The phrase is doing three different jobs in English and you want the rarest one. Let me put it through the Writer\u2019s Dictionary: senses, register, the clich\u00e9s to route around, and because you\u2019ll hand it the scene, a menu for the face in anticipation. It comes back as a document in the room \u2014 not as my opinion.');
  const reco=document.createElement('button'); reco.className='cw-reco';
  reco.innerHTML=`${cwIc('dict',{size:13,sw:1.8})} Writer\u2019s Dictionary <span class="m">prefilled \u00b7 \u201Ceyes stretched wide\u201D</span>`;
  reco.addEventListener('click',()=> open({banner:'seed'}));
  j.querySelector('.cw-body').appendChild(reco);
  host.querySelector('.cw-wbtn').addEventListener('click',openBrowser);
  return {open,openBrowser};
}

function mountDictFrame(id,opts){
  document.getElementById(id).appendChild(buildDictPanel(Object.assign({live:false},opts)));
}
function mountDictReport(id,opts){
  document.getElementById(id).appendChild(dictReportEl(opts||{}));
}
