/* Drive the actual shared picker, configured catalog and VS Code file dialog in an
 * isolated Extension Development Host. Synthetic chapters and a plain-text .rst file. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {withNativeWorkshop} = require('./nativeWorkshop');
const {launch} = require('./workshop');
const {captureHelp} = require('./helpEvidence');

const output = path.join(__dirname, '16-choose-file');
const chapter = 'Alice folded the map.\nShe put it in her pocket.\n';
const scene = 'At the river\nThe boat was waiting.';
const choose = 'Choose a file for the excerpt';

async function capture(width, theme) {
  await withNativeWorkshop({width,theme,sidebarSuite:require.resolve('./nativeWorkshop'),prepare:async root => {
    await fs.mkdir(path.join(root,'.vscode'));
    await fs.writeFile(path.join(root,'.vscode/settings.json'),JSON.stringify({'files.simpleDialog.enable':true}));
    await fs.mkdir(path.join(root,'drafts'));
    await fs.writeFile(path.join(root,'drafts/alice.md'),chapter);
    await fs.writeFile(path.join(root,'drafts/long.md'),'word '.repeat(20000)+'a');
    await fs.writeFile(path.join(root,'river.rst'),scene);
  }},async ({page,sidebar,workspace}) => {
    const input = sidebar.getByPlaceholder('Select text in your editor or paste text here...');
    const box = sidebar.locator('.input-container').filter({has:input});
    const button = box.getByRole('button',{name:choose,exact:true});
    const dialog = sidebar.getByRole('dialog');
    const save = (element, name) => element.screenshot({path:path.join(output,`${name}-${theme}-${width}.png`)});
    const open = async () => { await button.click(); await dialog.waitFor(); };
    const group = dialog.getByRole('button',{name:/Chapters & Scenes/});
    const explore = async () => {
      await open();
      await dialog.getByRole('button',{name:/Explore project folders/}).click();
      const native = page.locator('.quick-input-widget:visible');
      await native.locator('input').first().waitFor();
      return native;
    };
    await input.fill('A typed excerpt.');
    await save(box,'header');
    await open();
    await group.waitFor();
    const geometry = await dialog.evaluate(el => ({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,
      viewport:innerWidth, content:el.scrollWidth, width:el.clientWidth}));
    assert.ok(geometry.left >= 0 && geometry.right <= geometry.viewport && geometry.content <= geometry.width + 1);
    await save(dialog,'browse');
    const search = dialog.locator('input');
    await search.fill('pocket');
    await dialog.getByRole('button',{name:'Names + content'}).click();
    const alice = dialog.getByRole('button',{name:/drafts\/alice.md/});
    await alice.waitFor();
    await save(dialog,'content-match');
    await alice.click();
    await box.getByText(/drafts\/alice.md · lines 1–3/).waitFor();
    assert.equal(await input.inputValue(),chapter);
    await save(box,'whole-file');

    await open();
    await group.click();
    await dialog.getByRole('button',{name:/drafts\/long.md/}).click();
    await box.getByText(/about 20,001 words/).waitFor();
    assert.equal(await input.inputValue(),chapter);
    await box.getByText(/drafts\/alice.md · lines 1–3/).waitFor();
    await save(box,'oversized');
    let native = await explore();
    await save(native,'workspace-dialog');
    await native.locator('input').first().press('Escape');
    await native.waitFor({state:'hidden'});
    assert.equal(await input.inputValue(),chapter);
    native = await explore();
    const location = native.locator('input').first();
    await location.fill(path.join(workspace,'river.rst'));
    await location.press('Enter');
    await box.getByText(/river.rst · lines 1–2/).waitFor();
    assert.equal(await input.inputValue(),scene);
    await save(box,'explored-file');
  });
}

async function main() {
  await fs.mkdir(output,{recursive:true});
  const browser = await launch();
  try {
    for (const theme of ['dark','light']) for (const width of [300,440]) {
      await capture(width,theme);
      await captureHelp(browser,{width,theme,section:'sidebar-tools#assistant',first:/Choose file.*beside Paste/,
        path:path.join(output,`help-${theme}-${width}.png`)});
    }
  } finally { await browser.close(); }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode=1; });
