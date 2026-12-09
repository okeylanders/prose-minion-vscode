/* Exercise the actual clipboard, project listing and sidebar inside an Extension Development Host. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { withNativeWorkshop } = require('./nativeWorkshop');
const output = path.join(__dirname, '15-find-excerpt');
const unique = 'Alice set the compass on the table.';
const repeated = 'The old clock struck twice.';

async function untilFile(filename) {
  for (let attempt = 0; attempt < 600; attempt++) {
    if (await fs.stat(filename).then(() => true, () => false)) return;
    await delay(100);
  }
  throw new Error('Timed out waiting for the clipboard handshake');
}
exports.run = async () => {
  const vscode = require('vscode');
  const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
  await vscode.env.clipboard.writeText(unique);
  await vscode.commands.executeCommand('prose-minion.toolsView.focus');
  await untilFile(path.join(root, '.use-repeated'));
  await vscode.env.clipboard.writeText(repeated);
  await fs.writeFile(path.join(root, '.clipboard-set'), '');
  await new Promise(() => {});
};

async function capture(width, theme) {
  await withNativeWorkshop({ width, theme, sidebarSuite: __filename, prepare: async workspace => {
    await fs.mkdir(path.join(workspace, 'drafts'));
    await fs.mkdir(path.join(workspace, 'manuscript'));
    await fs.writeFile(path.join(workspace, 'drafts/alice.md'), '# The map\n\nAlice set the compass\non the table.\n' + repeated);
    await fs.writeFile(path.join(workspace, 'manuscript/clock.md'), '# The clock\n' + repeated);
  } }, async ({ sidebar, page, workspace }) => {
    const input = sidebar.getByPlaceholder('Select text in your editor or paste text here...');
    const box = sidebar.locator('.input-container').filter({ has: input });
    const save = name => box.screenshot({path: path.join(output, name + '-' + theme + '-' + width + '.png')});
    await sidebar.getByRole('button', { name: 'Paste excerpt' }).click();
    await box.getByText(/drafts\/alice.md · lines 3–4 · found/).waitFor();
    assert.equal(await input.inputValue(), unique);
    await save('found');
    await box.getByRole('button', {name: 'Clear excerpt source'}).click();
    await fs.writeFile(path.join(workspace, '.use-repeated'), '');
    await untilFile(path.join(workspace, '.clipboard-set'));
    await input.focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+v');
    const choose = box.getByText('Found in 2 places · Choose…', {exact: true});
    await choose.click();
    await box.getByRole('button', {name: /manuscript\/clock.md · line 2/}).waitFor();
    await save('choices');
    await box.getByRole('button', {name: 'None', exact: true}).click();
    assert.equal(await input.inputValue(), repeated);
    assert.equal(await box.locator('.assistant-excerpt-source').count(), 0);
    await sidebar.getByRole('button', {name: 'Paste excerpt'}).click();
    await choose.click();
    await box.getByRole('button', {name: /manuscript\/clock.md · line 2/}).click();
    await box.getByText(/manuscript\/clock.md · line 2 · found/).waitFor();
    await save('chosen');
  });
}
async function main() {
  const { launch } = require('./workshop');
  const { captureHelp } = require('./helpEvidence');
  await fs.mkdir(output, {recursive: true});
  const browser = await launch();
  try {
    for (const theme of ['dark','light']) for (const width of [300,440]) {
      await capture(width, theme);
      await captureHelp(browser, {width, theme, section: 'sidebar-tools#assistant',
        first: /When pasted text has no matching editor selection/, path: path.join(output, 'help-' + theme + '-' + width + '.png')});
    }
  } finally { await browser.close(); }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
