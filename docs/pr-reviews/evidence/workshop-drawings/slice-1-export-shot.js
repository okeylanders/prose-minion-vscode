/* Opens slice-1-export.html (written by export-page.evidence.ts) in Chromium under its own CSP and captures it at 760 and 1240 px. */
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  for (const width of [1240, 760]) {
    const page = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 2 });
    const blocked = [];
    page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) blocked.push(m.text()); });
    page.on('request', (r) => { if (/^https?:/.test(r.url())) blocked.push(r.url()); });
    await page.goto(`file://${path.resolve(__dirname, 'slice-1-export.html')}`);
    await page.waitForTimeout(400);
    const facts = await page.evaluate(() => {
      const img = document.querySelector('.pm-ws-drawing img');
      return { naturalWidth: img && img.naturalWidth, drew: !!img && img.complete && img.naturalWidth > 0, notes: [...document.querySelectorAll('.pm-ws-drawing-note')].map((n) => n.textContent) };
    });
    console.log(width, JSON.stringify({ ...facts, blocked }));
    await page.screenshot({ path: path.join(__dirname, `slice-1-export-${width}.png`), fullPage: true });
    await page.close();
  }
  await browser.close();
})();
