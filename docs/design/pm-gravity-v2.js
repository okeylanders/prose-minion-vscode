/* Prose Minion — Lexical Gravity V2 · data + behavior
   Fixtures verbatim from ADR 2026-08-01 (Lexical Gravity Interpretive Grammar). */
(function () {
const SHARED_BEFORE = "\u201cSo your invisible friend is perfectly rational,\u201d he interrupted, pressing harder into the wound he'd just opened, \u201cbut mine means I need help?\u201d\n\nHe pressed his thumbnail into the seam of his jeans until it bit. Eyes fixed on the window reflection, not the view.\n\nQuiet. The kind that bruises.";

const LENSES = {
photography: {
  slug: 'photography', name: 'Photography', short: 'photography', source: 'built-in',
  logic: {
    premise: "Perception is selective record-making: what is framed and exposed becomes evidence, while what falls outside the frame still shapes the truth by its absence.",
    attention: {
      fg: ["what an observer selects from a larger field", "boundaries that include one fact and exclude another", "changes in visibility, legibility, and exposure", "traces that can become evidence or memory"],
      bg: ["the fantasy of a complete and neutral view", "detail that does not alter selection or interpretation", "visual decoration without an observer or consequence"]
    },
    axes: [
      { id: 'visibility', name: 'Visibility', poles: ['concealed', 'exposed'] },
      { id: 'selection', name: 'Selection', poles: ['outside the frame', 'inside the frame'] },
      { id: 'record-state', name: 'Record state', poles: ['fleeting impression', 'fixed record'] }
    ],
    roles: [
      { id: 'observer', name: 'Observer', desc: 'The perceiver whose position, attention, and choices determine what can be seen.' },
      { id: 'subject', name: 'Subject', desc: 'The person, object, or truth placed under attention and made available to interpretation.' },
      { id: 'frame', name: 'Frame', desc: 'The chosen boundary that grants relevance to what it includes and obscures what it excludes.' },
      { id: 'record', name: 'Record', desc: 'The durable impression left after a transient perception has been selected and fixed.' }
    ],
    dynamics: [
      { id: 'focus', op: 'Focus', mv: 'diffuse field \u2192 selected subject', ent: 'The selected detail gains explanatory weight, and competing details lose immediate authority.', aff: 'Creates a question about why this detail was selected and what the observer is refusing to see.' },
      { id: 'expose', op: 'Expose', mv: 'latent or protected truth \u2192 visible evidence', ent: 'Once the truth is legible, ignorance becomes harder to claim and response becomes more obligatory.', aff: 'Stores pressure in the gap between what is now known and what a character is willing to acknowledge.' },
      { id: 'crop', op: 'Crop', mv: 'context-rich field \u2192 bounded account', ent: 'The account becomes clearer but less complete; excluded context may challenge its fairness.', aff: 'Creates asymmetry between the persuasive image a character presents and the larger truth around it.' },
      { id: 'fix-record', op: 'Fix the record', mv: 'transient impression \u2192 durable memory', ent: 'A passing act becomes part of how the relationship will be interpreted later.', aff: 'Makes repair answerable to a remembered injury rather than allowing the moment to evaporate.' }
    ],
    guardrails: [
      'Do not treat the observer as neutral; framing is always a selection.',
      'Do not invent a camera, photograph, or visual fact that the passage does not contain.',
      'Do not equate concealment with guilt or exposure with moral truth.',
      'Prefer consequences of attention and record-making over decorative light imagery.'
    ]
  },
  degrees: {
    1: { n: ['aperture', 'exposure', 'frame', 'shutter', 'negative'], v: ['focus', 'expose', 'frame', 'develop', 'capture'], m: ['overexposed', 'blurred', 'sharp', 'backlit'] },
    2: { n: ['grain', 'contrast', 'darkroom', 'silhouette', 'light-leak'], v: ['crop', 'burn', 'fix', 'enlarge'], m: ['grainy', 'high-contrast', 'sepia', 'unfocused'] },
    3: { n: ['silver bath', 'ghosting', 'latency', 'contact sheet'], v: ['bracket', 'dodge', 'redevelop'], m: ['halated', 'solarized', 'undeveloped'] }
  },
  gradient: ['glance', 'look', 'gaze', 'study', 'frame', 'exposure', 'contact print'],
  cliches: [['picture-perfect', 'framed too carefully to trust'], ['a snapshot in time', 'one frame pulled from the reel'], ['rose-tinted lenses', 'printed warmer than it was shot'], ['the big picture', 'the whole contact sheet']],
  subs: { plan: 'framing', conflict: 'glare', agreement: 'focus', turning: 'the develop', ending: 'the final print' },
  metaphor: 'the whole evening a contact sheet he would never print',
  reading: {
    pos: [
      { el: 'Nate', role: 'observer', note: 'the editor of the exchange \u2014 his selection decides what the argument shows' },
      { el: "Ava's faith", role: 'subject', note: 'placed under attention and made available to interpretation' },
      { el: 'his false equivalence', role: 'frame', note: 'includes one fact and excludes the rest' },
      { el: 'her silence', role: 'record', note: 'begins converting the exchange from a fleeting injury into a record' }
    ],
    dyn: 'fix-record',
    entail: "Ava now has evidence that Nate may weaponize what she holds sacred when cornered. Later repair must answer that knowledge; ordinary banter cannot simply put the moment outside the frame.",
    after: "Nate narrowed the whole argument to one exposed frame: her invisible friend against his. When Ava said nothing, the silence fixed the image; whatever apology came next would have to answer what it showed."
  }
},
music: {
  slug: 'music', name: 'Music', short: 'music', source: 'built-in',
  logic: {
    premise: "Meaning unfolds in time: voices establish patterns, answer or interrupt one another, create expectations, and make silence active whenever resolution is delayed.",
    attention: {
      fg: ["timing between action and response", "repetition, variation, and broken patterns", "how separate voices support, compete with, or interrupt one another", "silence and delay as active parts of an exchange"],
      bg: ["isolated statements detached from their sequence", "silence treated as empty space", "emotional intensity without rhythm, expectation, or response"]
    },
    axes: [
      { id: 'relation', name: 'Voice relation', poles: ['consonance', 'dissonance'] },
      { id: 'time', name: 'Temporal pressure', poles: ['pulse', 'suspension'] },
      { id: 'closure', name: 'Closure', poles: ['unresolved', 'resolved'] }
    ],
    roles: [
      { id: 'voice', name: 'Voice', desc: 'A character, desire, or claim that establishes a distinct line in the exchange.' },
      { id: 'countervoice', name: 'Countervoice', desc: 'A responding line whose agreement, resistance, or independence changes the meaning of the first.' },
      { id: 'pulse', name: 'Pulse', desc: 'The established timing or repeated pattern against which changes become perceptible.' },
      { id: 'rest', name: 'Rest', desc: 'A bounded absence of sound or response that holds expectation rather than erasing it.' }
    ],
    dynamics: [
      { id: 'syncopate', op: 'Syncopate', mv: 'expected response \u2192 displaced or interrupted response', ent: 'The established pattern can no longer predict what comes next.', aff: 'Creates alertness and instability by making a familiar relationship miss its expected beat.' },
      { id: 'modulate', op: 'Modulate', mv: 'established tonal center \u2192 new tonal center', ent: 'Earlier words remain present but acquire a different emotional meaning under the new relation.', aff: 'Turns an apparently familiar exchange into a new kind of conversation whose rules are not yet settled.' },
      { id: 'introduce-dissonance', op: 'Introduce dissonance', mv: 'compatible voices \u2192 strained interval', ent: 'The voices can coexist, but their relation now produces pressure that asks for continuation or resolution.', aff: 'Stores energy in a disagreement that neither silence nor forward motion has yet answered.' },
      { id: 'hold-rest', op: 'Hold the rest', mv: 'active exchange \u2192 charged silence', ent: 'The missing response becomes meaningful, and the initiating voice must remain exposed inside the pause.', aff: 'Makes withheld reply an unresolved event that changes the next permissible beat.' }
    ],
    guardrails: [
      'Do not make every exchange harmonious; dissonance can be structurally honest.',
      'Do not invent audible music, instruments, or performance where the passage supplies none.',
      'Do not treat silence as consent, forgiveness, or emotional emptiness.',
      'Prefer timing and relation among voices over ornamental sound vocabulary.'
    ]
  },
  degrees: {
    1: { n: ['tempo', 'chord', 'key', 'refrain', 'cadence'], v: ['tune', 'resolve', 'swell', 'hum'], m: ['off-key', 'muted', 'resonant', 'minor'] },
    2: { n: ['dissonance', 'downbeat', 'tremolo', 'rest', 'interval'], v: ['modulate', 'syncopate', 'harmonize', 'transpose'], m: ['staccato', 'legato', 'atonal'] },
    3: { n: ['coda', 'attack', 'decay', 'overtone', 'cadenza'], v: ['orchestrate', 'improvise', 'retune'], m: ['contrapuntal', 'unresolved', 'polyphonic'] }
  },
  gradient: ['plan', 'outline', 'pattern', 'sequence', 'arrangement', 'composition', 'score'],
  cliches: [['struck a chord', 'resonated in a minor key'], ['music to my ears', 'landed like a held note'], ['marching to their own drum', 'keeping a time signature nobody else could count'], ['change their tune', 'modulate mid-phrase']],
  subs: { plan: 'score', conflict: 'dissonance', agreement: 'harmony', turning: 'key change', ending: 'coda' },
  metaphor: 'her patience a held note going flat',
  reading: {
    pos: [
      { el: 'Nate', role: 'voice', note: 'a distinct line pressing its claim into the exchange' },
      { el: 'Ava', role: 'countervoice', note: 'the responding line whose reply would change what his means' },
      { el: 'their old back-and-forth', role: 'pulse', note: 'the familiar timing that makes his interruption perceptible as a break' },
      { el: 'her silence', role: 'rest', note: 'a bounded absence that holds expectation rather than erasing it' }
    ],
    dyn: 'hold-rest',
    entail: "Nate's accusation continues sounding inside the withheld answer. Their old conversational cadence cannot resume honestly until the dissonance is acknowledged.",
    after: "Nate cut across her sentence and drove the argument into a harsher key. Ava's answer never arrived; the rest held between them, unresolved, and the old cadence of their friendship could not simply resume."
  }
},
streetball: {
  slug: 'basketball-streetball-friction', name: 'Asphalt Friction & Streetball Energy', short: 'asphalt friction & streetball energy', source: 'project', originQuery: 'basketball', variant: 'Streetball Friction',
  logic: {
    premise: "An encounter is an improvised contest for space, control, and witnessed legitimacy; without a referee, boundaries matter most when someone crosses one and the other person decides whether play can continue.",
    attention: {
      fg: ["who controls the available space and pace", "feints that manipulate another person into committing", "contact, boundary violations, and what goes uncalled", "reputation created by how pressure is answered in public or remembered afterward"],
      bg: ["the assumption that formal rules will enforce fairness", "private intention when outward action has already changed the encounter", "motion that does not alter leverage, access, or respect"]
    },
    axes: [
      { id: 'control', name: 'Control', poles: ['on defense', 'in possession'] },
      { id: 'space', name: 'Available space', poles: ['contained', 'open lane'] },
      { id: 'standing', name: 'Social standing', poles: ['exposed', 'respected'] }
    ],
    roles: [
      { id: 'ballhandler', name: 'Ballhandler', desc: 'The actor with initiative who controls the immediate direction and risks losing credibility with the move.' },
      { id: 'defender', name: 'Defender', desc: 'The person forced to read intention, protect a boundary, and choose how much pressure to absorb.' },
      { id: 'court', name: 'Court', desc: 'The social or physical space whose constraints determine which moves are available and visible.' },
      { id: 'witness', name: 'Witness', desc: 'The audience or remembered future self before whom the encounter establishes reputation and consequence.' }
    ],
    dynamics: [
      { id: 'sell-feint', op: 'Sell the feint', mv: 'declared direction \u2192 committed opposite direction', ent: 'The other person acts on a false read, and apparent intention becomes less trustworthy afterward.', aff: 'Creates future hesitation: the next sincere move may still be read as manipulation.' },
      { id: 'drive-lane', op: 'Drive the lane', mv: 'contested boundary \u2192 claimed interior space', ent: 'The defender must yield, collide, or expose another opening; neutrality is no longer available.', aff: 'Forces a consequential response by turning pressure into an immediate boundary decision.' },
      { id: 'uncalled-foul', op: 'Commit an uncalled foul', mv: 'accepted contest \u2192 boundary violation without external judgment', ent: 'The injured party, not an authority, must decide whether the encounter can continue and on what terms.', aff: 'Stores accountability in the absence of enforcement; continuation itself becomes conditional.' },
      { id: 'check-ball', op: 'Check the ball', mv: 'stopped play \u2192 mutually acknowledged restart', ent: 'Resumption requires a minimal exchange of recognition, but it does not erase the previous contact.', aff: 'Makes renewed contact or conversation depend on consent that may be delayed or withheld.' }
    ],
    guardrails: [
      'Do not invent a game, crowd, court, or physical violence where the passage supplies none.',
      'Do not romanticize cruelty as toughness or treat injury as proof of weakness.',
      'Do not assume winning grants moral legitimacy.',
      'Prefer leverage, boundary, response, and reputation over dense basketball jargon.'
    ]
  },
  degrees: {
    1: { n: ['asphalt', 'hoop', 'chain-link', 'pavement', 'drive', 'dunk', 'foul'], v: ['slam', 'fake', 'hustle', 'dribble', 'challenge', 'juke', 'bounce'], m: ['rough', 'relentless', 'gritty', 'bare-knuckle', 'fast', 'unpolished'] },
    2: { n: ['blacktop', 'iron', 'pickup', 'isolation', 'trash-talk', 'stoppage', 'playground'], v: ['shake', 'bluff', 'crossover', 'call-check', 'strut', 'stutter-step', 'carve'], m: ['double-teamed', 'uncalled', 'iron-hard', 'foul-mouthed', 'raw', 'asphalt-pitted'] },
    3: { n: ['chain-mesh', 'half-court', 'handle', 'finger-roll', 'heat-check', 'ankle-breaker', 'brick'], v: ['freeze', 'sell', 'brick', 'sky', 'strip', 'disrobe', 'blast'], m: ['street-tested', 'netless', 'off-grid', 'unforgiving', 'high-wire', 'chain-rattled'] }
  },
  gradient: ['pavement', 'hoop', 'drive', 'blacktop', 'crossover', 'chain-mesh', 'ankle-breaker', 'heat-check'],
  cliches: [['no harm, no foul', 'uncalled scrapes on rough asphalt'], ['take it to the house', 'carving straight into the iron'], ['game changer', 'a brutal ankle-breaker'], ['airball', 'a hollow miss past bare chain-link']],
  subs: { plan: 'playbook', conflict: 'clash', agreement: 'check-call', turning: 'breakdown', ending: 'game-shot' },
  metaphor: 'social friction as an unrefereed blacktop game played against unforgiving iron',
  reading: {
    pos: [
      { el: 'Nate', role: 'ballhandler', note: 'holds conversational initiative \u2014 and risks his credibility with the move' },
      { el: 'Ava', role: 'defender', note: 'protecting the boundary around her faith, choosing how much pressure to absorb' },
      { el: 'the car', role: 'court', note: 'the constrained space that limits which moves are available' },
      { el: 'each of them', role: 'witness', note: 'the encounter sets what Nate is remembered to do under pressure' }
    ],
    dyn: 'uncalled-foul',
    entail: "No authority can reset the exchange for them. Ava now controls whether conversation resumes and on what terms; Nate cannot treat continued proximity as proof that the foul did no damage.",
    after: "Cornered, Nate sold the feint and drove at the one boundary Ava expected him to respect. No whistle came. Her silence checked the game dead, leaving him to learn whether she would ever put the ball back in play."
  }
}
};

const LIBRARY = [
  { key: 'photography', name: 'Photography', words: 'aperture \u00b7 exposure \u00b7 frame' },
  { key: 'music', name: 'Music', words: 'tempo \u00b7 chord \u00b7 key' },
  { name: 'Mathematics', words: 'sum \u00b7 angle \u00b7 proof', stub: true },
  { name: 'Weather', words: 'front \u00b7 drizzle \u00b7 thaw', stub: true },
  { name: 'Botany', words: 'root \u00b7 stem \u00b7 bloom', stub: true },
  { name: 'Architecture', words: 'threshold \u00b7 beam \u00b7 wall', stub: true },
  { name: 'Kinetic Biomechanics & Court Friction', words: 'stride \u00b7 rubber \u00b7 traction', term: 'basketball', v1: true },
  { key: 'streetball', name: 'Asphalt Friction & Streetball Energy', words: 'asphalt \u00b7 hoop \u00b7 chain-link', term: 'basketball' },
  { name: 'Hardwood Tactics & Geometric Precision', words: 'rim \u00b7 court \u00b7 arc', term: 'basketball', v1: true },
  { name: 'Variable State \u2014 Mutability & Constancy', words: 'state \u00b7 variable \u00b7 change', term: 'code vs prose', v1: true },
  { name: 'Syntax Tree \u2014 Structure & Parsing', words: 'structure \u00b7 branch \u00b7 node', term: 'code vs prose', v1: true },
  { name: 'Compile Time \u2014 Precision & Execution', words: 'syntax \u00b7 logic \u00b7 input', term: 'code vs prose', v1: true },
  { name: 'Gallery and Conservation \u2014 curatorial care', words: 'room \u00b7 label \u00b7 glass', term: 'visual art', v1: true },
  { name: 'Composition and Light \u2014 framing the view', words: 'view \u00b7 light \u00b7 shadow', term: 'visual art', v1: true },
  { name: 'Pigment and Surface \u2014 studio materiality', words: 'color \u00b7 mark \u00b7 edge', term: 'visual art', v1: true }
];

const S = { lens: 'photography', reach: 2, weight: 60, metaphor: false, logicTab: 'attention', fieldTab: 'field', pos: 'n' };
const $ = (id) => document.getElementById(id);
const lens = () => LENSES[S.lens];
const LENS_ICON = '<svg class="icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><path d="M10.4 21.9a10 10 0 0 0 9.9-15.4M13.6 2.1a10 10 0 0 0-9.9 15.4"/></svg>';

function reachLabel() { return S.reach + '\u00b0 \u00b7 ' + (S.reach == 1 ? 'core vocabulary only' : S.reach == 2 ? 'core + adjacent' : 'core + far associations'); }
function weightLabel() { const w = S.weight; const d = w <= 15 ? 'trace' : w <= 35 ? 'subtle' : w <= 65 ? 'forward' : w <= 85 ? 'insistent' : 'saturating'; return w + '% \u00b7 ' + d; }

/* ---------- library ---------- */
function renderLibrary() {
  $('lgLenses').innerHTML = LIBRARY.map((c, i) => {
    const sel = c.key === S.lens ? ' is-selected' : '';
    const v1 = c.v1 ? ' is-v1' : '';
    const term = c.term ? '<span class="lgv2-lens-term">' + c.term + '</span>' : '';
    const tag = c.v1 ? '<em class="lgv2-v1tag">v1</em>' : '';
    return '<button type="button" class="lgv2-lens' + sel + v1 + (c.term ? ' has-term' : '') + '" data-i="' + i + '">' + term + LENS_ICON +
      '<span class="lgv2-lens-name">' + c.name + tag + '</span><span class="lgv2-lens-words">' + c.words + '</span></button>';
  }).join('');
  $('lgLenses').querySelectorAll('.lgv2-lens').forEach(btn => btn.addEventListener('click', () => pickLens(LIBRARY[+btn.dataset.i])));
  $('lgCount').textContent = LIBRARY.length;
}
function pickLens(card) {
  const note = $('lgLensNote');
  if (card.v1) {
    note.className = 'lgv2-note-v1';
    note.innerHTML = '<b>\u201c' + card.name + '\u201d is a v1 lens \u2014 word field only.</b> Interpretive structure can\u2019t be reconstructed from a word list, so it can\u2019t be installed under the v2 contract. The file on disk is untouched. <button type="button" id="lgRegen">Regenerate from \u201c' + card.term + '\u201d</button>';
    $('lgRegen').addEventListener('click', function () {
      note.className = 'lgv2-note-ok';
      note.innerHTML = 'Regeneration queued for <b>\u201c' + card.name + '\u201d</b> \u2014 the v2 draft will land in Create New with premise, attention, axes, roles, dynamics, and guardrails.';
    });
    return;
  }
  if (card.stub) {
    note.className = 'lgv2-note-dim';
    note.textContent = 'v2 built-in \u2014 this design pull carries full grammar fixtures for Photography, Music, and Asphalt Friction & Streetball Energy only. Pick one of those to drive the inspector.';
    return;
  }
  note.className = ''; note.innerHTML = '';
  if (S.lens === card.key) return;
  S.lens = card.key;
  renderLibrary(); renderLogic(); renderField(); renderDirective(); runPreview();
}

/* ---------- lens logic inspector ---------- */
function renderLogic() {
  const L = lens();
  $('lgLogicName').textContent = L.short;
  $('lgPremise').textContent = '\u201c' + L.logic.premise + '\u201d';
  document.querySelectorAll('#lgLtabs button').forEach(b => b.classList.toggle('is-on', b.dataset.t === S.logicTab));
  const g = L.logic; let h = '';
  if (S.logicTab === 'attention') {
    h = '<div class="lgv2-att"><div><div class="lgv2-lcap">Foregrounds</div><ul class="lgv2-list">' + g.attention.fg.map(x => '<li>' + x + '</li>').join('') + '</ul></div>' +
      '<div><div class="lgv2-lcap">Backgrounds</div><ul class="lgv2-list is-bg">' + g.attention.bg.map(x => '<li>' + x + '</li>').join('') + '</ul></div></div>';
  } else if (S.logicTab === 'axes') {
    h = g.axes.map(a => '<div class="lgv2-axis"><span class="lgv2-axis-name">' + a.name + '</span><span class="lgv2-axis-track"><em>' + a.poles[0] + '</em><i></i><em>' + a.poles[1] + '</em></span></div>').join('');
  } else if (S.logicTab === 'roles') {
    h = g.roles.map(r => '<div class="lgv2-role"><em>' + r.name + '</em><span>' + r.desc + '</span></div>').join('');
  } else if (S.logicTab === 'dynamics') {
    h = g.dynamics.map(d => '<div class="lgv2-dyn"><div class="lgv2-dyn-head"><b>' + d.op + '</b><span>' + d.mv + '</span></div><div class="lgv2-dyn-line"><i>entails</i>' + d.ent + '</div><div class="lgv2-dyn-line"><i>affords</i>' + d.aff + '</div></div>').join('');
  } else {
    h = '<ul class="lgv2-list is-guard">' + g.guardrails.map(x => '<li>' + x + '</li>').join('') + '</ul>';
  }
  $('lgLogicBody').innerHTML = h;
  $('lgLogicBody').scrollTop = 0;
}

/* ---------- lexical fieldbox ---------- */
function renderField() {
  const L = lens();
  $('lgFieldLens').textContent = L.short;
  document.querySelectorAll('#lgFtabs button').forEach(b => b.classList.toggle('is-on', b.dataset.f === S.fieldTab));
  let h = '';
  if (S.fieldTab === 'field') {
    h = '<div class="lgv2-pos">' + [['n', 'nouns'], ['v', 'verbs'], ['m', 'modifiers']].map(p => '<button type="button" data-p="' + p[0] + '" class="' + (S.pos === p[0] ? 'is-on' : '') + '">' + p[1] + '</button>').join('') + '</div>';
    for (let d = 1; d <= S.reach; d++) {
      const op = d === 1 ? '' : d === 2 ? 'style="opacity:.78"' : 'style="opacity:.58"';
      h += '<div class="lgv2-degree"><span>' + d + '\u00b0</span><div>' + L.degrees[d][S.pos].map(w => '<em ' + op + '>' + w + '</em>').join('') + '</div></div>';
    }
    if (S.metaphor) h += '<div class="lgv2-metaphor"><b>metaphor seed</b>' + L.metaphor + '</div>';
  } else if (S.fieldTab === 'gradient') {
    h = '<div class="lgv2-gradient">' + L.gradient.map(w => '<em>' + w + '</em>').join('<span>\u2192</span>') + '</div><div class="lgv2-gradcap">ordered climb \u2014 leftmost plain, rightmost fully lens-native</div>';
  } else if (S.fieldTab === 'subs') {
    h = '<table class="lgv2-subs"><tr><th>ordinary</th><th>through the lens</th></tr>' + Object.entries(L.subs).map(e => '<tr><td>' + e[0] + '</td><td>' + e[1] + '</td></tr>').join('') + '</table>';
  } else {
    h = L.cliches.map(c => '<div class="lgv2-cliche"><s>' + c[0] + '</s><span>\u2192</span><em>' + c[1] + '</em></div>').join('');
  }
  $('lgFieldBody').innerHTML = h;
  if (S.fieldTab === 'field') $('lgFieldBody').querySelectorAll('.lgv2-pos button').forEach(b => b.addEventListener('click', () => { S.pos = b.dataset.p; renderField(); }));
}

/* ---------- preview (ADR §5 composite) ---------- */
const SKEL = '<div class="lgv2-skel"><i></i><i></i><i></i></div>';
function readingHTML() {
  const L = lens(); const R = L.reading;
  const d = L.logic.dynamics.find(x => x.id === R.dyn);
  return '<div class="lgv2-readcap">What the lens noticed</div>' +
    '<div class="lgv2-posrows">' + R.pos.map(p => '<div class="lgv2-posrow"><b>' + p.el + '</b><span class="arr">\u2192</span><em>' + p.role + '</em><span class="note">\u2014 ' + p.note + '</span></div>').join('') + '</div>' +
    '<div class="lgv2-readrow"><i>selected dynamic</i><span class="lgv2-dynchip">' + d.op + '</span><span class="mv">' + d.mv + '</span></div>' +
    '<div class="lgv2-readrow is-entail"><i>open entailment</i><p>' + R.entail + '</p></div>';
}
let previewTimer = null;
function runPreview() {
  $('lgPrevCap').textContent = 'one fast-tier call \u00b7 sample pull at ' + S.weight + '%';
  $('lgReading').innerHTML = SKEL;
  $('lgAfter').innerHTML = SKEL;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    $('lgReading').innerHTML = readingHTML();
    $('lgAfter').textContent = lens().reading.after;
  }, 900);
}

/* ---------- directive frame ---------- */
function renderDirective() {
  const L = lens(); const g = L.logic;
  const degs = [];
  for (let d = 1; d <= S.reach; d++) degs.push('Degree ' + d + ': nouns [' + L.degrees[d].n.join(', ') + ']; verbs [' + L.degrees[d].v.join(', ') + ']; modifiers [' + L.degrees[d].m.join(', ') + '].');
  const txt = '<prose-directive id="pd-preview" family="lexical-gravity" revision="2">\n' +
    'This is a standing passage-prose directive. Keep it dormant during analysis, critique, planning, and ordinary conversation. Apply it only when you compose or revise story prose for the writer.\n' +
    'Lens: ' + L.name + ' \u2014 v2 interpretive grammar with a lexical realization layer.\n' +
    'Premise: ' + g.premise + '\n' +
    'Foreground: ' + g.attention.fg.join('; ') + '.\n' +
    'Set aside: ' + g.attention.bg.join('; ') + '.\n' +
    'Roles: ' + g.roles.map(r => r.name).join(', ') + '. Axes: ' + g.axes.map(a => a.name + ' (' + a.poles.join(' <-> ') + ')').join('; ') + '.\n' +
    'Dynamics \u2014 select at most one per local beat: ' + g.dynamics.map(d => d.op + ' (' + d.mv.replace(/\u2192/g, '->') + ')').join('; ') + '.\n' +
    'Ordering: 1) preserve scene facts, viewpoint, character voice, and requested meaning; 2) position existing scene elements in the lens\u2019s roles or axes only where the fit is genuine; 3) select at most one dynamic for a local beat; 4) let its entailment sharpen attention, relationship, expectation, or instability where that matters to a character concern; 5) only then realize the move through the lexical field.\n' +
    'If the passage offers no honest mapping, keep the influence subtle or do nothing. Never invent a prop, secret, intention, or plot event to demonstrate the lens.\n' +
    'Guardrails: ' + g.guardrails.join(' ') + '\n' +
    'Weight: ' + S.weight + '/100. Let this grammar influence diction and imagery at that intensity without making every sentence announce the lens.\n' +
    'Reach: ' + S.reach + '/3. Draw only from vocabulary degree' + (S.reach > 1 ? 's 1 through ' + S.reach : ' 1') + '.\n' +
    'Metaphor pull: ' + (S.metaphor ? 'on \u2014 explicit cross-domain comparison is permitted where it earns its place; seed: ' + L.metaphor + '.' : 'off \u2014 the grammar stays active; prefer lexical influence over explicit comparison.') + '\n' +
    degs.join('\n') + '\n' +
    'Gradient: ' + L.gradient.join(', ') + '.\n' +
    'Useful substitutions: ' + Object.entries(L.subs).map(e => e[0] + ' \u2192 ' + e[1]).join('; ') + '.\n' +
    'Avoid the worn form when the fresh alternative fits: ' + L.cliches.map(c => c[0] + ' \u2192 ' + c[1]).join('; ') + '.\n' +
    'Preserve character voice, scene facts, clarity, and the writer\u2019s requested meaning. The directive bends choices; it does not overwrite the story.\n' +
    '</prose-directive>';
  $('lgDirective').textContent = txt;
}

/* ---------- wiring ---------- */
window.lgSwitchTab = function (which) {
  $('lg-tab-create').classList.toggle('is-on', which === 'create');
  $('lg-tab-library').classList.toggle('is-on', which === 'library');
  $('lg-tab-create').setAttribute('aria-selected', which === 'create');
  $('lg-tab-library').setAttribute('aria-selected', which === 'library');
  $('lg-panel-create').style.display = which === 'create' ? 'block' : 'none';
  $('lg-panel-library').style.display = which === 'library' ? 'block' : 'none';
};
document.querySelectorAll('#lgLtabs button').forEach(b => b.addEventListener('click', () => { S.logicTab = b.dataset.t; renderLogic(); }));
document.querySelectorAll('#lgFtabs button').forEach(b => b.addEventListener('click', () => { S.fieldTab = b.dataset.f; renderField(); }));
$('lgReach').addEventListener('input', function () { S.reach = +this.value; $('lgReachVal').textContent = reachLabel(); renderField(); renderDirective(); });
$('lgWeight').addEventListener('input', function () { S.weight = +this.value; $('lgWeightVal').textContent = weightLabel(); $('lgPrevCap').textContent = 'one fast-tier call \u00b7 sample pull at ' + S.weight + '%'; renderDirective(); });
$('lgMet').addEventListener('click', function () { S.metaphor = !S.metaphor; this.classList.toggle('is-on', S.metaphor); this.setAttribute('aria-checked', S.metaphor); renderField(); renderDirective(); });
$('lgPreviewBtn').addEventListener('click', runPreview);
$('lgBefore').value = SHARED_BEFORE;

renderLibrary(); renderLogic(); renderField(); renderDirective();
$('lgReachVal').textContent = reachLabel(); $('lgWeightVal').textContent = weightLabel();
$('lgReading').innerHTML = readingHTML(); $('lgAfter').textContent = lens().reading.after;
})();
