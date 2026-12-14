/*
 * #80 warm-dark parity: proves the warm-dark palette did not move. Runs
 * harness.js's Workshop room and Lightbox board under the warm-dark setting
 * with a base bundle and a head bundle, and compares, element by element, the
 * computed colour properties of every element (and the frame root's --pm-*
 * tokens), then the screenshots' pixels.
 *
 *   node warm-dark-parity.js <base-webview.js> <head-webview.js> <outDir> [widths]
 *
 * Writes warm-dark-parity.json and exits 1 on any computed-colour difference
 * or a screenshot of another size.
 */
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const [base, head, outDir, widthArg = '1240,760'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(outDir, '.parity-'));

for (const [label, bundle] of [['base', base], ['head', head]]) {
  execFileSync('node', [path.join(__dirname, 'harness.js'), bundle, tmp, label, 'warm-dark', widthArg], { stdio: 'inherit', env: { ...process.env, PM_DUMP_STYLES: '1' } });
}

const PROPS = ['color', 'background-color', 'background-image', 'border-top-color', 'border-right-color',
  'border-bottom-color', 'border-left-color', 'outline-color', 'box-shadow', 'text-shadow', 'fill', 'stroke', 'caret-color', 'text-decoration-color'];

(async () => {
  // Pixel comparison of the screenshots harness.js wrote.
  const browser = await chromium.launch();
  const tab = await browser.newPage();
  const result = { pixels: {}, styles: {} };
  let failed = false;
  for (const file of fs.readdirSync(tmp).filter((f) => f.startsWith('base-') && f.endsWith('.png'))) {
    const other = file.replace(/^base-/, 'head-');
    const a = fs.readFileSync(path.join(tmp, file)).toString('base64');
    const b = fs.readFileSync(path.join(tmp, other)).toString('base64');
    const diff = await tab.evaluate(async ([x, y]) => {
      const load = (src) => new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.src = 'data:image/png;base64,' + src; });
      const [ia, ib] = await Promise.all([load(x), load(y)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return { size: [ia.width, ia.height, ib.width, ib.height] };
      const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
      const g = c.getContext('2d');
      g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data;
      g.clearRect(0, 0, c.width, c.height); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) n++;
      return { differingPixels: n, total: da.length / 4 };
    }, [a, b]);
    result.pixels[file.replace(/^base-/, '')] = diff;
    // Pixels are reported, not judged: an animation makes a few differ run to
    // run (the base bundle against itself differs by as many). A size change fails.
    if (diff.size) failed = true;
  }
  await browser.close();

  // Computed colours, element by element, through the same pages.
  const pages = fs.readdirSync(tmp).filter((f) => f.endsWith('-styles.json'));
  for (const f of pages.filter((p) => p.startsWith('base-'))) {
    const a = JSON.parse(fs.readFileSync(path.join(tmp, f), 'utf8'));
    const b = JSON.parse(fs.readFileSync(path.join(tmp, f.replace(/^base-/, 'head-')), 'utf8'));
    const differences = [];
    if (a.elements.length !== b.elements.length) differences.push(`element count ${a.elements.length} → ${b.elements.length}`);
    a.elements.forEach((el, i) => {
      const other = b.elements[i];
      if (!other || other.path !== el.path) return;
      for (const p of PROPS) if (el.style[p] !== other.style[p]) differences.push(`${el.path} ${p}: ${el.style[p]} → ${other.style[p]}`);
    });
    for (const [k, v] of Object.entries(a.tokens)) if (b.tokens[k] !== v) differences.push(`#root ${k}: ${v} → ${b.tokens[k]}`);
    result.styles[f.replace(/^base-/, '')] = { elements: a.elements.length, differences: differences.slice(0, 50), count: differences.length };
    if (differences.length) failed = true;
  }
  fs.writeFileSync(path.join(outDir, 'warm-dark-parity.json'), JSON.stringify(result, null, 2) + '\n');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(JSON.stringify(result, null, 2).slice(0, 4000));
  process.exit(failed ? 1 : 0);
})();
