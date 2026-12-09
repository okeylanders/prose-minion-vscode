/* Native save/reopen/Show/Clear on a synthetic approved reply. No model call.
 * From the repository root: VSCODE_PATH=/path/to/code node this-file.js */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { withNativeWorkshop } = require('./nativeWorkshop');

const relativePath = 'drafts/garden.md';
const manuscript = Buffer.from('# Garden\r\n\r\nAlice paused at the gate.\r\nHer hand stayed on the latch.\r\n');
const seedTitle = 'Garden highlight seed';
const savedTitle = 'Garden saved review';
const set = { title: 'The garden gate', places: [
  { start: { quote: 'Alice paused at the gate.' }, note: 'The first pause.' },
  { start: { quote: 'Her hand stayed on the latch.' }, note: 'The second pause.' }
] };

async function prepare(root) {
  const sessions = path.join(root, 'prose-minion/sessions');
  await fs.mkdir(sessions, { recursive: true });
  await fs.mkdir(path.join(root, 'drafts'));
  await fs.writeFile(path.join(root, relativePath), manuscript);
  const fixture = JSON.parse(await fs.readFile('packages/core/src/__tests__/fixtures/workshop-session-v2-wayfinding-bookmarks.json', 'utf8'));
  fixture.title = seedTitle;
  fixture.workshop.turns.find(turn => turn.participant === 'host').highlights = {
    source: { sourceUri: pathToFileURL(path.join(root, relativePath)).href, relativePath }, set
  };
  await fs.writeFile(path.join(sessions, 'seed.json'), JSON.stringify(fixture));
}

async function run({ page, workshop, workspace }) {
  const sessions = () => workshop.getByTitle('Session commands and recent Workshop rooms').click();
  const open = async name => {
    await sessions();
    await workshop.getByRole('menuitem', { name: new RegExp(name) }).click();
    await workshop.getByRole('button', { name: 'Open session', exact: true }).click();
  };
  const command = async title => {
    await page.keyboard.press('F1');
    const input = page.locator('.quick-input-widget:visible input').first();
    await input.fill('>' + title);
    await page.getByRole('option', { name: new RegExp('^' + title + '(?:,|$)') }).click();
  };
  const actions = workshop.getByRole('group', { name: 'Highlights · ' + set.title });
  const sourceBytes = () => fs.readFile(path.join(workspace, relativePath));
  const verifyBytes = async () => assert.deepEqual(await sourceBytes(), manuscript);
  await open(seedTitle);
  await actions.waitFor();
  await sessions();
  await workshop.getByRole('menuitem', { name: /Save session/ }).click();
  const save = workshop.getByRole('dialog', { name: 'Save session' });
  await save.getByRole('textbox', { name: 'Session name' }).fill(savedTitle);
  await save.getByRole('button', { name: 'Save as new' }).click();
  await save.waitFor({ state: 'hidden' });
  const dir = path.join(workspace, 'prose-minion/sessions');
  const copy = (await fs.readdir(dir)).find(name => name.endsWith('-garden-saved-review.json'));
  assert.ok(copy, 'Save as new wrote the named room');
  const fromDisk = JSON.parse(await fs.readFile(path.join(dir, copy), 'utf8'));
  assert.deepEqual(fromDisk.workshop.turns.find(turn => turn.highlights).highlights.set, set);
  await verifyBytes();
  await command('View: Close Editor');
  await page.locator('iframe.webview:visible').waitFor({ state: 'hidden' });
  await command('Prose Minion: New Workshop Tab');
  await open(savedTitle);
  await actions.getByRole('button', { name: 'Show' }).click();
  await page.getByRole('tab', { name: /garden.md/ }).waitFor();
  await command('View: Toggle Problems');
  const problems = page.locator('.markers-panel');
  const group = problems.getByRole('treeitem', { name: '2 problems in file garden.md of folder drafts' });
  await group.waitFor();
  const tree = problems.getByRole('tree');
  await tree.getByRole('treeitem', { name: /The first pause.*at line 3 and character 1.*Prose Minion Workshop/ }).waitFor();
  await tree.hover();
  await page.mouse.wheel(0, 150);
  await tree.getByRole('treeitem', { name: /The second pause.*at line 4 and character 1.*Prose Minion Workshop/ }).waitFor();
  await verifyBytes();
  await page.getByRole('tab', { name: new RegExp(savedTitle) }).click();
  await actions.getByRole('button', { name: 'Clear' }).click();
  await group.waitFor({ state: 'hidden' });
  await problems.getByText(/No problems have been detected/).waitFor();
  await verifyBytes();
  console.log('Named room saved and reopened. Show placed two native diagnostics. Clear removed both.');
  console.log('Manuscript SHA-256 before and after: ' + createHash('sha256').update(manuscript).digest('hex'));
}

withNativeWorkshop({ width: 900, theme: 'dark', prepare }, run).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
