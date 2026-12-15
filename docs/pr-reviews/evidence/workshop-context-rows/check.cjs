/* From the repo root after npm run build. See README.md for Playwright setup. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, post, room } = require('../conveniences-r3/workshop');
const bundle = path.resolve(process.argv[2] || 'apps/vscode-extension/dist/webview.js');

const files = ['Alice.md', 'The White Rabbit and the mysterious case of the missing pocket watch.md',
  'Garden.md', 'Hatter.md'].map((label, i) => ({
  id: 'ctx-' + (i + 1), kind: 'file', origin: i === 2 ? 'wizard' : 'writer', label,
  words: [4974, 1722, 530, 124][i], relativePath: 'chapters/' + label, addedAt: i + 1
}));
const [pinned, long] = files;
const staged = ['Tea.md', 'Key.md'].map(label => ({ id: label, label, relativePath: 'notes/' + label, words: 11 }));
const stream = { domain: 'workshop-context', requestId: 'wizard' };

async function check(browser, width, theme) {
  const page = await browser.newPage({ viewport: { width, height: width < 760 ? 1350 : 1100 }, reducedMotion: 'reduce', locale: 'en-US' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(5000);
  try {
    const [bg, fg, muted] = {
      dark: ['#1e1e1e', '#ccc', '#aaa'], light: ['#fff', '#333', '#626262'],
      'high-contrast': ['#000', '#fff', '#fff']
    }[theme];
    await page.setContent(`<!DOCTYPE html><style>
      html, body, #root { height:100%; margin:0 }
      body { --vscode-editor-background:${bg}; --vscode-foreground:${fg};
        --vscode-descriptionForeground:${muted}; --vscode-font-family:sans-serif;
        --vscode-contrastBorder:#6fc3df; --vscode-focusBorder:#f38518 }
    </style><body class="vscode-${theme}" data-vscode-theme-kind="vscode-${theme}">
      <div id="root" data-pm-frame="fulltab" data-pm-surface="workshop"></div></body>`);
    await page.evaluate(() => {
      let state;
      window.posted = [];
      window.acquireVsCodeApi = () => ({
        getState: () => state, setState: next => { state = next; }, postMessage: msg => window.posted.push(msg)
      });
      window.proseMinionAssets = { loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
    });
    const url = 'https://fixture.invalid/webview.js';
    await page.route('**/*', route => route.request().url() === url
      ? route.fulfill({ path: bundle, contentType: 'application/javascript' }) : route.abort());
    await page.addScriptTag({ url });
    await page.waitForFunction(() => window.posted.some(m => m.type === 'workshop_request_session'));
    const panel = page.locator('#pm-ws-context-panel');
    const buttons = panel.locator('.pm-ws-ctx-pills .pm-ws-ctx-pill-remove');
    const remove = file => panel.getByRole('button', { name: 'Remove ' + file.label, exact: true });
    const focused = async locator => assert.ok(await locator.evaluate(el => el === document.activeElement), String(locator));
    let revision = 0;
    const show = attachments => post(page, 'workshop_session_state', room({
      contextAttachments: attachments, contextRevision: ++revision, pendingMessageAttachments: staged
    }));
    await show(files);
    await page.waitForFunction(() => window.posted.some(m => m.type === 'workshop_request_pinned_context'));
    const requestId = await page.evaluate(() => window.posted.filter(m => m.type === 'workshop_request_pinned_context').at(-1).payload.requestId);
    await post(page, 'workshop_pinned_context', {
      requestId, platform: 'posix', availability: { available: true }, file: { state: 'ok' },
      revision: 'pins', entries: [{ path: pinned.relativePath, label: pinned.label, words: pinned.words, state: 'ready' }],
      totals: { words: pinned.words, budgetWords: 100_000, files: 1, maxFiles: 50 }
    });
    if (!await panel.isVisible()) { await page.getByRole('button', { name: 'Side pane', exact: true }).click(); }
    await panel.getByRole('button', { name: pinned.label + ', pinned' }).waitFor();
    await panel.scrollIntoViewIfNeeded();
    const label = panel.getByRole('button', { name: long.label, exact: true });
    assert.ok((await label.getAttribute('title')).includes(long.label));
    assert.ok(await label.evaluate(el => el.scrollWidth > el.clientWidth && getComputedStyle(el).textOverflow === 'ellipsis'));

    // Compare real button centres even when Pin is revealed and the pending wizard owns a separate ×.
    async function column(expected) {
      const xs = await panel.locator('.pm-ws-ctx-pill-remove').evaluateAll(nodes => nodes.map(node => {
        const box = node.getBoundingClientRect();
        return box.left + box.width / 2;
      }));
      assert.equal(xs.length, expected);
      assert.equal(new Set(xs).size, 1, JSON.stringify(xs));
      return xs[0];
    }
    const x = await column(files.length);
    assert.ok(await panel.locator('.pm-ws-ctx-pills').evaluate(list =>
      [...list.children].every(row => row.clientWidth > 0 && row.offsetWidth === list.clientWidth && row.scrollWidth <= row.clientWidth)));
    await label.hover();
    assert.equal(await column(files.length), x);
    assert.ok(await panel.getByRole('button', { name: 'Pin ' + long.label + ' for new sessions' }).isVisible());
    async function capture(name) {
      const shot = { path: path.join(__dirname, name + '.png'), animations: 'disabled' };
      if (width < 760) {
        const box = await panel.boundingBox();
        const rail = await page.locator('.pm-ws-rail').boundingBox();
        shot.clip = { x: rail.x, width: rail.width, y: box.y - 6, height: box.height + 12 };
        assert.ok(shot.clip.y >= rail.y && shot.clip.y + shot.clip.height <= rail.y + rail.height);
      }
      await page.screenshot(shot);
    }
    await capture(theme + '-' + width);

    await post(page, 'stream_started', stream);
    const cancel = panel.getByRole('button', { name: 'Cancel the Context wizard' });
    await cancel.waitFor();
    assert.ok(await buttons.first().isDisabled());
    assert.equal(await column(files.length + 1), x);
    if (width === 440 && theme === 'high-contrast') {
      await capture('pending-wizard');
    }
    await cancel.press('Enter');
    const cancellations = await page.evaluate(() => window.posted.filter(m => m.type === 'cancel_workshop_request'));
    assert.deepEqual(cancellations.map(m => m.payload), [stream]);
    await post(page, 'stream_complete', { ...stream, cancelled: true });
    await cancel.waitFor({ state: 'detached' });
    await focused(remove(files.at(-1)));

    // Two clicks at the same point, then two keystrokes, with delayed host snapshots.
    const first = await buttons.first().boundingBox();
    const click = () => page.mouse.click(x, first.y + first.height / 2);
    for (const [index, action] of [click, click, () => page.keyboard.press('Enter'), () => page.keyboard.press('Space')].entries()) {
      await action();
      const requests = await page.evaluate(() => window.posted.filter(m => m.type === 'workshop_remove_context_attachment').map(m => m.payload.id));
      assert.deepEqual(requests, files.slice(0, index + 1).map(file => file.id));
      await show(files.slice(index + 1));
      await remove(files[index]).waitFor({ state: 'detached' });
      await focused(files[index + 1] ? remove(files[index + 1]) : panel.getByRole('button', { name: /^Add from project/ }));
    }
    const tray = page.locator('.pm-ws-comp-attachments');
    assert.equal(await tray.locator('.pm-ws-comp-attachment').count(), 2);
    assert.equal(await tray.evaluate(node => getComputedStyle(node).flexDirection), 'row');
    if (width === 440 && theme === 'light') {
      // At the bottom of a scrolled rail, removing a row shortens the
      // scroll range. Chromium moves the remaining rows down in the viewport.
      await page.setViewportSize({ width, height: 1100 });
      await show(files);
      await remove(pinned).waitFor();
      const rail = page.locator('.pm-ws-rail');
      const scroll = await rail.evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
      assert.ok(scroll > 0);
      const before = await remove(pinned).boundingBox();
      await page.mouse.click(x, before.y + before.height / 2);
      const id = await page.evaluate(() => window.posted.filter(m => m.type === 'workshop_remove_context_attachment').at(-1).payload.id);
      assert.equal(id, pinned.id);
      await show(files.slice(1));
      await remove(pinned).waitFor({ state: 'detached' });
      await focused(remove(long));
      assert.equal(await column(files.length - 1), x);
      assert.ok(await rail.evaluate(el => el.scrollTop) < scroll);
      assert.ok((await remove(long).boundingBox()).y > before.y);
    }
    assert.deepEqual(errors, []);
    console.log(theme, width, 'aligned, clickable and keyboard accessible');
  } finally { await page.close(); }
}
(async () => {
  const browser = await launch();
  try {
    for (const width of [300, 440, 760, 1240]) {
      for (const theme of ['light', 'dark', 'high-contrast']) { await check(browser, width, theme); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
