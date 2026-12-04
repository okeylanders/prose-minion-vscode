/* Templates for the Memory board mockups. Nothing here is product code.
   memory-board-frames.js builds #63's frames from these; #49's mockup
   (../../feature-workshop-memory-maintenance/assets/) builds its own. */
const icon = (name, size) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-${name}"/></svg>`;

/* The kinds, in PROJECT_MEMORY_KINDS' order, with the manager's own group
   labels and words (workshopMemoryWords.ts) and one line each for the key. */
const KINDS = [
  { kind: 'decision', label: 'Decisions', word: 'decision', gloss: 'choices the project made' },
  { kind: 'canon', label: 'Canon', word: 'canon', gloss: 'story facts: what happens' },
  { kind: 'theme', label: 'Themes', word: 'theme', gloss: 'what the story is about' },
  { kind: 'idea', label: 'Ideas', word: 'idea', gloss: 'possibilities, not chosen yet' },
  { kind: 'open-thread', label: 'Open threads', word: 'open thread', gloss: 'questions to come back to' },
  { kind: 'preference', label: 'Preferences', word: 'preference', gloss: 'how you like to work' }
];

const N = (id, kind, title, summary, by, day, extra = {}) => ({ id, kind, title, summary, by, day, ...extra });
const NOTES = [
  N('mem-1a2b3c', 'decision', 'The watch runs backward only after the fall', 'Before the rabbit-hole it keeps ordinary time, so the first chapter reads as an ordinary afternoon.', 'you', 'Nov 4', { full: true }),
  N('mem-2b3c4d', 'decision', 'Alice leaves the tea party on her own line', 'She walks out before the treacle-well story finishes. The Dormouse doesn’t get the last word.', 'Wren', 'Oct 29'),
  N('mem-3c4d5e', 'decision', 'Cut the Lory’s history lesson', 'The Caucus-race starts straight from the pool. The dry lecture is gone.', 'you', 'Oct 12'),
  N('mem-4d5e6f', 'canon', 'The Rabbit’s watch runs backward', 'It loses a minute for every minute. He checks it eleven times in chapter three.', 'Jill', 'Nov 4', { full: true }),
  N('mem-5e6f7a', 'canon', 'The Duchess of Quillaby signs in green ink', 'Every letter of hers has it, and the seal is cracked across.', 'you', 'Nov 2'),
  N('mem-6f7a8b', 'canon', 'The garden door is fifteen inches high', 'Behind the low curtain in the hall. The key is on the glass table.', 'Jill', 'Oct 20'),
  N('mem-7a8b9c', 'canon', 'The Dormouse sleeps in the teapot', 'It can hear the Hatter from inside, which matters at the trial.', 'you', 'Oct 18'),
  N('mem-8b9c0d', 'theme', 'Time slips away from everyone who chases it', 'The Rabbit, the Hatter and the Queen each lose it a different way.', 'you', 'Oct 30'),
  N('mem-9c0d1e', 'theme', 'Rules that change once you’ve learned them', 'Croquet, the trial, the size of things. Alice’s competence never transfers.', 'Wren', 'Oct 22'),
  N('mem-0d1e2f', 'idea', 'The Hatter might be the Rabbit’s brother', 'It would explain the watch. Not chosen.', 'Jill', 'Nov 1'),
  N('mem-1e2f3a', 'idea', 'A second key under the glass table', 'Found only once she is small. Could pay off at the croquet ground.', 'you', 'Oct 25'),
  N('mem-2f3a4b', 'open-thread', 'Does the Duchess know about the letter?', 'If she does, the kitchen scene plays as a warning.', 'you', 'Nov 3'),
  N('mem-3a4b5c', 'open-thread', 'Who winds the watch?', 'Nobody is ever seen doing it.', 'Jill', 'Oct 27'),
  N('mem-4b5c6d', 'preference', 'Structure before line edits', 'Settle the order of scenes first; hold sentence notes until asked.', 'you', 'Sep 30', { full: true })
];
const OLDER = [
  N('mem-a1a1a1', 'decision', 'The watch runs backward from page one', 'Replaced by “only after the fall”.', 'you', 'Oct 9', { past: 'Superseded' }),
  N('mem-b2b2b2', 'canon', 'The Duchess signs in violet ink', 'Replaced by green ink.', 'you', 'Oct 15', { past: 'Superseded' }),
  N('mem-c3c3c3', 'canon', 'The Lory is older than Alice', 'Archived when the history lesson was cut.', 'Jill', 'Oct 11', { past: 'Archived' }),
  N('mem-d4d4d4', 'idea', 'Open on the riverbank in winter', 'Put away.', 'you', 'Sep 28', { past: 'Archived' })
];

const kindOf = (kind) => KINDS.find((k) => k.kind === kind);
const byWords = (by) => (by === 'you' ? 'written by you' : `proposed by ${by}`);
const noteName = (n) => `${n.title}. ${kindOf(n.kind).word}${n.full ? ', always loaded in full' : ''}${n.past ? `, ${n.past.toLowerCase()}` : ''}. ${byWords(n.by)}, ${n.day}.`;

/* One note. `o.flag` is #49's "In review" mark; `o.mark` marks a search hit. */
const note = (n, o = {}) => {
  const title = o.mark ? n.title.replace(new RegExp(o.mark, 'i'), (m) => `<mark>${m}</mark>`) : n.title;
  const summary = o.mark ? n.summary.replace(new RegExp(o.mark, 'i'), (m) => `<mark>${m}</mark>`) : n.summary;
  return `<li><button type="button" class="pm-mb-note${n.past ? ' pm-mb-note-past' : ''}${o.focus ? ' mk-focus' : ''}${o.flag ? ' pm-mb-note-review' : ''}" data-kind="${n.kind}" aria-label="${noteName(n)}${o.flag ? ` ${o.flag}.` : ''}">
    <span class="pm-mb-note-kind">${icon(n.kind, 12)}${kindOf(n.kind).word}${n.full ? `<span class="pm-mb-note-full">${icon('eye', 10)}In full</span>` : ''}${n.past ? `<span class="pm-mb-note-state">${n.past}</span>` : ''}</span>
    <b>${title}</b>
    <span class="pm-mb-note-summary">${summary}</span>
    ${o.flag ? `<span class="pm-mb-note-flag">${o.flag}</span>` : ''}
    <span class="pm-mb-note-foot">${n.by === 'you' ? 'You' : n.by} · ${n.day}</span>
  </button></li>`;
};

/* One band. Loaded-in-full notes come first, then the newest. */
const band = (k, notes, o = {}) => {
  const shown = o.limit ? notes.slice(0, o.limit) : notes;
  const count = o.count ?? `${notes.filter((n) => !n.past).length}${o.older ? ` · ${notes.filter((n) => n.past).length} older` : ''}`;
  return `<section class="pm-mb-band" data-kind="${k.kind}" aria-labelledby="band-${k.kind}">
    <div class="pm-mb-band-head"><h2 id="band-${k.kind}">${icon(k.kind, 15)}${k.label}</h2><span>${count}</span></div>
    ${shown.length
      ? `<ul class="pm-mb-notes" aria-labelledby="band-${k.kind}">${shown.map((n) => note(n, { focus: o.focus === n.id, mark: o.mark, flag: o.flags?.[n.id] })).join('')}</ul>`
      : `<p class="pm-mb-none">${o.none ?? `No ${k.label.toLowerCase()} yet.`}</p>`}
    ${o.limit && notes.length > o.limit ? `<button type="button" class="pm-ws-session-quiet pm-mb-more">Show all ${notes.length} ${k.label.toLowerCase()}</button>` : ''}
  </section>`;
};

const bandsOf = (notes, o = {}) => KINDS.filter((k) => !(o.hide || []).includes(k.kind))
  .map((k) => band(k, notes.filter((n) => n.kind === k.kind), o)).join('');

const chip = (text, warn) => `<span class="pm-mb-chip${warn ? ' pm-mb-chip-warn' : ''}">${text}</span>`;

/* The rail: the kinds (key and filter), older memories, figures, two links. */
const rail = (o = {}) => `
  <div class="pm-mb-rail-title" id="kinds-h">Kinds</div>
  <ul class="pm-mb-kinds" aria-labelledby="kinds-h">${KINDS.map((k) => {
    const on = !(o.hide || []).includes(k.kind);
    const count = (o.counts || {})[k.kind] ?? NOTES.filter((n) => n.kind === k.kind).length;
    return `<li><button type="button" class="pm-mb-kind" data-kind="${k.kind}" aria-pressed="${on}" aria-label="Show ${k.label}, ${count}"><span class="pm-mb-kind-swatch">${icon(k.kind, 14)}</span><span><b>${k.label}</b><small>${k.gloss}</small></span><span>${count}</span></button></li>`;
  }).join('')}</ul>
  <label class="pm-mb-older"><input type="checkbox" ${o.older ? 'checked' : ''} ${o.empty ? 'disabled' : ''}><span>Show older memories<small>${o.empty ? 'None yet.' : '2 superseded and 2 archived. Personas find these only by searching.'}</small></span></label>
  ${o.empty ? '' : `<div class="pm-mb-rail-title">Loaded into each conversation</div>
  <div class="pm-mb-chips">${chip('14 active')}${chip('3 in full · ≈ 1,240 of 5,000 tokens')}${chip('list · ≈ 620 of 1,500 tokens')}${o.attention ? chip('1 file needs attention', true) : ''}</div>`}
  <div class="pm-mb-rail-foot">
    <button type="button" class="pm-ws-session-quiet">Memory settings</button>
    <button type="button" class="pm-ws-session-quiet">Open memory folder</button>
    <button type="button" class="pm-ws-session-quiet">Open in the manager</button>
  </div>`;

/* The whole tab: the frame's header, rail and main. `o.actions` adds header
   actions before New memory (#49's Review). */
const tab = (o) => `
  <div class="mk-tab mk-w${o.width || 1280}">
    <div class="pm-ws">
      <header class="pm-ws-header">
        <div class="pm-ws-brand">
          <div class="pm-ws-logo">PM</div>
          <div>
            <div class="pm-ws-eyebrow pm-ws-header-eyebrow">Prose Minion · Project memory</div>
            <h1 class="pm-ws-title">Memory board</h1>
            <p class="pm-ws-subtitle">${o.subtitle ?? 'alice-in-wonderland · 14 memories in effect'}</p>
          </div>
        </div>
        <div class="pm-ws-header-actions">
          ${o.noSearch ? '' : `<label class="pm-ws-sessions-search pm-mb-search">${icon('search', 15)}<input type="search" aria-label="Search project memories" value="${o.query || ''}" placeholder="Search titles, summaries and notes…" ${o.locked ? 'disabled' : ''}></label>`}
          ${o.actions || ''}
          <button type="button" class="pm-ws-session-primary" ${o.locked ? 'disabled' : ''}>${icon('plus', 13)}New memory</button>
        </div>
      </header>
      <div class="pm-ws-split">
        <aside class="pm-ws-rail" aria-label="Kinds and filters">${rail(o)}</aside>
        <section class="pm-ws-main" aria-label="Memory board"><div class="pm-mb-board">${o.main}</div></section>
      </div>
    </div>
  </div>`;

window.MB = { icon, KINDS, NOTES, OLDER, N, kindOf, note, band, bandsOf, rail, tab, chip };
