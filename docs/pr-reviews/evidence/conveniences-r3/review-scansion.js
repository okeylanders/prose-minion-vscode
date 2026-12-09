/* Run the whole-file chooser and refusal in a native Extension Development Host
 * with no model key. Capture the revised help through the compiled Workshop. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { withNativeWorkshop } = require('./nativeWorkshop');
const { captureHelp } = require('./helpEvidence');
const { launch } = require('./workshop');

const output = path.join(__dirname, 'review-scansion');
const chapter = 'Alice took her tea.\n'.repeat(900);
async function capture(width, theme) {
  await withNativeWorkshop({ width, theme, sidebarSuite: require.resolve('./nativeWorkshop'), prepare: async root => {
    await fs.mkdir(path.join(root, 'drafts'));
    await fs.writeFile(path.join(root, 'drafts/chapter.md'), chapter);
  } }, async ({ sidebar }) => {
    await sidebar.getByRole('button', { name: 'Choose a file for the excerpt' }).click();
    const picker = sidebar.getByRole('dialog');
    await picker.getByRole('button', { name: /Chapters & Scenes/ }).click();
    await picker.getByRole('button', { name: /drafts\/chapter.md/ }).click();
    await sidebar.getByText(/Source: drafts\/chapter.md · lines 1–/).waitFor();
    assert.equal(await sidebar.getByPlaceholder(/Select text in your editor/).inputValue(), chapter);
    await sidebar.getByRole('button', { name: /All tools/i }).click();
    await sidebar.getByRole('button', { name: /^Scansion/i }).click();
    const refusal = sidebar.locator('p').filter({ hasText: 'Select one scene or a shorter passage' });
    await refusal.waitFor();
    assert.match(await refusal.innerText(), /3,600 words/);
    await refusal.screenshot({ path: path.join(output, `whole-file-refusal-${theme}-${width}.png`) });
  });
}
(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await launch();
  try {
    for (const theme of ['dark', 'light']) for (const width of [300, 440]) {
      await capture(width, theme);
      await captureHelp(browser, { width, theme, section: 'sidebar-tools#scansion',
        first: /If a paste moves line breaks/, path: path.join(output, `help-${theme}-${width}.png`) });
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
