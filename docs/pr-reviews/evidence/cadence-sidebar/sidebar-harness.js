const fs = require('node:fs/promises');
const path = require('node:path');
const webpack = require('webpack');

const repo = path.resolve(__dirname, '../../../..');
const feature = path.join(repo, '.todo/features/feature-read-aloud-cadence');
const defaultBundle = path.join(repo, 'apps/vscode-extension/dist/webview.js');

async function buildHost(tempDir) {
  const [hostConfig] = require(path.join(repo, 'apps/vscode-extension/webpack.config.js'))({}, { mode: 'production' });
  const compiler = webpack({
    ...hostConfig, context: repo, entry: path.join(__dirname, 'fixture-host.js'),
    output: { ...hostConfig.output, path: tempDir, filename: 'host.cjs' }
  });
  try {
    const stats = await new Promise((resolve, reject) => compiler.run((error, result) => error ? reject(error) : resolve(result)));
    if (stats.hasErrors()) { throw new Error(stats.toString({ all: false, errors: true })); }
  } finally {
    await new Promise((resolve, reject) => compiler.close(error => error ? reject(error) : resolve()));
  }
  return require(path.join(tempDir, 'host.cjs'));
}

async function readFixture() {
  const example = await fs.readFile(path.join(feature, 'listen-prompt/10-example.md'), 'utf8');
  const request = JSON.parse(example.match(/## Request\s+```[^\n]*\n([\s\S]*?)\n```/)[1]);
  // Preserve the exact sentence spelling; use real line breaks for the line-range label.
  const passage = request.sentences.map(sentence => sentence.text).join('\n');
  const reference = await fs.readFile(path.join(feature, 'assets/cadence.html'), 'utf8');
  const themes = {};
  for (const theme of ['dark', 'light']) {
    const palette = reference.match(new RegExp('^\\.vsc-' + theme + ' \\{([^}]+)\\}', 'm'))[1];
    themes[theme] = Object.fromEntries(Array.from(palette.matchAll(/(--vscode-[\w-]+):\s*(#[\da-f]+);/gi), match => [match[1], match[2]]));
    if (!themes[theme]['--vscode-focusBorder']) { throw new Error('Missing reference theme ' + theme); }
  }
  const mockClaims = JSON.parse(reference.match(/const CLAIMS = (\[[\s\S]*?\n\]);/)[1]);
  return { passage, sentences: request.sentences, themes, mockClaims };
}

async function openSidebar(browser, fixture, createHost, { bundle, width, theme, scene, resourcesDir = path.resolve(path.dirname(bundle), '../resources') }) {
  const page = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 2, reducedMotion: 'reduce', colorScheme: theme });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') { errors.push(message.text()); } });
  const dictionary = path.join(resourcesDir, 'cadence/pronunciations.v2.tsv.gz');
  const host = createHost(fixture.passage, dictionary, async message => {
    if (!page.isClosed()) {
      try { await page.evaluate(value => window.postMessage(value, '*'), message); }
      catch (error) { if (!page.isClosed()) { errors.push(error.message); } }
    }
  }, { scene, fixture, resourcesDir });
  await page.exposeFunction('sendToCadenceHost', async message => {
    try { await host.dispatch(message); } catch (error) { errors.push(error.message); }
  });
  await page.setContent('<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body,#root { height:100%; margin:0; }</style></head><body><div id="root"></div></body></html>');
  await page.evaluate(({ palette, themeName }) => {
    document.body.className = 'vscode-' + themeName;
    document.body.style.fontFamily = '-apple-system, "Segoe UI", system-ui, sans-serif';
    document.body.style.setProperty('--vscode-font-family', document.body.style.fontFamily);
    for (const [name, value] of Object.entries(palette)) { document.body.style.setProperty(name, value); }
    let savedState;
    window.__pmVsCodeApi = {
      postMessage: message => { void window.sendToCadenceHost(message); },
      getState: () => savedState, setState: value => { savedState = value; }
    };
    window.acquireVsCodeApi = () => window.__pmVsCodeApi;
    window.proseMinionAssets = { loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {}, vhsLoadingGif: '' };
  }, { palette: fixture.themes[theme], themeName: theme });
  await page.addScriptTag({ path: bundle });
  await page.getByRole('tab', { name: 'Metrics', exact: true }).click();
  await page.getByRole('tab', { name: 'Cadence', exact: true }).click();
  if (host.sendModelData) { await host.sendModelData(); }
  return { page, host, errors, async close() { host.dispose(); await page.close(); } };
}

module.exports = { buildHost, defaultBundle, openSidebar, readFixture };
