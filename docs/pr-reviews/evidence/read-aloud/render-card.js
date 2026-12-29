// Draws a persona's read-aloud card in the built Workshop: node docs/pr-reviews/evidence/read-aloud/render-card.js [state …]
// Run `npm run build` first. The page is the shipped webview.js; the host below
// answers its messages with fixed replies, so no list is read and no model is called.
// Each PNG holds one state at 760 and 1240 px, in dark, light and both High Contrast themes.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { THEMES, VOICES, AUDIO, silence, contrastFaults, bundle } = require('./render');

const START = 'elevenlabs/eleven-v4-turbo';
const card = { place: { kind: 'file', group: 'chapters', path: 'alice/alice-ch3.md', startLine: 12, endLine: 18 }, words: 58, sentences: 7 };
const choice = { modelId: START, modelName: 'Eleven v4 Turbo', voices: 21, voice: 'george', direction: { thoughts: true, rhythm: 'off', report: false } };
const priced = { status: 'ready', where: 'alice/alice-ch3.md, lines 12–18', opening: 'The Rabbit set the saucer down.', closing: 'She opened it.', remote: false, choice,
  planKey: 'plan', modelName: 'Eleven v4 Turbo', voice: 'george', seconds: 18.3, characters: 312, calls: 1, byLength: false, usd: 0.0125 };
const audio = { audioId: 'a', url: AUDIO, seconds: 18, modelName: 'Eleven v4 Turbo', voice: 'george', cost: { status: 'known', text: 'cost $0.0129' } };
const refused = fields => { const { planKey, usd, ...rest } = priced; return { ...rest, status: 'refused', ...fields }; };

const STATES = {
  '09-card-request': {},
  '09b-card-rhythm': { estimate: { ...priced, calls: 2, usd: 0.0139, choice: { ...choice, direction: { thoughts: true, rhythm: 'measured', report: false } } } },
  '10-card-generating': { press: true },
  '10b-card-stopped': { press: true, ends: { action: 'run', outcome: 'stopped' }, cost: { status: 'known', text: 'cost $0.0980' } },
  '11-card-player': { card: { ...card, audio } },
  '12-card-audio-gone': { card: { ...card, audio }, gone: true },
  '13-card-changed': { changed: true },
  '13b-card-too-long': { card: { ...card, words: 4812, sentences: 390 }, estimate: refused({ reason: 'tooLong', words: 4812 }) },
  '13c-card-no-list': { estimate: refused({ reason: 'noList', choice: { modelId: START, modelName: START } }) },
  '14-card-cancelled': { card: { ...card, cancelled: true } },
  '16b-card-voices': { voices: true }
};

function room(readAloudCard) {
  const turns = [
    { id: 'w', role: 'user', kind: 'message', participant: 'writer', content: 'Does this page sound as tense as it reads?', timestamp: 1, excerptVersion: 1 },
    { id: 'p', role: 'assistant', kind: 'message', participant: 'host', personaId: 'jill', personaLabel: 'Jill', artifact: 'persona_message', timestamp: 2, excerptVersion: 1,
      content: 'Hear it before we change it. Listen for how long the room stays quiet after the letter goes back.', readAloudCard }
  ];
  return {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 1, replacementCount: 0, roomRevision: 1, contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [],
      widgetConfigs: [], standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns, turnRewindability: {}, totalTurns: 2, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { interactionMode: 'balanced', expressionLevel: 'full', relationalDepth: 'attuned', carryCuesThroughSession: true, proactiveAssistance: true }
    },
    writerProfile: {}, webResearch: { enabled: false }, persistence: { available: true, degradedConversationKeys: [] }
  };
}

async function openWorkshop(browser, theme, width, state) {
  const page = await browser.newPage({ viewport: { width, height: 1500 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(AUDIO, route => route.fulfill({ contentType: 'audio/wav', body: silence(18), headers: { 'Accept-Ranges': 'bytes' } }));
  const post = (type, payload) => page.evaluate(message => window.postMessage(message, '*'), { type, payload, source: 'extension.workshop', timestamp: 1 });
  const answer = (payload, fields) => post('workshop_read_aloud_result', { ...payload, ...fields });
  await page.exposeFunction('sendToHost', async ({ type, payload }) => {
    requests.push(type);
    switch (type) {
      case 'workshop_request_session': await post('workshop_session_state', room(state.card ?? card)); break;
      case 'workshop_read_aloud_estimate': await answer(payload, state.changed ? { action: 'estimate', outcome: 'changed' } : { action: 'estimate', outcome: 'priced', estimate: state.estimate ?? priced }); break;
      case 'workshop_read_aloud_check': await answer(payload, { action: 'check', outcome: state.gone ? 'missing' : 'present' }); break;
      case 'workshop_read_aloud_run':
        if (state.ends) { await answer(payload, state.ends); }
        if (state.cost) { await answer(payload, { action: 'run', outcome: 'cost', cost: state.cost }); }
        break;
      case 'read_aloud_voices_request': await post('read_aloud_voices', { ...payload, offerId: 'o', status: 'ready', modelId: START, modelName: 'Eleven v4 Turbo', voices: VOICES, selected: 'george',
        favourites: ['alice', 'lily'], recent: ['george'], sampleUsd: 0.0013, samples: [{ voice: 'george', url: AUDIO, seconds: 3 }] }); break;
    }
  });
  await page.route('https://workshop.test/', route => route.fulfill({ contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><html lang="en"><head><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root" data-pm-surface="workshop" data-pm-frame="fulltab" data-pm-theme="follow"></div></body></html>' }));
  await page.route('https://workshop.test/webview.js', route => route.fulfill({ contentType: 'text/javascript; charset=utf-8', path: bundle }));
  await page.goto('https://workshop.test/');
  await page.evaluate(({ theme, palette }) => {
    document.body.className = theme.startsWith('vscode-high-contrast') ? `${theme} vscode-high-contrast` : theme;
    document.body.dataset.vscodeThemeKind = theme;
    document.body.style.fontFamily = 'system-ui, sans-serif';
    for (const [name, value] of Object.entries(palette)) { document.documentElement.style.setProperty(`--vscode-${name}`, value); }
    let saved;
    window.acquireVsCodeApi = () => ({ postMessage: message => { void window.sendToHost(message); }, getState: () => saved, setState: value => { saved = value; } });
    window.proseMinionAssets = { loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {}, vhsLoadingGif: '' };
  }, { theme, palette: THEMES[theme] });
  await page.addScriptTag({ url: 'https://workshop.test/webview.js' });
  return { page, errors, requests };
}

(async () => {
  const browser = await chromium.launch();
  const only = process.argv.slice(2);
  for (const [name, state] of Object.entries(STATES)) {
    if (only.length && !only.includes(name)) { continue; }
    const frames = await Promise.all([760, 1240].flatMap(width => Object.keys(THEMES).map(async theme => {
      const { page, errors, requests } = await openWorkshop(browser, theme, width, state);
      const region = page.getByRole('region', { name: 'Read aloud Jill asked for' });
      await region.waitFor({ timeout: 15000 });
      if (state.press) { await region.getByRole('button', { name: /^Generate\. / }).click(); }
      if (state.gone) { await region.getByText('This audio is no longer available.').waitFor(); }
      if (state.voices) { await region.getByRole('button', { name: /^Voice\. / }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Sarah' }).first().waitFor(); }
      await page.mouse.move(0, 0);
      await page.waitForTimeout(150);
      const box = state.voices ? page.getByRole('dialog').locator('.mb') : region;
      const overflow = await box.evaluate(el => [el, ...el.querySelectorAll('*')].filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1 &&
        getComputedStyle(node).display !== 'inline' && getComputedStyle(node).overflow === 'visible').map(node => node.className || node.tagName));
      assert.deepEqual(overflow, [], `${name} ${theme} ${width}: overflow`);
      assert.deepEqual(await page.evaluate(contrastFaults, '.pm-ws-read-aloud'), [], `${name} ${theme} ${width}: contrast`);
      assert.deepEqual(errors, []);
      assert.equal(requests.filter(type => type === 'workshop_read_aloud_run').length, state.press ? 1 : 0);
      const [{ x, y, width: w, height: h }] = [await box.boundingBox()];
      const png = await page.screenshot({ clip: { x: x - 16, y: Math.max(0, y - (state.voices ? 16 : 70)), width: w + 32, height: h + (state.voices ? 32 : 86) } });
      await page.close();
      return { png: png.toString('base64'), width, theme, w: w + 32 };
    })));
    const sheet = await browser.newPage({ viewport: { width: 1640, height: 100 }, deviceScaleFactor: 2 });
    await sheet.setContent(`<style>body{margin:0;padding:12px;background:#6b6b6b;font:600 11px ui-monospace,monospace;color:#fff}div{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;align-items:start;margin-bottom:12px}figure{margin:0}img{display:block;margin-top:4px;width:100%}</style>${
      [760, 1240].map(width => `<div>${frames.filter(frame => frame.width === width).map(({ png, theme, w }) => `<figure>${width}px (card ${Math.round(w)}px) · ${theme.replace('vscode-', '')}<img src="data:image/png;base64,${png}"></figure>`).join('')}</div>`).join('')}`);
    await sheet.screenshot({ path: path.join(__dirname, `${name}.png`), fullPage: true });
    await sheet.close();
    console.log(name);
  }
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
