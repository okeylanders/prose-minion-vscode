/* #49's frames. The board frames reuse #63's templates (window.MB).
   Nothing here is product code. */
(() => {
  const { icon, KINDS, NOTES, kindOf, bandsOf, tab } = window.MB;
  const mem = (id) => NOTES.find((n) => n.id === id);
  const titled = (n) => `<b>${icon(n.kind, 13)}${n.title}</b>`;
  const full = `<span class="pm-mr-full">${icon('eye', 10)}Loads in full</span>`;

  /* ---------- the cards ---------- */
  const actions = (name, { edit, off } = {}) => `<div class="pm-mr-actions">
    <button type="button" class="pm-ws-session-primary" aria-label="Apply: ${name}" ${off ? 'aria-disabled="true" style="opacity:.42"' : ''}>Apply</button>
    <button type="button" class="pm-ws-session-quiet" aria-label="Dismiss: ${name}">Dismiss</button>
    ${edit ? '<button type="button" class="pm-ws-session-quiet">Edit first…</button>' : ''}
    <button type="button" class="pm-ws-session-link">Show on the board</button></div>`;
  const head = (what, label, pinned) => `<div class="pm-mr-card-head"><span class="pm-mr-what">${icon(what, 12)}${label}</span>${pinned ? full : ''}</div>`;
  const why = (text) => `<p class="pm-mr-why"><i>Why</i>${text}</p>`;

  const CARDS = {
    merge: (o = {}) => `<li class="pm-mr-card${o.stale ? ' pm-mr-card-stale' : ''}" aria-label="Proposal: merge 2 memories">
      ${head('merge', 'Merge 2 memories', true)}
      ${why('Both say the watch runs backward; one adds when it starts.')}
      <div class="pm-mr-side"><span>Now</span>${titled(mem('mem-4d5e6f'))}<p>${mem('mem-4d5e6f').summary}</p></div>
      <div class="pm-mr-side"><span>Now</span>${titled(mem('mem-1a2b3c'))}<p>${mem('mem-1a2b3c').summary}</p></div>
      <div class="pm-mr-side pm-mr-after"><span>Combined · canon<em style="font-style:normal">118 words → 64</em></span><b>${icon('canon', 13)}The Rabbit’s watch runs backward after the fall</b><p>It keeps ordinary time until Alice lands, then loses a minute for every minute. He checks it eleven times in chapter three.</p><button type="button" class="pm-ws-session-link" aria-expanded="false">Show the whole text</button></div>
      <p class="pm-mr-effect">Apply saves the combined memory and marks the 2 originals superseded. They stay under older memories. Both originals load in full, so the combined memory will too.</p>
      ${o.stale ? '<p class="pm-mr-stale" role="status">One of these memories changed since the review. Dismiss this, or review again.</p>' : ''}
      ${actions('merge 2 memories', { edit: true, off: o.stale })}</li>`,
    tighten: () => `<li class="pm-mr-card" aria-label="Proposal: tighten ${mem('mem-9c0d1e').title}">
      ${head('tighten', 'Tighten')}
      ${why('The same point in about half the words.')}
      <div class="pm-mr-side"><span>Now<em style="font-style:normal">86 words</em></span>${titled(mem('mem-9c0d1e'))}<p>Every game and rule in Wonderland shifts as soon as Alice has worked it out, whether that is croquet with its flamingos, the trial and its order of verdict and sentence, or simply how big she is, so that nothing she becomes good at carries over…</p></div>
      <div class="pm-mr-side pm-mr-after"><span>Shorter<em style="font-style:normal">41 words</em></span><p>Wonderland’s rules change the moment Alice learns them: croquet, the trial, her own size. Nothing she gets good at carries over to the next scene.</p></div>
      <p class="pm-mr-effect">Apply replaces this memory’s text. Its title, summary and kind stay as they are.</p>
      ${actions(`tighten ${mem('mem-9c0d1e').title}`, { edit: true })}</li>`,
    retitle: () => `<li class="pm-mr-card" aria-label="Proposal: retitle ${mem('mem-3a4b5c').title}">
      ${head('retitle', 'Retitle')}
      ${why('The title asks about winding; the note is about who owns the watch.')}
      <div class="pm-mr-side"><span>Now</span>${titled(mem('mem-3a4b5c'))}</div>
      <div class="pm-mr-side pm-mr-after"><span>New title</span><b>${icon('open-thread', 13)}Whose watch is it?</b></div>
      <p class="pm-mr-effect">Apply changes the title only.</p>
      ${actions(`retitle ${mem('mem-3a4b5c').title}`)}</li>`,
    drop: () => `<li class="pm-mr-card" aria-label="Proposal: archive ${mem('mem-1e2f3a').title}">
      ${head('drop', 'Drop')}
      ${why('The glass-table scene now uses one key, and a decision records it.')}
      <div class="pm-mr-side"><span>Now</span>${titled(mem('mem-1e2f3a'))}<p>${mem('mem-1e2f3a').summary}</p></div>
      <p class="pm-mr-effect">Apply archives it. It stays under older memories and can be restored. Nothing is deleted.</p>
      ${actions(`archive ${mem('mem-1e2f3a').title}`)}</li>`
  };
  const settled = (text, { dismissed, link = 'Undo' } = {}) => `<li class="pm-mr-card pm-mr-card-settled${dismissed ? ' pm-mr-card-dismissed' : ''}">${icon(dismissed ? 'x' : 'check', 14)}<p>${text}</p><button type="button" class="pm-ws-session-link">${link}</button></li>`;

  /* ---------- the review section ---------- */
  const review = (o) => `<section class="pm-mr" aria-labelledby="mr-h">
    <div class="pm-mr-head"><div><${o.h || 'h3'} id="mr-h">${o.title}</${o.h || 'h3'}><p>${o.sub}</p></div>${o.button || '<button type="button" class="pm-ws-session-quiet">Close review</button>'}</div>
    ${o.note ? `<p class="pm-mr-note" role="status">${icon('info', 13)}<span>${o.note}</span></p>` : ''}
    ${o.body}</section>`;
  const SUB = 'Nothing changes until you press Apply. Each change goes through Project Memory, and each can be undone here.';
  const cards = (...list) => `<ul class="pm-mr-cards">${list.join('')}</ul>`;
  const startButton = (o = {}) => `<button type="button" class="pm-ws-session-secondary pm-mr-start${o.focus ? ' mk-focus' : ''}" ${o.off ? 'aria-disabled="true"' : ''} aria-label="${o.name || 'Review memories. About 2 cents, one call to Haiku 5.5.'}">${icon('wand', 13)}${o.label || 'Review memories'}${o.price === false ? '' : ` <small>· ${o.price || '≈ $0.02'}</small>`}</button>`;
  const progress = (line, share) => `<div class="pm-mr-progress"><p role="status">${line}</p><div class="pm-mr-bar" aria-hidden="true"><span style="width:${share}%"></span></div></div>`;

  const REVIEWS = {
    running: review({ title: 'Reviewing memories…', sub: 'The helper is reading 14 memories in effect. Nothing changes while it reads.', button: '<button type="button" class="pm-ws-session-quiet">Stop</button>', body: progress('Reading 14 memories…', 45) }),
    proposals: review({ title: 'Review · 4 proposals', sub: SUB, body: cards(CARDS.merge(), CARDS.tighten(), CARDS.retitle(), CARDS.drop()) }),
    applied: review({ title: 'Review · 1 proposal left', sub: SUB, body: cards(
      settled('Merged into <b>The Rabbit’s watch runs backward after the fall</b>. 2 originals are superseded.'),
      settled('Tightened <b>Rules that change once you’ve learned them</b>: 86 words → 41.'),
      settled('Dismissed: retitle <b>Who winds the watch?</b>', { dismissed: true, link: 'Bring back' }),
      CARDS.drop()) }),
    nothing: review({ title: 'Review', sub: 'The helper read 14 memories in effect.', body: '<p class="pm-mr-quiet"><b>Nothing to propose.</b>It found none to merge, tighten, retitle or drop.</p>' }),
    byKindRunning: review({ title: 'Reviewing memories, one kind at a time…', sub: 'This library is large, so each kind is read by itself: 6 calls.', button: '<button type="button" class="pm-ws-session-quiet">Stop</button>', body: progress('Canon · 2 of 6 kinds · 3 proposals so far', 33) }),
    byKind: review({ title: 'Review · 7 proposals', sub: SUB, note: 'This library is large, so it was reviewed one kind at a time. Overlaps between kinds weren’t compared: a decision and a canon memory that say the same thing won’t show here.', body: cards(CARDS.tighten(), CARDS.drop()) }),
    failed: review({ title: 'Review', sub: 'Nothing was changed.', button: startButton({ label: 'Try again' }), body: '<div class="pm-ws-sessions-unavailable" role="alert" style="margin:0">' + icon('alert', 14) + '<span>The review didn’t come back: the provider returned an error. Nothing was changed, and the call may still be charged.</span></div>' }),
    partial: review({ title: 'Review · 3 proposals', sub: SUB, note: '4 of 6 kinds were reviewed. Themes and Ideas didn’t come back, and those calls may still be charged.', button: startButton({ label: 'Review the rest', price: '≈ $0.03', name: 'Review the rest. About 3 cents, two calls to Haiku 5.5.' }), body: cards(CARDS.retitle()) }),
    stale: review({ title: 'Review · 4 proposals', sub: SUB, note: '2 proposals were left out: each named a memory that is no longer in effect, or ran past a limit.', body: cards(CARDS.merge({ stale: true })) })
  };

  /* ---------- the Workshop's Memory modal ---------- */
  const mrow = (n) => `<div class="pm-ws-memory-row"><article class="pm-ws-session-browser-row">
    <div class="pm-ws-memory-glyph" aria-hidden="true">${icon(n.kind, 17)}</div>
    <div class="pm-ws-session-row-main"><div class="pm-ws-session-row-title"><strong>${n.title}</strong>${n.full ? '<span class="pm-ws-session-badge">Loaded in full</span>' : ''}</div>
      <div class="pm-ws-session-row-meta"><span>${kindOf(n.kind).word}</span><span>·</span><span>${n.by === 'you' ? 'written by you' : `proposed by ${n.by}`}</span><span>·</span><span>${n.day}</span></div>
      <div class="pm-ws-session-row-preview">${n.summary}</div></div>
    <div class="pm-ws-session-row-actions"><button class="pm-ws-session-secondary" type="button">Edit</button></div></article></div>`;
  const modal = (o) => `<div class="mk-modal${o.narrow ? ' mk-modal-narrow' : ''}" data-pm-surface="workshop"><div class="pm-ws-tools-modal pm-ws-session-browser-modal pm-ws-memory-browser-modal" role="dialog" aria-modal="true" aria-labelledby="mm-t">
    <div class="pm-ws-session-browser-layout">
      ${o.head === false ? '' : `<div class="pm-ws-session-sheet-head pm-ws-session-browser-head"><div>
        <div class="pm-ws-eyebrow">Workshop · Project memory</div><h2 id="mm-t">Project memories</h2>
        <p>What this project’s personas start each conversation knowing. Memories set to Always load in full arrive whole; the rest load as a title and summary, and a persona opens the full note when it needs it.</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"><button class="pm-ws-session-quiet" type="button">Memory settings</button><button class="pm-ws-session-quiet" type="button">${icon('cards', 13)}Open board</button></div>
      </div><button class="pm-ws-modal-close" type="button" aria-label="Close project memories">${icon('x', 16)}</button></div>`}
      <div class="pm-ws-session-browser-toolbar"${o.head === false ? ' style="padding-top:18px"' : ''}>
        <label class="pm-ws-sessions-search">${icon('search', 16)}<input type="search" aria-label="Search project memories" placeholder="Search titles, summaries and notes…"><span class="pm-ws-session-search-scope">searches notes</span></label>
        <div class="pm-ws-sessions-group-control" aria-label="Group memories by"><span>Group by</span><div><button type="button" class="pm-ws-session-group-active">Kind</button><button type="button">Date</button></div></div>
      </div>
      <div class="pm-ws-session-browser-status"><div class="pm-ws-memory-chips"><span class="pm-ws-memory-chip">14 active</span><span class="pm-ws-memory-chip">3 in full · ≈ 1,240 of 5,000 tokens</span><span class="pm-ws-memory-chip">list · ≈ 620 of 1,500 tokens</span></div></div>
      <div class="pm-ws-session-browser-scroll">
        ${o.review ? `<div style="margin-bottom:18px">${o.review}</div>` : ''}
        <section class="pm-ws-session-browser-section"><div class="pm-ws-sessions-section-title">Active <span>Load at the start of each conversation.</span></div>
          <div class="pm-ws-session-browser-group"><div class="pm-ws-sessions-group-label">Decisions <span>3</span></div>${(o.rows ?? NOTES.slice(0, 2)).map(mrow).join('')}</div></section>
      </div>
      <footer class="pm-ws-session-sheet-foot pm-ws-session-browser-foot">
        <span>${o.foot || 'Changes save to the memory’s file right away. Archive keeps a memory searchable; Delete removes its file.'}</span>
        ${o.start}
        <button class="pm-ws-session-secondary" type="button">Open memory folder</button>
        <button class="pm-ws-session-primary" type="button">${icon('plus', 13)}New memory</button>
      </footer>
    </div></div></div>`;

  const board = (o) => `<div data-pm-surface="memory">${tab(o)}</div>`;
  const FLAGS = { 'mem-4d5e6f': 'In review: merge', 'mem-1a2b3c': 'In review: merge', 'mem-9c0d1e': 'In review: tighten', 'mem-3a4b5c': 'In review: retitle', 'mem-1e2f3a': 'In review: drop' };
  const reviewing = startButton({ label: 'Reviewing…', price: false, off: true, name: 'Reviewing memories' });

  const FRAMES = [
    ['r1', '1 · Where it lives in the Memory modal: a priced button', modal({ start: startButton({ focus: true }) })],
    ['r2', '2 · Running', modal({ head: false, rows: NOTES.slice(0, 1), start: reviewing, review: REVIEWS.running })],
    ['r3', '3 · The four kinds of proposal', modal({ head: false, rows: [], start: startButton({ label: 'Review again' }), review: REVIEWS.proposals })],
    ['r4', '4 · Applied and dismissed cards, each with its way back', modal({ head: false, rows: [], start: startButton({ label: 'Review again' }), review: REVIEWS.applied })],
    ['r5', '5 · Nothing to propose', modal({ head: false, rows: NOTES.slice(0, 1), start: startButton({ label: 'Review again' }), review: REVIEWS.nothing })],
    ['r6', '6 · A large library, reviewed by kind: running', modal({ head: false, rows: [], start: reviewing, review: REVIEWS.byKindRunning })],
    ['r7', '7 · A large library, reviewed by kind: the result says what wasn’t compared', modal({ head: false, rows: [], start: startButton({ label: 'Review again', price: '≈ $0.11' }), review: REVIEWS.byKind })],
    ['r8', '8 · Failed', modal({ head: false, rows: NOTES.slice(0, 1), start: startButton(), review: REVIEWS.failed })],
    ['r9', '9 · Some kinds didn’t come back', modal({ head: false, rows: [], start: startButton({ label: 'Review again', price: '≈ $0.11' }), review: REVIEWS.partial })],
    ['r10', '10 · A memory changed since the review, and proposals left out', modal({ head: false, rows: [], start: startButton({ label: 'Review again' }), review: REVIEWS.stale })],
    ['r11', '11 · Nothing to review yet: the button says why', modal({ head: false, rows: NOTES.slice(0, 1), foot: 'Nothing to review yet: there is one memory in effect. The helper compares memories with each other.', start: startButton({ off: true, focus: true, price: false, name: 'Review memories' }) })],
    ['b1', '12 · On the board: Review in the header, the proposals in a lane, the notes they name marked', board({
      actions: startButton({ label: 'Review again' }),
      hide: ['preference'],
      main: review({ h: 'h2', title: 'Review · 4 proposals', sub: SUB, body: cards(CARDS.merge(), CARDS.tighten(), CARDS.retitle(), CARDS.drop()) }) + bandsOf(NOTES, { flags: FLAGS, hide: ['preference'] }) })],
    ['b2', '13 · On the board, before a review', board({ actions: startButton({ focus: true }), hide: ['canon', 'theme', 'idea', 'open-thread', 'preference'], main: bandsOf(NOTES, { hide: ['canon', 'theme', 'idea', 'open-thread', 'preference'] }) })],
    ['n3', 'Narrow · proposals in the modal, in a 480px tab', modal({ head: false, narrow: true, rows: [], start: startButton({ label: 'Review again' }), review: review({ title: 'Review · 4 proposals', sub: SUB, body: cards(CARDS.merge(), CARDS.drop()) }) })],
    ['n12', 'Narrow · the board’s lane in a 760px tab', board({ width: 760, actions: startButton({ label: 'Review again' }), hide: ['theme', 'idea', 'open-thread', 'preference'],
      main: review({ h: 'h2', title: 'Review · 4 proposals', sub: SUB, body: cards(CARDS.tighten(), CARDS.retitle()) }) + bandsOf(NOTES, { flags: FLAGS, hide: ['canon', 'theme', 'idea', 'open-thread', 'preference'] }) })]
  ];

  document.getElementById('frames').innerHTML = FRAMES.map(([id, title, html]) =>
    `<section class="mk-frame"><h2>${title}</h2><div id="${id}" style="display:inline-block;max-width:100%">${html}</div></section>`).join('');
})();
