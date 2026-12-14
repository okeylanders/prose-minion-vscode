const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const out = process.argv[2];
  const images = await page.evaluate(async () => {
    const results = [];
    for (let i = 0; i < 20; i++) {
      const canvas = new OffscreenCanvas(1568, 1045);
      const ctx = canvas.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 1568, 1045);
      g.addColorStop(0, `hsl(${i * 17}, 60%, 40%)`); g.addColorStop(1, `hsl(${i * 17 + 120}, 50%, 70%)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 1568, 1045);
      const data = ctx.getImageData(0, 0, 1568, 1045);
      let seed = i + 1;
      for (let p = 0; p < data.data.length; p += 4) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const n = (seed % 64) - 32;
        data.data[p] += n; data.data[p + 1] += n; data.data[p + 2] += n;
      }
      ctx.putImageData(data, 0, 0);
      for (let s = 0; s < 40; s++) { ctx.fillStyle = `hsla(${(s * 37 + i) % 360}, 70%, 50%, 0.4)`; ctx.beginPath(); ctx.arc((s * 211) % 1568, (s * 97) % 1045, 30 + (s % 7) * 20, 0, 7); ctx.fill(); }
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = ''; for (let b = 0; b < buf.length; b += 0x8000) bin += String.fromCharCode(...buf.subarray(b, b + 0x8000));
      results.push(btoa(bin));
    }
    return results;
  });
  images.forEach((b64, i) => fs.writeFileSync(`${out}/image-${String(i + 1).padStart(2, '0')}.jpg`, Buffer.from(b64, 'base64')));
  await browser.close();
})();
