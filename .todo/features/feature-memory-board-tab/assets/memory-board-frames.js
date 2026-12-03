/* #63's frames, built from memory-board.js. Nothing here is product code. */
(() => {
  const { icon, KINDS, NOTES, OLDER, N, kindOf, note, band, bandsOf, tab } = window.MB;

  const notice = (text, { warn, alert, action } = {}) =>
    `<div class="pm-ws-sessions-unavailable pm-mb-notice" role="${alert ? 'alert' : 'status'}"${warn === false ? ' style="border-color:var(--pm-border);background:var(--pm-surface)"' : ''}>${icon('info', 15)}<span>${text}</span>${action ? `<button type="button" class="pm-ws-session-quiet">${action}</button>` : ''}</div>`;

  /* Many canon notes, to show a long band. */
  const MANY = Array.from({ length: 61 }, (_, i) => N(`mem-ff${String(i).padStart(4, '0')}`, 'canon',
    ['The Rabbit’s watch runs backward', 'The Duchess of Quillaby signs in green ink', 'The garden door is fifteen inches high', 'The Dormouse sleeps in the teapot', 'The Queen’s roses were planted white', 'The Cheshire Cat belongs to the Duchess', 'The Caterpillar is exactly three inches', 'The Gryphon went to school in the sea'][i % 8],
    ['It loses a minute for every minute.', 'Every letter of hers has it.', 'Behind the low curtain in the hall.', 'It can hear the Hatter from inside.', 'Painted red by Two, Five and Seven.', 'It grins from the kitchen hearth.', 'And says it is a very good height.', 'The master was an old Turtle.'][i % 8],
    i % 3 ? 'you' : 'Jill', `Oct ${28 - (i % 20)}`, i < 2 ? { full: true } : {}));

  const opened = (n, o = {}) => `
    <div class="mk-sheet" style="width:${o.width || 680}px"><div class="pm-ws-tools-modal pm-ws-modal-sheet pm-mb-sheet" role="dialog" aria-modal="true" aria-labelledby="note-t" data-kind="${n.kind}">
      <div class="pm-ws-session-sheet-head">
        <div>
          <div class="pm-ws-eyebrow" style="color:var(--pm-kind)">${icon(n.kind, 13)}${kindOf(n.kind).word}${n.full ? ' · always loaded in full' : ''}${n.past ? ` · ${n.past.toLowerCase()}` : ''}</div>
          <h2 id="note-t">${n.title}</h2>
        </div>
        <button class="pm-ws-modal-close" type="button" aria-label="Close this memory">${icon('x', 16)}</button>
      </div>
      <div class="pm-mb-sheet-body">
        <p class="pm-mb-sheet-summary">${n.summary}</p>
        ${o.body}
        <dl class="pm-mb-sheet-meta">
          <dt>Saved</dt><dd>${o.saved}</dd>
          <dt>From</dt><dd>${o.from}</dd>
          ${o.links ? `<dt>${o.links[0]}</dt><dd>${o.links[1]}</dd>` : ''}
        </dl>
        ${n.past ? '' : `<label class="pm-mb-full-toggle"><input type="checkbox" ${n.full ? 'checked' : ''}><span><b>Always load in full</b><small>Its whole text goes into every conversation. Otherwise personas see its title and summary and open it when they need it.</small></span></label>`}
      </div>
      <footer class="pm-ws-session-sheet-foot">
        <span>${n.past ? 'Restore puts this memory back in effect.' : 'Changes save to the memory’s file right away.'}</span>
        <button type="button" class="pm-ws-session-secondary">Open file</button>
        ${n.past
          ? '<button type="button" class="pm-ws-session-primary pm-ws-session-primary-large">Restore</button>'
          : '<button type="button" class="pm-ws-session-secondary">Archive</button><button type="button" class="pm-ws-session-primary pm-ws-session-primary-large">Edit</button>'}
      </footer>
    </div></div>`;

  const emptyMain = `
    <div class="pm-mb-empty">
      <h2>No memories yet</h2>
      <p>A memory is something this project’s personas start each conversation knowing. Save a Workshop reply to memory, let a persona suggest one, or write one here.</p>
      <button type="button" class="pm-ws-session-primary pm-ws-session-primary-large">${icon('plus', 14)}New memory</button>
    </div>
    <ul class="pm-mb-ghosts" aria-label="The six kinds of memory">${KINDS.map((k) => `<li class="pm-mb-ghost" data-kind="${k.kind}"><span class="pm-mb-note-kind">${icon(k.kind, 12)}${k.word}</span><b>${k.label}</b>${k.gloss[0].toUpperCase()}${k.gloss.slice(1)}.</li>`).join('')}</ul>`;

  const ZERO = Object.fromEntries(KINDS.map((k) => [k.kind, 0]));
  const withOlder = [...NOTES, ...OLDER];

  const menu = `
    <div data-pm-surface="workshop"><div class="pm-ws-sessions-menu" role="menu" aria-label="Workshop session commands">
      <button class="pm-ws-sessions-menu-item" role="menuitem">${icon('cards', 14)}<span>Open prior session…</span></button>
      <div class="pm-ws-sessions-menu-rule"></div>
      <button class="pm-ws-sessions-menu-item" role="menuitem">${icon('search', 14)}<span>Browse all sessions…</span></button>
      <button class="pm-ws-sessions-menu-item" role="menuitem">${icon('bookmark', 14)}<span>Bookmarks…</span></button>
      <button class="pm-ws-sessions-menu-item" role="menuitem">${icon('book', 14)}<span>Memory…</span></button>
      <button class="pm-ws-sessions-menu-item mk-focus" role="menuitem">${icon('cards', 14)}<span>Memory board</span></button>
    </div></div>`;
  const modalHead = `
    <div data-pm-surface="workshop" class="mk-modal-head"><div class="pm-ws-session-sheet-head pm-ws-session-browser-head">
      <div>
        <div class="pm-ws-eyebrow">Workshop · Project memory</div>
        <h2>Project memories</h2>
        <p>What this project’s personas start each conversation knowing. …</p>
        <div style="display:flex;gap:8px;margin-top:8px">
          <button class="pm-ws-session-quiet" type="button" aria-label="Open memory settings">Memory settings</button>
          <button class="pm-ws-session-quiet mk-focus" type="button" aria-label="Open the memory board">${icon('cards', 13)}Open board</button>
        </div>
      </div>
      <button class="pm-ws-modal-close" type="button" aria-label="Close project memories">${icon('x', 16)}</button>
    </div></div>`;
  const palette = `<div class="mk-palette"><div>&gt;memory board</div><div class="on">Prose Minion: Open Memory Board</div><div>Prose Minion: Open Workshop</div></div>`;

  const FRAMES = [
    ['m1', '1 · The board: a band per kind, memories loaded in full first', tab({ main: bandsOf(NOTES, { focus: 'mem-5e6f7a' }) })],
    ['m2', '2 · Show older memories', tab({ older: true, hide: ['theme', 'open-thread', 'preference'], main: bandsOf(withOlder, { older: true, hide: ['theme', 'open-thread', 'preference'] }) })],
    ['m3', '3 · A memory, opened', opened(NOTES[3], {
      body: '<p>The Rabbit’s pocket watch loses a minute for every minute that passes. He takes it out eleven times in chapter three and is later each time.</p><p>Nobody else in the story finds this odd. Alice is the only one who says so, once, and is told it is the day of the month that matters.</p>',
      saved: 'Nov 4, 2026 · proposed by Jill, saved by you',
      from: 'alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026',
      links: ['Replaces', 'The Rabbit’s watch is always ten minutes fast (superseded)']
    })],
    ['m4', '4 · An older memory, opened', opened(OLDER[0], {
      body: '<p>The watch is wrong from the first page, so the reader knows before Alice does.</p>',
      saved: 'Oct 9, 2026 · written by you',
      from: 'Written in the manager',
      links: ['Replaced by', 'The watch runs backward only after the fall']
    })],
    ['m5', '5 · No memories yet', tab({ empty: true, counts: ZERO, subtitle: 'alice-in-wonderland · no memories yet', main: emptyMain })],
    ['m6', '6 · Memory is off', tab({ hide: ['theme', 'idea', 'open-thread', 'preference', 'canon'], main: notice('Memory is off, so personas don’t read these. You can still read, edit and archive them, and change which load in full.', { action: 'Memory settings' }) + bandsOf(NOTES, { hide: ['theme', 'idea', 'open-thread', 'preference', 'canon'] }) })],
    ['m7', '7 · No folder open', tab({ empty: true, locked: true, counts: ZERO, subtitle: 'no folder open', main: notice('Project memory isn’t available here: no folder is open. Open a single folder to use project memory.') })],
    ['m8', '8 · Many memories: a long band shows its first eight', tab({ counts: { canon: 61 }, subtitle: 'alice-in-wonderland · 71 memories in effect', hide: ['theme', 'idea', 'open-thread', 'preference'], main: KINDS.slice(0, 2).map((k) => band(k, k.kind === 'canon' ? MANY : NOTES.filter((n) => n.kind === k.kind), { limit: 8 })).join('') })],
    ['m9', '9 · Search', tab({ query: 'watch', subtitle: 'alice-in-wonderland · 4 of 14 match “watch”', hide: ['theme', 'preference'], counts: { decision: 1, canon: 1, theme: 0, idea: 1, 'open-thread': 1, preference: 0 },
      main: KINDS.filter((k) => !['theme', 'preference'].includes(k.kind)).map((k) => band(k, NOTES.filter((n) => n.kind === k.kind && /watch/i.test(n.title + n.summary)), { mark: 'watch', count: `${NOTES.filter((n) => n.kind === k.kind && /watch/i.test(n.title + n.summary)).length} of ${NOTES.filter((n) => n.kind === k.kind).length}` })).join('') })],
    ['m10', '10 · The ways in', `<div class="mk-ways"><figure><figcaption>The Command Palette</figcaption>${palette}</figure><figure><figcaption>The Workshop’s sessions menu</figcaption>${menu}</figure><figure><figcaption>The Memory modal’s header</figcaption>${modalHead}</figure></div>`],
    ['n1', 'Narrow · the board in a 760px tab', tab({ width: 760, main: bandsOf(NOTES, { hide: ['theme', 'idea', 'open-thread', 'preference'] }) })],
    ['n2', 'Narrow · the board in a 480px tab', tab({ width: 480, main: bandsOf(NOTES, { hide: ['canon', 'theme', 'idea', 'open-thread', 'preference'] }) })],
    ['n3', 'Narrow · a memory opened in a 480px tab', opened(NOTES[0], { width: 440,
      body: '<p>Before the rabbit-hole the watch keeps ordinary time. It starts losing minutes when Alice lands.</p>',
      saved: 'Nov 4, 2026 · written by you', from: 'Written on the board' })]
  ];

  document.getElementById('frames').innerHTML = FRAMES.map(([id, title, html]) =>
    `<section class="mk-frame"><h2>${title}</h2><div id="${id}" style="display:inline-block;max-width:100%">${html}</div></section>`).join('');
})();
