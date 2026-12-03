/* VSCODE_PATH=/path/to/code CHROMIUM_PATH=/path/to/chromium node docs/pr-reviews/evidence/conveniences-r3/13-excerpt-source.js */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { withNativeWorkshop } = require('./nativeWorkshop');
const excerpt = 'Alice closed the atlas.\nA pale leaf slipped onto the table.';
const output = path.join(__dirname, '13-excerpt-source');
exports.run = async () => {
  const vscode = require('vscode');
  await vscode.commands.executeCommand('workbench.action.closeAuxiliaryBar');
  const root = vscode.workspace.workspaceFolders[0].uri;
  const document = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(root, 'chapters', 'alice.md'));
  const editor = await vscode.window.showTextDocument(document);
  editor.selection = new vscode.Selection(2, 0, 3, document.lineAt(3).text.length);
  await vscode.commands.executeCommand('prose-minion.assistantSelection');
  await new Promise(() => {});
};
async function capture(width, theme) {
  await withNativeWorkshop({ width, theme, sidebarSuite: __filename, prepare: async workspace => {
    await fs.mkdir(path.join(workspace, 'chapters'));
    await fs.writeFile(path.join(workspace, 'chapters/alice.md'), '# The atlas\n\n' + excerpt + '\n\nOutside, the apple tree swayed.\n');
  } }, async ({ sidebar }) => {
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
    }
  } finally { await browser.close(); }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
