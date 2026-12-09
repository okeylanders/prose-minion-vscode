/*
 * Image Attachments slice 3 visual harness (ADR 2026-12-09 D3, D4, D9, D10;
 * #78's approved design, frames 1–5 and 10): renders the built webview
 * bundle in Chromium as the Workshop surface (the way webviewHtml.ts stamps
 * #root), replays session snapshots as the host would project them, answers
 * the webview's thumbnail requests with WebP thumbnails drawn in the page,
 * and captures the composer.
 *
 *   node slice-3-harness.js <bundle.js> <outDir>
 *
 * It also runs the real pixel path (D4: "the canvas calls are covered by the
 * Playwright evidence harness"): a 3024×4032 PNG and a 900×600 JPEG, drawn
 * in the page, are dropped on the composer; the bundle's own
 * `browserWorkshopImagePixels` decodes, scales and re-encodes them; the
 * harness reads the stage the webview posts and prints each image's size,
 * format, bytes and thumbnail, as the host's header reader would check them.
 *
 * Every picture is drawn in the page (a map, a marked-up page, a timeline,
 * a watch). Words are *Alice*. Captures at deviceScaleFactor 2, dark (the
 * Workshop's warm-dark tokens) and light (the design's theme check):
 *   slice-3-{theme}-{1240,760}-staged.png    the full tab: an image pill among the others
 *   slice-3-{theme}-{1240,760}-<state>.png   the composer: four, adding, menu, drop, refused-several,
 *                                            model-before-send, model-refused, later-note
 *   slice-3-{theme}-1240-model-browser.png   the model browser's "sees images" badge
 *   slice-3-{theme}-440-narrow.png           the tray and a refusal in a 440 px column
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const hex = (character) => character.repeat(64);
const imageMeta = (asset, format, width, height, bytes, scaledFrom) => ({ asset: hex(asset), format, width, height, bytes, ...(scaledFrom ? { scaledFrom } : {}) });
const IMAGES = {
  map: imageMeta('a', 'png', 1200, 800, 1_887_437),
  page: imageMeta('b', 'jpeg', 1176, 1568, 655_360, { width: 3024, height: 4032 }),
  shot: imageMeta('c', 'png', 1568, 1018, 421_888, { width: 3024, height: 1964 }),
  watch: imageMeta('d', 'webp', 800, 800, 98_304)
};
const pill = (id, image) => ({ id, label: 'Image', words: 0, image });
const FILE = { id: 'ta-5', label: 'alice-ch8.md', words: 2114, relativePath: 'chapters/alice-ch8.md' };
const PASTE = { id: 'ta-6', label: 'Pasted text', words: 340, pastedText: {} };
const SONNET = { modelId: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5', pinned: false, settingModelId: 'anthropic/claude-sonnet-5.5', settingLabel: 'Claude Sonnet 5.5', available: true, seesImages: true };
const BLIND = { modelId: 'meta-llama/llama-3.3-70b-instruct', label: 'Llama 3.3 70B', pinned: false, settingModelId: 'meta-llama/llama-3.3-70b-instruct', settingLabel: 'Llama 3.3 70B', available: true, seesImages: false };

const writer = (id, timestamp, content, messageAttachments) => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp, excerptVersion: 0,
  ...(messageAttachments ? { messageAttachments } : {})
});
const jill = (id, timestamp, content) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill', content, timestamp, excerptVersion: 0
});
const TURNS = [
  writer('turn-1', Date.UTC(2026, 11, 9, 14, 4), 'Before I show you the map: in chapter 8, where does Alice first see the Queen?'),
  jill('turn-2', Date.UTC(2026, 11, 9, 14, 5), 'In the garden, just after the gardeners throw themselves flat: the procession comes in with the Queen last, and she stops in front of Alice.')
];
const SENT_TURNS = [
  writer('turn-1', Date.UTC(2026, 11, 9, 14, 4), 'Here’s my map of the garden, and two pages I marked up.', [pill('ta-1', IMAGES.map), pill('ta-2', IMAGES.page), pill('ta-3', IMAGES.shot)]),
  jill('turn-2', Date.UTC(2026, 11, 9, 14, 5), 'Mostly, yes. Your map puts the rose-tree just inside the little door, as chapter 8 does.')
];

const snapshot = ({ pending = [], model = SONNET, sentImages, turns = TURNS, revision = 1 } = {}) => ({
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
  payload: {
    effectiveModel: model,
    ...(sentImages ? { sentImages } : {}),
    session: {
      scope: 'excerpt', participantSubjectReady: true, excerpt: { text: 'Alice', version: 1, source: { kind: 'file', relativePath: 'chapters/alice-ch8.md' } },
      excerptVersion: 1, replacementCount: 0, roomRevision: revision,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: pending, widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns,
      turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
});

const MODEL_DATA = {
  type: 'model_data', source: 'extension.handler', timestamp: 1,
  payload: {
    options: [
      { id: SONNET.modelId, label: 'Claude Sonnet 5.5', family: 'Claude', provider: 'anthropic', releaseDate: '2026-09-30', contextLength: 200_000,
        description: 'Balanced, careful and quick; a good default for the Workshop.', liveDataAvailable: true, seesImages: true,
        pricingAvailable: true, pricingBasis: 'catalog', pricing: { prompt: '0.000003', completion: '0.000015' } },
      { id: BLIND.modelId, label: 'Llama 3.3 70B', family: 'Llama', provider: 'meta-llama', releaseDate: '2024-12-06', contextLength: 128_000,
        description: 'An open-weights model for text.', liveDataAvailable: true, seesImages: false,
        pricingAvailable: true, pricingBasis: 'catalog', pricing: { prompt: '0.0000001', completion: '0.00000032' } }
    ],
    categoryOptions: [],
    selections: { assistant: SONNET.modelId },
    following: [],
    ui: { showTokenWidget: true }
  }
};

// The design's theme check: the frame's tokens swapped for a light set.
const LIGHT = `[data-pm-frame="fulltab"] {
  --pm-bg: #f6f1ea; --pm-bg-grad-top: #efe6d9;
  --pm-surface: #fffaf3; --pm-surface-2: #f3eadf; --pm-surface-3: #e9dccb; --pm-inset: #f1e8dc;
  --pm-border: #d9c9b6; --pm-border-2: #c4b09a; --pm-border-soft: #e4d7c6;
  --pm-text: #2a2018; --pm-text-2: #4a3c2f; --pm-muted: #6b5a49; --pm-dim: #85735f; --pm-faint: #b3a391;
  --pm-accent: #c8552c; --pm-accent-hi: #b0451c; --pm-accent-lo: #d27650; --pm-accent-soft: rgba(200, 85, 44, 0.12);
  --pm-blue: #2b6fc0; --pm-green: #2f8a4d; --pm-pink: #b83a7c; --pm-amber: #946400; --pm-red: #c0432c;
}`;

// In the page: the four pictures, drawn on a canvas, and the thumbnails the host would answer with.
const PAGE_SCRIPT = `
  window.__posted = [];
  window.__pmVsCodeApi = { postMessage: (message) => { window.__posted.push(message); window.__answer && window.__answer(message); }, getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
  window.__draw = (kind, width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const c = canvas.getContext('2d');
    const s = Math.min(width, height) / 100;
    if (kind === 'map') {
      c.fillStyle = '#cfe3b4'; c.fillRect(0, 0, width, height);
      c.fillStyle = '#9cc07a'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc((i * 37 % 100) * width / 100, (i * 53 % 100) * height / 100, 9 * s, 0, 7); c.fill(); }
      c.fillStyle = '#7fb6d8'; c.beginPath(); c.arc(width * 0.62, height * 0.45, 11 * s, 0, 7); c.fill();
      c.strokeStyle = '#8a5a2b'; c.lineWidth = 2.5 * s; c.setLineDash([4 * s, 3 * s]); c.beginPath(); c.moveTo(width * 0.08, height * 0.85); c.bezierCurveTo(width * 0.4, height * 0.7, width * 0.5, height * 0.25, width * 0.9, height * 0.18); c.stroke();
      c.fillStyle = '#c0392b'; c.beginPath(); c.arc(width * 0.25, height * 0.62, 4 * s, 0, 7); c.fill();
    } else if (kind === 'page') {
      c.fillStyle = '#f7f1e3'; c.fillRect(0, 0, width, height);
      c.fillStyle = '#5b5348'; for (let y = 8; y < 95; y += 4.5) { c.fillRect(width * 0.1, height * y / 100, width * (0.6 + (y * 7 % 25) / 100), 1.2 * s); }
      c.strokeStyle = '#c8552c'; c.lineWidth = 1.6 * s; c.beginPath(); c.ellipse(width * 0.45, height * 0.36, width * 0.3, height * 0.04, 0, 0, 7); c.stroke();
      c.beginPath(); c.moveTo(width * 0.12, height * 0.6); c.lineTo(width * 0.8, height * 0.6); c.stroke();
    } else if (kind === 'shot') {
      c.fillStyle = '#20232a'; c.fillRect(0, 0, width, height);
      const colors = ['#e07a5f', '#81b29a', '#f2cc8f', '#3d85c6'];
      for (let i = 0; i < 6; i++) { c.fillStyle = colors[i % 4]; c.fillRect(width * (0.08 + i * 0.12), height * (0.2 + (i % 3) * 0.2), width * 0.2, height * 0.1); }
      c.fillStyle = '#5c6370'; for (let x = 0; x < 10; x++) { c.fillRect(width * x / 10, height * 0.88, 1, height * 0.12); }
    } else {
      c.fillStyle = '#efe6d2'; c.fillRect(0, 0, width, height);
      c.strokeStyle = '#3d2f21'; c.lineWidth = 3 * s; c.beginPath(); c.arc(width / 2, height / 2, 34 * s, 0, 7); c.stroke();
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(width / 2 + Math.cos(a) * 28 * s, height / 2 + Math.sin(a) * 28 * s); c.lineTo(width / 2 + Math.cos(a) * 32 * s, height / 2 + Math.sin(a) * 32 * s); c.stroke(); }
      c.beginPath(); c.moveTo(width / 2, height / 2); c.lineTo(width / 2 + 18 * s, height / 2 - 12 * s); c.moveTo(width / 2, height / 2); c.lineTo(width / 2 - 4 * s, height / 2 - 24 * s); c.stroke();
    }
    return canvas;
  };
  const SIZES = { a: ['map', 1200, 800], b: ['page', 1176, 1568], c: ['shot', 1568, 1018], d: ['watch', 800, 800] };
  window.__thumb = (asset) => {
    const [kind, w, h] = SIZES[asset[0]] || ['map', 300, 200];
    const scale = 256 / Math.max(w, h);
    return window.__draw(kind, Math.round(w * scale), Math.round(h * scale)).toDataURL('image/webp', 0.8);
  };
  window.__pendingAssets = {};
  window.__answer = (message) => {
    if (message.type !== 'workshop_request_image_thumbnails') return;
    setTimeout(() => window.postMessage({ type: 'workshop_image_thumbnails', source: 'extension.workshop', timestamp: 2, payload: {
      requestId: message.payload.requestId, roomRevision: message.payload.roomRevision,
      thumbnails: message.payload.images.map((ref) => ({ ref, dataUrl: window.__thumb(window.__pendingAssets[ref.attachmentId] || 'a') }))
    } }, '*'), 10);
  };
  window.__file = (kind, width, height, type, name) => new Promise((resolve) => window.__draw(kind, width, height).toBlob((blob) => resolve(new File([blob], name, { type })), type, 0.92));
  window.__drop = async (files) => {
    const transfer = new DataTransfer();
    for (const file of files) transfer.items.add(file);
    const wrap = document.querySelector('.pm-ws-composer-wrap');
    wrap.dispatchEvent(new DragEvent('dragenter', { dataTransfer: transfer, bubbles: true }));
    wrap.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }));
  };
`;

const pageHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { background: #1e1e1e; --vscode-font-family: sans-serif; } #root { height: 100%; }</style>
</head><body>
<div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div>
<script>${PAGE_SCRIPT}</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;
const pagePath = path.resolve(outDir, 'slice-3-workshop.html');
fs.writeFileSync(pagePath, pageHtml);

const post = (page, message) => page.evaluate((m) => window.postMessage(m, '*'), message);
const state = async (page, options) => {
  const pending = options.pending || [];
  await page.evaluate((map) => { Object.assign(window.__pendingAssets, map); }, Object.fromEntries(pending.filter((p) => p.image).map((p) => [p.id, p.image.asset])));
  await post(page, snapshot(options));
  await page.waitForTimeout(250);
};
const posted = (page, type) => page.evaluate((t) => window.__posted.filter((m) => m.type === t), type);

const open = async (browser, width, theme, options = {}) => {
  const page = await browser.newPage({ viewport: { width, height: options.height || 900 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`file://${pagePath}`);
  await page.waitForTimeout(400);
  if (theme === 'light') {
    await page.addStyleTag({ content: LIGHT });
  }
  await post(page, MODEL_DATA);
  await state(page, options);
  await page.waitForSelector('.pm-ws-composer-wrap');
  page.__errors = errors;
  return page;
};

/** The composer and whatever floats above it (the + menu), with a margin. */
const composerShot = async (page, file, extra = []) => {
  const box = await page.evaluate((selectors) => {
    const rects = selectors.map((s) => document.querySelector(s)).filter(Boolean).map((el) => el.getBoundingClientRect());
    const left = Math.min(...rects.map((r) => r.left)) - 12;
    const top = Math.min(...rects.map((r) => r.top)) - 12;
    const right = Math.max(...rects.map((r) => r.right)) + 12;
    const bottom = Math.max(...rects.map((r) => r.bottom)) + 12;
    return { x: Math.max(0, left), y: Math.max(0, top), width: Math.min(innerWidth, right) - Math.max(0, left), height: Math.min(innerHeight, bottom) - Math.max(0, top) };
  }, ['.pm-ws-composer-wrap', ...extra]);
  await page.screenshot({ path: path.join(outDir, file), clip: box });
};

const type = async (page, text) => {
  await page.fill('textarea.pm-ws-comp-input', text);
};

const DRAFT = 'Here’s my map of the garden. Does the route from the little door to the croquet-ground match what chapter 8 says?';

async function pixelPath(browser) {
  const page = await open(browser, 1240, 'dark');
  await page.evaluate(async () => {
    const tall = await window.__file('page', 3024, 4032, 'image/png', 'page.png');
    const photo = await window.__file('watch', 900, 600, 'image/jpeg', 'watch.jpg');
    await window.__drop([tall, photo]);
  });
  await page.waitForFunction(() => window.__posted.some((m) => m.type === 'workshop_stage_image'), null, { timeout: 20000 });
  const [stage] = await posted(page, 'workshop_stage_image');
  const report = stage.payload.images.map((image) => ({
    format: image.format, width: image.width, height: image.height, original: image.original,
    bytes: Object.keys(image.bytes).length, thumbnailBytes: Object.keys(image.thumbnail).length,
    signature: Object.values(image.bytes).slice(0, 4).map((b) => b.toString(16).padStart(2, '0')).join(''),
    thumbnailSignature: String.fromCharCode(...Object.values(image.thumbnail).slice(8, 12))
  }));
  console.log('pixel path (dropped 3024×4032 PNG and 900×600 JPEG):', JSON.stringify(report));
  if (page.__errors.length) console.log('page errors:', page.__errors);
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  await pixelPath(browser);
  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      // Frame 1: the full tab, an image pill beside a file and a pasted text.
      let page = await open(browser, width, theme, { pending: [pill('ta-1', IMAGES.map), FILE, PASTE] });
      await type(page, DRAFT);
      await page.waitForSelector('.pm-ws-comp-attachment-thumb img');
      await page.screenshot({ path: path.join(outDir, `slice-3-${theme}-${width}-staged.png`) });
      // Frame 3: four images, the most a message carries, with a file; two were scaled.
      await state(page, { pending: [pill('ta-1', IMAGES.map), pill('ta-2', IMAGES.page), pill('ta-3', IMAGES.shot), pill('ta-4', IMAGES.watch), FILE] });
      await page.waitForTimeout(250);
      await composerShot(page, `slice-3-${theme}-${width}-four.png`);
      // Frame 2: the + menu's Attach image…, and an image on its way in (no answer yet).
      await state(page, { pending: [pill('ta-1', IMAGES.map)] });
      await page.evaluate(async () => window.__drop([await window.__file('map', 640, 420, 'image/png', 'map.png')]));
      await page.waitForFunction(() => window.__posted.some((m) => m.type === 'workshop_stage_image'), null, { timeout: 20000 });
      await page.waitForTimeout(150);
      await composerShot(page, `slice-3-${theme}-${width}-adding.png`);
      await page.click('.pm-ws-comp-add');
      await page.waitForTimeout(150);
      await composerShot(page, `slice-3-${theme}-${width}-menu.png`, ['.pm-ws-comp-add-menu']);
      await page.close();

      // Frame 2: a file held over the composer.
      page = await open(browser, width, theme, {});
      await type(page, 'Does this match?');
      await page.evaluate(async () => {
        const transfer = new DataTransfer();
        transfer.items.add(await window.__file('map', 64, 64, 'image/png', 'map.png'));
        document.querySelector('.pm-ws-composer-wrap').dispatchEvent(new DragEvent('dragenter', { dataTransfer: transfer, bubbles: true }));
      });
      await page.waitForSelector('.pm-ws-comp-drop-note');
      await composerShot(page, `slice-3-${theme}-${width}-drop.png`);
      await page.close();

      // Frame 4: several dropped at once, some refused: counts first, one line.
      page = await open(browser, width, theme, { pending: [pill('ta-1', IMAGES.map), pill('ta-2', IMAGES.page)] });
      await type(page, 'Which of these would you start chapter 8 from?');
      await page.evaluate(async () => window.__drop([
        await window.__file('shot', 300, 200, 'image/png', 'a.png'), await window.__file('watch', 300, 300, 'image/png', 'b.png'),
        await window.__file('map', 300, 200, 'image/png', 'c.png'), new File(['# notes'], 'notes.md', { type: 'text/markdown' }),
        await window.__file('page', 300, 400, 'image/png', 'd.png')
      ]));
      await page.waitForFunction(() => window.__posted.some((m) => m.type === 'workshop_stage_image'), null, { timeout: 20000 });
      const [stage] = await posted(page, 'workshop_stage_image');
      await state(page, { pending: [pill('ta-1', IMAGES.map), pill('ta-2', IMAGES.page), pill('ta-3', IMAGES.shot), pill('ta-4', IMAGES.watch)] });
      await post(page, { type: 'workshop_image_result', source: 'extension.workshop', timestamp: 3, payload: {
        requestId: stage.payload.requestId, roomRevision: 1, staged: 2, refused: stage.payload.refused
      } });
      await page.waitForSelector('.pm-ws-comp-attachment-line');
      await page.waitForTimeout(150);
      await composerShot(page, `slice-3-${theme}-${width}-refused-several.png`);
      await page.close();

      // Frame 5: the room's model can't see images: said before the send, Send off.
      page = await open(browser, width, theme, { pending: [pill('ta-1', IMAGES.map)], model: BLIND });
      await type(page, DRAFT);
      await page.waitForSelector('.pm-ws-comp-attachment-line');
      await composerShot(page, `slice-3-${theme}-${width}-model-before-send.png`);
      // Frame 5: refused at the send, the draft and the pills back.
      await state(page, { pending: [pill('ta-1', IMAGES.map), FILE], model: { ...BLIND, seesImages: undefined } });
      await post(page, { type: 'workshop_send_acknowledged', source: 'extension.workshop', timestamp: 3, payload: {
        submissionId: 'harness', roomRevision: 1, accepted: false,
        refusal: { code: 'model-images-unknown', message: 'Not sent. Prose Minion couldn’t check whether Llama 3.3 70B can see images: the model list didn’t load. Try again in a moment, or remove the image.' }
      } });
      await page.waitForSelector('.pm-ws-comp-attachment-line[role="alert"]');
      await composerShot(page, `slice-3-${theme}-${width}-model-refused.png`);
      await page.close();

      // Frame 9: the quiet note, later, when the conversation holds images its model can't see.
      page = await open(browser, width, theme, { model: BLIND, sentImages: 3, turns: SENT_TURNS });
      await page.waitForSelector('.pm-ws-comp-attachment-line-quiet');
      await composerShot(page, `slice-3-${theme}-${width}-later-note.png`);
      await page.close();
    }

    // Frame 5: the model browser's badge.
    let page = await open(browser, 1240, theme, {});
    await page.click('.pm-ws-model-pin-group .model-selector-trigger');
    await page.waitForSelector('.mb-card');
    await page.waitForTimeout(200);
    const cards = await page.evaluate(() => [...document.querySelectorAll('.mb-card')].map((card) => card.textContent.includes('sees images')));
    console.log(`${theme} model browser: cards badged`, JSON.stringify(cards));
    await page.screenshot({ path: path.join(outDir, `slice-3-${theme}-1240-model-browser.png`) });
    await page.close();

    // Frame 10: a 440 px column.
    page = await open(browser, 440, theme, { pending: [pill('ta-1', IMAGES.map), pill('ta-2', IMAGES.page), FILE] });
    await type(page, 'Does this match?');
    await page.evaluate(async () => window.__drop([new File(['x'.repeat(16)], 'notes.md', { type: 'text/markdown' })]));
    await page.waitForSelector('.pm-ws-comp-attachment-line');
    await page.waitForSelector('.pm-ws-comp-attachment-thumb img');
    const overflow = await page.evaluate(() => {
      const thread = document.querySelector('.pm-ws-thread');
      const wrap = document.querySelector('.pm-ws-composer-wrap');
      return { threadScrollsSideways: thread.scrollWidth > thread.clientWidth, composerOverflows: wrap.scrollWidth > wrap.clientWidth };
    });
    console.log(`${theme} 440:`, JSON.stringify(overflow));
    await page.screenshot({ path: path.join(outDir, `slice-3-${theme}-440-narrow.png`) });
    if (page.__errors.length) console.log('page errors:', page.__errors);
    await page.close();
  }
  await browser.close();
  fs.unlinkSync(pagePath);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
