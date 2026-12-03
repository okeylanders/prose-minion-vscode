/* From the repo root, after building the extension: VSCODE_PATH=/path/to/code node docs/pr-reviews/evidence/conveniences-r3/06-branch.js
 * Playwright drives a real Extension Development Host with a private profile and a copy of a released room fixture. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const output = path.join(__dirname, '06-branch');

// VS Code calls this entry point inside the Extension Development Host.
exports.run = async () => {
  const vscode = require('vscode');
  for (const command of ['workbench.action.closeSidebar', 'workbench.action.closeAuxiliaryBar',
    'workbench.action.closeAllEditors', 'prose-minion.openWorkshop']) {
    await vscode.commands.executeCommand(command);
  }
  // The driver closes this isolated host when the screenshots are complete.
  await new Promise(() => {});
};

async function capture(width, theme) {
  const { chromium } = require('playwright');
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'workshop-branch-'));
  const profile = path.join(scratch, 'profile');
  const workspace = path.join(scratch, 'workspace');
  const sessions = path.join(workspace, 'prose-minion/sessions');
  await fs.mkdir(sessions, { recursive: true });
  await fs.mkdir(path.join(profile, 'User'), { recursive: true });
  const fixture = JSON.parse(await fs.readFile('packages/core/src/__tests__/fixtures/workshop-session-v2-wayfinding-bookmarks.json', 'utf8'));
  fixture.title = 'Alice';
  const namedFile = path.join(sessions, 'alice.json');
  const original = JSON.stringify(fixture);
  await fs.writeFile(namedFile, original);
  await fs.writeFile(path.join(profile, 'User/settings.json'), JSON.stringify({
    'workbench.colorTheme': theme === 'dark' ? 'Dark Modern' : 'Light Modern',
    'workbench.startupEditor': 'none', 'chat.disableAIFeatures': true, 'workbench.activityBar.location': 'hidden',
    'workbench.editor.tabSizing': 'fit', 'workbench.editor.editorActionsLocation': 'hidden'
  }));

  const host = spawn(process.env.VSCODE_PATH, [
    '--no-sandbox', '--disable-gpu', '--ozone-platform=headless', '--disable-site-isolation-trials',
    '--disable-features=IsolateOrigins,site-per-process', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, '--extensions-dir=' + path.join(scratch, 'extensions'),
    '--skip-welcome', '--skip-release-notes', '--disable-workspace-trust',
    '--extensionDevelopmentPath=' + path.resolve('apps/vscode-extension'), '--extensionTestsPath=' + __filename, workspace
  ], { stdio: 'ignore' });
  const exited = new Promise((resolve, reject) => { host.once('exit', resolve); host.once('error', reject); });
  let browser;
  try {
    let port;
    for (let i = 0; i < 150 && !port; i++) {
      const endpoint = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
      port = endpoint.split('\n')[0];
      if (!port) await delay(100);
    }
    assert.ok(port, 'The isolated host must expose DevTools');
    browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
    const ctx = browser.contexts()[0];
    const page = ctx.pages()[0] || await ctx.waitForEvent('page');
    const visibleFrame = page.locator('iframe.webview:visible');
    const workshop = visibleFrame.contentFrame().frameLocator('iframe#active-frame');
    const shot = name => path.join(output, name + '-' + theme + '-' + width + '.png');
    await workshop.getByRole('button', { name: 'Dismiss', exact: true }).waitFor();
    assert.equal(await workshop.locator('body').getAttribute('data-vscode-theme-kind'), 'vscode-' + theme);
    await page.setViewportSize({ width, height: 1040 });
    const inset = await visibleFrame.boundingBox();
    if (inset.width !== width) await page.setViewportSize({ width: width + Math.round(width - inset.width), height: 1040 });
    assert.equal(Math.round((await visibleFrame.boundingBox()).width), width);
    const noticePage = workshop.locator('.pm-ws-notice-page');
    // The notice footer is sticky. Scroll the changed wording above it and capture the visible reading area.
    async function captureNotice(name) {
      await noticePage.getByText('Branch from here', { exact: true }).evaluate(el => {
        const dialog = el.closest('[role=dialog]');
        dialog.scrollTop += el.getBoundingClientRect().top - dialog.getBoundingClientRect().top - 16;
      });
      const modal = await workshop.getByRole('dialog').boundingBox();
      const footer = await workshop.locator('.pm-ws-notice-foot').boundingBox();
      const anchor = await noticePage.getByText('Branch from here', { exact: true }).boundingBox();
      assert.ok(anchor.y >= modal.y && anchor.y + anchor.height < footer.y);
      await page.screenshot({ path: shot(name), clip: {
        x: modal.x, y: modal.y, width: modal.width, height: Math.floor(footer.y - modal.y)
      } });
    }
    await captureNotice('tabs-notice');
    const primer = workshop.getByRole('button', { name: 'Notice 31', exact: true });
    if (await primer.isVisible()) await primer.click();
    else {
      for (let i = 1; i < 31; i++) await workshop.getByRole('button', { name: 'Next notice' }).click();
    }
    await noticePage.getByRole('heading', { name: 'Rewind, edit, and branch' }).waitFor();
    await captureNotice('branch-primer');
    await workshop.getByRole('checkbox', { name: /Don’t show again/ }).click();
    await workshop.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await workshop.getByRole('button', { name: 'Sessions', exact: true }).click();
    await workshop.getByRole('menuitem', { name: /Alice/ }).click();
    await workshop.getByRole('button', { name: 'Open session', exact: true }).click();
    await workshop.getByRole('button', { name: /Edit from here/ }).waitFor();
    const composer = workshop.locator('.pm-ws-comp-input');
    await composer.fill('Keep this draft in the source.');
    const rewind = workshop.getByRole('button', { name: /Rewind to here/ }).first();
    await rewind.click();
    const dialog = workshop.getByRole('dialog', { name: 'Rewind to here?' });
    await dialog.getByRole('button', { name: 'Branch in new tab instead' }).waitFor();
    await dialog.screenshot({ path: shot('rewind'), animations: 'disabled' });
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await workshop.getByRole('button', { name: /Edit from here/ }).click();
    const edit = workshop.getByRole('dialog', { name: 'Edit this message?' });
    await edit.screenshot({ path: shot('edit'), animations: 'disabled' });
    const snapshot = async () => {
      const entries = await fs.readdir(sessions);
      return Object.fromEntries(await Promise.all(entries.map(async name => {
        const bytes = await fs.readFile(path.join(sessions, name));
        return [name, createHash('sha256').update(bytes).digest('hex')];
      })));
    };
    const beforeBranch = await snapshot();
    await edit.getByRole('button', { name: 'Branch in new tab instead' }).click();
    const destination = page.getByRole('tab', { name: /Alice — branch, unsaved/ });
    await destination.waitFor();
    await composer.scrollIntoViewIfNeeded();
    const frame = await workshop.locator('body').elementHandle().then(body => body.ownerFrame());
    await frame.waitForFunction(() => document.querySelector('.pm-ws-comp-input')?.value === 'Why does the jar matter?');
    await workshop.getByText('Unsaved', { exact: true }).waitFor();
    const tabs = await destination.boundingBox();
    const pane = await visibleFrame.boundingBox();
    await page.screenshot({ path: shot('destination'), clip: { x: pane.x, y: tabs.y, width: pane.width,
      height: Math.floor(pane.y + pane.height - tabs.y) }, animations: 'disabled' });
    assert.deepEqual(await snapshot(), beforeBranch, 'The branch gesture must preserve the source and create no files');
    await page.getByRole('tab', { name: /Alice/ }).filter({ hasNotText: /branch/ }).click();
    assert.equal(await composer.inputValue(), 'Keep this draft in the source.');
    assert.equal(await fs.readFile(namedFile, 'utf8'), original);
    const checkpoints = (await fs.readdir(sessions)).filter(name => name.endsWith('.json') && !name.endsWith('.summary.json'));
    assert.deepEqual(checkpoints.filter(name => !/^current(?:-[a-f0-9-]{36})?\.json$/.test(name)), ['alice.json']);
  } finally {
    if (browser) await browser.close();
    host.kill();
    await exited;
    await fs.rm(scratch, { recursive: true, force: true });
  }
}

if (require.main === module) (async () => {
  await fs.mkdir(output, { recursive: true });
  for (const theme of ['dark', 'light']) for (const width of [300, 440]) await capture(width, theme);
})().catch(error => { console.error(error); process.exitCode = 1; });
