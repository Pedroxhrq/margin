import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { initialWorkspace, newRow, newBoard, BASE_CANVAS_SCALE } from '../model.mjs';

const url = process.env.MARGIN_TEST_URL || 'http://127.0.0.1:4173/';
const storageKey = 'margin.workspace.v1';
const browser = await chromium.launch({ headless: true });
const errors = [];
await mkdir('.qa', { recursive: true });
async function open(workspace = initialWorkspace(), appearance) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, reducedMotion: 'reduce' });
  await context.addInitScript(({ workspace, appearance, storageKey }) => {
    if (!localStorage.getItem(storageKey)) localStorage.setItem(storageKey, JSON.stringify(workspace));
    if (appearance && !localStorage.getItem('margin.appearance.v1')) localStorage.setItem('margin.appearance.v1', JSON.stringify(appearance));
  }, { workspace, appearance, storageKey });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const card = page => page.locator('.calculator').first();
const size = target => target.evaluate(node => ({ width: node.offsetWidth, height: node.offsetHeight }));
async function drag(page, dx, dy, zoom = 1, finish = true) {
  const box = await card(page).locator('.resize-handle').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx * zoom * BASE_CANVAS_SCALE, y + dy * zoom * BASE_CANVAS_SCALE, { steps: 6 });
  if (finish) await page.mouse.up();
}
async function check(name, run) { await run(); console.log(`PASS ${name}`); }
async function menu(page, action, target = card(page)) {
  await target.locator('.card-menu-button').click();
  await page.locator(`#popover [data-action="${action}"]`).click();
}

try {
  await check('pointer resizing is accurate at 70%, 100%, and 130%, with undo, redo, and persistence', async () => {
    for (const zoom of [0.7, 1, 1.3]) {
      const workspace = initialWorkspace();
      workspace.boards[0].cards.splice(1);
      workspace.boards[0].camera.zoom = zoom;
      const page = await open(workspace);
      const before = await size(card(page));
      const position = await card(page).evaluate(node => [node.style.left, node.style.top]);
      await drag(page, 160, 60, zoom);
      const expected = { width: before.width + 160, height: before.height + 60 };
      assert.deepEqual(await size(card(page)), expected);
      assert.deepEqual(await card(page).evaluate(node => [node.style.left, node.style.top]), position);
      assert.equal(await card(page).locator('.total-value').textContent(), '$1,360.00');
      await page.keyboard.press('Control+z');
      assert.deepEqual(await size(card(page)), before, 'one undo restores the entire resize');
      await page.keyboard.press('Control+y');
      assert.deepEqual(await size(card(page)), expected);
      await page.waitForFunction(({ key, expected }) => {
        const card = JSON.parse(localStorage.getItem(key)).boards[0].cards[0];
        return card.width === expected.width && card.height === expected.height;
      }, { key: storageKey, expected });
      await page.reload();
      assert.deepEqual(await size(card(page)), expected);
      await page.context().close();
    }
  });

  await check('keyboard resizing, minimum sizes, Escape cancellation, inner scrolling, and pinned totals work', async () => {
    const workspace = initialWorkspace(); workspace.boards[0].cards.splice(1);
    const page = await open(workspace);
    const before = await size(card(page));
    const handle = card(page).locator('.resize-handle');
    await handle.focus();
    await handle.press('ArrowRight');
    await handle.press('Shift+ArrowDown');
    const changed = { width: before.width + 10, height: before.height + 50 };
    assert.deepEqual(await size(card(page)), changed);
    await drag(page, 100, 40, 1, false);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    assert.deepEqual(await size(card(page)), changed);
    assert.equal(await page.locator('body').evaluate(node => node.classList.contains('is-resizing')), false);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await size(card(page)), { width: before.width + 10, height: before.height });
    await handle.focus();
    for (let i = 0; i < 12; i++) await handle.press('Shift+ArrowLeft');
    for (let i = 0; i < 12; i++) await handle.press('Shift+ArrowUp');
    assert.deepEqual(await size(card(page)), { width: 300, height: 240 });
    const content = card(page).locator('.card-content');
    assert.equal(await content.evaluate(node => node.scrollHeight > node.clientHeight), true);
    const totalBefore = await card(page).locator('.card-total').boundingBox();
    const worldBefore = await page.locator('.board-world').getAttribute('style');
    const box = await content.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, 140);
    await page.waitForFunction(() => document.querySelector('.card-content').scrollTop > 0);
    await page.keyboard.up('Control');
    assert.deepEqual(await card(page).locator('.card-total').boundingBox(), totalBefore);
    assert.equal(await page.locator('.board-world').getAttribute('style'), worldBefore);
    await content.evaluate(node => { node.scrollTop = node.scrollHeight; });
    await card(page).locator('.add-line').click();
    const added = card(page).locator('.expression-input').last();
    assert.equal(await added.evaluate(node => node === document.activeElement), true);
    const field = await added.boundingBox();
    const viewport = await content.boundingBox();
    assert.ok(field.y >= viewport.y - 1 && field.y + field.height <= viewport.y + viewport.height + 1, 'New line must be visible inside the resized card');
    assert.equal(await page.locator('.board-world').getAttribute('style'), worldBefore);
    await card(page).locator('.row-options').last().click();
    await page.getByRole('button', { name: 'Delete line', exact: true }).click();
    await menu(page, 'reset-card-size');
    assert.deepEqual(await size(card(page)), before);
    await page.context().close();
  });

  await check('custom sizes survive duplication and JSON backup, and Reset size supports undo', async () => {
    const workspace = initialWorkspace(); workspace.boards[0].cards.splice(1);
    Object.assign(workspace.boards[0].cards[0], { width: 560, height: 320 });
    const page = await open(workspace);
    await menu(page, 'duplicate-card');
    const copy = page.locator('.calculator').last();
    assert.deepEqual(await size(copy), { width: 560, height: 320 });
    await menu(page, 'reset-card-size', copy);
    assert.equal((await size(copy)).width, 354);
    assert.notEqual((await size(copy)).height, 320);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await size(page.locator('.calculator').last()), { width: 560, height: 320 });
    await page.locator('[data-action="export-menu"]').click();
    const downloading = page.waitForEvent('download');
    await page.locator('[data-action="export"]').click();
    const download = await downloading;
    const text = await readFile(await download.path(), 'utf8');
    const backup = JSON.parse(text);
    assert.ok(backup.boards[0].cards.every(card => card.width === 560 && card.height === 320));
    await page.locator('#import-file').setInputFiles({ name: 'resized.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).boards.length === 2, storageKey);
    assert.deepEqual(await size(card(page)), { width: 560, height: 320 });
    await page.context().close();
  });

  await check('Tidy and Fit all respect mixed dimensions; list, mobile, and print show complete contents', async () => {
    const workspace = initialWorkspace();
    [[620, 300], [450, 600], [310, 420]].forEach(([width, height], index) => Object.assign(workspace.boards[0].cards[index], { width, height }));
    workspace.boards[0].cards[0].rows.push(...Array.from({ length: 12 }, () => newRow('+', '1', 'An extra line')));
    const page = await open(workspace);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-action="tidy"]').click();
    let boxes = await page.locator('.calculator').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      assert.ok(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y, 'Tidy must not overlap cards');
    }
    await page.locator('[data-action="fit"]').click();
    const canvas = await page.locator('#canvas').boundingBox();
    const toolbar = await page.locator('.canvas-controls').boundingBox();
    boxes = await page.locator('.calculator').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    for (const box of boxes) assert.ok(box.x >= canvas.x && box.right <= canvas.x + canvas.width && box.y >= canvas.y && box.bottom < toolbar.y);
    await page.screenshot({ path: '.qa/resizable-cards.png' });
    await page.locator('[data-action="view-list"]').click();
    assert.equal(await card(page).locator('.resize-handle').isVisible(), false);
    assert.equal(await card(page).locator('.card-content').evaluate(node => node.scrollHeight <= node.clientHeight + 1), true);
    await page.locator('[data-action="view-canvas"]').click();
    assert.deepEqual(await size(card(page)), { width: 620, height: 300 });
    await page.emulateMedia({ media: 'print' });
    assert.equal(await card(page).locator('.resize-handle').isVisible(), false);
    assert.ok((await size(card(page))).height > 700, 'All rows must print even when the saved card is short');
    assert.equal(await card(page).locator('.card-content').evaluate(node => node.scrollHeight <= node.clientHeight + 1), true);
    await page.emulateMedia({ media: 'screen' });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await card(page).locator('.resize-handle').isVisible(), false);
    assert.ok((await size(card(page))).width <= 346);
    assert.ok((await size(card(page))).height > 700);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.deepEqual(await size(card(page)), { width: 620, height: 300 });
    await page.context().close();
  });

  await check('compact sidebar supports many boards and Portuguese resize controls', async () => {
    const workspace = initialWorkspace();
    workspace.boards.push(...Array.from({ length: 39 }, (_, index) => newBoard(`Board ${index + 2}`)));
    const page = await open(workspace, { theme: 'latte', language: 'pt-BR' });
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.equal((await page.locator('#sidebar').boundingBox()).width, 184);
    assert.equal((await page.locator('.board-nav').first().boundingBox()).height, 34);
    assert.equal(await page.locator('#board-list').evaluate(node => node.scrollHeight > node.clientHeight), true);
    assert.equal(await page.getByRole('button', { name: 'Ajuda', exact: true }).isVisible(), true);
    assert.match(await card(page).locator('.resize-handle').getAttribute('aria-label'), /^Redimensionar /);
    await card(page).locator('.resize-handle').press('ArrowRight');
    await card(page).locator('.card-menu-button').click();
    await page.getByRole('button', { name: 'Restaurar tamanho', exact: true }).click();
    assert.equal((await size(card(page))).width, 354);
    await page.screenshot({ path: '.qa/compact-sidebar-portuguese.png' });
    await page.setViewportSize({ width: 1024, height: 768 });
    assert.equal((await page.locator('#sidebar').boundingBox()).width, 176);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Abrir navegação', exact: true }).click();
    assert.equal((await page.locator('#sidebar').boundingBox()).width, 216);
    await page.getByRole('button', { name: 'Novo quadro', exact: true }).click();
    assert.equal(await page.locator('#dialog').evaluate(node => node.open), true);
    await page.context().close();
  });
  assert.deepEqual(errors, []);
  console.log('All card resizing checks passed.');
} finally { await browser.close(); }
