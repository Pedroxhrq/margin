import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import * as playwright from 'playwright';
import { initialWorkspace, newBoard, newCard, newRow, STORAGE_KEY } from '../model.mjs';
import { pasteText } from './controls.mjs';

const engine = process.env.MARGIN_BROWSER || 'chromium';
const url = process.env.MARGIN_TEST_URL || 'http://127.0.0.1:4173/';
const browser = await playwright[engine].launch();
const errors = [];
await mkdir('.qa', { recursive: true });
async function open(workspace = initialWorkspace(), options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', ...options });
  await context.addInitScript(({ workspace, key }) => { if (location.protocol.startsWith('http') && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(workspace)); }, { workspace, key: STORAGE_KEY });
  context.on('page', page => {
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => errors.push(error.message));
  });
  const page = await context.newPage();
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}
const card = page => page.locator('.calculator').first();
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
async function waitSaved(page) { await page.waitForFunction(() => document.querySelector('#save-status').textContent.includes('All changes saved')); }
async function check(name, test) {
  if (process.env.MARGIN_CHECK_FILTER && !name.includes(process.env.MARGIN_CHECK_FILTER)) return;
  await test(); console.log(`PASS [${engine}] ${name}`);
}
async function selectFormat(page, locale) {
  await page.locator('[data-action="input-format"]').click();
  await page.locator(`[data-action="set-input-format"][data-locale="${locale}"]`).click();
}
async function checkBoardActions(page, { name = 'New calculator', iconOnly = false } = {}) {
  const add = page.getByRole('button', { name, exact: true });
  assert.equal(await add.count(), 1);
  assert.equal(await add.locator('[data-icon="plus"] svg').isVisible(), true);
  assert.equal(await add.locator('[data-i18n="New calculator"]').isVisible(), !iconOnly);
  const [addBox, menuBox, formatBox] = await Promise.all([
    add.boundingBox(),
    page.locator('[data-action="board-menu"]').boundingBox(),
    page.locator('.input-format-button').boundingBox(),
  ]);
  assert.equal(addBox.height, formatBox.height);
  assert.equal(menuBox.height, formatBox.height);
  assert.equal(menuBox.width, formatBox.height);
  assert.ok(Math.abs(menuBox.y - formatBox.y) < 1);
  if (iconOnly) {
    assert.equal(addBox.width, formatBox.height);
    assert.ok(Math.abs(addBox.y - menuBox.y) < 1);
    const gap = menuBox.x - (addBox.x + addBox.width);
    assert.ok(gap >= 12, `Mobile board actions are only ${gap}px apart`);
  }
}
async function importFile(page, buffer, restore = false) {
  if (restore) {
    await page.locator('[data-action="export-menu"]').click();
    const chooser = page.waitForEvent('filechooser');
    await page.locator('[data-action="restore-backup"]').click();
    await (await chooser).setFiles({ name: 'margin-backup.json', mimeType: 'application/json', buffer });
  } else await page.locator('#import-file').setInputFiles({ name: 'margin-backup.json', mimeType: 'application/json', buffer });
}
async function blockWorkspaceWrites(page) {
  await page.evaluate(key => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Storage full', 'QuotaExceededError');
      return write.call(this, name, value);
    };
    window.allowWrites = () => { Storage.prototype.setItem = write; };
  }, STORAGE_KEY);
}
try {
  await check('number syntax converts safely, stays independent of language, and preserves full precision', async () => {
    const workspace = initialWorkspace();
    workspace.boards[0].cards = [newCard({ rows: [newRow('=', '1,234.56')] })];
    const { context, page } = await open(workspace);
    await selectFormat(page, 'pt-BR');
    assert.equal(await card(page).locator('.expression-input').inputValue(), '1.234,56');
    assert.equal(await card(page).locator('.total-value').textContent(), '1.234,56');
    await card(page).locator('.expression-input').fill('1.234');
    assert.equal(await card(page).locator('.total-value').textContent(), '1.234');
    await page.locator('[data-action="language-menu"]').click();
    await page.locator('[data-action="set-language"][data-language="pt-BR"]').click();
    assert.equal(await card(page).locator('.expression-input').inputValue(), '1.234');
    assert.equal(await card(page).locator('.total-value').textContent(), '1.234');
    await card(page).locator('.expression-input').fill('123456789012345');
    assert.equal(await card(page).locator('.total-value').textContent(), '123.456.789.012.345');
    assert.match(await card(page).locator('.total-value').getAttribute('title'), /123456789012345$/);
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.copiedTotal = value; } } }));
    await card(page).locator('.copy-total').click();
    assert.equal(await page.evaluate(() => window.copiedTotal), '123456789012345');
    await card(page).locator('.expression-input').fill('1,5 +');
    await selectFormat(page, 'en-US');
    assert.equal(await card(page).locator('.expression-input').inputValue(), '1.5 +');
    assert.match(await page.locator('#toast').textContent(), /Formato.*alterado/);
    assert.equal(await page.locator('#copy-toast').isVisible(), false);
    await page.locator('#board-title').fill('');
    assert.equal(await page.locator('#breadcrumb-title').textContent(), 'Quadro sem título');
    await context.close();
  });

  await check('copied decimal totals paste into the same board through every clipboard path', async () => {
    const workspace = initialWorkspace();
    const board = workspace.boards[0];
    board.inputLocale = 'pt-BR';
    board.cards = [newCard({ rows: [newRow('=', '1,234')] }), newCard({ x: 380, rows: [newRow('=', '')] })];
    const { context, page } = await open(workspace);
    const copy = card(page).locator('.copy-total');
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async number => { window.copied = number; } } }));
    const notice = page.locator('#copy-toast');
    const toolbar = page.locator('.canvas-controls');
    const centerX = box => box.x + box.width / 2;
    async function checkCopyPlacement(controlsVisible) {
      const controls = await toolbar.boundingBox();
      assert.equal(Boolean(controls), controlsVisible);
      await copy.click();
      await notice.waitFor();
      const message = await notice.boundingBox();
      if (controls) {
        assert.deepEqual(await toolbar.boundingBox(), controls, 'Copying must leave the toolbar in place');
        const gap = controls.y - (message.y + message.height);
        assert.ok(gap >= 4 && gap <= 16, 'Copy feedback must sit directly above the toolbar');
        assert.ok(Math.abs(centerX(message) - centerX(controls)) <= 1, 'Copy feedback must be centered on the toolbar');
      } else {
        const { width, height } = page.viewportSize();
        const gap = height - (message.y + message.height);
        assert.ok(gap >= 8 && gap <= 32, 'Copy feedback must sit near the bottom when the toolbar is hidden');
        assert.ok(Math.abs(centerX(message) - width / 2) <= 1, 'Copy feedback must be centered on the screen when the toolbar is hidden');
      }
    }
    for (const width of [1440, 761, 760, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await checkCopyPlacement(width > 760);
    }
    await page.setViewportSize({ width: 1440, height: 720 });
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await checkCopyPlacement(true);
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await page.locator('[data-action="view-list"]').click();
    await checkCopyPlacement(false);
    await page.locator('[data-action="view-canvas"]').click();
    assert.equal(await page.evaluate(() => window.copied), '1,2340');
    assert.equal(await notice.textContent(), '1,234 copied.');
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    assert.equal(await page.locator('.zoom-label').textContent(), '110%');
    const destination = page.locator('.calculator').nth(1);
    await pasteText(destination.locator('.expression-input'), await page.evaluate(() => window.copied));
    assert.equal(await destination.locator('.expression-input').inputValue(), '1,2340');
    assert.equal(await destination.locator('.total-value').textContent(), '1,234');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      document.execCommand = () => { window.legacyCopy = document.activeElement.value; return true; };
    });
    await copy.click();
    assert.equal(await page.evaluate(() => window.legacyCopy), '1,2340');
    await page.evaluate(() => { document.execCommand = () => false; });
    await copy.click();
    assert.equal(await page.getByLabel('Total to copy').inputValue(), '1,2340');
    await context.close();
  });

  await check('copy confirmation reverses its entrance, refreshes during dismissal, and respects reduced motion', async () => {
    const { context, page } = await open(undefined, { reducedMotion: 'no-preference' });
    await page.clock.install();
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }));
    const buttons = page.locator('.copy-total');
    const notice = page.locator('#copy-toast');
    await buttons.first().click();
    const entrance = await notice.evaluateHandle(node => node.getAnimations()[0]);
    assert.equal(await entrance.evaluate(async motion => { await motion.finished; return motion.playbackRate; }), 1);

    await page.clock.fastForward(4200);
    assert.equal(await entrance.evaluate(async motion => { await motion.ready; return motion.playbackRate; }), -1);
    await buttons.nth(1).dispatchEvent('click');
    assert.equal(await notice.textContent(), '$760.00 copied.');
    assert.equal(await entrance.evaluate(async motion => { await motion.finished; return motion.playbackRate; }), 1);
    assert.equal(await notice.isVisible(), true);
    await page.clock.fastForward(4200);
    await notice.waitFor({ state: 'hidden' });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await buttons.first().click();
    assert.equal(await notice.evaluate(node => node.getAnimations().length), 0);
    await page.clock.fastForward(4200);
    assert.equal(await notice.isHidden(), true);
    await context.close();
  });

  await check('copied decimals retain their value across boards with opposite separators', async () => {
    const boards = [newBoard('Period'), newBoard('Comma', '', 'pt-BR')];
    boards[0].cards = [newCard({ rows: [newRow('=', '1.234')] })];
    boards[1].cards = [newCard({ rows: [newRow('=', '0')] })];
    const { context, page } = await open({ version: 1, activeBoardId: boards[0].id, boards });
    const input = card(page).locator('.expression-input');
    if (engine === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    else await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.copied = value; } } }));
    for (const [destination, displayed, pasted, sum] of [[1, '1.234', '1,2340', '9,234'], [0, '1,234', '1.2340', '9.234']]) {
      await card(page).locator('.copy-total').click();
      await page.waitForFunction(value => document.querySelector('#copy-toast').textContent === value + ' copied.', displayed);
      const clipboard = await page.evaluate(native => native ? navigator.clipboard.readText() : window.copied, engine === 'chromium');
      assert.equal(clipboard, displayed + '0');
      await page.locator('.board-nav').nth(destination).click();
      await input.fill('8 + 0');
      await input.evaluate(node => node.setSelectionRange(4, 5));
      if (engine === 'chromium') await input.press('Control+v');
      else await pasteText(input, clipboard);
      assert.equal(await input.inputValue(), `8 + ${pasted}`);
      assert.equal(await card(page).locator('.total-value').textContent(), sum);
      await input.press('Control+z');
      assert.equal(await input.inputValue(), '8 + 0');
      await input.fill(pasted);
    }
    await context.close();
  });

  await check('idle tabs follow saved edits and cannot overwrite them on navigation', async () => {
    const { context, page } = await open();
    const second = await context.newPage(); await second.goto(url);
    await page.locator('#board-description').fill('The newest saved description');
    await waitSaved(page);
    await second.waitForFunction(() => document.querySelector('#board-description').value === 'The newest saved description');
    await second.goto('about:blank');
    assert.equal((await stored(page)).boards[0].description, 'The newest saved description');
    assert.equal(await page.locator('#sync-notice').isVisible(), false);
    await context.close();
  });

  await check('simultaneous edits pause safely and Keep both preserves both versions', async () => {
    const { context, page } = await open();
    const second = await context.newPage(); await second.goto(url);
    // Hold the write lock until both tabs have pending changes.
    await page.evaluate(key => { window.writeGate = navigator.locks.request(`${key}.write`, () => new Promise(resolve => { window.releaseWriteGate = resolve; })); }, STORAGE_KEY);
    await page.waitForFunction(() => Boolean(window.releaseWriteGate));
    await page.locator('#board-description').fill('Version from A');
    await second.locator('#board-description').fill('Version from B');
    await page.waitForTimeout(450);
    await page.evaluate(() => window.releaseWriteGate());
    await page.waitForFunction(key => ['Version from A', 'Version from B'].includes(JSON.parse(localStorage.getItem(key)).boards[0].description), STORAGE_KEY);
    const winner = (await stored(page)).boards[0].description;
    const losing = winner === 'Version from A' ? second : page;
    await losing.locator('#sync-notice').waitFor();
    assert.equal(await losing.locator('#board-description').inputValue(), winner === 'Version from A' ? 'Version from B' : 'Version from A');
    await losing.locator('[data-action="review-storage"]').click();
    await blockWorkspaceWrites(losing);
    await losing.locator('[data-action="keep-both"]').click();
    await losing.waitForFunction(() => document.querySelector('#save-status').dataset.phase === 'warning' && document.querySelector('#toast').textContent.includes('storage is unavailable'));
    assert.equal((await stored(losing)).boards.length, 1);
    assert.equal(await losing.locator('#board-description').inputValue(), winner === 'Version from A' ? 'Version from B' : 'Version from A');
    assert.equal(await losing.locator('#sync-notice').isVisible(), true);
    await losing.evaluate(() => window.allowWrites());
    await losing.locator('[data-action="keep-both"]').click();
    await losing.waitForFunction(key => JSON.parse(localStorage.getItem(key)).boards.length === 2, STORAGE_KEY);
    assert.deepEqual((await stored(losing)).boards.map(board => board.description).sort(), ['Version from A', 'Version from B']);
    assert.equal(await losing.locator('#sync-notice').isVisible(), false);
    await context.close();
  });

  await check('tabs remember separate boards, accept updates while focused, and save independent edits', async () => {
    const workspace = initialWorkspace();
    workspace.boards.push(newBoard('Travel'));
    const { context, page } = await open(workspace);
    const second = await context.newPage(); await second.goto(url);
    const focused = card(page).locator('.expression-input').first();
    await focused.focus();
    await focused.evaluate(node => node.setSelectionRange(1, 2));
    await second.locator('#board-description').fill('Updated in another tab');
    await waitSaved(second);
    await page.waitForFunction(() => document.querySelector('#board-description').value === 'Updated in another tab');
    assert.deepEqual(await focused.evaluate(node => [node === document.activeElement, node.selectionStart, node.selectionEnd]), [true, 1, 2]);
    const beforeNavigation = await stored(second);
    await second.locator('.board-nav').nth(1).click(); await waitSaved(second);
    assert.deepEqual(await stored(second), beforeNavigation);
    assert.equal(await page.locator('#board-title').inputValue(), 'My scratchpad');
    await second.reload();
    assert.equal(await second.locator('#board-title').inputValue(), 'Travel');
    await page.evaluate(key => { navigator.locks.request(key + '.write', () => new Promise(resolve => { window.unlock = resolve; })); }, STORAGE_KEY);
    await page.waitForFunction(() => Boolean(window.unlock));
    await page.locator('#board-description').fill('Monthly plans');
    await second.locator('#board-description').fill('Travel plans');
    await page.evaluate(() => window.unlock());
    await page.waitForFunction(key => {
      const { boards } = JSON.parse(localStorage.getItem(key));
      return boards[0].description === 'Monthly plans' && boards[1].description === 'Travel plans';
    }, STORAGE_KEY);
    for (const tab of [page, second]) assert.equal(await tab.locator('#sync-notice').isVisible(), false);
    assert.equal(await page.locator('#board-title').inputValue(), 'My scratchpad');
    assert.equal(await second.locator('#board-title').inputValue(), 'Travel');
    await context.close();
  });

  await check('an independent tab save preserves local undo and redo without reverting its board', async () => {
    const boards = [newBoard('Budget'), newBoard('Trip')];
    boards[0].cards = [newCard({ rows: [newRow('=', '10')] })];
    const { context, page } = await open({ version: 1, activeBoardId: boards[0].id, boards });
    const second = await context.newPage(); await second.goto(url);
    await second.locator('.board-nav').nth(1).click();
    const input = card(page).locator('.expression-input');
    await input.fill('25');
    await waitSaved(page);
    async function renameTrip(name) {
      await second.locator('#board-title').fill(name);
      await page.waitForFunction(expected => document.querySelectorAll('.board-nav-name')[1].textContent === expected, name);
    }
    await renameTrip('Trip in April');
    await input.press('End'); await input.pressSequentially('0');
    await input.press('Escape');
    await page.keyboard.press('Control+z');
    assert.equal(await input.inputValue(), '10');
    await waitSaved(page);
    assert.equal((await stored(page)).boards[1].title, 'Trip in April');
    await renameTrip('Trip in May');
    await page.keyboard.press('Control+y');
    assert.equal(await input.inputValue(), '250');
    await waitSaved(page);
    const result = await stored(page);
    assert.equal(result.boards[0].cards[0].rows[0].expression, '250');
    assert.equal(result.boards[1].title, 'Trip in May');
    assert.equal(await second.locator('#board-title').inputValue(), 'Trip in May');
    assert.equal(await page.locator('#sync-notice').isVisible(), false);
    await context.close();
  });

  await check('a reload before debounce preserves a recoverable private draft', async () => {
    const { context, page } = await open();
    // Preserve a pending edit before the normal debounce publishes it.
    await page.evaluate(() => {
      const input = document.querySelector('#board-description');
      input.value = 'Recover this exact edit';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      window.dispatchEvent(new PageTransitionEvent('pagehide'));
    });
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#board-description')?.value === 'Recover this exact edit' || !document.querySelector('#sync-notice')?.hidden);
    if (await page.locator('#board-description').inputValue() !== 'Recover this exact edit') {
      await page.locator('[data-action="review-storage"]').click();
      await page.locator('[data-action="confirm-restore"]').click();
      await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).boards[0].description === 'Recover this exact edit', STORAGE_KEY);
    }
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).boards[0].description === 'Recover this exact edit', STORAGE_KEY);
    assert.equal(await page.locator('#board-description').inputValue(), 'Recover this exact edit');
    await context.close();
  });

  await check('large exports import successfully and a 50-board backup restores with undo', async () => {
    const workspace = initialWorkspace();
    workspace.boards[0].cards = Array.from({ length: 22 }, () => newCard({ rows: Array.from({ length: 200 }, () => newRow('+', '1', 'A'.repeat(300))) }));
    workspace.boards.push(newBoard('Small active board')); workspace.boards[1].cards.push(newCard());
    workspace.activeBoardId = workspace.boards[1].id;
    const source = await open(workspace);
    await source.page.locator('[data-action="export-menu"]').click();
    const download = source.page.waitForEvent('download');
    await source.page.locator('#popover [data-action="export"]').click();
    const bytes = await readFile(await (await download).path());
    assert.ok(bytes.length > 2 * 1024 * 1024);
    const target = await open();
    await importFile(target.page, bytes);
    await target.page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).boards.length === 3, STORAGE_KEY);
    assert.equal((await stored(target.page)).boards[1].cards[21].rows[199].annotation.length, 300);
    const full = initialWorkspace();
    full.boards.push(...Array.from({ length: 49 }, (_, index) => newBoard(`Backup ${index}`)));
    await importFile(target.page, Buffer.from(JSON.stringify(full)), true);
    await target.page.locator('[data-action="confirm-restore"]').click();
    await target.page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).boards.length === 50, STORAGE_KEY);
    await target.page.locator('[data-action="board-menu"]').click();
    await target.page.locator('#popover [data-action="undo"]').click();
    await target.page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).boards.length === 3, STORAGE_KEY);
    await source.context.close(); await target.context.close();
  });

  await check('wrapped notes remain visible in resized, printed, and mobile layouts; mobile navigation traps focus', async () => {
    const workspace = initialWorkspace(); workspace.boards[0].cards.splice(1);
    workspace.boards[0].cards[0].rows[0].annotation = 'A longer explanation that should wrap naturally, with every word readable without widening this calculator.';
    const { context, page } = await open(workspace);
    const note = card(page).locator('.annotation-input').first();
    assert.ok(await note.evaluate(node => node.clientHeight >= node.scrollHeight - 1));
    const numberPosition = await card(page).locator('.expression-cell').first().boundingBox();
    const notePosition = await note.boundingBox();
    assert.ok(Math.abs(numberPosition.y - notePosition.y) <= 1, 'Numbers align with the start of wrapped notes');
    const handle = card(page).locator('.resize-handle');
    await handle.focus(); await handle.press('Shift+ArrowRight');
    assert.ok(await note.evaluate(node => node.clientHeight >= node.scrollHeight - 1));
    await page.emulateMedia({ media: 'print' });
    assert.ok(await note.evaluate(node => node.clientHeight >= node.scrollHeight - 1));
    await page.emulateMedia({ media: 'screen' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => { const node = document.querySelector('.annotation-input'); return node.clientHeight >= node.scrollHeight - 1; });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.ok(await note.evaluate(node => node.clientHeight >= node.scrollHeight - 1));
    await page.locator('[data-action="toggle-sidebar"]').click();
    assert.equal(await page.locator('#main').evaluate(node => node.inert), true);
    await page.locator('.help-button').focus(); await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.querySelector('#sidebar').contains(document.activeElement)), true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.querySelector('#sidebar').contains(document.activeElement)), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#main').evaluate(node => node.inert), false);
    if (engine === 'chromium') await page.screenshot({ path: '.qa/improvements-mobile.png' });
    await context.close();
  });

  await check('mobile buttons release their tap highlight and keep menu selections visible', async () => {
    const { context, page } = await open(initialWorkspace(), { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: engine !== 'firefox' });
    const appearance = button => button.evaluate(node => {
      const style = getComputedStyle(node);
      return [style.backgroundColor, style.color, style.borderTopColor, style.opacity, style.filter, style.transform, style.outlineStyle];
    });
    const toggle = page.locator('.board-details-toggle');
    const resting = await appearance(toggle);
    await toggle.tap();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(await appearance(toggle), resting);

    const calculator = card(page), popover = page.locator('#popover');
    for (const button of [page.locator('.theme-button'), page.locator('.input-format-button'), calculator.locator('.card-menu-button'),
      calculator.locator('.row-operator').first(), calculator.locator('.row-options').first(), calculator.locator('.currency-select')]) {
      const before = await appearance(button);
      await button.tap();
      assert.ok(await popover.isVisible());
      if (await button.getAttribute('data-action') === 'line-menu') assert.notDeepEqual(await appearance(button), before);
      await button.tap();
      assert.ok(await popover.isHidden());
      assert.deepEqual(await appearance(button), before, await button.getAttribute('data-action'));
    }

    await page.locator('.theme-button').tap();
    await popover.locator('[data-theme-id="latte"]').tap();
    await page.locator('.theme-button').tap();
    const selected = popover.locator('[data-theme-id="latte"]');
    assert.equal(await selected.getAttribute('aria-pressed'), 'true');
    assert.ok(await selected.locator('.option-check').isVisible());
    await page.locator('.theme-button').tap();

    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } }));
    const copy = calculator.locator('.copy-total'), beforeCopy = await appearance(copy);
    await copy.tap();
    assert.ok(await page.locator('#copy-toast').isVisible());
    assert.deepEqual(await appearance(copy), beforeCopy);
    await page.locator('.sidebar-toggle').focus();
    await page.keyboard.press('Tab');
    assert.ok(await toggle.evaluate(node => node === document.activeElement && getComputedStyle(node).outlineStyle === 'solid'));
    await context.close();
  });

  if (engine === 'chromium') await check('touch and mouse buttons recover after release, cancellation and switching inputs', async () => {
    const { context, page } = await open();
    const toggle = page.locator('.board-details-toggle');
    const background = () => toggle.evaluate(node => getComputedStyle(node).backgroundColor);
    const feedback = () => toggle.evaluate(node => getComputedStyle(node).filter);
    const resting = await background();
    await toggle.hover();
    const hovered = await background();
    assert.notEqual(hovered, resting);
    const box = await toggle.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    const session = await context.newCDPSession(page);
    for (const end of ['touchCancel', 'touchEnd']) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      assert.notEqual(await feedback(), 'none', 'The button should respond while the finger is down');
      await session.send('Input.dispatchTouchEvent', { type: end, touchPoints: [] });
      assert.equal(await feedback(), 'none');
      assert.equal(await background(), resting);
      assert.equal(await toggle.getAttribute('aria-expanded'), String(end === 'touchCancel'));
    }
    await page.mouse.move(x + 1, y);
    assert.equal(await background(), hovered);
    await context.close();
  });

  await check('mobile board details collapse independently, remember the choice and reopen for renaming', async () => {
    const { context, page } = await open(initialWorkspace(), { viewport: { width: 320, height: 720 }, hasTouch: true });
    const details = page.locator('#board-details'), toggle = page.locator('.board-details-toggle');
    const canvas = page.locator('#canvas'), title = page.locator('#board-title');
    const compactAdd = page.locator('.board-bar-actions [data-action="add-card"]');
    const initial = await stored(page);
    const expandedHeight = (await canvas.boundingBox()).height;
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    for (const [button, width, height] of [
      [compactAdd, 37, 37],
      [card(page).locator('.card-menu-button'), 33.5, 33.5],
      [card(page).locator('.row-options').first(), 38, 38],
      [card(page).locator('.copy-total'), 33.5, 35],
    ]) {
      const target = await button.boundingBox(), icon = await button.locator('svg').boundingBox();
      const action = await button.getAttribute('data-action');
      assert.deepEqual([target.width, target.height], [width, height], `${action} mobile button size`);
      assert.deepEqual([icon.width, icon.height], [18, 18], `${action} mobile icon size`);
    }
    await page.locator('.sidebar-toggle').focus();
    await page.keyboard.press('Tab');
    assert.ok(await toggle.evaluate(button => {
      const style = getComputedStyle(button), box = button.getBoundingClientRect(), header = button.closest('header').getBoundingClientRect();
      const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
      return button.matches(':focus-visible') && style.outlineStyle === 'solid' &&
        Math.min(box.top - header.top, header.bottom - box.bottom) - ring >= 3;
    }), 'The mobile board-name focus ring needs clearance inside the header');
    await checkBoardActions(page, { iconOnly: true });
    const enlargedMobileText = await page.addStyleTag({ content: 'html { font-size: 125% }' });
    await checkBoardActions(page, { iconOnly: true });
    assert.equal((await compactAdd.boundingBox()).width, 40.75);
    await enlargedMobileText.evaluate(style => style.remove());
    await page.getByRole('button', { name: /My scratchpad.*Collapse board details/ }).tap();
    assert.equal(await details.isVisible(), false);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.ok((await canvas.boundingBox()).height > expandedHeight + 50);
    assert.ok(await canvas.evaluate(node => Math.abs(node.getBoundingClientRect().bottom - innerHeight) < .5));
    assert.deepEqual(await stored(page), initial);
    await checkBoardActions(page, { iconOnly: true });
    await compactAdd.tap();
    const cards = page.locator('.calculator');
    assert.equal(await cards.count(), initial.boards[0].cards.length + 1);
    assert.ok(await cards.last().locator('.card-title').evaluate(node => node === document.activeElement));
    assert.equal(await details.isVisible(), false);
    await waitSaved(page);
    await page.reload();
    assert.equal(await page.getByRole('button', { name: /Expand board details/ }).isVisible(), true);
    assert.equal(await details.isVisible(), false);
    assert.equal(await compactAdd.isVisible(), true);
    assert.equal(await cards.count(), initial.boards[0].cards.length + 1);
    await page.emulateMedia({ media: 'print' });
    assert.equal(await title.isVisible(), true);
    assert.equal(await compactAdd.isVisible(), false);
    await page.emulateMedia({ media: 'screen' });
    await page.setViewportSize({ width: 761, height: 720 });
    assert.equal(await toggle.isVisible(), true);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await details.isVisible(), false);
    await checkBoardActions(page);
    const largerText = await page.addStyleTag({ content: 'html { font-size: 125% }' });
    const optionsBox = await page.locator('[data-action="board-menu"]').boundingBox();
    assert.ok(optionsBox.x + optionsBox.width <= page.viewportSize().width, 'The board menu must fit with enlarged text');
    await largerText.evaluate(style => style.remove());
    await page.setViewportSize({ width: 320, height: 720 });
    assert.equal(await details.isVisible(), false);
    await page.locator('[data-action="language-menu"]').tap();
    await page.locator('[data-language="pt-BR"]').tap();
    assert.equal(await page.getByRole('button', { name: 'Nova calculadora', exact: true }).getAttribute('title'), 'Nova calculadora');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByRole('button', { name: /Expandir detalhes do quadro/ }).press('Enter');
    assert.equal(await details.isVisible(), true);
    await checkBoardActions(page, { name: 'Nova calculadora', iconOnly: true });
    await page.getByRole('button', { name: /Recolher detalhes do quadro/ }).press('Space');
    assert.equal(await details.isVisible(), false);
    await page.getByRole('button', { name: 'Opções do quadro' }).tap();
    await page.getByRole('button', { name: 'Renomear quadro' }).tap();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.ok(await title.evaluate(input => input === document.activeElement && input.selectionEnd - input.selectionStart === input.value.length));
    const longName = 'Planejamento dos gastos com transporte e alimentação';
    await title.fill(longName);
    assert.equal(await toggle.locator('#breadcrumb-title').textContent(), longName);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.waitForFunction(({ key, name }) => JSON.parse(localStorage.getItem(key)).boards[0].title === name, { key: STORAGE_KEY, name: longName });
    await page.reload();
    assert.equal(await title.inputValue(), longName);
    assert.equal(await details.isVisible(), true);
    await context.close();
  });

  await check('desktop board details collapse by mouse or keyboard and reopen for renaming', async () => {
    const { context, page } = await open();
    const details = page.locator('#board-details'), canvas = page.locator('#canvas');
    const toggle = page.locator('.board-details-toggle');
    const expandedHeight = (await canvas.boundingBox()).height;
    const original = await stored(page);
    await checkBoardActions(page);
    const restingBackground = await toggle.evaluate(node => getComputedStyle(node).backgroundColor);
    await toggle.hover();
    assert.notEqual(await toggle.evaluate(node => getComputedStyle(node).backgroundColor), restingBackground);
    const barBox = await page.locator('.topbar').boundingBox(), nameBox = await toggle.boundingBox();
    const clearance = Math.min(nameBox.y - barBox.y, barBox.y + barBox.height - nameBox.y - nameBox.height);
    assert.ok(clearance >= 5, 'The board-name hover highlight needs space above and below');
    await page.locator('[data-action="toggle-sidebar"]').focus();
    await page.keyboard.press('Tab');
    assert.ok(await toggle.evaluate(node => node.matches(':focus-visible') && getComputedStyle(node).outlineStyle === 'solid'));
    const ring = await toggle.evaluate(node => {
      const style = getComputedStyle(node);
      return parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    });
    assert.ok(clearance - ring >= 2, 'The keyboard focus ring must fit inside the top bar');
    await page.getByRole('button', { name: /My scratchpad.*Collapse board details/ }).click();
    assert.equal(await details.isVisible(), false);
    assert.ok((await canvas.boundingBox()).height > expandedHeight);
    assert.equal(await page.getByRole('group', { name: 'Board view' }).isVisible(), true);
    assert.deepEqual(await stored(page), original);
    await page.reload();
    assert.equal(await page.getByRole('button', { name: /My scratchpad.*Expand board details/ }).isVisible(), true);
    await checkBoardActions(page);
    await page.getByRole('button', { name: 'New calculator', exact: true }).click();
    assert.equal(await page.locator('.calculator').count(), original.boards[0].cards.length + 1);
    assert.equal(await details.isVisible(), false);
    await page.getByRole('button', { name: 'Board options' }).click();
    await page.getByRole('button', { name: 'Rename board' }).click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.ok(await page.locator('#board-title').evaluate(input => input === document.activeElement && input.selectionStart === 0 && input.selectionEnd === input.value.length));
    await toggle.press('Space');
    assert.equal(await details.isVisible(), false);
    await toggle.press('Enter');
    assert.equal(await details.isVisible(), true);
    await context.close();
  });

  await check('first pointer interactions have consistent focus styling and the compact shell has no placeholder', async () => {
    const workspace = initialWorkspace(); workspace.boards[0].cards.splice(1);
    const { context, page } = await open(workspace);
    assert.equal(await page.getByText('Make room for another idea', { exact: true }).count(), 0);
    assert.equal((await page.locator('.topbar').boundingBox()).height, 40);
    const sidebar = await page.locator('#sidebar').boundingBox(), doodle = await page.locator('.desk-doodle').boundingBox();
    assert.ok(Math.abs(sidebar.x + sidebar.width / 2 - doodle.x - doodle.width / 2) < 1);
    for (const selector of ['.resize-handle', '.drag-handle', '.resize-handle', '.drag-handle']) {
      const handle = card(page).locator(selector), box = await handle.boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 15, y + 10, { steps: 3 });
      assert.equal(await handle.evaluate(node => getComputedStyle(node).outlineStyle), 'none');
      assert.equal(await card(page).evaluate(node => getComputedStyle(node).outlineStyle), 'none');
      await page.mouse.up();
    }
    await card(page).locator('.drag-handle').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').evaluate(node => getComputedStyle(node).outlineStyle), 'solid');
    if (engine === 'chromium') await page.screenshot({ path: '.qa/improvements-resized.png' });
    await context.close();
  });

  await check('failed writes stay visibly unsaved and preserve the previous saved workspace', async () => {
    const { context, page } = await open();
    const original = (await stored(page)).boards[0].description;
    await blockWorkspaceWrites(page);
    await page.locator('#board-description').fill('Still available in this session');
    await page.waitForFunction(() => document.querySelector('#save-status').textContent.includes('Not saved'));
    assert.match(await page.locator('#toast').textContent(), /storage is unavailable/);
    assert.equal((await stored(page)).boards[0].description, original);
    assert.equal(await page.locator('#board-description').inputValue(), 'Still available in this session');
    await page.locator('[data-action="export-menu"]').click();
    const download = page.waitForEvent('download');
    await page.locator('#popover [data-action="export"]').click();
    const backup = JSON.parse(await readFile(await (await download).path(), 'utf8'));
    assert.equal(backup.boards[0].description, 'Still available in this session');
    await context.close();
  });

  await check('failed restores leave the visible workspace, disk, and redo history intact and can be retried', async () => {
    const { context, page } = await open();
    await page.locator('#board-title').fill('Title to redo');
    const historyAction = async action => {
      await page.locator('[data-action="board-menu"]').click();
      await page.locator('#popover [data-action="' + action + '"]').click();
      await waitSaved(page);
    };
    await historyAction('undo');
    const original = await stored(page);
    const backup = initialWorkspace(); backup.boards[0].title = 'Restored title';
    const file = Buffer.from(JSON.stringify(backup));
    await importFile(page, file, true);
    await blockWorkspaceWrites(page);
    await page.locator('[data-action="confirm-restore"]').click();
    await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('storage is unavailable'));
    assert.equal(await page.locator('#board-title').inputValue(), original.boards[0].title);
    assert.deepEqual(await stored(page), original);
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(await page.locator('#board-title').inputValue(), original.boards[0].title);
    await page.evaluate(() => window.allowWrites());
    await historyAction('redo');
    assert.equal(await page.locator('#board-title').inputValue(), 'Title to redo');
    await importFile(page, file, true);
    await page.locator('[data-action="confirm-restore"]').click();
    await page.waitForFunction(() => document.querySelector('#board-title').value === 'Restored title');
    assert.equal((await stored(page)).boards[0].title, 'Restored title');
    await historyAction('undo');
    assert.equal(await page.locator('#board-title').inputValue(), 'Title to redo');
    await context.close();
  });

  await check('canceling a queued restore and reviewing a newer save never overwrite the active workspace', async () => {
    const { context, page } = await open();
    const second = await context.newPage(); await second.goto(url);
    const backup = initialWorkspace(); backup.boards[0].title = 'Backup';
    const file = Buffer.from(JSON.stringify(backup));
    await importFile(page, file, true);
    await page.evaluate(key => { navigator.locks.request(key + '.write', () => new Promise(resolve => { window.unlockRestore = resolve; })); }, STORAGE_KEY);
    await page.waitForFunction(() => Boolean(window.unlockRestore));
    await page.locator('[data-action="confirm-restore"]').click();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.evaluate(async key => { window.unlockRestore(); await navigator.locks.request(key + '.write', () => {}); }, STORAGE_KEY);
    assert.equal((await stored(page)).boards[0].title, 'My scratchpad');
    await importFile(page, file, true);
    await second.locator('#board-title').fill('Saved in the second tab');
    await waitSaved(second);
    await page.locator('[data-action="confirm-restore"]').click();
    await page.locator('[data-action="review-storage"]').click();
    assert.equal((await stored(page)).boards[0].title, 'Saved in the second tab');
    await page.locator('[data-action="load-saved"]').click();
    await page.waitForFunction(() => document.querySelector('#board-title').value === 'Saved in the second tab');
    await context.close();
  });

  await check('larger boards reuse existing card elements and annotations stay responsive', async () => {
    const workspace = initialWorkspace();
    workspace.boards[0].cards = Array.from({ length: 100 }, (_, index) => newCard({ title: `Scenario ${index}`, x: (index % 4) * 380, y: Math.floor(index / 4) * 1100, rows: Array.from({ length: 20 }, () => newRow('+', '10', 'A scenario assumption')) }));
    const start = performance.now();
    const { context, page } = await open(workspace);
    const loadMs = performance.now() - start;
    await page.evaluate(() => { window.existingCard = document.querySelectorAll('.calculator')[1]; });
    const editStart = performance.now();
    await card(page).locator('.annotation-input').first().fill('An updated assumption');
    const editMs = performance.now() - editStart;
    const formulaMs = await card(page).locator('.expression-input').first().evaluate(input => {
      const observer = new MutationObserver(() => {});
      for (const total of document.querySelectorAll('.total-value')) observer.observe(total, { childList: true, subtree: true, characterData: true });
      const times = [];
      for (let i = 0; i < 7; i++) {
        input.value = String(11 + i);
        const start = performance.now();
        input.dispatchEvent(new Event('input', { bubbles: true }));
        times.push(performance.now() - start);
        const outputs = new Set(observer.takeRecords().map(({ target }) => (target.nodeType === 1 ? target : target.parentElement).closest('.total-value')));
        if (outputs.size !== 1 || !outputs.has(input.closest('.calculator').querySelector('.total-value'))) throw new Error('Editing one independent formula must update only its own total.');
      }
      observer.disconnect();
      return Math.round(times.sort((a, b) => a - b)[3]);
    });
    await page.locator('.intro-actions [data-action="add-card"]').click();
    assert.equal(await page.evaluate(() => window.existingCard === document.querySelectorAll('.calculator')[1]), true);
    assert.equal(await page.locator('.calculator').count(), 101);
    console.log(`METRIC [${engine}] 100 cards / 2,000 rows: load ${Math.round(loadMs)} ms, note edit ${Math.round(editMs)} ms, median formula handler ${formulaMs} ms`);
    await context.close();
  });
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
