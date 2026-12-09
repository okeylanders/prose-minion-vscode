// Full run: node render.js --bundle /tmp/vsix/extension/dist/webview.js --output <evidence-directory>
// Pass --scene N for a single-state preview. Only full runs write manifest.json.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const { existsSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { parseArgs } = require('node:util');
const { chromium } = require('playwright');
const { buildHost, defaultBundle, openSidebar, readFixture } = require('./sidebar-harness');

const root = path.resolve(__dirname, '../../../..');
const assets = path.join(root, '.todo/features/feature-read-aloud-cadence/assets');
const states = [
  ['01-empty', 'Empty'], ['02-measuring', 'Measuring'], ['03-measured', 'Measured'],
  ['04-pronunciation-sheet', 'Saying how a word is stressed'], ['05-pronunciation-saved', 'A pronunciation saved'],
  ['06-over-the-limit', 'Over the limit'], ['07-listen-priced', 'Listen, priced'], ['08-listening', 'Listening'],
  ['09-reading', 'A reading'], ['10-no-claims', 'No claims'], ['11-most-claims', 'The most claims'],
  ['12-failed', 'Failed'], ['13-cut-off', 'Cut off'], ['14-too-long-for-listen', 'Too long for Listen']
];
const sizes = [300, 440];
const themes = ['dark', 'light'];
const hash = buffer => createHash('sha256').update(buffer).digest('hex');

async function sidebarFacts(page, width, theme) {
  const facts = await page.evaluate(() => {
    const main = document.querySelector('.app-main');
    const box = document.querySelector('.app-container');
    const toolbar = document.querySelector('[role="tablist"][aria-label="Metrics tools"]');
    const actions = main.querySelector('.pm-cad-source-actions');
    const results = main.querySelector('[role="tablist"][aria-label="Cadence results"]');
    const position = node => {
      const { left, top, right, bottom } = node.getBoundingClientRect();
      return { left, top: top + main.scrollTop, right, bottom: bottom + main.scrollTop };
    };
    const measure = actions.querySelector('[data-cadence-measure]');
    const listen = actions.querySelector('button[aria-expanded]');
    const sourceWell = actions.closest('.pm-cad-source');
    const quote = sourceWell.querySelector('[aria-label="Listen"]');
    const tabs = Array.from(results.querySelectorAll('[role="tab"]'));
    const activeTab = results.querySelector('[aria-selected="true"]');
    const displayed = document.getElementById(activeTab.getAttribute('aria-controls'));
    const nodes = [actions, results, displayed, document.documentElement, document.body, box, main, ...main.querySelectorAll('.tab-content,.pm-cad-view,.pm-cad-s,.pm-cad-sheet,.pm-cad-claim')];
    const overflow = nodes.filter(node => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1)
      .map(node => ({ element: node.className || node.tagName, width: node.clientWidth, content: node.scrollWidth }));
    return {
      viewport: window.innerWidth, dpr: window.devicePixelRatio, theme: box.dataset.pmTheme,
      bodyClass: document.body.className, fontFamily: getComputedStyle(box).fontFamily,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, overflow,
      tabRows: Array.from(toolbar.querySelectorAll('[role="tab"]'), tab => Math.round(tab.getBoundingClientRect().top)),
      selected: toolbar.querySelector('[aria-selected="true"]')?.textContent,
      cadenceLayout: {
        actions: Array.from(actions.querySelectorAll('button'), button => button.textContent.trim()),
        measure: position(measure), listen: position(listen), expanded: listen.getAttribute('aria-expanded') === 'true',
        source: position(sourceWell), quote: quote?.getClientRects().length ? position(quote) : null,
        tabs: tabs.map(tab => tab.textContent.trim()), tabWidths: tabs.map(tab => tab.getBoundingClientRect().width),
        tablist: position(results), selected: activeTab.textContent.trim(), visiblePanel: !!displayed.getClientRects().length
      },
      focused: document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.slice(0, 45)
    };
  });
  assert.equal(facts.viewport, width);
  assert.equal(facts.dpr, 2);
  assert.equal(facts.theme, 'follow');
  assert.equal(facts.bodyClass, 'vscode-' + theme);
  assert.equal(facts.reducedMotion, true);
  assert.equal(facts.selected, 'Cadence');
  assert.deepEqual(facts.overflow, [], 'Horizontal overflow at ' + width + ' ' + theme);
  const layout = facts.cadenceLayout;
  assert.equal(layout.actions.length, 2);
  assert.match(layout.actions[0], /^Measur/);
  assert.equal(layout.actions[1], 'Listen');
  assert.deepEqual(layout.tabs, ['Measured', 'Analysis']);
  assert.equal(layout.visiblePanel, true);
  assert.ok(Math.abs(layout.measure.top - layout.listen.top) <= 1 && layout.measure.right <= layout.listen.left + 1,
    'Measure and Listen must share the source action row');
  assert.ok(Math.abs((layout.measure.right - layout.measure.left) - (layout.listen.right - layout.listen.left)) <= 1,
    'Source actions must have equal widths');
  assert.ok(Math.abs(layout.tabWidths[0] - layout.tabWidths[1]) <= 1, 'Result tabs must have equal widths');
  assert.ok(layout.tablist.top >= layout.source.bottom - 1, 'Result tabs must be below the source well');
  assert.equal(Boolean(layout.quote), layout.expanded, 'Disclosure state must match the live estimate');
  if (layout.expanded) {
    assert.ok(layout.quote.top >= layout.listen.bottom - 1 && layout.quote.bottom <= layout.source.bottom + 1,
      'The estimate belongs under the actions inside the source well');
  }
  const rows = [...new Set(facts.tabRows)];
  assert.deepEqual(rows.map(y => facts.tabRows.filter(top => top === y).length), width <= 380 ? [2, 2] : [4]);
  return facts;
}

async function nextPaint(page) {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}

async function relativeBounds(locator) {
  return locator.evaluate(el => {
    const main = document.querySelector('.app-main');
    const rect = el.getBoundingClientRect();
    const insideMain = main.contains(el);
    const scroll = insideMain ? main.scrollTop : 0;
    return {
      element: el.tagName.toLowerCase(), insideMain, top: rect.top + scroll, bottom: rect.bottom + scroll,
      height: rect.height, name: el.getAttribute('aria-label') || el.getAttribute('data-cadence-sentence-id') || el.className
    };
  });
}

// Preserve the real tool's outer gutter up to the design's 16px main padding.
// Stop at the next visible sibling, including siblings of wrapping containers.
async function outerGutter(locator, edge) {
  return locator.evaluate((el, edge) => {
    const main = el.closest('.app-main');
    if (!main) { return 0; }
    const bounds = el.getBoundingClientRect();
    const before = edge === 'top';
    let available = before ? bounds.top - main.getBoundingClientRect().top : main.getBoundingClientRect().bottom - bounds.bottom;
    for (let node = el; node !== main; node = node.parentElement) {
      let sibling = before ? node.previousElementSibling : node.nextElementSibling;
      while (sibling) {
        const rect = sibling.getBoundingClientRect();
        if (rect.height && rect.width) {
          available = Math.min(available, before ? bounds.top - rect.bottom : rect.top - bounds.bottom);
          break;
        }
        sibling = before ? sibling.previousElementSibling : sibling.nextElementSibling;
      }
    }
    return Math.max(0, Math.min(16, Math.floor(available)));
  }, edge);
}

// A region can be one product element or [first,last]. Scroll the real app.
// Only the viewport height grows for a tall region; width and product CSS remain intact.
async function captureBand(page, region, width, firstBand, lastBand) {
  const [first, last] = Array.isArray(region) ? region : [region, region];
  assert.equal(await first.count(), 1, 'Start of the tool crop must identify one visible element');
  assert.equal(await last.count(), 1, 'End of the tool crop must identify one visible element');
  const start = await relativeBounds(first);
  const end = await relativeBounds(last);
  const bandHeight = Math.ceil(end.bottom) - Math.floor(start.top);
  assert.ok(bandHeight > 0, 'Reversed tool crop');
  const main = page.locator('.app-main');
  const headHeight = await main.evaluate(el => Math.ceil(el.getBoundingClientRect().top));
  await page.setViewportSize({ width, height: Math.max(1100, headHeight + bandHeight + 120) });
  await nextPaint(page);
  const afterResize = await relativeBounds(first);
  await main.evaluate((el, offset) => { el.scrollTop = offset; }, afterResize.insideMain ? afterResize.top - headHeight - 24 : 0);
  await nextPaint(page);
  const a = await first.boundingBox();
  const b = await last.boundingBox();
  assert.ok(a && b, 'Product tool crop must be visible');
  const topGutter = firstBand ? await outerGutter(first, 'top') : 0;
  const bottomGutter = lastBand ? await outerGutter(last, 'bottom') : 0;
  const top = Math.max(0, Math.floor(a.y) - topGutter);
  const bottom = Math.ceil(b.y + b.height) + bottomGutter;
  const viewport = page.viewportSize();
  assert.ok(top >= 0 && bottom <= viewport.height + 1 && bottom > top, 'Tool crop falls outside the real viewport');
  const mainBox = await main.boundingBox();
  if (start.insideMain && !await first.evaluate(el => el.matches('.app-main'))) {
    assert.ok(top >= mainBox.y - 1, 'App header covers the top of the tool crop');
  }
  const clip = { x: 0, y: top, width, height: Math.min(viewport.height, bottom) - top };
  const shot = () => page.screenshot({ clip, animations: 'disabled', caret: 'hide' });
  let previous = await shot();
  for (let i = 0; i < 8; i++) {
    await nextPaint(page);
    const next = await shot();
    if (previous.equals(next)) {
      return {
        png: next,
        facts: { start, end, topGutter, bottomGutter, viewportHeight: viewport.height, viewportClip: clip,
          scrollTop: await main.evaluate(el => el.scrollTop), pngSha256: hash(next) }
      };
    }
    previous = next;
  }
  throw new Error('Tool crop did not settle across consecutive paints');
}

// Composition uses only captured pixels. The captions and gutters are outside
// the frames, matching the dimensions and typography of the reference plates.
async function compose(browser, title, frames) {
  const page = await browser.newPage({ viewport: { width: 1700, height: 900 }, deviceScaleFactor: 2 });
  try {
    await page.setContent('<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#6b6b6b}.plate{display:inline-flex;align-items:flex-start;gap:14px;padding:14px;background:#6b6b6b}.slot{display:flex;flex-direction:column;gap:6px}.caption{font:600 11px ui-monospace,Menlo,monospace;color:#f2f2f2}.frame{overflow:hidden;border-radius:4px;box-shadow:0 2px 10px #0005}.frame img{display:block;width:100%;height:auto}</style><main class="plate"></main>');
    await page.evaluate(async ({ title, frames }) => {
      const plate = document.querySelector('.plate');
      for (const frame of frames) {
        const slot = document.createElement('section');
        slot.className = 'slot';
        slot.style.width = frame.width + 'px';
        const caption = document.createElement('div');
        caption.className = 'caption';
        caption.textContent = title + ' · ' + frame.width + 'px · ' + frame.theme;
        const body = document.createElement('div');
        body.className = 'frame';
        body.style.background = frame.background;
        for (const band of frame.bands) {
          const img = document.createElement('img');
          img.src = band.image;
          img.style.marginTop = band.gap + 'px';
          body.append(img);
          await img.decode();
        }
        slot.append(caption, body);
        plate.append(slot);
      }
      await document.fonts.ready;
    }, {
      title, frames: frames.map(frame => ({
        width: frame.width, theme: frame.theme, background: frame.background,
        bands: frame.bands.map(band => ({ image: 'data:image/png;base64,' + band.png.toString('base64'), gap: band.gap }))
      }))
    });
    const boxes = await page.locator('.frame').evaluateAll(nodes => nodes.map(node => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x: Math.round(x * 2), y: Math.round(y * 2), width: Math.round(width * 2), height: Math.round(height * 2) };
    }));
    const png = await page.locator('.plate').screenshot({ animations: 'disabled', caret: 'hide' });
    assert.equal(png.readUInt32BE(16), 3100, 'Four reference-sized frames must fit the plate');
    return { png, boxes };
  } finally { await page.close(); }
}

async function frameFor(browser, fixture, createHost, options) {
  const { width, theme, scene } = options;
  const { page, host, errors, close } = await openSidebar(browser, fixture, createHost, options);
  try {
    const build = scene < 7 ? require('./measured-scenes').prepareMeasuredScene : require('./listen-scenes').prepareListenScene;
    const prepared = await build(scene, { page, host, fixture, width, theme });
    await page.evaluate(() => document.fonts.ready);
    const facts = await sidebarFacts(page, width, theme);
    const regions = prepared.regions || [prepared.region];
    assert.ok(regions.length && regions.every(Boolean), 'No tool region returned by scene ' + scene);
    const bands = [];
    for (const [index, region] of regions.entries()) {
      const band = await captureBand(page, region, width, index === 0, index === regions.length - 1);
      const previous = bands.at(-1);
      // Preserve nearby real section margins. For an intentional omission,
      // such as the rows outside Fable's S3–S5 detail, start the next crop adjacent.
      const actualGap = previous ? Math.round(band.facts.start.top - previous.facts.end.bottom) : 0;
      band.gap = actualGap > 0 && actualGap <= 24 ? actualGap : 0;
      bands.push(band);
    }
    const afterCapture = prepared.afterCapture ? await prepared.afterCapture() : undefined;
    assert.deepEqual(errors, []);
    return { width, theme, background: fixture.themes[theme]['--vscode-editor-background'],
      bands, facts, checks: prepared.facts, pageErrors: [...errors], afterCapture };
  } catch (error) {
    throw new Error('Scene ' + scene + ' at ' + width + ' ' + theme + ': ' + error.message + '\n' + errors.join('\n'));
  } finally { await close(); }
}

async function main() {
  const { values } = parseArgs({ options: { bundle: { type: 'string' }, output: { type: 'string' }, scene: { type: 'string' } } });
  const bundle = path.resolve(values.bundle || process.env.CADENCE_WEBVIEW_BUNDLE || defaultBundle);
  const outDir = path.resolve(values.output || __dirname);
  const selected = values.scene === undefined ? undefined : Number(values.scene);
  assert.ok(selected === undefined || Number.isInteger(selected) && selected >= 1 && selected <= states.length, 'Invalid scene number');
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'pm-cadence-capture-'));
  const productDir = path.join(outDir, 'product');
  await fs.mkdir(productDir, { recursive: true });
  let browser;
  try {
    const fixture = await readFixture();
    const { createHost } = await buildHost(temp);
    browser = await chromium.launch({ executablePath });
    const resourcesDir = path.resolve(path.dirname(bundle), '../resources');
    const manifest = {
      checkoutHead: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
      chromium: browser.version(), deviceScaleFactor: 2, reducedMotion: 'reduce',
      webviewSha256: hash(await fs.readFile(bundle)),
      dictionarySha256: hash(await fs.readFile(path.join(resourcesDir, 'cadence/pronunciations.v2.tsv.gz'))),
      states: []
    };
    for (const [index, [slug, title]] of states.entries()) {
      const scene = index + 1;
      if (selected !== undefined && selected !== scene) { continue; }
      const frames = [];
      for (const width of sizes) {
        for (const theme of themes) {
          frames.push(await frameFor(browser, fixture, createHost, { bundle, resourcesDir, width, theme, scene }));
        }
      }
      const { png, boxes } = await compose(browser, title, frames);
      const product = 'product/' + slug + '.png';
      const reference = path.join(assets, slug + '.png');
      await fs.writeFile(path.join(outDir, product), png);
      manifest.states.push({
        scene, slug, product, reference: path.relative(root, reference), referenceSha256: hash(await fs.readFile(reference)), productSha256: hash(png),
        frames: frames.map(({ width, theme, facts, checks, pageErrors, bands, afterCapture }, i) => ({
          width, theme, platePixels: boxes[i], ...facts, checks, pageErrors, afterCapture,
          bands: bands.map(band => ({ gap: band.gap, ...band.facts }))
        }))
      });
      console.log('Captured ' + slug + ' in four reference layouts.');
    }
    if (selected === undefined) {
      assert.equal(manifest.states.flatMap(state => state.frames).length, 56);
      manifest.breakpoints = [];
      for (const width of [380, 381]) {
        for (const theme of themes) {
          const { page, close, errors } = await openSidebar(browser, fixture, createHost, { bundle, resourcesDir, width, theme, scene: 1 });
          try {
            const { tabRows, selected, overflow } = await sidebarFacts(page, width, theme);
            assert.deepEqual(errors, []);
            manifest.breakpoints.push({ width, theme, tabRows, selected, overflow });
          } finally { await close(); }
        }
      }
      const { checkSupplemental } = require('./interaction-checks');
      manifest.interactions = await checkSupplemental({ browser, fixture, createHost, bundle, outDir, openSidebar });
    }
    const filename = selected === undefined ? 'manifest.json' : 'scene-' + selected + '.json';
    await fs.writeFile(path.join(outDir, filename), JSON.stringify(manifest, null, 2) + '\n');
  } finally {
    await browser?.close();
    await fs.rm(temp, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
