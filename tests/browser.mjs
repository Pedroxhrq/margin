import { chooseControl } from './controls.mjs';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.env.MARGIN_TEST_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
const errors = [];
const failures = [];
const storageKey = 'margin.workspace.v1';
const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey);
const count = () => page.locator('.calculator').count();
const card = (index = 0) => page.locator('.calculator').nth(index);
const total = (index = 0) => card(index).locator('.total-value').textContent();
async function savedWhen(predicate) {
  await page.waitForFunction(({ key, source }) => {
    const state = JSON.parse(localStorage.getItem(key));
    return new Function('state', `return (${source})(state)`)(state);
  }, { key: storageKey, source: predicate.toString() });
}
async function cardMenu(index, name) {
  await card(index).locator('.card-menu-button').click();
  await page.locator('#popover').getByRole('button', { name, exact: true }).click();
}
async function boardMenu(name) {
  await page.getByRole('button', { name: 'Board options', exact: true }).click();
  await page.locator('#popover').getByRole('button', { name, exact: true }).click();
}
async function check(name, callback) {
  try { await callback(); console.log(`PASS ${name}`); }
  catch (error) { failures.push(name); console.error(`FAIL ${name}\n${error.stack}`); throw error; }
}
page.on('pageerror', (error) => errors.push(error.message));
page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
await mkdir('.qa', { recursive: true });

try {
  await check('starter workspace, assets, and unobstructed totals', async () => {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await count(), 4);
    assert.deepEqual(await page.locator('.total-value').allTextContents(), ['$1,360.00', '$760.00', '$600.00', '$3,144.00']);
    const toolbar = await page.locator('.canvas-controls').boundingBox();
    for (const output of await page.locator('.total-value').all()) {
      const box = await output.boundingBox();
      assert.ok(box.y + box.height < toolbar.y || box.x >= toolbar.x + toolbar.width || box.x + box.width <= toolbar.x, 'The toolbar must leave each starter total visible');
      assert.equal(await output.evaluate(node => { const box = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); }), true);
    }
    assert.ok(await page.evaluate(() => document.fonts.check('12px "DM Sans"') && document.fonts.check('12px "JetBrains Mono"')));
    await page.screenshot({ path: '.qa/desktop.png' });
  });

  await check('all four themes, keyboard selection, and appearance persistence preserve calculator data', async () => {
    const original = await saved();
    for (const [id, name, base, text, scheme] of [
      ['latte', 'Latte', '#eff1f5', '#4c4f69', 'light'],
      ['frappe', 'Frappé', '#303446', '#c6d0f5', 'dark'],
      ['macchiato', 'Macchiato', '#24273a', '#cad3f5', 'dark'],
      ['mocha', 'Mocha', '#1e1e2e', '#cdd6f4', 'dark']
    ]) {
      await page.getByRole('button', { name: /^Change theme:/ }).click();
      assert.equal(await page.locator('.theme-option').count(), 4);
      await page.getByRole('button', { name: `Catppuccin ${name}`, exact: true }).click();
      const palette = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        return [document.documentElement.dataset.theme, style.getPropertyValue('--base').trim(), style.getPropertyValue('--text').trim(), style.colorScheme];
      });
      assert.deepEqual(palette, [id, base, text, scheme]);
      assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), base);
      assert.equal(await page.locator('#theme-caption').textContent(), `Catppuccin ${name}`);
      assert.deepEqual(await saved(), original);
      await page.screenshot({ path: `.qa/theme-${id}.png` });
      // The saved palette and browser chrome should already agree before the app starts.
      await page.route('**/app.mjs', route => route.fulfill({ contentType: 'text/javascript', body: '' }), { times: 1 });
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('data-theme'), id);
      assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), base);
      assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('media'), null);
      assert.equal(await page.locator('link[rel="icon"]').getAttribute('href'), `./assets/favicon${id === 'frappe' ? '' : `-${id}`}.svg`);
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('data-theme'), id);
      assert.deepEqual(await page.locator('.total-value').allTextContents(), ['$1,360.00', '$760.00', '$600.00', '$3,144.00']);
    }
    await page.getByRole('button', { name: /^Change theme:/ }).press('Enter');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'frappe');
    assert.match(await page.locator(':focus').getAttribute('aria-label'), /^Change theme:/);
  });

  await check('sidebar collapse survives reload and responsive navigation preserves the desktop preference', async () => {
    const original = await saved();
    const before = await page.locator('#canvas').boundingBox();
    assert.ok(before.y < 175, 'Compact heading leaves more vertical room for calculations');
    await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
    assert.equal(await page.locator('#sidebar').evaluate((node) => node.inert), true);
    assert.equal(await page.locator('#sidebar').isVisible(), false);
    assert.equal((await page.locator('#canvas').boundingBox()).width, 1440);
    assert.equal(await page.getByRole('button', { name: 'Expand sidebar', exact: true }).getAttribute('aria-expanded'), 'false');
    assert.deepEqual(await saved(), original, 'Collapsing navigation keeps calculator positions and camera unchanged');
    await page.reload();
    assert.equal(await page.locator('#sidebar').isVisible(), false);
    await page.getByRole('button', { name: /^Change theme:/ }).click();
    await page.getByRole('button', { name: 'Catppuccin Latte', exact: true }).click();
    await page.screenshot({ path: '.qa/sidebar-collapsed.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
    assert.equal(await page.locator('#sidebar').evaluate((node) => node.inert), false);
    await page.getByRole('button', { name: 'My scratchpad 4', exact: true }).click();
    assert.equal(await page.locator('#sidebar').evaluate((node) => node.inert), true);
    await page.getByRole('button', { name: /^Change theme:/ }).click();
    await page.getByRole('button', { name: 'Catppuccin Mocha', exact: true }).click();
    await page.screenshot({ path: '.qa/theme-mobile.png' });
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.equal(await page.locator('#sidebar').isVisible(), false);
    await page.getByRole('button', { name: 'Expand sidebar', exact: true }).press('Enter');
    assert.equal(await page.locator('#sidebar').isVisible(), true);
    assert.equal(await page.locator('#sidebar').evaluate((node) => node.inert), false);
    assert.equal((await page.locator('#canvas').boundingBox()).width, before.width);
    await page.getByRole('button', { name: /^Change theme:/ }).click();
    await page.getByRole('button', { name: 'Catppuccin Frappé', exact: true }).click();
    await page.reload();
    assert.equal(await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).getAttribute('aria-expanded'), 'true');
  });

  await check('editing, inline math, operator selection, and error recovery', async () => {
    await card().getByLabel('Calculator title', { exact: true }).fill('Studio overhead');
    await card().getByLabel('Calculator description', { exact: true }).fill('A real working example.\nWith a second line of context.');
    await card().getByLabel('Line 1 expression', { exact: true }).fill('4,000');
    assert.equal(await total(), '$2,160.00');
    await chooseControl(page, card().getByLabel('Line 2 operation', { exact: true }), '+');
    assert.equal(await total(), '$4,460.00');
    await card().getByLabel('Line 1 expression', { exact: true }).fill('1 / 0');
    assert.equal(await total(), 'Check a line');
    assert.equal(await card().getByLabel('Line 1 expression', { exact: true }).getAttribute('aria-invalid'), 'true');
    await card().getByLabel('Line 1 expression', { exact: true }).fill('4,000');
    assert.equal(await total(), '$4,460.00');
    await card().getByLabel('Line 1 annotation', { exact: true }).fill('<img src=x onerror=alert(1)>');
    assert.equal(await card().locator('img').count(), 0);
    await chooseControl(page, card().getByLabel('Number format', { exact: true }), 'BRL');
    assert.equal(await total(), 'R$4,460.00');
    await chooseControl(page, card().getByLabel('Number format', { exact: true }), 'USD');
  });

  await check('adding, inserting, deleting, and navigating calculation lines', async () => {
    await card().getByRole('button', { name: 'Add a line' }).click();
    await card().getByLabel('Line 6 expression', { exact: true }).fill('12 * (3 + 2)');
    assert.equal(await total(), '$4,520.00');
    await card().getByLabel('Line 6 expression', { exact: true }).press('Shift+Enter');
    assert.equal(await card().locator('.calculation-row').count(), 7);
    await card().getByLabel('Line 7 expression', { exact: true }).fill('-10');
    assert.equal(await total(), '$4,510.00');
    await card().getByRole('button', { name: 'Options for line 7', exact: true }).click();
    await page.getByRole('button', { name: 'Delete line', exact: true }).click();
    assert.equal(await total(), '$4,520.00');
    await card().getByLabel('Line 1 expression', { exact: true }).press('Enter');
    assert.equal(await page.locator(':focus').getAttribute('aria-label'), 'Line 2 expression');
    await page.getByRole('button', { name: 'Fit all calculators', exact: true }).click();
  });

  await check('color, copy, duplication, deletion, and undo/redo', async () => {
    await cardMenu(0, 'Pink');
    assert.match(await card().getAttribute('style'), /--accent: var\(--pink\)/);
    await cardMenu(0, 'Copy total');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '4520');
    await cardMenu(0, 'Duplicate calculator');
    assert.equal(await count(), 5);
    assert.equal(await total(4), '$4,520.00');
    await cardMenu(4, 'Delete calculator');
    assert.equal(await count(), 4);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.equal(await count(), 5);
    await cardMenu(4, 'Delete calculator');
    await page.keyboard.press('Control+z');
    assert.equal(await count(), 5);
    await page.keyboard.press('Control+y');
    assert.equal(await count(), 4);
  });

  await check('mouse dragging and keyboard movement persist canvas coordinates', async () => {
    await page.getByRole('button', { name: 'Fit all calculators', exact: true }).click();
    const element = card();
    const before = await element.evaluate((node) => ({ x: parseFloat(node.style.left), y: parseFloat(node.style.top) }));
    const handle = await element.locator('.drag-handle').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2 + 60, handle.y + handle.height / 2 + 30, { steps: 8 });
    await page.mouse.up();
    const after = await element.evaluate((node) => ({ x: parseFloat(node.style.left), y: parseFloat(node.style.top) }));
    assert.ok(after.x > before.x + 50);
    assert.ok(after.y > before.y + 20);
    await element.locator('.drag-handle').press('Shift+ArrowRight');
    assert.equal(await element.evaluate((node) => parseFloat(node.style.left)), after.x + 50);
    await savedWhen((state) => state.boards[0].cards[0].x > 50);
  });

  await check('pan, zoom, fit, and list view are functional', async () => {
    const original = await page.locator('.board-world').getAttribute('style');
    const bounds = await page.locator('#canvas').boundingBox();
    await page.mouse.move(bounds.x + bounds.width - 20, bounds.y + 15);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width - 95, bounds.y + 50, { steps: 6 });
    await page.mouse.up();
    assert.notEqual(await page.locator('.board-world').getAttribute('style'), original);
    const zoom = await page.locator('.zoom-label').textContent();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    assert.notEqual(await page.locator('.zoom-label').textContent(), zoom);
    await page.getByRole('button', { name: 'Fit all calculators', exact: true }).click();
    await page.locator('[data-action="view-list"]').click();
    assert.match(await page.locator('#canvas').getAttribute('class'), /list-view/);
    assert.equal(await card().evaluate((node) => getComputedStyle(node).position), 'relative');
    await page.locator('[data-action="view-canvas"]').click();
    assert.equal(await card().evaluate((node) => getComputedStyle(node).position), 'absolute');
  });

  await check('separate boards, new calculators, and reload persistence', async () => {
    await page.getByRole('button', { name: 'New board', exact: true }).click();
    await page.getByLabel('Board name', { exact: true }).fill('Second scenario');
    await page.getByLabel('A little context (optional)').fill('A fresh set of numbers');
    await page.getByRole('button', { name: 'Create board' }).click();
    assert.equal(await count(), 0);
    await page.getByRole('button', { name: 'Your first calculator' }).click();
    await card().getByLabel('Calculator title', { exact: true }).fill('Coffee habit');
    await card().getByLabel('Line 1 expression', { exact: true }).fill('4.5 * 22');
    await chooseControl(page, card().getByLabel('Line 2 operation', { exact: true }), '-');
    await card().getByLabel('Line 2 expression', { exact: true }).fill('10');
    assert.equal(await total(), '89');
    await savedWhen((state) => state.boards.length === 2 && state.boards[1].cards[0]?.rows[1].expression === '10');
    await page.reload();
    assert.equal(await page.getByLabel('Board title', { exact: true }).inputValue(), 'Second scenario');
    assert.equal(await card().getByLabel('Calculator title', { exact: true }).inputValue(), 'Coffee habit');
    assert.equal(await total(), '89');
  });

  await check('export round-trip, safe merging, malformed import, and board restoration', async () => {
    await page.getByRole('button', { name: 'Export and import', exact: true }).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export workspace', exact: true }).click();
    const download = await downloading;
    const content = await readFile(await download.path(), 'utf8');
    const backup = JSON.parse(content);
    assert.equal(backup.boards.length, 2);
    await page.locator('#import-file').setInputFiles({ name: 'margin-backup.json', mimeType: 'application/json', buffer: Buffer.from(content) });
    await savedWhen((state) => state.boards.length === 4);
    const merged = await saved();
    assert.equal(new Set(merged.boards.map((item) => item.id)).size, 4);
    assert.equal(merged.boards[0].id, backup.boards[0].id);
    assert.equal(await total(), '89');
    await page.locator('#import-file').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{invalid') });
    await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('not valid JSON'));
    assert.equal((await saved()).boards.length, 4);
    await boardMenu('Duplicate board');
    assert.equal(await page.locator('.board-nav').count(), 5);
    await boardMenu('Delete board');
    assert.equal(await page.locator('.board-nav').count(), 4);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.equal(await page.locator('.board-nav').count(), 5);
    assert.equal(await total(), '89');
  });

  await check('help, keyboard shortcuts, and printable layout', async () => {
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    assert.equal(await page.locator('#dialog-title').textContent(), 'Help');
    assert.equal(await page.locator('#dialog').evaluate((node) => node.open), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#dialog').evaluate((node) => node.open), false);
    await page.locator('#board-title').focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('n');
    assert.equal(await count(), 2);
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.sidebar').evaluate((node) => getComputedStyle(node).display), 'none');
    const boxes = await page.locator('.calculator').evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON()));
    assert.ok(boxes[1].y >= boxes[0].bottom);
    await page.emulateMedia({ media: 'screen' });
  });

  await check('mobile cards, navigation, dialogs, and editing at 390px and 360px', async () => {
    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const phone = await mobileContext.newPage();
    phone.on('pageerror', (error) => errors.push(error.message));
    await phone.goto(url);
    await phone.evaluate(() => document.fonts.ready);
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.ok((await phone.locator('#sidebar').boundingBox()).x < 0);
    await phone.screenshot({ path: '.qa/mobile.png' });
    const first = phone.locator('.calculator').first();
    await first.getByLabel('Line 1 expression', { exact: true }).fill('5,000');
    assert.equal(await first.locator('.total-value').textContent(), '$3,160.00');
    await phone.getByRole('button', { name: 'Open navigation', exact: true }).click();
    assert.equal(await phone.locator('#sidebar').evaluate((node) => node.inert), false);
    await phone.getByRole('button', { name: 'Help', exact: true }).click();
    assert.equal(await phone.locator('#dialog').evaluate((node) => node.open), true);
    await phone.getByRole('button', { name: 'Close dialog' }).click();
    await phone.locator('.sidebar-shade').click({ position: { x: 350, y: 400 } });
    await phone.setViewportSize({ width: 360, height: 800 });
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 360);
    await phone.getByRole('button', { name: 'New calculator', exact: true }).click();
    assert.equal(await phone.locator('.calculator').count(), 5);
    await phone.locator('.calculator').last().getByLabel('Calculator title', { exact: true }).fill('Small screen, big ideas');
    assert.ok((await phone.locator('.calculator').last().boundingBox()).width <= 328);
    await mobileContext.close();
  });

  await check('corrupt storage is preserved and the in-memory workspace remains usable', async () => {
    const brokenContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const broken = await brokenContext.newPage();
    await broken.addInitScript((key) => localStorage.setItem(key, '{broken workspace'), storageKey);
    await broken.goto(url);
    assert.equal(await broken.locator('.calculator').count(), 4);
    assert.match(await broken.locator('#save-status').textContent(), /Not saved/);
    await broken.locator('.calculator').first().getByLabel('Line 1 expression', { exact: true }).fill('5000');
    assert.equal(await broken.locator('.total-value').first().textContent(), '$3,160.00');
    await broken.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    assert.equal(await broken.evaluate((key) => localStorage.getItem(key), storageKey), '{broken workspace');
    await brokenContext.close();
  });

  assert.deepEqual(errors, [], 'There must be no JavaScript errors or missing resources');
  console.log('All browser checks passed. Screenshots: .qa/desktop.png and .qa/mobile.png');
} finally {
  if (failures.length) await page.screenshot({ path: '.qa/failure.png' }).catch(() => {});
  await browser.close();
}
