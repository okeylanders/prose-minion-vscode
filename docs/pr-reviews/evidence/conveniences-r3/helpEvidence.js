/* Capture an actual help.read receipt, cropped to the paragraphs changed by the slice. */
const assert = require('node:assert/strict');
const { openWorkshop, post, room } = require('./workshop');
const { loadHost, readHelp, capabilityTurn } = require('./host');

exports.captureHelp = async function (browser, { width, theme, section, first, last = first, path }) {
  loadHost();
  const result = await readHelp(process.cwd(), section);
  assert.equal(result.status, 'success');
  const { page, errors } = await openWorkshop(browser, { width, theme, height: 5000 });
  try {
    await post(page, 'workshop_session_state', room({ turns: [capabilityTurn(result)], totalTurns: 1 }));
    const receipt = page.locator('details').filter({ has: page.locator('.pm-ws-capability-status') });
    await receipt.locator('summary').click();
    const start = receipt.locator('p').filter({ hasText: first }).first();
    const end = receipt.locator('p').filter({ hasText: last }).last();
    await end.waitFor();
    await start.evaluate(el => el.scrollIntoView({ block: 'center' }));
    const a = await start.boundingBox(), b = await end.boundingBox(), c = await receipt.boundingBox();
    await page.screenshot({ path, clip: { x: c.x, y: a.y - 3, width: c.width, height: b.y + b.height - a.y + 6 } });
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
};
