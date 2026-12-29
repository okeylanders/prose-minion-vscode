// Draws Read aloud in the built sidebar: node docs/pr-reviews/evidence/read-aloud/render.js [state …]
// Run `npm run build` first. The page is the shipped webview.js; the host below
// answers its messages with fixed replies, so no list is read and no model is called.
// Each PNG holds one state at 300 and 440 px, in dark, light and both High Contrast themes.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../../../..');
const bundle = path.join(root, 'apps/vscode-extension/dist/webview.js');
const AUDIO = 'https://kept.test/audio.wav';

const THEMES = {
  'vscode-dark': {
    'editor-background': '#1f1f1f', foreground: '#cccccc', descriptionForeground: '#9d9d9d', disabledForeground: '#7d7d7d',
    'button-background': '#0078d4', 'button-foreground': '#ffffff', 'button-hoverBackground': '#026ec1',
    'button-secondaryBackground': '#313131', 'button-secondaryForeground': '#cccccc', 'textLink-foreground': '#4daafc', focusBorder: '#0078d4'
  },
  'vscode-light': {
    'editor-background': '#ffffff', foreground: '#3b3b3b', descriptionForeground: '#616161', disabledForeground: '#8a8a8a',
    'button-background': '#005fb8', 'button-foreground': '#ffffff', 'button-hoverBackground': '#0258a8',
    'button-secondaryBackground': '#e5e5e5', 'button-secondaryForeground': '#3b3b3b', 'textLink-foreground': '#005fb8', focusBorder: '#005fb8'
  },
  'vscode-high-contrast': {
    'editor-background': '#000000', foreground: '#ffffff', descriptionForeground: '#ffffff', 'button-foreground': '#ffffff', 'button-background': '#000000',
    'button-secondaryForeground': '#ffffff', 'button-secondaryBackground': '#000000', contrastBorder: '#6fc3df', 'textLink-foreground': '#21a6ff', focusBorder: '#f38518'
  },
  'vscode-high-contrast-light': {
    'editor-background': '#ffffff', foreground: '#292929', descriptionForeground: '#292929', 'button-background': '#0f4a85', 'button-foreground': '#ffffff',
    'button-secondaryBackground': '#ffffff', 'button-secondaryForeground': '#0f4a85', contrastBorder: '#0f4a85', 'textLink-foreground': '#0f4a85', focusBorder: '#006bbd'
  }
};

const LINES = ['The Rabbit set the saucer down.', 'The Hatter pushed the letter back.', 'Nobody spoke.', 'She opened it.'];
function drawing(words = 58) {
  let at = 0;
  const sentences = LINES.map((text, index) => {
    const start = at;
    at += text.length + 1;
    const spoken = [...text.matchAll(/\w+/g)].map(match => ({ start: start + match.index, end: start + match.index + match[0].length, spelling: match[0], stress: '1', origin: 'dictionary' }));
    return { id: `F1:S${index + 1}`, text, start, end: start + text.length, syllables: spoken.length, stress: '1'.repeat(spoken.length), words: spoken,
      twin: null, sags: [], terminal: 'stressed', breaths: [], pileups: [] };
  });
  return { id: 'snap', textIdentity: 'text', measurementIdentity: 'text', sentences,
    source: { choice: 'selection', fileName: 'alice-ch3.md', startLine: 12, endLine: 18, words, bytes: 300, label: `alice-ch3.md · lines 12–18 · ${words} words selected` } };
}
const priced = { status: 'ready', planKey: 'plan', modelName: 'Eleven v4 Turbo', voice: 'george', seconds: 18.3, characters: 312, calls: 1, byLength: false, usd: 0.0125 };

const START = 'elevenlabs/eleven-v4-turbo';
const choice = { modelId: START, modelName: 'Eleven v4 Turbo', voices: 21, voice: 'george', direction: { thoughts: true, rhythm: 'off', report: false } };
const rhythmic = { ...choice, direction: { thoughts: true, rhythm: 'measured', report: false } };
const reported = { ...choice, modelName: 'Gemini 3.8 Flash TTS', voices: 30, voice: 'Kore', direction: { thoughts: true, rhythm: 'measured-and-report', report: true } };
const priced2 = { calls: 2, usd: 0.0139 };
const row = (id, name, voices, maxCharacters, retention, rate, usd, fits = true) => ({ id, name, voices, ...(maxCharacters && { maxCharacters }), retention, rate, ...(usd !== undefined && { usd }), fits });
const MODELS = [
  row(START, 'ElevenLabs: Eleven v4 Turbo', 21, 100000, 'none', '$40 per million characters.', 0.0125),
  row('google/gemini-3.1-flash-tts-preview', 'Google: Gemini 3.1 Flash TTS Preview', 30, undefined, 'flagged', '$20 per million audio tokens. A slower reading costs more.', 0.0092),
  row('deepgram/aura-2', 'Deepgram: Aura-2', 90, 2000, 'none', '$30 per million characters.', 0.0094),
  row('x-ai/grok-voice-tts-1.0', 'xAI: Grok Voice TTS 1.0', 5, 15000, 'may', '$15 per million characters.', 0.0047),
  row('sample/unpriced-voice', 'Sample: Unpriced Voice', 1, undefined, 'none', 'No price is listed for this model.'),
  row('sample/short-voice', 'Sample: Short Voice', 1, 200, 'none', '$10 per million characters.', 0.0031, false)
];
const VOICES = ['adam', 'alice', 'bella', 'bill', 'brian', 'callum', 'charlie', 'chris', 'daniel', 'eric', 'george', 'harry', 'jessica', 'laura', 'liam', 'lily', 'matilda', 'river', 'roger', 'sarah', 'will'];
/** 502 ids in the shape the largest models use. */
const MANY = Array.from({ length: 502 }, (_, i) => {
  const name = ['Harper', 'Marlow', 'Tamsin', 'Oberon', 'Isolde', 'Quill', 'Rowan', 'Sable', 'Thorne', 'Umber'][i % 10] + String.fromCharCode(97 + Math.floor(i / 10) % 26) + (i >= 260 ? 'a' : '');
  return `${['en-US', 'en-GB', 'es-ES', 'fr-FR', 'de-DE', 'ja-JP'][i % 7 % 6]}-${name}:MAI-Voice-2`;
});
const openPicker = async page => {
  await page.getByRole('button', { name: /^Voice\. / }).click();
  await page.getByRole('dialog').getByRole('searchbox').waitFor();
};

const kept = { audioId: 'a', url: AUDIO, seconds: 18, modelName: 'Eleven v4 Turbo', voice: 'george', textIdentity: 'text', sourceLabel: 'alice-ch3.md · lines 12–18 · 58 words selected', cost: { status: 'awaited' } };

const STATES = {
  '15-voice-models': { dialog: true, then: async page => { await page.getByRole('button', { name: /^Voice model/ }).click(); await page.getByText('Deepgram: Aura-2').waitFor(); } },
  '16-voices': { dialog: true, samples: true, then: async page => { await openPicker(page); await page.getByRole('button', { name: 'Sarah' }).first().scrollIntoViewIfNeeded(); await page.locator('.pm-voice-scroll').evaluate(el => { el.scrollTop = 0; }); } },
  '17-502-voices': { dialog: true, many: true, then: async page => { await openPicker(page); await page.getByRole('button', { name: 'Show 50 more' }).waitFor(); } },
  '18-model-limit': { estimate: { status: 'refused', reason: 'modelLimit', characters: 312, limit: 200 }, choice: { modelId: 'sample/short-voice', modelName: 'Short Voice', voices: 1, voice: 'default' } },
  '01-priced': {},
  '04-rhythm': { choice: rhythmic, over: priced2 },
  '04a-report': { choice: reported, over: { ...priced2, modelName: 'Gemini 3.8 Flash TTS', byLength: true } },
  '04b-not-directed': { choice: { modelId: 'v', modelName: 'Voxtral Mini TTS 3.1', voices: 66, voice: 'en_paul_neutral' }, over: { modelName: 'Voxtral Mini TTS 3.1', usd: 0.004 } },
  '04c-finding': { choice: rhythmic, over: priced2, press: true, phase: 'stresses' },
  '04d-rhythm-player': { choice: rhythmic, over: priced2, press: true, result: { status: 'ready', audio: { ...kept, rhythm: 'measured' } }, cost: { status: 'known', text: 'cost $0.0142' } },
  '02-generating': { press: true },
  '03-player': { press: true, result: { status: 'ready', audio: kept }, then: async page => {
    const slider = page.getByRole('slider', { name: 'Position' });
    await slider.press('ArrowRight');
    await page.waitForFunction(() => Math.abs(document.querySelector('audio').currentTime - 5) < 0.1);
    await page.getByRole('button', { name: 'Play', exact: true }).focus();
  } },
  '03b-own-key': { press: true, result: { status: 'ready', audio: kept }, cost: { status: 'known', text: 'cost $0.0129, billed to your ElevenLabs key' } },
  '02b-stopped': { press: true, result: { status: 'stopped' }, cost: { status: 'known', text: 'cost $0.0980' } },
  '05-over-the-limit': { estimate: { status: 'refused', reason: 'tooLong', words: 4812 }, words: 4812 },
  '06-no-model-list': { estimate: { status: 'refused', reason: 'noList' } },
  '06b-no-route': { estimate: { status: 'refused', reason: 'noRoute', modelName: 'Eleven v4 Turbo' } },
  '07-audio-gone': { found: kept, gone: true },
  '08-failed': { press: true, result: { status: 'failed', reason: 'provider' } },
  '19-ended-early': { press: true, result: { status: 'ready', audio: { ...kept, seconds: 252, expectedSeconds: 480 } } }
};

/** A silent WAV long enough to seek in. */
function silence(seconds) {
  const rate = 8000;
  const wav = Buffer.alloc(44 + rate * seconds, 128);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + rate * seconds, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34);
  wav.write('data', 36); wav.writeUInt32LE(rate * seconds, 40);
  return wav;
}

async function openSidebar(browser, theme, width, state) {
  const page = await browser.newPage({ viewport: { width, height: 1400 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(AUDIO, route => route.fulfill({ contentType: 'audio/wav', body: silence(252), headers: { 'Accept-Ranges': 'bytes' } }));
  const requests = [];
  const post = (type, payload) => page.evaluate(message => window.postMessage(message, '*'), { type, payload, source: 'extension.metrics', timestamp: 1 });
  await page.exposeFunction('sendToHost', async message => {
    requests.push(message.type);
    const { payload } = message;
    switch (message.type) {
      case 'request_model_data': await post('model_data', { options: [{ id: 'm', label: 'Claude Sonnet 5' }], selections: { assistant: 'm', cadence: 'm' }, following: ['cadence'] }); break;
      case 'cadence_source_request': if (payload.watch !== false) { await post('cadence_source', { ...payload, status: 'ready', preview: drawing(state.words).source }); } break;
      case 'cadence_measure': await post('cadence_measure_result', { requestId: payload.requestId, status: 'measured', snapshot: drawing(state.words), project: { available: true, entries: [], storedCount: 0 } }); break;
      case 'read_aloud_plan':
        if (state.found) { await post('read_aloud_found', { ...payload, audio: state.found }); }
        await post('read_aloud_estimate', { ...payload, remote: false, choice: state.choice ?? (state.many ? { ...choice, modelName: 'MAI Voice 2', voices: 502, voice: MANY[0] } : choice), ...(state.estimate ?? { ...priced, ...state.over }) });
        break;
      case 'read_aloud_models_request': await post('read_aloud_models', { requestId: payload.requestId, status: 'ready', thoughts: true, rhythm: 'off', selected: START, selectedName: 'Eleven v4 Turbo', models: MODELS, passage: { words: 58, characters: 312 } }); break;
      case 'read_aloud_voices_request': await post('read_aloud_voices', { ...payload, status: 'ready', modelId: START, modelName: state.many ? 'MAI Voice 2' : 'Eleven v4 Turbo',
        voices: state.many ? MANY : VOICES, selected: state.many ? MANY[0] : 'george', favourites: state.many ? [] : ['alice', 'lily'], recent: ['george'], sampleUsd: 0.0013,
        samples: state.samples ? [{ voice: 'george', url: AUDIO, seconds: 3 }] : [] }); break;
      case 'read_aloud_run': if (state.phase) { await post('read_aloud_progress', { runId: payload.runId, phase: state.phase }); } if (state.result) { await post('read_aloud_result', { ...payload, ...state.result }); await post('read_aloud_cost', { runId: payload.runId, cost: state.cost ?? { status: 'known', text: 'cost $0.0129' } }); } break;
      case 'read_aloud_audio_request': await post('read_aloud_audio_state', { requestId: payload.requestId, audioId: payload.audioId, state: state.gone ? 'missing' : 'present' }); break;
    }
  });
  // A real address: the bundle reads its own to find its chunks.
  await page.route('https://sidebar.test/', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html lang="en"><head><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div></body></html>' }));
  await page.route('https://sidebar.test/webview.js', route => route.fulfill({ contentType: 'text/javascript; charset=utf-8', path: bundle }));
  await page.goto('https://sidebar.test/');
  await page.evaluate(({ theme, palette }) => {
    document.body.className = theme.startsWith('vscode-high-contrast') ? `${theme} vscode-high-contrast` : theme;
    document.body.dataset.vscodeThemeKind = theme;
    document.body.style.fontFamily = 'system-ui, sans-serif';
    for (const [name, value] of Object.entries(palette)) { document.documentElement.style.setProperty(`--vscode-${name}`, value); }
    let saved;
    window.__pmVsCodeApi = { postMessage: message => { void window.sendToHost(message); }, getState: () => saved, setState: value => { saved = value; } };
    window.acquireVsCodeApi = () => window.__pmVsCodeApi;
    window.proseMinionAssets = { loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {}, vhsLoadingGif: '' };
  }, { theme, palette: THEMES[theme] });
  await page.addScriptTag({ url: 'https://sidebar.test/webview.js' });
  await page.getByRole('tab', { name: 'Metrics', exact: true }).click({ timeout: 8000 });
  await page.getByRole('tab', { name: 'Cadence', exact: true }).click();
  return { page, errors, requests };
}

/** Every line of text in the panel against what is painted behind it. */
function contrastFaults(within) {
  const parse = color => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    return [...canvas.getImageData(0, 0, 1, 1).data];
  };
  const luminance = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const faults = [];
  for (const node of document.querySelectorAll(document.querySelector('[role="dialog"]') ? '[role="dialog"] *' : `${within} *`)) {
    const words = [...node.childNodes].filter(child => child.nodeType === 3).map(child => child.data.trim()).join('');
    if (!words || !node.getClientRects().length || node.closest('[aria-disabled="true"], .btn-primary, .pm-ra-generate')) { continue; }
    let behind = node;
    while (behind.parentElement && parse(getComputedStyle(behind).backgroundColor)[3] < 255) { behind = behind.parentElement; }
    const [a, b] = [luminance(parse(getComputedStyle(node).color)), luminance(parse(getComputedStyle(behind).backgroundColor))].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    if (ratio < 4.5) { faults.push(`${words.slice(0, 40)}: ${ratio.toFixed(2)}`); }
  }
  return faults;
}

module.exports = { THEMES, VOICES, AUDIO, silence, contrastFaults, bundle };

if (require.main === module) { (async () => {
  const browser = await chromium.launch();
  const only = process.argv.slice(2);
  for (const [name, state] of Object.entries(STATES)) {
    if (only.length && !only.includes(name)) { continue; }
    const frames = await Promise.all([300, 440].flatMap(width => Object.keys(THEMES).map(async theme => {
      const { page, errors, requests } = await openSidebar(browser, theme, width, state);
      await page.getByRole('button', { name: 'Measure', exact: true }).click();
      await page.getByRole('button', { name: 'Measure again', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Read aloud', exact: true }).click();
      await page.getByRole('region', { name: 'Read aloud' }).waitFor();
      if (state.press) { await page.getByRole('button', { name: /^Generate audio\. / }).click(); }
      if (state.result?.status === 'ready') {
        await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Play');
      }
      await page.mouse.move(0, 0);
      if (state.then) { await state.then(page); }
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const box = page.locator(state.dialog ? '.mb' : '.pm-cad-source');
      const overflow = await box.evaluate(el => [el, ...el.querySelectorAll('*')].filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).display !== 'inline' && getComputedStyle(node).overflow !== 'hidden').map(node => node.className || node.tagName));
      assert.deepEqual(overflow, [], `${name} ${theme} ${width}: overflow`);
      assert.deepEqual(await page.evaluate(contrastFaults, 'section[aria-label="Read aloud"]'), [], `${name} ${theme} ${width}: contrast`);
      assert.deepEqual(errors, []);
      assert.equal(requests.filter(type => type === 'read_aloud_run').length, state.press ? 1 : 0);
      const png = await box.screenshot();
      const background = THEMES[theme]['editor-background'];
      await page.close();
      return { png: png.toString('base64'), width, theme, background };
    })));
    const sheet = await browser.newPage({ viewport: { width: 1640, height: 900 }, deviceScaleFactor: 2 });
    await sheet.setContent(`<style>body{margin:0;padding:12px;background:#6b6b6b;font:600 11px ui-monospace,monospace;color:#fff}div{display:flex;gap:12px;align-items:flex-start;margin-bottom:12px}figure{margin:0}img{display:block;margin-top:4px;padding:8px}</style>${
      [300, 440].map(width => `<div>${frames.filter(frame => frame.width === width).map(({ png, theme, background }) => `<figure>${width}px · ${theme.replace('vscode-', '')}<img style="background:${background};width:${width - 32}px" src="data:image/png;base64,${png}"></figure>`).join('')}</div>`).join('')}`);
    await sheet.screenshot({ path: path.join(__dirname, `${name}.png`), fullPage: true });
    await sheet.close();
    console.log(name);
  }
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); }); }
