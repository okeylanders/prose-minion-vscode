/* Made-up, Alice-style drawings shared by the slice 1 harness and the export page. */
const ARC = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 200">
  <title>Tension across chapters one to five: it climbs to the dock, breaks, then settles</title>
  <style>.label { font: 13px sans-serif; fill: #3a2a1c } .beat { fill: #7a3b1d }</style>
  <defs><linearGradient id="rise" x1="0" x2="1"><stop offset="0" stop-color="#c9a27a"/><stop offset="1" stop-color="#7a3b1d"/></linearGradient></defs>
  <line x1="40" y1="170" x2="460" y2="170" stroke="#8a7a68" stroke-width="1"/>
  <polyline points="40,150 140,128 240,92 330,36 400,120 460,104" fill="none" stroke="url(#rise)" stroke-width="4" stroke-linejoin="round"/>
  <circle class="beat" cx="330" cy="36" r="6"/>
  <text class="label" x="300" y="24">the dock</text>
  <text class="label" x="40" y="190">ch. 1</text><text class="label" x="420" y="190">ch. 5</text>
  <script>window.__pwned = true</script>
  <image href="https://attacker.example/beacon.png" width="10" height="10"/>
</svg>`;
const BROKEN = '<svg viewBox="0 0 100 40"><rect width="40" height="20"></svg>';
module.exports = { ARC, BROKEN };
