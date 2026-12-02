import assert from 'node:assert/strict';
import * as playwright from 'playwright';
import { newBoard, newCard, newRow, STORAGE_KEY } from '../model.mjs';
import { chooseControl } from './controls.mjs';

const engine = process.env.MARGIN_BROWSER || 'chromium';
const url = process.env.MARGIN_TEST_URL || 'http://127.0.0.1:4173/';
const browser = await playwright[engine].launch();
const errors = [];
const card = (page, i = 0) => page.locator('.calculator').nth(i);
const total = (page, i = 0) => card(page, i).locator('.total-value').textContent();
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
async function saved(page) { await page.waitForFunction(() => document.querySelector('#save-status').textContent.includes('All changes saved')); }
async function open({ zoom = 1, width = 1440, locale = 'en-US', cards, hasTouch = false } = {}) {
  const board = newBoard('Links and columns', '', locale);
  board.camera.zoom = zoom;
  board.cards = cards || [
    newCard({ title: 'Base', rows: [newRow('=', '100')] }),
    newCard({ title: 'Scenario', x: 380, rows: [newRow('=', '')] }),
    newCard({ title: 'Next', x: 760, rows: [newRow('=', '@[Scenario] + 10')] })
  ];
  const workspace = { version: 1, activeBoardId: board.id, boards: [board] };
  const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', hasTouch });
  await context.addInitScript(({ workspace, key }) => { if (location.protocol.startsWith('http') && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(workspace)); }, { workspace, key: STORAGE_KEY });
  const page = await context.newPage(); page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url); await card(page).waitFor(); await page.evaluate(() => document.fonts.ready);
  return { page, context };
}
async function check(name, test) {
  if (process.env.MARGIN_CHECK_FILTER && !name.includes(process.env.MARGIN_CHECK_FILTER)) return;
  await test(); console.log(`PASS [${engine}] ${name}`);
}
async function format(page, locale) {
  await page.locator('[data-action="input-format"]').click();
  await page.locator(`[data-action="set-input-format"][data-locale="${locale}"]`).click();
}
try {
  await check('mentions link live totals, survive renaming and reload, and recover after deleting a source', async () => {
    const { context, page } = await open();
    const expression = card(page, 1).locator('.expression-input');
    await expression.fill('@Ba');
    assert.equal(await page.locator('#mention-picker [role="option"]').count(), 1);
    await expression.press('Enter');
    assert.equal(await expression.inputValue(), '@[Base]');
    assert.equal(await total(page, 1), '100');
    await expression.press('End'); await expression.pressSequentially(' * 2');
    await card(page).locator('.expression-input').fill('150');
    assert.equal(await total(page, 1), '300'); assert.equal(await total(page, 2), '310');
    await card(page).locator('.card-title').fill('Renamed base');
    assert.equal(await total(page, 1), '300');
    await saved(page); await page.reload();
    assert.equal(await total(page, 1), '300');
    await card(page).locator('.card-menu-button').click();
    await page.locator('[data-action="delete-card"]').click();
    assert.equal(await total(page), 'Check a line');
    assert.match(await card(page).locator('.row-error').textContent(), /missing/);
    await page.locator('[data-action="toast-action"]').click();
    assert.equal(await total(page, 1), '300');
    await page.locator('[data-action="board-menu"]').click();
    await page.locator('[data-action="duplicate-board"]').click(); await saved(page);
    const workspace = await stored(page), copy = workspace.boards[1];
    assert.equal(copy.cards[1].rows[0].references['@[Base]'], copy.cards[0].id);
    assert.notEqual(copy.cards[0].id, workspace.boards[0].cards[0].id);
    assert.equal(await total(page, 2), '310');
    await card(page).locator('.expression-input').fill('200');
    assert.equal(await total(page, 1), '400');
    await context.close();
  });
  await check('mention choices distinguish duplicate names and report circular and invalid linked totals', async () => {
    const { context, page } = await open({ cards: [newCard({ title: 'Same', rows: [newRow('=', '10')] }), newCard({ title: 'Same', x: 380, rows: [newRow('=', '20')] }), newCard({ title: 'Linked', x: 760, rows: [newRow('=', '')] })] });
    const input = card(page, 2).locator('.expression-input');
    await input.fill('@Same');
    assert.equal(await page.locator('#mention-picker [role="option"]').count(), 2);
    await input.press('ArrowDown'); await input.press('Enter');
    assert.equal(await total(page, 2), '20');
    await card(page, 1).locator('.expression-input').fill('1 / 0');
    assert.equal(await total(page, 2), 'Check a line');
    assert.match(await card(page, 2).locator('.row-error').textContent(), /has an error/);
    await card(page, 1).locator('.expression-input').fill('@[Linked]');
    assert.match(await card(page, 2).locator('.row-error').textContent(), /Circular/);
    await card(page, 1).locator('.expression-input').fill('25');
    assert.equal(await total(page, 2), '25');
    await input.fill('@'); await input.press('Escape');
    assert.equal(await page.locator('#mention-picker').isVisible(), false);
    assert.equal(await input.evaluate(node => node === document.activeElement), true);
    await input.fill('1'.repeat(1000));
    await card(page, 2).locator('.link-total').click();
    assert.equal((await input.inputValue()).length, 1000);
    assert.match(await page.locator('#toast').textContent(), /too long/);
    await saved(page); await page.reload();
    assert.equal((await card(page, 2).locator('.expression-input').inputValue()).length, 1000);
    await context.close();
  });

  await check('two selected mentions with the same label keep distinct sources through reload and deletion', async () => {
    const { context, page } = await open({ cards: [
      newCard({ title: 'Combined', width: 670, rows: [newRow('=')] }),
      newCard({ title: 'Budget', x: 700, rows: [newRow('=', '100')] }),
      newCard({ title: 'Next year', x: 700, y: 385, rows: [newRow('=', '250')] })
    ] });
    const formula = card(page).locator('.expression-input');
    await formula.fill('@Bud'); await formula.press('Enter');
    assert.equal(await total(page), '100');
    await card(page, 1).locator('.card-title').fill('Last year');
    await card(page, 2).locator('.card-title').fill('Budget');
    await formula.focus(); await formula.press('End');
    await formula.pressSequentially(' + @Bud');
    await formula.press('Enter');
    assert.equal(await formula.inputValue(), '@[Budget] + @[Budget]');
    assert.equal(await total(page), '350');
    await saved(page); await page.reload();
    assert.equal(await total(page), '350');
    await formula.focus();
    await formula.evaluate(node => node.setSelectionRange(0, '@[Budget] + '.length));
    await formula.press('Backspace');
    assert.equal(await total(page), '250');
    await formula.press('Control+z');
    assert.equal(await formula.inputValue(), '@[Budget] + @[Budget]');
    assert.equal(await total(page), '350');
    await formula.press('Control+Shift+z');
    assert.equal(await formula.inputValue(), '@[Budget]');
    assert.equal(await total(page), '250');
    await formula.press('End');
    await formula.pressSequentially(' + ' + '1'.repeat(72));
    for (let i = 0; i < 80 && await formula.inputValue() !== '@[Budget] + @[Budget]'; i++) await formula.press('Control+z');
    assert.equal(await formula.inputValue(), '@[Budget] + @[Budget]');
    assert.equal(await total(page), '350');
    await context.close();
  });
  await check('column dragging respects zoom, supports cancellation, keyboard resizing, undo and persistence', async () => {
    for (const zoom of [1, .6, 1.4]) {
      const { context, page } = await open({ zoom });
      const handle = card(page).locator('.column-resizer');
      const bounds = await handle.boundingBox();
      const width = await card(page).evaluate(node => { const h = node.querySelector('.column-labels'); return h.children[1].getBoundingClientRect().width + h.children[3].getBoundingClientRect().width; });
      await page.mouse.move(bounds.x + 5 * zoom, bounds.y + 10 * zoom); await page.mouse.down();
      await page.mouse.move(bounds.x + 5 * zoom + width * .15, bounds.y + 10 * zoom); await page.mouse.up();
      assert.ok(Math.abs(Number(await handle.getAttribute('aria-valuenow')) - 61) <= 1);
      await page.keyboard.press('Control+z');
      assert.equal(await handle.getAttribute('aria-valuenow'), '46');
      await handle.focus(); await handle.press('ArrowRight');
      assert.equal(await handle.getAttribute('aria-valuenow'), '48');
      await handle.press('End'); assert.equal(await handle.getAttribute('aria-valuenow'), '75');
      await saved(page); await page.reload();
      assert.equal(await handle.getAttribute('aria-valuenow'), '75');
      const again = await handle.boundingBox();
      await page.mouse.move(again.x + 3, again.y + 8); await page.mouse.down(); await page.mouse.move(again.x - 50 * zoom, again.y + 8);
      await page.keyboard.press('Escape'); await page.mouse.up();
      assert.equal(await handle.getAttribute('aria-valuenow'), '75');
      await handle.dblclick(); assert.equal(await handle.getAttribute('aria-valuenow'), '46');
      await saved(page); const savedCard = (await stored(page)).boards[0].cards[0];
      assert.equal(savedCard.width, 354); assert.equal(savedCard.columnRatio, .46);
      await context.close();
    }
  });
  await check('currency and operator pickers share themed options without pointer focus rings', async () => {
    const { context, page } = await open();
    await chooseControl(page, card(page).locator('.currency-select'), 'BRL');
    assert.equal(await total(page), 'R$100.00');
    assert.equal(await card(page).locator('.currency-select').evaluate(node => getComputedStyle(node).outlineStyle), 'none');
    await chooseControl(page, card(page).locator('.row-operator'), '-');
    assert.equal(await total(page), '-R$100.00');
    assert.equal(await card(page).locator('.row-operator').evaluate(node => getComputedStyle(node).outlineStyle), 'none');
    await card(page).locator('.row-operator').press('Tab'); await page.keyboard.press('Shift+Tab');
    assert.equal(await card(page).locator('.row-operator').evaluate(node => getComputedStyle(node).outlineStyle), 'solid');
    await card(page).locator('.row-operator').press('Enter'); await page.keyboard.press('Home'); await page.keyboard.press('Enter');
    assert.equal(await total(page), 'R$100.00');
    for (const theme of ['latte', 'frappe', 'macchiato', 'mocha']) {
      await page.locator('[data-action="theme-menu"]').click(); await page.locator(`[data-theme-id="${theme}"]`).click();
      await card(page).locator('.currency-select').click();
      assert.equal(await page.locator('#popover .choice-option').count(), 6);
      assert.equal(await page.locator('#popover [aria-pressed="true"]').getAttribute('data-currency'), 'BRL');
      await page.keyboard.press('Escape');
    }
    await context.close();
  });
  await check('number input format updates output, unfinished formulas and mistyped separators with undo', async () => {
    const { context, page } = await open();
    await card(page).locator('.expression-input').fill('1234.56');
    await card(page, 1).locator('.expression-input').fill('1.5 +');
    await card(page, 2).locator('.expression-input').fill('1,5');
    await format(page, 'pt-BR');
    assert.equal(await card(page).locator('.expression-input').inputValue(), '1234,56');
    assert.equal(await total(page), '1.234,56');
    assert.equal(await card(page, 1).locator('.expression-input').inputValue(), '1,5 +');
    assert.equal(await total(page, 2), '1,5');
    assert.match(await page.locator('#toast').textContent(), /kept as typed/);
    await page.keyboard.press('Control+z');
    assert.equal(await total(page), '1,234.56');
    assert.equal(await card(page, 1).locator('.expression-input').inputValue(), '1.5 +');
    await card(page, 1).locator('.expression-input').fill('@[Base] + .5');
    await format(page, 'pt-BR');
    assert.equal(await total(page, 1), '1.235,06');
    await saved(page); await page.reload(); assert.equal(await total(page, 1), '1.235,06');
    await page.locator('[data-action="language-menu"]').click(); await page.locator('[data-language="pt-BR"]').click();
    assert.equal(await total(page, 1), '1.235,06');
    await format(page, 'en-US'); assert.equal(await total(page, 1), '1,235.06');
    await context.close();
  });
  await check('zoom controls stay above arbitrarily raised cards and regularly used text stays readable', async () => {
    const { context, page } = await open();
    // WebKit can report 12px as 11.999999px under fractional layout zoom.
    const tooSmall = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(node => node.getClientRects().length && [...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim()) && parseFloat(getComputedStyle(node).fontSize) < 12 - .001).map(node => node.className));
    assert.deepEqual(tooSmall, []);
    assert.ok(await page.locator('#canvas').evaluate(node => Math.abs(node.getBoundingClientRect().bottom - innerHeight) < .5));
    assert.equal(await card(page).locator('.add-line kbd').getAttribute('aria-label'), 'Enter');
    assert.equal(await card(page).locator('.add-line kbd svg').isVisible(), true);
    await card(page).evaluate(node => { node.style.left = '0'; node.style.top = '0'; node.style.width = '3000px'; node.style.height = '3000px'; node.style.zIndex = '999999'; });
    const control = page.locator('[data-action="zoom-in"]');
    assert.equal(await control.evaluate(node => { const rect = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)); }), true);
    await control.click(); assert.equal(await page.locator('.zoom-label').textContent(), '110%');
    await context.close();
  });
  await check('100% uses the compact default with accurate zoom steps, centering, reset and persistence', async () => {
    const { context, page } = await open();
    const zoomLabel = page.locator('.zoom-label');
    const width = async () => (await card(page).boundingBox()).width;
    assert.equal(await zoomLabel.textContent(), '100%');
    assert.ok(Math.abs(await width() - 354 * .9) < .05, '100% must match the former 90% size');
    const canvas = await page.locator('#canvas').boundingBox();
    const centerX = canvas.x + canvas.width / 2;
    const before = await card(page).boundingBox();
    await page.locator('[data-action="zoom-in"]').click();
    assert.equal(await zoomLabel.textContent(), '110%');
    const after = await card(page).boundingBox();
    assert.ok(Math.abs(after.width / before.width - 1.1) < .001);
    assert.ok(Math.abs((centerX - after.x) / after.width - (centerX - before.x) / before.width) < .005, 'Zoom must keep its anchor');
    await page.locator('[data-action="zoom-out"]').click();
    await page.locator('[data-action="zoom-out"]').click();
    assert.equal(await zoomLabel.textContent(), '90%');
    await zoomLabel.click();
    assert.equal(await zoomLabel.textContent(), '100%');
    assert.ok(Math.abs(await width() - 354 * .9) < .05);
    await page.locator('[data-action="zoom-out"]').click();
    await page.getByRole('toolbar').getByRole('button', { name: 'Reset zoom to 100%' }).press('Enter');
    assert.equal(await zoomLabel.textContent(), '100%');
    await page.locator('[data-action="zoom-in"]').click();
    await saved(page); await page.reload();
    assert.equal(await zoomLabel.textContent(), '110%');
    assert.ok(Math.abs(await width() - 354 * .99) < .05);
    await page.getByRole('button', { name: 'New board', exact: true }).click();
    await page.getByLabel('Board name', { exact: true }).fill('Compact default');
    await page.getByRole('button', { name: 'Create board', exact: true }).click();
    assert.equal(await zoomLabel.textContent(), '100%');
    await page.getByRole('button', { name: 'Your first calculator', exact: true }).click();
    const fresh = await card(page).boundingBox();
    assert.ok(Math.abs(fresh.width - 354 * .9) < .05);
    assert.ok(Math.abs(fresh.x + fresh.width / 2 - centerX) <= 1, 'New calculators must stay centered');
    await context.close();
  });
  await check('desktop wheel preferences swap scrolling and pointer zoom and persist across reloads', async () => {
    const tall = newCard({ height: 260, rows: Array.from({ length: 20 }, () => newRow('+', '1')) });
    const { context, page } = await open({ cards: [tall] });
    const canvas = page.locator('#canvas'), content = card(page).locator('.card-content');
    const label = page.locator('.zoom-label'), world = page.locator('#board-world');
    const origin = () => world.evaluate(node => [node.offsetLeft * Number(node.style.zoom), node.offsetTop * Number(node.style.zoom)]);
    const bounds = await content.boundingBox();
    const point = { clientX: Math.round(bounds.x + 40), clientY: Math.round(bounds.y + 20) };
    const wheel = (target, init, count = 1) => target.evaluate((node, { props, count }) => {
      let allowed;
      for (let i = 0; i < count; i++) allowed = node.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ...props }));
      return allowed;
    }, { props: { ...point, ...init }, count });
    const options = page.getByRole('button', { name: 'Board options', exact: true });
    const preference = page.getByRole('checkbox', { name: 'Zoom with the scroll wheel' });
    await options.click();
    assert.equal(await preference.isChecked(), false);
    await page.keyboard.press('Escape');
    const initial = await origin();
    await wheel(canvas, { deltaY: 80 });
    assert.ok(Math.abs((await origin())[1] - initial[1] + 80) <= 1);
    assert.equal(await label.textContent(), '100%');
    await wheel(canvas, { deltaY: -80 });
    await wheel(content, { deltaY: 60 });
    assert.ok(await content.evaluate(node => node.scrollTop > 0));
    assert.deepEqual(await origin(), initial);
    await content.evaluate(node => { node.scrollTop = 0; });
    await wheel(canvas, { shiftKey: true, deltaY: 40 });
    assert.ok(Math.abs((await origin())[0] - initial[0] + 40) <= 1);
    await wheel(canvas, { deltaX: -40 });
    const defaultBefore = await card(page).boundingBox();
    await wheel(content, { ctrlKey: true, deltaY: -120 });
    assert.equal(await label.textContent(), '110%');
    const defaultAfter = await card(page).boundingBox();
    for (const [axis, anchor] of [['x', point.clientX], ['y', point.clientY]]) {
      assert.ok(Math.abs((anchor - defaultBefore[axis]) * 1.1 - (anchor - defaultAfter[axis])) < 1.5);
    }
    await wheel(content, { metaKey: true, deltaY: 120 });
    assert.equal(await label.textContent(), '100%');
    await options.click();
    await preference.press('Space');
    assert.equal(await preference.isChecked(), true);
    await page.keyboard.press('Escape');
    await saved(page);
    await page.reload();
    await options.click();
    assert.equal(await preference.isChecked(), true);
    await page.keyboard.press('Escape');
    const before = await card(page).boundingBox();
    await page.mouse.move(point.clientX, point.clientY);
    await page.mouse.wheel(0, -120);
    await page.waitForFunction(() => document.querySelector('.zoom-label').textContent === '110%');
    const after = await card(page).boundingBox();
    for (const [axis, anchor] of [['x', point.clientX], ['y', point.clientY]]) {
      assert.ok(Math.abs((anchor - before[axis]) * 1.1 - (anchor - after[axis])) < 1.5, 'Keep the point under the pointer fixed');
    }
    assert.equal(await content.evaluate(node => node.scrollTop), 0);
    await wheel(canvas, { deltaY: 1, deltaMode: 1 });
    assert.equal(await label.textContent(), '100%');
    await wheel(canvas, { deltaY: -1 });
    assert.equal(await label.textContent(), '110%');
    await wheel(canvas, { deltaY: -10 }, 4);
    assert.equal(await label.textContent(), '120%');
    const reset = page.getByRole('toolbar').getByRole('button', { name: 'Reset zoom to 100%' });
    await reset.click();
    const start = await origin();
    assert.equal(await wheel(canvas, { ctrlKey: true, deltaY: 120, deltaX: 30 }), false);
    let [x, y] = await origin();
    assert.equal(x, start[0]); assert.ok(Math.abs(y - start[1] + 120) <= 1);
    for (const deltas of [{ deltaY: 80 }, { deltaX: 80 }]) {
      await wheel(canvas, { shiftKey: true, ...deltas });
      const next = await origin();
      assert.ok(Math.abs(next[0] - x + 80) <= 1); assert.equal(next[1], y);
      x = next[0];
    }
    assert.equal(await label.textContent(), '100%');
    const panned = await origin();
    await wheel(content, { ctrlKey: true, deltaY: 80 });
    assert.ok(await content.evaluate(node => node.scrollTop > 0));
    assert.deepEqual(await origin(), panned);
    await content.evaluate(node => { node.scrollTop = node.scrollHeight; });
    await wheel(content, { ctrlKey: true, deltaY: 60 });
    assert.ok(Math.abs((await origin())[1] - y + 60) <= 1, 'At the bottom of a card the board scrolls');
    await wheel(canvas, { deltaY: 100 }, 12); assert.equal(await label.textContent(), '20%');
    await wheel(canvas, { deltaY: -100 }, 24); assert.equal(await label.textContent(), '200%');
    await reset.click();
    await options.click();
    await preference.uncheck();
    await page.keyboard.press('Escape');
    await saved(page);
    await page.reload();
    await options.click();
    assert.equal(await preference.isChecked(), false);
    await page.keyboard.press('Escape');
    await page.locator('[data-action="view-list"]').click();
    assert.equal(await wheel(content, { deltaY: 120 }), true, 'List view keeps ordinary native scrolling');
    await page.setViewportSize({ width: 360, height: 600 });
    await options.click();
    assert.equal(await preference.count(), 0);
    await page.keyboard.press('Escape');
    await wheel(content, { ctrlKey: true, deltaY: 120 });
    assert.ok(await canvas.evaluate(node => node.scrollTop > 0));
    assert.equal(await label.textContent(), '100%');
    await context.close();
  });
  await check('columns, links and readable menus fit narrow Portuguese layouts and print', async () => {
    const { context, page } = await open({ width: 360 });
    await page.locator('[data-action="language-menu"]').click(); await page.locator('[data-language="pt-BR"]').click();
    await card(page, 1).locator('[data-action="link-total"]').click();
    await page.locator('#mention-picker [role="option"]').first().click();
    assert.equal(await total(page, 1), '100');
    await card(page, 1).locator('.column-resizer').focus(); await page.keyboard.press('End');
    for (const theme of ['latte', 'frappe', 'macchiato', 'mocha']) {
      await page.locator('[data-action="theme-menu"]').click(); await page.locator(`[data-theme-id="${theme}"]`).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await page.locator('.calculator').evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth)), true);
    }
    await card(page, 1).locator('.currency-select').click();
    assert.equal(await page.locator('#popover').evaluate(node => { const r = node.getBoundingClientRect(); return r.x >= 0 && r.right <= innerWidth && r.y >= 0 && r.bottom <= innerHeight; }), true);
    if (engine === 'chromium') await page.screenshot({ path: '.qa/controls-mobile.png' });
    await page.keyboard.press('Escape');
    await page.emulateMedia({ media: 'print' });
    assert.equal(await total(page, 1), '100');
    assert.equal(await page.locator('.canvas-controls').isVisible(), false);
    await context.close();
  });
  await check('the divider measures linked and typed expressions, including wrapping on narrow cards', async () => {
    const source = newCard({ title: 'Freelance\tincome', x: 780 });
    const { context, page } = await open({ zoom: .8, cards: [newCard({ width: 710 }), source] });
    const input = card(page).locator('.expression-input').first();
    const divider = card(page).locator('.column-resizer');
    await input.fill('@free'); await input.press('Enter');
    assert.equal(await input.inputValue(), '@[Freelance\tincome]');
    async function measured(field) {
      return field.evaluate(node => {
        const sample = document.createElement('span');
        const style = getComputedStyle(node);
        Object.assign(sample.style, { fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight,
          letterSpacing: style.letterSpacing, whiteSpace: 'pre', position: 'absolute', width: 'max-content', visibility: 'hidden' });
        sample.textContent = node.value;
        node.parentNode.append(sample);
        const text = sample.getBoundingClientRect().width;
        sample.remove();
        return { text, width: node.getBoundingClientRect().width };
      });
    }
    const initial = await divider.boundingBox();
    await page.mouse.move(initial.x + initial.width / 2, initial.y + initial.height / 2);
    await page.mouse.down(); await page.mouse.move(initial.x - 260, initial.y); await page.mouse.up();
    const linked = await measured(input);
    assert.ok(linked.width >= linked.text - .5 && linked.width < linked.text + 6, JSON.stringify(linked));
    const second = card(page).locator('.expression-input').last();
    await second.fill('1234567890 + 9876543210');
    await divider.press('Home');
    const typed = await measured(second);
    assert.ok(typed.width >= typed.text - .5 && typed.width < typed.text + 6, JSON.stringify(typed));
    await saved(page); await page.reload();
    assert.equal(await input.inputValue(), '@[Freelance\tincome]');
    await page.setViewportSize({ width: 360, height: 820 });
    await page.waitForFunction(() => [...document.querySelectorAll('.expression-input')].every(node =>
      node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1));
    assert.ok(await second.evaluate(node => node.clientHeight > 35));
    await second.fill('1'); await input.fill('3'); await divider.press('Home');
    for (const [language, heading] of [['en', 'EXPRESSION'], ['pt-BR', 'EXPRESSÃO']]) {
      await page.locator('[data-action="language-menu"]').click();
      await page.locator(`[data-language="${language}"]`).click();
      await divider.press('Home');
      const label = card(page).locator('.column-labels > span').nth(1);
      assert.equal(await label.textContent(), heading);
      const fits = await label.evaluate(node => {
        const range = new Range();
        range.selectNodeContents(node);
        const text = range.getBoundingClientRect(), cell = node.getBoundingClientRect();
        return text.left >= cell.left - .5 && text.right <= cell.right + .5 && cell.width < text.width + 8;
      });
      assert.ok(fits, heading);
    }
    await context.close();
  });
  await check('double-clicking the corner fits contents, keeps position and supports undo and keyboard use', async () => {
    const source = newCard({ title: 'Projected sales after discounts', x: 800 });
    const scenario = newCard({ width: 300, height: 250, x: 25, y: 30,
      rows: [newRow('=', '@[Projected sales after discounts]', 'Sales per month'), newRow('+', '4', 'Rounding')] });
    const { context, page } = await open({ zoom: 1.2, cards: [scenario, source] });
    const target = card(page), handle = target.locator('.resize-handle');
    await handle.dblclick(); await saved(page);
    const fitted = (await stored(page)).boards[0].cards[0];
    assert.ok(fitted.width > 300 && fitted.width <= 1000);
    assert.deepEqual([fitted.height, fitted.x, fitted.y], [null, 25, 30]);
    assert.ok(await target.locator('.card-content').evaluate(n => n.scrollHeight <= n.clientHeight + 1));
    assert.ok(await target.locator('.expression-input').first().evaluate(n => n.clientHeight < 35 && n.scrollWidth <= n.clientWidth + 1));
    await handle.press('Enter'); await saved(page);
    assert.equal((await stored(page)).boards[0].cards[0].width, fitted.width);
    await handle.press('Control+z');
    assert.deepEqual(await target.evaluate(n => [n.offsetWidth, n.offsetHeight]), [300, 250]);
    await handle.press('Enter'); await saved(page); await page.reload();
    assert.equal(await target.evaluate(n => n.offsetWidth), fitted.width);
    await target.locator('.expression-input').first().fill('1');
    await handle.dblclick();
    assert.ok(await target.evaluate(n => n.offsetWidth) < fitted.width);
    await context.close();
  });
  await check('reordering keeps operators, annotations and links together, updates dependents and supports touch', async () => {
    const source = newCard({ title: 'Base', x: 420, rows: [newRow('=', '5')] });
    const link = newRow('+', '@[Base]', 'Allowance');
    link.references = { '@[Base]': source.id };
    const scenario = newCard({ title: 'Scenario', rows: [newRow('=', '10', 'Starting amount'), link, newRow('*', '2', 'Double')] });
    const follower = newCard({ title: 'Next', x: 810, rows: [newRow('=', '@[Scenario] + 1')] });
    const { context, page } = await open({ hasTouch: true, cards: [scenario, source, follower] });
    const rows = card(page).locator('.calculation-row');
    async function dragLast(cancel, touch = false) {
      const grip = await rows.last().locator('.row-options').boundingBox();
      const beforeSecond = await rows.nth(1).boundingBox();
      const x = grip.x + grip.width / 2, y = grip.y + grip.height / 2, dropY = beforeSecond.y + 2;
      if (touch && engine === 'chromium') {
        const session = await context.newCDPSession(page);
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: dropY }] });
        assert.equal(await card(page).locator('.drop-before').count(), 1);
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await session.detach();
        return;
      }
      await page.mouse.move(x, y); await page.mouse.down();
      await page.mouse.move(x, dropY, { steps: 5 });
      assert.equal(await card(page).locator('.drop-before').count(), 1);
      if (cancel) await page.keyboard.press('Escape');
      await page.mouse.up();
    }
    assert.equal(await total(page), '30');
    await dragLast(true); assert.equal(await total(page), '30');
    await dragLast(false); assert.equal(await total(page), '25'); assert.equal(await total(page, 2), '26');
    await saved(page);
    const reordered = (await stored(page)).boards[0].cards[0].rows;
    assert.deepEqual(reordered, [scenario.rows[0], scenario.rows[2], link]);
    await page.keyboard.press('Control+z'); assert.equal(await total(page), '30');
    await page.keyboard.press('Control+y'); assert.equal(await total(page), '25');
    await saved(page); await page.reload();
    await rows.last().locator('.row-options').press('ArrowUp');
    assert.equal(await total(page), '30');
    assert.equal(await rows.nth(1).locator('.row-options').evaluate(n => n === document.activeElement), true);
    await page.setViewportSize({ width: 360, height: 820 });
    await rows.last().locator('.row-options').tap();
    const moves = page.getByRole('group', { name: 'Reorder line' });
    const lineMenu = page.getByRole('dialog', { name: 'Line options', exact: true });
    assert.equal(await lineMenu.getByRole('separator').isVisible(), true);
    assert.equal(await lineMenu.locator('[data-action="delete-row"] + [role="separator"] + .line-moves:last-child').isVisible(), true);
    assert.deepEqual(await moves.locator('.option-label').allTextContents(), ['Top', 'Up', 'Down', 'Bottom']);
    assert.ok(await moves.locator('button').evaluateAll(buttons => buttons.every(button => button.offsetTop === buttons[0].offsetTop && button.offsetWidth >= 44 && button.offsetHeight >= 44)));
    const top = page.getByRole('button', { name: 'Move line to top' });
    const bottom = page.getByRole('button', { name: 'Move line to bottom' });
    const up = page.getByRole('button', { name: 'Move line up' });
    const down = page.getByRole('button', { name: 'Move line down' });
    assert.equal(await down.isDisabled(), true);
    assert.equal(await bottom.isDisabled(), true);
    await top.tap();
    assert.equal(await rows.first().getAttribute('data-row'), scenario.rows[2].id);
    assert.equal(await total(page, 2), '16');
    await rows.first().locator('.row-options').press('Enter');
    assert.equal(await top.isDisabled(), true);
    assert.equal(await up.isDisabled(), true);
    await down.press('ArrowRight');
    assert.equal(await bottom.evaluate(node => node === document.activeElement), true);
    await page.keyboard.press('Enter');
    assert.equal(await rows.last().getAttribute('data-row'), scenario.rows[2].id);
    assert.equal(await total(page, 2), '31');
    await page.keyboard.press('Control+z'); assert.equal(await total(page, 2), '16');
    await page.keyboard.press('Control+y'); assert.equal(await total(page, 2), '31');
    await rows.last().locator('.row-options').tap();
    await up.tap();
    assert.equal(await total(page), '25'); assert.equal(await total(page, 2), '26');
    assert.equal(await rows.nth(1).locator('.row-options').evaluate(n => n === document.activeElement), true);
    await rows.nth(1).locator('.row-options').tap();
    await down.tap();
    assert.equal(await total(page), '30');
    await rows.first().locator('.row-options').press('Enter');
    assert.equal(await up.isDisabled(), true);
    await page.keyboard.press('ArrowDown');
    assert.equal(await lineMenu.getByRole('button', { name: 'Delete line' }).evaluate(n => n === document.activeElement), true);
    await page.keyboard.press('ArrowDown');
    assert.equal(await down.evaluate(n => n === document.activeElement), true);
    await page.keyboard.press('Escape');
    await dragLast(false, true);
    await rows.nth(1).locator('.row-options').tap();
    await down.press('Enter');
    assert.equal(await total(page, 2), '31');
    await page.keyboard.press('Control+z');
    assert.equal(await total(page, 2), '26');
    await saved(page); await page.reload();
    assert.deepEqual((await stored(page)).boards[0].cards[0].rows, reordered);
    await context.close();
  });
  await check('drag handles scroll a short card to the last line and cancel drops outside it', async () => {
    const first = newRow('=', '10');
    const scenario = newCard({ height: 350, rows: [first, ...Array.from({ length: 12 }, () => newRow('+', '1'))] });
    const { page, context } = await open({ zoom: .8, cards: [scenario] });
    const rows = card(page).locator('.calculation-row'), content = card(page).locator('.card-content');
    const grip = await rows.first().locator('.row-options').boundingBox();
    const area = await content.boundingBox();
    const x = grip.x + grip.width / 2, y = grip.y + grip.height / 2, bottom = area.y + area.height - 3;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(area.x + area.width + 50, bottom, { steps: 4 }); await page.mouse.up();
    assert.equal(await rows.first().getAttribute('data-row'), first.id);
    assert.equal(await total(page), '22');
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x, bottom, { steps: 4 });
    await page.waitForFunction(() => { const el = document.querySelector('.card-content'); return el.scrollTop + el.clientHeight >= el.scrollHeight - 2; });
    assert.equal(await rows.last().evaluate(row => row.classList.contains('drop-after')), true);
    await page.mouse.up();
    assert.equal(await rows.last().getAttribute('data-row'), first.id);
    assert.equal(await total(page), '10');
    await page.keyboard.press('Control+z');
    assert.equal(await rows.first().getAttribute('data-row'), first.id);
    assert.equal(await total(page), '22');
    await context.close();
  });
  await check('line options exclude and restore calculations, persist, and work on the only line', async () => {
    const source = newCard({ title: 'Source', rows: [newRow('=', '10'), newRow('+', '5', 'Optional')] });
    const linked = newCard({ title: 'Linked', x: 390, rows: [newRow('=', '@[Source] * 2')] });
    const { page, context } = await open({ cards: [source, linked] });
    const rows = card(page).locator('.calculation-row');
    const options = rows.last().locator('.row-options');
    const action = async (button, name) => {
      await button.click();
      await page.getByRole('button', { name, exact: true }).click();
    };
    await action(options, 'Exclude from total');
    assert.deepEqual([await total(page), await total(page, 1)], ['10', '20']);
    assert.equal(await rows.last().locator('.expression-input').evaluate(n => getComputedStyle(n).textDecorationLine), 'line-through');
    await options.press('Control+z');
    assert.equal(await total(page, 1), '30');
    await page.keyboard.press('Control+y');
    await saved(page); await page.reload();
    assert.equal(await rows.last().locator('.annotation-input').inputValue(), 'Optional');
    assert.equal(await total(page, 1), '20');
    await rows.last().locator('.expression-input').fill('1/0');
    assert.equal(await total(page, 1), '20');
    await action(options, 'Include in total');
    assert.equal(await total(page), 'Check a line');
    await action(options, 'Delete line');
    assert.equal(await rows.count(), 1);
    await page.locator('[data-action="language-menu"]').click();
    await page.locator('[data-language="pt-BR"]').click();
    await page.getByRole('button', { name: 'Opções da linha 1', exact: true }).first().click();
    assert.deepEqual(await page.getByRole('group', { name: 'Reordenar linha' }).locator('.option-label').allTextContents(), ['Início', 'Subir', 'Descer', 'Fim']);
    assert.equal(await page.getByRole('button', { name: 'Mover linha para o início' }).isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Mover linha para cima' }).isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Mover linha para baixo' }).isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Mover linha para o fim' }).isDisabled(), true);
    await page.getByRole('button', { name: 'Desconsiderar no total' }).click();
    assert.deepEqual([await total(page), await total(page, 1)], ['0', '0']);
    await action(options, 'Incluir no total');
    assert.equal(await total(page, 1), '20');
    await context.close();
  });
  await check('pasting numbers follows board separators and supports native undo inside an expression', async () => {
    const { page, context } = await open();
    const input = card(page, 1).locator('.expression-input');
    const paste = (field, text) => field.evaluate((node, value) => {
      node.focus();
      const clipboard = new DataTransfer();
      clipboard.setData('text/plain', value);
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: clipboard });
      // Synthetic clipboard events have no default action. Emulate ordinary insertion if unhandled.
      if (node.dispatchEvent(event)) document.execCommand('insertText', false, value);
    }, text);
    for (const [locale, number] of [['en-US', '1,234,567.500'], ['pt-BR', '1.234.567,500']]) {
      if (locale === 'pt-BR') await format(page, locale);
      await input.fill('@[Base] + 4');
      await input.evaluate(node => node.setSelectionRange(node.value.length - 1, node.value.length));
      await paste(input, '1234567.500');
      assert.equal(await input.inputValue(), '@[Base] + ' + number);
      assert.equal(await total(page, 1), locale === 'pt-BR' ? '1.234.667,5' : '1,234,667.5');
      await input.press('Control+z');
      assert.equal(await input.inputValue(), '@[Base] + 4');
      await input.press('Control+Shift+z');
      assert.equal(await input.inputValue(), '@[Base] + ' + number);
      const decimal = locale === 'pt-BR' ? ',' : '.';
      const separator = locale === 'pt-BR' ? '.' : ',';
      await input.fill('1234' + decimal + '50');
      await input.evaluate(n => n.setSelectionRange(2, 2));
      await paste(input, '567');
      assert.equal(await input.inputValue(), '1' + separator + '256' + separator + '734' + decimal + '50');
      assert.equal(await input.evaluate(n => n.selectionStart), 7);
      await input.press('Control+z');
      assert.equal(await input.inputValue(), '1234' + decimal + '50');
      await input.fill('0' + decimal); await paste(input, '12345');
      assert.equal(await input.inputValue(), '0' + decimal + '12345');
      await input.fill('1e-'); await paste(input, '1234');
      assert.equal(await input.inputValue(), '1e-1234');
      await input.fill('@[Budget ]'); await input.evaluate(n => n.setSelectionRange(9, 9));
      await paste(input, '12345'); assert.equal(await input.inputValue(), '@[Budget 12345]');
      const note = card(page, 1).locator('.annotation-input');
      await note.fill('ID-'); await paste(note, '12345');
      assert.equal(await note.inputValue(), 'ID-12345');
    }
    await context.close();
  });
  await check('save icons crossfade through saving, failure and recovery and respect reduced motion', async () => {
    const { page, context } = await open();
    const status = page.locator('#save-status');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(key => {
      window.saveTransitions = [];
      document.querySelector('.save-symbols').addEventListener('transitionstart', event => {
        if (event.propertyName === 'opacity') window.saveTransitions.push(event.target.dataset.icon);
      });
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(name, value) {
        if (name === key) throw new DOMException('Storage full', 'QuotaExceededError');
        return write.call(this, name, value);
      };
      window.allowWrites = () => { Storage.prototype.setItem = write; };
    }, STORAGE_KEY);
    await page.locator('#board-description').fill('Changed');
    await page.waitForFunction(() => document.querySelector('#save-status').dataset.phase === 'warning');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.save-symbols [data-icon="alert"]')).opacity === '1');
    assert.match(await status.getAttribute('title'), /Not saved/);
    await page.evaluate(() => window.allowWrites());
    await page.locator('#board-description').fill('Recovered');
    await saved(page);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.save-symbols [data-icon="check-circle"]')).opacity === '1');
    assert.deepEqual([...new Set(await page.evaluate(() => window.saveTransitions))].sort(), ['alert', 'check-circle', 'clock']);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await status.locator('[data-icon="clock"]').evaluate(n => parseFloat(getComputedStyle(n).transitionDuration)), 0);
    await context.close();
  });
  await check('save icons, their bilingual help, centered branding and theme-style menus are consistent', async () => {
    const { context, page } = await open();
    const status = page.locator('#save-status');
    await page.locator('#board-description').fill('Updated');
    assert.equal(await status.getAttribute('data-phase'), 'saving');
    assert.equal(await status.getAttribute('title'), 'Saving…');
    await saved(page);
    assert.equal(await status.getAttribute('data-phase'), 'saved');
    assert.ok((await status.locator('#save-message').boundingBox()).width <= 1);
    const mark = await page.locator('.brand-mark').boundingBox();
    const name = await page.locator('.brand > span').last().boundingBox();
    const sidebar = await page.locator('#sidebar').boundingBox();
    assert.ok(Math.abs((mark.x + name.x + name.width) / 2 - sidebar.x - sidebar.width / 2) < 2);
    const menuStyle = () => page.locator('#popover .menu-option').first().evaluate(n => {
      const s = getComputedStyle(n); return [s.padding, s.borderRadius, s.gap];
    });
    await page.locator('[data-action="theme-menu"]').click();
    const themeStyle = await menuStyle();
    await page.keyboard.press('Escape');
    for (const control of ['language-menu', 'input-format', 'export-menu', 'board-menu', 'currency-menu', 'operator-menu', 'line-menu', 'conversion-menu']) {
      await page.locator(`[data-action="${control}"]`).first().click();
      assert.deepEqual(await menuStyle(), themeStyle);
      assert.equal(await page.locator('#popover button:not(.menu-option)').count(), 0);
      await page.keyboard.press('Escape');
    }
    await page.locator('.help-button').click();
    assert.equal(await page.locator('.help-topic[open]').count(), 1);
    await page.locator('summary').filter({ hasText: 'Saving and backups' }).press('Enter');
    assert.equal(await page.locator('.save-legend').isVisible(), true);
    assert.equal(await page.locator('#dialog .save-legend li').count(), 3);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.help-button svg').count(), 1);
    assert.equal(await page.locator('.help-button kbd').count(), 0);
    await page.locator('[data-action="language-menu"]').click();
    await page.locator('[data-language="pt-BR"]').click();
    assert.equal(await status.getAttribute('title'), 'Tudo salvo');
    await page.locator('.help-button').click();
    await page.locator('summary').filter({ hasText: 'Salvamento e cópias de segurança' }).click();
    assert.match(await page.locator('.save-legend').textContent(), /salvando suas alterações/);
    await context.close();
  });
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
