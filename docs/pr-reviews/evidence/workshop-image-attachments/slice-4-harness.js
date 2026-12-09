/*
 * Image Attachments slice 4 visual harness (ADR 2026-12-09 D10, D11, D12;
 * #78's approved design, frames 6, 7 and 8): renders the built webview
 * bundle in Chromium as the Workshop surface, replays session snapshots
 * whose writer turns carry images, answers thumbnail and image requests
 * with pictures drawn in the page, and captures the sent bubble and the
 * viewer.
 *
 *   node slice-4-harness.js <bundle.js> <outDir>
 *
 * Words are *Alice*; every picture is drawn in the page. Captures at
 * deviceScaleFactor 2, dark (the Workshop's warm-dark tokens) and light (the
 * design's theme check), at 1240 and 760 px:
 *   slice-4-{theme}-{width}-sent.png          frame 6: thumbnails above the bubble, a file chip; a message of images alone
 *   slice-4-{theme}-{width}-viewer.png        frame 7: the viewer on image 2 of 3
 *   slice-4-{theme}-{width}-missing.png       frame 8: a missing image on a sent bubble
 *   slice-4-{theme}-{width}-missing-viewer.png frame 8: its viewer, what the session knows and where the file would be
 *   slice-4-{theme}-{width}-staged-viewer.png the viewer from a staged pill's thumbnail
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
  window.__missing = new Set();
  const keyOf = (ref) => ref.attachmentId || (ref.turnId + '/' + ref.artifactId);
  const FULL = { a: ['map', 1200, 800], b: ['page', 1176, 1568], c: ['shot', 1568, 1018], d: ['watch', 800, 800] };
  window.__answer = (message) => {
    const reply = (type, payload) => setTimeout(() => window.postMessage({ type, source: 'extension.workshop', timestamp: 2, payload }, '*'), 10);
    if (message.type === 'workshop_request_image_thumbnails') {
      reply('workshop_image_thumbnails', { requestId: message.payload.requestId, roomRevision: message.payload.roomRevision,
        thumbnails: message.payload.images.map((ref) => {
          const asset = window.__pendingAssets[keyOf(ref)] || 'a';
          return window.__missing.has(asset) ? { ref, missing: true } : { ref, dataUrl: window.__thumb(asset) };
        }) });
    }
    if (message.type === 'workshop_request_image') {
      const asset = window.__pendingAssets[keyOf(message.payload.image)] || 'a';
      const [kind, w, h] = FULL[asset[0]] || FULL.a;
      reply('workshop_image_content', { requestId: message.payload.requestId, roomRevision: message.payload.roomRevision,
        ...(window.__missing.has(asset) ? { missing: true } : { dataUrl: window.__draw(kind, w, h).toDataURL('image/png') }) });
    }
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
const pagePath = path.resolve(outDir, 'slice-4-workshop.html');
fs.writeFileSync(pagePath, pageHtml);

const post = (page, message) => page.evaluate((m) => window.postMessage(m, '*'), message);
const state = async (page, options) => {
  const pending = options.pending || [];
  const sent = (options.turns || TURNS).flatMap((turn) => (turn.messageAttachments || []).filter((a) => a.image).map((a) => [`${turn.id}/${a.id}`, a.image.asset]));
  await page.evaluate(({ map, missing }) => { Object.assign(window.__pendingAssets, map); missing.forEach((asset) => window.__missing.add(asset)); },
    { map: Object.fromEntries([...pending.filter((p) => p.image).map((p) => [p.id, p.image.asset]), ...sent]), missing: (options.missing || []).map((key) => key.repeat(64)) });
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


const TURNS_SENT = [
  writer('turn-1', Date.UTC(2026, 11, 9, 14, 10), 'Here\u2019s my map of the garden. Does the route from the little door to the croquet-ground match what chapter 8 says?',
    [pill('ta-1', IMAGES.map), { id: 'ta-2', label: 'alice-ch8.md', words: 2114, relativePath: 'chapters/alice-ch8.md' }]),
  jill('turn-2', Date.UTC(2026, 11, 9, 14, 11), 'Mostly, yes. Your map puts the rose-tree just inside the little door, and chapter 8 has Alice meet the gardeners painting it near the entrance of the garden. One thing doesn\u2019t match: your path crosses the fountain.'),
  writer('turn-3', Date.UTC(2026, 11, 9, 14, 16), 'Shared 3 attachments', [pill('ta-3', IMAGES.page), pill('ta-4', IMAGES.shot), pill('ta-5', IMAGES.watch)])
];

const scrollToEnd = (page) => page.evaluate(() => { const thread = document.querySelector('.pm-ws-thread'); thread.scrollTop = thread.scrollHeight; });

(async () => {
  const browser = await chromium.launch();
  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      // Frame 6: sent images above the bubble; a message of images alone.
      let page = await open(browser, width, theme, { turns: TURNS_SENT, sentImages: 4 });
      await page.waitForFunction(() => document.querySelectorAll('.pm-ws-turn-image img').length === 4, null, { timeout: 20000 });
      await scrollToEnd(page);
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-${width}-sent.png`) });
      // Frame 7: the viewer on image 2 of 3, opened from its thumbnail.
      await page.click('.pm-ws-turn-images >> nth=1 >> .pm-ws-turn-image >> nth=1');
      await page.waitForSelector('.pm-ws-image-viewer-body img');
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-${width}-viewer.png`) });
      const focus = await page.evaluate(async () => {
        document.querySelector('.pm-ws-image-viewer [aria-label="Close the image"]').click();
        await new Promise((resolve) => setTimeout(resolve, 100));
        return document.activeElement?.getAttribute('aria-label');
      });
      console.log(`${theme} ${width}: focus after Close ->`, focus);
      await page.close();

      // Frame 8: an image whose file is missing, on a sent bubble, and its viewer.
      page = await open(browser, width, theme, { turns: TURNS_SENT.slice(0, 2), sentImages: 1, missing: ['a'] });
      await page.waitForSelector('.pm-ws-turn-image-missing');
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-${width}-missing.png`) });
      await page.click('.pm-ws-turn-image-missing');
      await page.waitForSelector('.pm-ws-image-viewer [role="alert"]');
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-${width}-missing-viewer.png`) });
      await page.close();

      // The viewer from a staged pill's thumbnail.
      page = await open(browser, width, theme, { pending: [pill('ta-1', IMAGES.shot), pill('ta-2', IMAGES.map)] });
      await page.waitForSelector('.pm-ws-comp-attachment-thumb img');
      await page.click('button.pm-ws-comp-attachment-thumb >> nth=0');
      await page.waitForSelector('.pm-ws-image-viewer-body img');
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-${width}-staged-viewer.png`) });
      if (page.__errors.length) console.log('page errors:', page.__errors);
      await page.close();
    }
  }
  await browser.close();
  fs.unlinkSync(pagePath);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
