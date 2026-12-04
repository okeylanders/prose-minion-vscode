/* Playwright drives the built extension in an isolated Extension Development Host.
 * VSCODE_PATH points to the VS Code executable (the binary itself on Linux). */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');

exports.run = async () => {
  const vscode = require('vscode');
  if (process.env.PM_EVIDENCE_NATIVE_SIDEBAR === 'yes') {
    await vscode.commands.executeCommand('prose-minion.toolsView.focus');
    await new Promise(() => {});
  }
  for (const command of ['workbench.action.closeSidebar', 'workbench.action.closeAuxiliaryBar',
    'workbench.action.closeAllEditors', 'prose-minion.openWorkshop']) await vscode.commands.executeCommand(command);
  await new Promise(() => {});
};

exports.withNativeWorkshop = async function ({ width, height = 1040, theme, prepare, sidebarSuite }, capture) {
  const { chromium } = require('playwright');
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'workshop-evidence-'));
  const profile = path.join(scratch, 'profile');
  const workspace = path.join(scratch, 'workspace');
  await fs.mkdir(path.join(profile, 'User'), { recursive: true });
  await fs.mkdir(workspace);
  await prepare(workspace);
  await fs.writeFile(path.join(profile, 'User/settings.json'), JSON.stringify({
    'workbench.colorTheme': theme === 'dark' ? 'Dark Modern' : 'Light Modern', 'workbench.startupEditor': 'none',
    'proseMinion.ui.sidebarTheme': theme === 'light' ? 'follow-vscode' : 'warm-dark',
    'chat.disableAIFeatures': true, 'workbench.activityBar.location': 'hidden', 'workbench.editor.editorActionsLocation': 'hidden'
  }));
  const host = spawn(process.env.VSCODE_PATH, [
    '--no-sandbox', '--disable-gpu', '--ozone-platform=headless', '--disable-site-isolation-trials',
    '--disable-features=IsolateOrigins,site-per-process', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, '--extensions-dir=' + path.join(scratch, 'extensions'),
    '--skip-welcome', '--skip-release-notes', '--disable-workspace-trust',
    '--extensionDevelopmentPath=' + path.resolve('apps/vscode-extension'), '--extensionTestsPath=' + (sidebarSuite || __filename), workspace
  ], { stdio: 'ignore', env: { ...process.env, PM_EVIDENCE_NATIVE_SIDEBAR: sidebarSuite === __filename ? 'yes' : '' } });
  const exited = new Promise((resolve, reject) => { host.once('exit', resolve); host.once('error', reject); });
  let browser;
  try {
    let port;
    for (let i = 0; i < 300 && !port; i++) {
      const endpoint = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
      port = endpoint.split('\n')[0];
      if (!port) await delay(100);
    }
    assert.ok(port, 'The isolated VS Code instance must expose its renderer to Playwright');
    browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
    const ctx = browser.contexts()[0];
    const page = ctx.pages()[0] || await ctx.waitForEvent('page');
    const outer = page.locator('iframe.webview:visible');
    const workshop = outer.contentFrame().frameLocator('iframe#active-frame');
    if (sidebarSuite) {
      await page.setViewportSize({ width: 1200, height });
      const body = workshop.locator('body');
      await body.locator('.app-container').waitFor();
      assert.equal(await body.getAttribute('data-vscode-theme-kind'), 'vscode-' + theme);
      for (let i = 0; i < 3; i++) {
        const box = await outer.boundingBox();
        if (Math.round(box.width) === width) break;
        const edge = box.x + box.width;
        const point = await page.locator('.monaco-sash.vertical').evaluateAll((sashes, edge) => {
          const active = sashes.map(s => s.getBoundingClientRect()).filter(b => b.height > 80 && Math.abs(b.x + b.width / 2 - edge) < 9);
          if (!active.length) return null;
          const b = active[0];
          return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        }, edge);
        assert.ok(point, 'The native primary sidebar has a resize sash');
        await page.mouse.move(point.x, point.y);
        await page.mouse.down();
        await page.mouse.move(point.x + width - box.width, point.y, { steps: 6 });
        await page.mouse.up();
      }
      assert.equal(Math.round((await outer.boundingBox()).width), width);
      await capture({ page, sidebar: workshop, workspace });
      return;
    }
    const dismiss = workshop.getByRole('button', { name: 'Dismiss', exact: true });
    await dismiss.waitFor();
    assert.equal(await workshop.locator('body').getAttribute('data-vscode-theme-kind'), 'vscode-' + theme);
    await page.setViewportSize({ width, height });
    // Workbench applies viewport changes on its next layout frame.
    for (let attempts = 0; attempts < 4; attempts++) {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const measured = Math.round((await outer.boundingBox()).width);
      if (measured === width) break;
      await page.setViewportSize({ width: page.viewportSize().width + width - measured, height });
    }
    assert.equal(Math.round((await outer.boundingBox()).width), width);
    await workshop.getByRole('checkbox', { name: /Don’t show again/ }).click();
    await dismiss.click();
    await capture({ page, workshop, outer, workspace });
  } finally {
    if (browser) await browser.close();
    host.kill();
    await exited;
    await fs.rm(scratch, { recursive: true, force: true });
  }
};
