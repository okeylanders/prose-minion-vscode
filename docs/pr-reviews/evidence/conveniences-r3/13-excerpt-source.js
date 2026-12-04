/* VSCODE_PATH=/path/to/code CHROMIUM_PATH=/path/to/chromium node docs/pr-reviews/evidence/conveniences-r3/13-excerpt-source.js */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { withNativeWorkshop } = require('./nativeWorkshop');
const excerpt = 'Alice closed the atlas.\nA pale leaf slipped onto the table.';
const second = 'The map is gone.';
const output = path.join(__dirname, '13-excerpt-source');
exports.run = async () => {
  const vscode = require('vscode');
  await vscode.commands.executeCommand('workbench.action.closeAuxiliaryBar');
  const root = vscode.workspace.workspaceFolders[0].uri;
  const document = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(root, 'chapters', 'alice.md'));
  const editor = await vscode.window.showTextDocument(document);
  editor.selection = new vscode.Selection(2, 0, 3, document.lineAt(3).text.length);
  await vscode.commands.executeCommand('prose-minion.assistantSelection');
  const pasteFixture = path.join(root.fsPath, '.prepare-paste');
  await new Promise(resolve => {
    const watch = require('node:fs').watch(root.fsPath, (_, name) => {
      if (name === '.prepare-paste') { watch.close(); resolve(); }
    });
    fs.stat(pasteFixture).then(() => { watch.close(); resolve(); }, () => {});
  });
  const other = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(root, 'chapters', 'map.md'));
  const mapEditor = await vscode.window.showTextDocument(other);
  mapEditor.selection = new vscode.Selection(1, 0, 1, second.length);
  await vscode.env.clipboard.writeText(second);
  assert.equal(await vscode.env.clipboard.readText(), second);
  await fs.writeFile(path.join(root.fsPath, '.clipboard-ready'), '');
  await new Promise(() => {});
};
async function capture(width, theme) {
  await withNativeWorkshop({ width, theme, sidebarSuite: __filename, prepare: async workspace => {
    await fs.mkdir(path.join(workspace, 'chapters'));
    await fs.writeFile(path.join(workspace, 'chapters/alice.md'), '# The atlas\n\n' + excerpt + '\n\nOutside, the apple tree swayed.\n');
    await fs.writeFile(path.join(workspace, 'chapters/map.md'), '# Another page\n' + second + '\n');
  } }, async ({ sidebar, page, workspace }) => {
    const input = sidebar.getByPlaceholder('Select text in your editor or paste text here...');
    await input.waitFor();
    const box = sidebar.locator('.input-container').filter({ has: input });
    const source = box.locator('.assistant-excerpt-source');
    await source.waitFor();
    assert.match(await source.innerText(), /chapters\/alice\.md · lines 3–4/);
    assert.equal(await input.inputValue(), excerpt);
    await box.screenshot({ path: path.join(output, ['selection', theme, width].join('-') + '.png') });
    await source.getByRole('button', { name: 'Clear excerpt source' }).click();
    await source.waitFor({ state: 'hidden' });
    assert.equal(await input.inputValue(), excerpt);
    await box.screenshot({ path: path.join(output, ['cleared', theme, width].join('-') + '.png') });
    await box.getByRole('button', { name: 'Paste excerpt', exact: true }).click();
    await source.waitFor();
    assert.match(await source.innerText(), /chapters\/alice\.md · lines 3–4/);
    assert.equal(await input.inputValue(), excerpt);
    await fs.writeFile(path.join(workspace, '.prepare-paste'), '');
    const ready = path.join(workspace, '.clipboard-ready');
    for (let i = 0; i < 100 && !require('node:fs').existsSync(ready); i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(require('node:fs').existsSync(ready), 'The native editor selection and clipboard agree');
    await input.click();
    await input.press('Control+End');
    await page.keyboard.press('Control+v');
    await source.waitFor({ state: 'hidden' });
    assert.equal(await input.inputValue(), excerpt + second);
    await box.screenshot({ path: path.join(output, ['mixed-paste', theme, width].join('-') + '.png') });
    await input.evaluate(el => { el.focus(); el.select(); });
    assert.deepEqual(await input.evaluate(el => [el.selectionStart, el.selectionEnd]), [0, (excerpt + second).length]);
    await page.keyboard.press('Control+v');
    assert.equal(await input.inputValue(), second);
    await source.waitFor();
    assert.match(await source.innerText(), /chapters\/map\.md · line 2/);
    assert.equal(await input.inputValue(), second);
    await box.screenshot({ path: path.join(output, ['full-paste', theme, width].join('-') + '.png') });
  });
}
async function main() {
  const { launch } = require('./workshop');
  const { captureHelp } = require('./helpEvidence');
  await fs.mkdir(output, { recursive: true });
  const browser = await launch();
  try {
    for (const theme of ['dark', 'light']) for (const width of [300, 440]) {
      await capture(width, theme);
      await captureHelp(browser, { width, theme, section: 'sidebar-tools#assistant',
        first: /When a passage comes from an editor selection/, path: path.join(output, ['help', theme, width].join('-') + '.png') });
      await captureHelp(browser, { width, theme, section: 'workshop#excerpts-and-message-attachments',
        first: /The Context wizard can read the file/, path: path.join(output, ['wizard-help', theme, width].join('-') + '.png') });
    }
  } finally { await browser.close(); }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
