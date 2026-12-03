/* From the repo root: node docs/pr-reviews/evidence/conveniences-r3/10-byok.js [built webview.js].
 * Run the production help reference, search and result renderer, then expand each actual Workshop help receipt. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { launch, openWorkshop, room, post } = require('./workshop');
const { loadHost, readHelp, capabilityTurn } = require('./host');
loadHost();
const { WorkshopHelpReference, searchWorkshopHelp } = require('@/application/services/workshop/help/WorkshopHelpReference');
const { renderWorkshopHelpSearch } = require('@/application/services/workshop/help/WorkshopHelpRenderer');
const { workshopHelpHeader } = require('@/application/services/workshop/help/WorkshopHelpCopy');
const { PROMPT_BUDGETS } = require('@shared/constants/promptBudgets');
const output = path.join(__dirname, '10-byok');
const id = 'overview#using-your-openai-or-claude-account';
const queries = ['Claude account', 'OpenAI key', 'BYOK'];

async function capture(browser, results, width, theme) {
  const { page, errors } = await openWorkshop(browser, { width, theme, height: 4800 });
  try {
    for (const [name, result] of results) {
      const turn = capabilityTurn(result);
      turn.id = name;
      await post(page, 'workshop_session_state', room({ turns: [turn], totalTurns: 1 }));
      const receipt = page.locator('details').filter({ has: page.locator('.pm-ws-capability-status') });
      if (await receipt.getAttribute('open') === null) await receipt.locator('summary').click();
      let first;
      let last;
      if (name === 'help-read') {
        first = receipt.getByRole('heading', { name: 'Using your OpenAI or Claude account' });
        last = receipt.getByText(/Then choose that provider's models/);
        const link = receipt.getByRole('link', { name: "OpenRouter's BYOK guide" });
        assert.equal(await link.getAttribute('href'), 'https://openrouter.ai/docs/guides/overview/auth/byok');
      } else {
        first = receipt.locator('li').filter({ hasText: id }).first();
        last = first;
      }
      await first.waitFor();
      await last.waitFor();
      await first.evaluate(el => el.scrollIntoView({ block: 'center' }));
      const start = await first.boundingBox();
      const end = await last.boundingBox();
      const bounds = await receipt.boundingBox();
      await page.screenshot({ path: path.join(output, [name, theme, width].join('-') + '.png'),
        clip: { x: bounds.x, y: start.y - 4, width: bounds.width, height: end.y + end.height - start.y + 8 } });
    }
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

(async () => {
  const ref = new WorkshopHelpReference(fs, path.resolve('packages/core/resources/help'), '2.18.0', { appendLine() {} });
  const index = await ref.load();
  const results = [];
  for (const query of queries) {
    const search = searchWorkshopHelp(index.sections, query);
    assert.ok(search.hits.some(hit => hit.id === id));
    const result = renderWorkshopHelpSearch({ capability: 'help.search', query }, workshopHelpHeader(index.referenceVersion, ref.version),
      search, PROMPT_BUDGETS.workshopHelp.searchHits);
    results.push([query.toLowerCase().replaceAll(' ', '-'), result]);
  }
  const read = await readHelp(process.cwd(), id);
  assert.equal(read.status, 'success');
  results.push(['help-read', read]);
  await fs.mkdir(output, { recursive: true });
  const browser = await launch();
  try { for (const width of [300, 440]) for (const theme of ['dark', 'light']) await capture(browser, results, width, theme); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
