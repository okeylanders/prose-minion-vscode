/*
 * Item 4 (loading states) and item 6 (the notices box) in the Workshop full
 * tab. A screen waiting on a read is captured before the host answers; the
 * notices box is captured on several slides at two editor heights, with the
 * arrows' position printed for each.
 */
const { openWorkshop, EXCERPT } = require('./workshop-scenes');

const ROOM = { scope: 'excerpt', excerpt: EXCERPT };
const SCREENS = [
  ['memory', 'Memory…', '.pm-ws-memory-browser-modal, [aria-labelledby*="memory"][role="dialog"]'],
  ['sessions', 'Browse all sessions…', '.pm-ws-session-browser-modal'],
  ['bookmarks', 'Bookmarks…', '[role="dialog"]'],
  ['todos', 'To-dos…', '[role="dialog"]'],
  ['reactions', 'Reactions…', '[role="dialog"]']
];

async function openFromSessions(page, item) {
  await page.click('[aria-haspopup="menu"][title^="Session commands"]');
  await page.getByRole('menuitem', { name: item }).click();
  await page.waitForTimeout(400);
}

async function item4(browser, ctx) {
  for (const width of [760, 1240]) {
    for (const [name, item] of SCREENS) {
      // The sessions list answers its own request id only, so it stays pending here.
      const page = await openWorkshop(browser, { ...ctx, answerSessions: name !== 'sessions' }, { width, height: 900, room: ROOM });
      await page.waitForSelector('.pm-ws-turn-assistant');
      await openFromSessions(page, item);
      const dialog = page.getByRole('dialog').last();
      await dialog.waitFor();
      await dialog.screenshot({ path: ctx.shot(`item4-${name}-${width}`) });
      const facts = await dialog.evaluate((node) => ({
        loading: [...node.querySelectorAll('.pm-loading-state')].map((el) => ({ text: el.textContent, color: getComputedStyle(el).color, align: getComputedStyle(el).justifyContent })),
        oldPending: [...node.querySelectorAll('.pm-ws-sessions-pending')].map((el) => el.textContent),
        empty: [...node.querySelectorAll('.pm-ws-sessions-empty')].map((el) => el.textContent),
        chips: [...node.querySelectorAll('.pm-ws-memory-chip, .pm-ws-marks-filter small')].map((el) => el.textContent)
      }));
      ctx.log({ item: 4, label: ctx.label, screen: name, width, ...facts });
      await page.close();
    }
  }
}

async function item6(browser, ctx) {
  for (const [width, height] of [[1240, 900], [1240, 700], [760, 900]]) {
    const page = await openWorkshop(browser, ctx, { width, height, room: ROOM });
    await page.evaluate((m) => window.postMessage(m, '*'), {
      type: 'startup_notice_data', source: 'extension.harness', timestamp: 1, payload: { shouldShow: true, noticeVersion: 'harness' }
    });
    const modal = page.locator('.pm-ws-notice-modal');
    await modal.waitFor();
    const positions = [];
    const total = await page.locator('.pm-ws-notice-dot').count();
    for (const slide of [1, 2, 10, 20, 43, 45, total]) {
      await page.getByRole('button', { name: `Notice ${slide}`, exact: true }).click();
      await page.waitForTimeout(150);
      const box = await modal.boundingBox();
      const next = await page.getByRole('button', { name: 'Next notice' }).boundingBox();
      positions.push({ slide, height: Math.round(box.height), nextTop: Math.round(next.y) });
      if ([1, 43, total].includes(slide)) { await modal.screenshot({ path: ctx.shot(`item6-notice-${slide}-${width}x${height}`) }); }
    }
    ctx.log({ item: 6, label: ctx.label, width, height, positions, steady: new Set(positions.map((p) => p.nextTop)).size === 1 });
    await page.close();
  }
}

async function item7(browser, ctx) {
  for (const [width, height] of [[1240, 900], [1240, 700], [760, 900]]) {
    const page = await openWorkshop(browser, ctx, { width, height, room: ROOM });
    await page.waitForSelector('.pm-ws-turn-assistant');
    await page.locator('button.pm-ws-mode-chip').click();
    const modal = page.locator('.pm-ws-behavior-modal');
    await modal.waitFor();
    const tabs = [];
    for (const name of ['Behavior', 'About you', 'Pinned context', 'Memory', 'Advanced']) {
      await page.getByRole('tab', { name, exact: true }).click();
      await page.waitForTimeout(200);
      const box = await modal.boundingBox();
      const facts = await modal.evaluate((node) => {
        const rows = [...node.querySelectorAll('.pm-ws-advanced-body > .pm-ws-profile-share-row, [role="tabpanel"] > .pm-ws-profile-share-row')];
        const gaps = rows.slice(1).map((row, i) => Math.round(row.getBoundingClientRect().top - rows[i].getBoundingClientRect().bottom));
        return { gaps };
      });
      tabs.push({ tab: name, height: Math.round(box.height), ...(name === 'Advanced' ? facts : {}) });
      if (name === 'Advanced' || name === 'Behavior') { await modal.screenshot({ path: ctx.shot(`item7-${name.toLowerCase()}-${width}x${height}`) }); }
    }
    ctx.log({ item: 7, label: ctx.label, width, height, tabs, steady: new Set(tabs.map((t) => t.height)).size === 1 });
    await page.close();
  }
}

module.exports = { item4, item6, item7 };
