import { chooseControl } from './controls.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import * as playwright from 'playwright';
import { initialWorkspace, newCard, newRow, STORAGE_KEY } from '../model.mjs';
import { RATE_URL, RATE_STORAGE_KEY, RATE_REFRESH_MS } from '../exchange-rates.mjs';

const engine = process.env.MARGIN_BROWSER || 'chromium';
const url = process.env.MARGIN_TEST_URL || 'http://127.0.0.1:4173/';
const browser = await playwright[engine].launch();
const errors = [];
const c = (page, index = 0) => page.locator('.calculator').nth(index);
await mkdir('.qa', { recursive: true });

async function open({ enabled = false, cache, appearance, clock = false, narrow = false, mode = 'ok' } = {}) {
  const workspace = initialWorkspace();
  workspace.boards[0].cards = [
    newCard({ title: 'Reais', currency: 'BRL', conversion: enabled, width: 300, height: enabled ? 360 : 240, rows: [newRow('=', '600', 'Amount to convert')] }),
    newCard({ title: 'Dollars', currency: 'USD', x: 330, rows: [newRow('=', '100')] })
  ];
  const context = await browser.newContext({ viewport: narrow ? { width: 390, height: 844 } : { width: 1300, height: 950 }, reducedMotion: 'reduce' });
  const network = { mode, rate: 6, quotedAt: Math.floor(Date.now() / 1000) * 1000 - 1000, requests: [], gate: null };
  await context.route(RATE_URL, async route => {
    network.requests.push({ url: route.request().url(), method: route.request().method(), body: route.request().postData() });
    if (network.gate) await network.gate;
    if (network.mode === 'fail') return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
    const data = network.mode === 'invalid' ? { USDBRL: { code: 'USD', codein: 'BRL', bid: '0', ask: '0', timestamp: String(network.quotedAt / 1000) } }
      : { USDBRL: { code: 'USD', codein: 'BRL', bid: String(network.rate - .001), ask: String(network.rate + .001), timestamp: String(network.quotedAt / 1000) } };
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  await context.addInitScript(({ workspace, cache, appearance, key, rateKey }) => {
    if (!location.protocol.startsWith('http')) return;
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify(workspace));
      if (cache) localStorage.setItem(rateKey, JSON.stringify(cache));
      if (appearance) localStorage.setItem('margin.appearance.v1', JSON.stringify(appearance));
    }
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.copiedNumber = value; } } });
  }, { workspace, cache, appearance, key: STORAGE_KEY, rateKey: RATE_STORAGE_KEY });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  if (clock) await page.clock.install({ time: new Date() });
  await page.goto(url);
  await c(page).waitFor();
  await page.evaluate(() => document.fonts.ready);
  return { page, context, network };
}

async function check(name, test) {
  if (process.env.MARGIN_CHECK_FILTER && !name.includes(process.env.MARGIN_CHECK_FILTER)) return;
  await test(); console.log(`PASS [${engine}] ${name}`);
}
async function choose(page, currency, index = 0) {
  await c(page, index).locator('.conversion-button').click();
  await page.locator(`[data-action="set-conversion"][data-currency="${currency}"]`).click();
}
async function settled(page, index = 0) {
  await page.waitForFunction(index => {
    const panel = document.querySelectorAll('.card-conversion')[index];
    return panel && !panel.hidden && panel.getAttribute('aria-busy') === 'false';
  }, index);
}
async function convert(page, index = 0) { await c(page, index).locator('[data-action="convert-currency"]').click(); await settled(page, index); }
async function saved(page) { await page.waitForFunction(() => document.querySelector('#save-status').textContent.includes('All changes saved')); }

try {
  await check('conversion handles both directions, edits, invalid amounts, copying and Portuguese', async () => {
    const { context, page, network } = await open();
    assert.equal(network.requests.length, 0);
    await choose(page, 'BRL'); assert.equal(await c(page).locator('.converted-value').textContent(), '—'); await convert(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$100.00');
    assert.equal(await c(page).locator('.expression-input').inputValue(), '600');
    await choose(page, 'USD', 1); await convert(page, 1);
    assert.equal(await c(page, 1).locator('.converted-value').textContent(), 'R$600.00');
    assert.equal(network.requests.length, 2);
    assert.deepEqual(network.requests[0], { url: RATE_URL, method: 'GET', body: null });
    await c(page).locator('.expression-input').fill('1200');
    assert.equal(await c(page).locator('.converted-value').textContent(), '—');
    await convert(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$200.00');
    await c(page).locator('[data-action="copy-converted"]').click();
    assert.equal(await page.evaluate(() => window.copiedNumber), '200');
    assert.equal(await page.locator('#copy-toast').textContent(), '$200.00 copied.');
    await c(page).locator('.expression-input').fill('1 / 0');
    assert.equal(await c(page).locator('.converted-value').textContent(), 'Check a line');
    assert.equal(await c(page).locator('[data-action="copy-converted"]').isDisabled(), true);
    await c(page).locator('.expression-input').fill('-600'); await convert(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '-$100.00');
    await c(page).locator('.expression-input').fill('0'); await convert(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$0.00');
    await page.locator('[data-action="language-menu"]').click();
    await page.locator('[data-action="set-language"][data-language="pt-BR"]').click();
    await page.locator('[data-action="input-format"]').click();
    await page.locator('[data-action="set-input-format"][data-locale="pt-BR"]').click();
    await c(page).locator('.expression-input').fill('1.200,50'); await convert(page);
    assert.equal((await c(page).locator('.converted-value').textContent()).replace(/\s/g, ' '), 'US$ 200,08');
    await c(page).locator('[data-action="copy-converted"]').click();
    assert.equal(await page.evaluate(() => window.copiedNumber), String(1200.50 / 6).replace('.', ','));
    assert.equal(await c(page).locator('[data-action="convert-currency"] span').textContent(), 'Converter');
    await chooseControl(page, c(page).locator('.currency-select'), 'USD'); await convert(page);
    assert.equal(await c(page).locator('.conversion-direction span').textContent(), 'USD → BRL');
    assert.equal((await c(page).locator('.converted-value').textContent()).replace(/\s/g, ' '), 'R$ 7.203,00');
    await chooseControl(page, c(page).locator('.currency-select'), 'EUR');
    assert.equal(await c(page).locator('.card-conversion').isVisible(), false);
    assert.equal(network.requests.length, 7);
    await context.close();
  });

  await check('failed and malformed requests stay explicit, recover on refresh and preserve saved quotes', async () => {
    const { context, page, network } = await open({ enabled: true, mode: 'fail' });
    assert.equal(network.requests.length, 0);
    await convert(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '—');
    assert.match(await c(page).locator('.conversion-status').textContent(), /Could not load/);
    assert.equal(await c(page).locator('[data-action="copy-converted"]').isDisabled(), true);
    network.mode = 'ok';
    await c(page).locator('[data-action="convert-currency"]').click(); await settled(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$100.00');
    network.mode = 'invalid';
    await c(page).locator('[data-action="convert-currency"]').click(); await settled(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$100.00');
    assert.match(await c(page).locator('.conversion-status').textContent(), /Saved rate/);
    network.mode = 'fail';
    await page.reload(); await settled(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '—');
    await convert(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$100.00');
    assert.match(await c(page).locator('.conversion-status').textContent(), /could not refresh/);
    assert.equal(network.requests.length, 4);
    await context.close();

    const older = await open({ cache: { base: 'USD', quote: 'BRL', rate: 5, quotedAt: Date.now() - 3 * 86400000, checkedAt: Date.now() - 2 * 86400000 }, mode: 'fail' });
    await choose(older.page, 'BRL'); await convert(older.page);
    assert.equal(await c(older.page).locator('.converted-value').textContent(), '$120.00');
    assert.match(await c(older.page).locator('.conversion-status').textContent(), /Saved rate/);
    older.network.mode = 'ok'; older.network.quotedAt = Math.floor((Date.now() - 86400000) / 1000) * 1000;
    await c(older.page).locator('[data-action="convert-currency"]').click(); await settled(older.page);
    assert.match(await c(older.page).locator('.conversion-status').textContent(), /no quote for today/);
    await older.context.close();
  });

  await check('conversion preferences persist, export and support undo without changing expressions', async () => {
    const { context, page, network } = await open();
    await c(page).locator('[data-action="card-menu"]').click();
    await page.locator('#popover [data-action="conversion-menu"]').click();
    await page.locator('[data-action="set-conversion"][data-currency="BRL"]').click(); await convert(page);
    await c(page).locator('[data-action="remove-conversion"]').click();
    assert.equal(await c(page).locator('.card-conversion').isVisible(), false);
    await page.keyboard.press('Control+z');
    assert.equal(await c(page).locator('.card-conversion').isVisible(), true);
    await saved(page);
    await page.reload(); await settled(page);
    assert.equal(network.requests.length, 1);
    assert.equal(await c(page).locator('.converted-value').textContent(), '—');
    assert.equal(await c(page).locator('.expression-input').inputValue(), '600');
    await page.locator('[data-action="export-menu"]').click();
    const download = page.waitForEvent('download');
    await page.locator('[data-action="export"]').click();
    const stream = await (await download).createReadStream(); const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const backup = JSON.parse(Buffer.concat(chunks).toString());
    assert.equal(backup.boards[0].cards[0].conversion, true);
    assert.equal(backup.boards[0].cards[0].currency, 'BRL');
    assert.equal(backup.boards[0].cards[0].rows[0].expression, '600');
    assert.equal(backup.boards[0].cards[0].rate, undefined);
    await context.close();
  });

  await check('pending requests capture the clicked amount and tolerate removing a converter', async () => {
    const { context, page, network } = await open();
    let release; network.gate = new Promise(resolve => { release = resolve; });
    await choose(page, 'BRL');
    await c(page).locator('[data-action="convert-currency"]').click();
    assert.equal(await c(page).locator('[data-action="convert-currency"]').isDisabled(), true);
    await c(page).locator('.expression-input').fill('1800');
    await choose(page, 'USD', 1);
    await c(page, 1).locator('[data-action="convert-currency"]').click();
    await c(page, 1).locator('[data-action="remove-conversion"]').click();
    release(); await settled(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '—');
    assert.match(await c(page).locator('.conversion-status').textContent(), /Total changed/);
    await convert(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$300.00');
    assert.equal(await c(page, 1).locator('.card-conversion').isVisible(), false);
    assert.equal(network.requests.length, 2);
    network.gate = null; network.rate = 5;
    await c(page).locator('[data-action="convert-currency"]').click(); await settled(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$360.00');
    await context.close();
  });

  await check('mobile totals keep decimals on one line and leave every digit and the copy button reachable', async () => {
    const { context, page } = await open({ narrow: true });
    const card = c(page), input = card.locator('.expression-input');
    const total = card.locator('.total-value'), converted = card.locator('.converted-value');
    async function checkLayout(output, needsScroll = false) {
      const layout = await output.evaluate(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const bounds = node.getBoundingClientRect();
        const copy = node.nextElementSibling.getBoundingClientRect();
        const card = node.closest('.calculator').getBoundingClientRect();
        node.scrollLeft = 0;
        const startVisible = range.getBoundingClientRect().left >= bounds.left - 1;
        node.scrollLeft = node.scrollWidth;
        const endVisible = range.getBoundingClientRect().right <= bounds.right + 1;
        const lines = new Set(Array.from(range.getClientRects(), rect => Math.round(rect.top))).size;
        const scrolls = node.scrollWidth > node.clientWidth + 1;
        node.scrollLeft = 0;
        return { lines, scrolls, startVisible, endVisible, fits: bounds.left >= card.left && bounds.right <= copy.left && copy.right <= card.right };
      });
      assert.deepEqual(layout, { lines: 1, scrolls: needsScroll, startVisible: true, endVisible: true, fits: true });
    }
    await choose(page, 'USD');
    await input.fill('1360'); await convert(page);
    assert.equal(await total.textContent(), '$1,360.00');
    assert.equal(await converted.textContent(), 'R$8,160.00');
    for (const width of [394, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await checkLayout(total); await checkLayout(converted);
    }
    await page.locator('[data-action="language-menu"]').click();
    await page.locator('[data-language="pt-BR"]').click();
    await page.locator('[data-action="input-format"]').click();
    await page.locator('[data-action="set-input-format"][data-locale="pt-BR"]').click();
    await input.fill('-1234567890,25'); await convert(page);
    assert.match(await total.textContent(), /1\.234\.567\.890,25/);
    assert.match(await converted.textContent(), /7\.407\.407\.341,50/);
    await checkLayout(total); await checkLayout(converted);
    await input.fill('1e50'); await convert(page);
    await checkLayout(total, true); await checkLayout(converted, true);
    await card.locator('.copy-total').click();
    assert.equal(await page.evaluate(() => window.copiedNumber), '1e+50');
    const notice = page.locator('#copy-toast');
    await notice.waitFor();
    assert.match(await notice.textContent(), /copiado\.$/);
    assert.ok(await notice.evaluate(node => {
      const box = node.getBoundingClientRect();
      const bottomGap = innerHeight - box.bottom;
      return Math.abs(box.left + box.width / 2 - innerWidth / 2) <= 1 && bottomGap >= 8 && bottomGap <= 32 &&
        box.top >= 0 && box.left >= 0 && box.right <= innerWidth && node.scrollWidth <= node.clientWidth + 1;
    }), 'The full copied amount must fit at the bottom center of a narrow screen');
    await context.close();
  });

  await check('conversions fit resized and mobile cards, all themes and printed output', async () => {
    const { context, page } = await open();
    await choose(page, 'BRL'); await convert(page);
    const handle = c(page).locator('.resize-handle');
    await handle.focus(); await page.keyboard.press('Shift+ArrowUp');
    assert.equal(await c(page).evaluate(element => element.offsetHeight), 360);
    const visible = await c(page).evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return [...element.querySelectorAll('.card-total,.converted-value,.conversion-date,.conversion-status:not([hidden])')].every(item => { const rect = item.getBoundingClientRect(); return rect.left >= bounds.left && rect.right <= bounds.right && rect.bottom <= bounds.bottom; });
    });
    assert.equal(visible, true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-action="language-menu"]').click();
    await page.locator('[data-action="set-language"][data-language="pt-BR"]').click();
    for (const theme of ['latte', 'frappe', 'macchiato', 'mocha']) {
      await page.locator('[data-action="theme-menu"]').click();
      await page.locator(`[data-action="set-theme"][data-theme-id="${theme}"]`).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await c(page).evaluate(element => element.scrollWidth <= element.clientWidth), true);
    }
    await c(page).scrollIntoViewIfNeeded();
    if (engine === 'chromium') await page.screenshot({ path: '.qa/currency-mobile.png' });
    await page.emulateMedia({ media: 'print' });
    assert.equal(await c(page).locator('.converted-value').isVisible(), true);
    assert.equal(await c(page).locator('.conversion-date').isVisible(), true);
    assert.equal(await c(page).locator('[data-action="convert-currency"]').isVisible(), false);
    assert.equal(await c(page).locator('.conversion-button').isVisible(), false);
    await context.close();
  });

  await check('rates and results change only after Convert, never on timers, focus, online or reload', async () => {
    const { context, page, network } = await open({ clock: true });
    await choose(page, 'BRL');
    assert.equal(network.requests.length, 0);
    await convert(page);
    network.rate = 5;
    await page.clock.runFor(RATE_REFRESH_MS * 3);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); });
    assert.equal(network.requests.length, 1);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$100.00');
    await c(page).locator('.expression-input').fill('1000');
    assert.equal(await c(page).locator('.converted-value').textContent(), '—');
    assert.equal(network.requests.length, 1);
    await convert(page);
    assert.equal(await c(page).locator('.converted-value').textContent(), '$200.00');
    assert.equal(network.requests.length, 2);
    await page.clock.runFor(600);
    await page.reload(); await settled(page);
    assert.equal(network.requests.length, 2);
    assert.equal(await c(page).locator('.converted-value').textContent(), '—');
    await context.close();
  });
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
