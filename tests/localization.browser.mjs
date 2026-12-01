import { chooseControl } from './controls.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { initialWorkspace, newBoard, newCard, BASE_CANVAS_SCALE } from '../model.mjs';

const url = process.env.MARGIN_TEST_URL || 'http://127.0.0.1:4173/';
const storageKey = 'margin.workspace.v1';
const appearanceKey = 'margin.appearance.v1';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage();
const errors = [];
const watch = (target) => {
  target.on('pageerror', (error) => errors.push(error.message));
  target.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
};
watch(page);
const state = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey);
const card = () => page.locator('.calculator').first();
const total = async () => (await card().locator('.total-value').textContent()).replaceAll('\u00a0', ' ');
async function language(value) {
  await page.locator('[data-action="language-menu"]').click();
  await page.locator(`[data-language="${value}"]`).click();
}
async function check(name, callback) {
  await callback();
  console.log(`PASS ${name}`);
}

try {
  await check('Portuguese interface and number formatting preserve expressions, notes, and existing boards', async () => {
    await page.goto(url);
    await page.getByLabel('Board title', { exact: true }).fill('Brasil & viagem');
    await card().getByLabel('Calculator title', { exact: true }).fill('New calculator <img src=x>');
    await card().getByLabel('Calculator description', { exact: true }).fill('Minha simulação de férias');
    await card().getByLabel('Line 1 annotation', { exact: true }).fill('Export workspace');
    await card().getByLabel('Line 1 expression', { exact: true }).fill('5000.50');
    await chooseControl(page, card().getByLabel('Number format', { exact: true }), 'BRL');
    await page.waitForFunction((key) => {
      const board = JSON.parse(localStorage.getItem(key)).boards[0];
      return board.title === 'Brasil & viagem' && board.cards[0].currency === 'BRL' && board.cards[0].rows[0].expression === '5000.50';
    }, storageKey);
    assert.equal(await total(), 'R$3,160.50');
    const before = await state();
    await language('pt-BR');
    assert.equal(await page.locator('html').getAttribute('lang'), 'pt-BR');
    assert.equal(await page.locator('#language-name').textContent(), 'PT-BR');
    assert.equal(await page.getByRole('button', { name: 'Novo quadro', exact: true }).count(), 1);
    assert.equal(await card().getByLabel('Anotação da linha 1', { exact: true }).inputValue(), 'Export workspace');
    assert.equal(await card().getByLabel('Título da calculadora', { exact: true }).inputValue(), 'New calculator <img src=x>');
    assert.equal(await card().locator('img').count(), 0);
    assert.equal(await total(), 'R$3,160.50');
    assert.deepEqual(await state(), before);
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('lang'), 'pt-BR');
    assert.equal(await total(), 'R$3,160.50');
    assert.deepEqual(await state(), before);
  });

  await check('Portuguese errors, menus, help, new boards, and calculations work end to end', async () => {
    await card().getByLabel('Expressão da linha 1', { exact: true }).fill('1 / 0');
    assert.equal(await total(), 'Revise uma linha');
    assert.equal(await card().locator('.row-error').first().textContent(), 'Um número não pode ser dividido por zero.');
    await card().getByLabel('Expressão da linha 1', { exact: true }).fill('5000.50');
    await card().locator('.card-menu-button').click();
    assert.equal(await page.getByRole('button', { name: 'Renomear calculadora', exact: true }).count(), 1);
    await page.getByRole('button', { name: 'Pêssego', exact: true }).click();
    await page.getByRole('button', { name: 'Ajuda', exact: true }).click();
    assert.equal(await page.locator('#dialog-title').textContent(), 'Ajuda');
    assert.ok((await page.locator('#dialog').textContent()).includes('ponto para decimais'));
    await page.getByRole('button', { name: 'Fechar janela', exact: true }).click();
    await page.getByRole('button', { name: 'Novo quadro', exact: true }).click();
    await page.getByRole('button', { name: 'Criar quadro', exact: true }).click();
    assert.equal(await page.locator('#dialog [name="title"]').evaluate((node) => node.validationMessage), 'Dê um nome ao seu quadro.');
    await page.getByLabel('Nome do quadro', { exact: true }).fill('Orçamento de férias');
    await page.getByRole('button', { name: 'Criar quadro', exact: true }).click();
    await page.getByRole('button', { name: 'Sua primeira calculadora', exact: true }).click();
    assert.equal(await card().getByLabel('Título da calculadora', { exact: true }).inputValue(), 'Cálculo sem título');
    await card().getByLabel('Expressão da linha 1', { exact: true }).fill('100,5');
    await card().getByLabel('Expressão da linha 2', { exact: true }).fill('0,25');
    await chooseControl(page, card().getByLabel('Formato numérico', { exact: true }), 'BRL');
    assert.equal(await total(), 'R$ 100,75');
    await card().locator('.card-menu-button').click();
    await page.getByRole('button', { name: 'Excluir calculadora', exact: true }).click();
    assert.ok((await page.locator('#toast').textContent()).includes('Calculadora excluída.'));
    await language('en');
    assert.match(await page.locator('#toast').textContent(), /Calculator removed/);
    await language('pt-BR');
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    assert.equal(await total(), 'R$ 100,75');
    const board = newBoard('Prévia');
    board.cards.push(newCard());
    const backup = JSON.stringify({ version: 1, activeBoardId: board.id, boards: [board] });
    await page.locator('[data-action="export-menu"]').click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Restaurar uma cópia' }).click();
    await (await chooser).setFiles({ name: 'example.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
    await page.locator('#dialog[open]').waitFor();
    assert.match(await page.locator('#dialog').textContent(), /Esta cópia contém 1 quadro e 1 calculadora\./);
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await page.locator('[data-action="export-menu"]').click();
    assert.equal(await page.getByRole('button', { name: 'Exportar área de trabalho', exact: true }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Imprimir este quadro', exact: true }).count(), 1);
    await page.keyboard.press('Escape');
  });

  await check('language, theme, sidebar, keyboard selection, and mobile layout work together', async () => {
    await page.locator('[data-action="theme-menu"]').click();
    await page.getByRole('button', { name: 'Catppuccin Mocha', exact: true }).click();
    await page.getByRole('button', { name: 'Recolher barra lateral', exact: true }).click();
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('lang'), 'pt-BR');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'mocha');
    assert.equal(await page.locator('#sidebar').isVisible(), false);
    await page.locator('[data-action="language-menu"]').press('Enter');
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(await total(), 'R$ 100,75');
    assert.equal(await page.getByLabel('Board title', { exact: true }).inputValue(), 'Orçamento de férias');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'mocha');
    assert.equal(await page.locator('#sidebar').isVisible(), false);
    await language('pt-BR');
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await page.getByRole('button', { name: 'Abrir navegação', exact: true }).click();
      assert.equal(await page.locator('#sidebar').evaluate((node) => node.inert), false);
      await page.getByRole('button', { name: 'Ajuda', exact: true }).click();
      assert.equal(await page.locator('.help-topic[open]').count(), 0);
      await page.locator('summary').filter({ hasText: 'Atalhos de teclado' }).click();
      assert.equal(await page.locator('.shortcut-grid').isVisible(), true);
      assert.equal(await page.locator('#dialog').evaluate((node) => node.scrollWidth <= node.clientWidth), true);
      assert.equal(await page.locator('.shortcut').evaluateAll((nodes) => nodes.every((node) => node.scrollWidth <= node.clientWidth)), true);
      await page.getByRole('button', { name: 'Fechar janela', exact: true }).click();
      await page.keyboard.press('Escape');
      await language('en');
      await language('pt-BR');
      assert.equal(await total(), 'R$ 100,75');
      const topbar = await page.locator('.topbar-actions').boundingBox();
      assert.ok(topbar.x + topbar.width <= width);
    }
  });

  await check('a fresh Portuguese workspace has translated examples with unchanged arithmetic', async () => {
    const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await fresh.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ language: 'pt-BR', theme: 'latte', sidebarCollapsed: false })), appearanceKey);
    const target = await fresh.newPage();
    watch(target);
    await target.goto(url);
    assert.equal(await target.getByLabel('Título do quadro', { exact: true }).inputValue(), 'Meu rascunho');
    assert.equal(await target.locator('.calculator').first().getByLabel('Título da calculadora', { exact: true }).inputValue(), 'Ritmo do mês');
    assert.equal(await target.locator('.calculator').first().getByLabel('Anotação da linha 1', { exact: true }).inputValue(), 'Renda do mês');
    assert.deepEqual((await target.locator('.total-value').allTextContents()).map((text) => text.replaceAll('\u00a0', ' ')), ['US$ 1.360,00', 'US$ 760,00', 'US$ 600,00', 'US$ 3.144,00']);
    const linked = target.getByRole('article', { name: 'Depois da viagem' });
    assert.equal(await linked.locator('.expression-input').first().inputValue(), '@[Ritmo do mês]');
    await target.getByRole('article', { name: 'Um fim de semana fora' }).locator('.expression-input').nth(1).fill('3 × 110');
    assert.equal((await linked.locator('.total-value').textContent()).replaceAll('\u00a0', ' '), 'US$ 555,00');
    await target.screenshot({ path: '.qa/portuguese-latte.png' });
    await fresh.close();
  });

  await check('fractional zoom paints text natively and preserves card coordinates, dragging, and list layouts', async () => {
    for (const deviceScaleFactor of [1, 2]) {
      for (const zoom of [0.93, 1.25]) {
        const scale = zoom * BASE_CANVAS_SCALE;
        const workspace = initialWorkspace();
        workspace.boards[0].camera = { x: 28.3, y: 28.6, zoom };
        const rendering = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor, reducedMotion: 'reduce' });
        await rendering.addInitScript(({ key, workspace }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(workspace)); }, { key: storageKey, workspace });
        const target = await rendering.newPage();
        watch(target);
        await target.goto(url);
        const geometry = await target.evaluate(() => {
          const canvas = document.querySelector('#canvas');
          const world = document.querySelector('.board-world');
          const card = document.querySelector('.calculator');
          return { canvas: canvas.getBoundingClientRect().toJSON(), borderTop: canvas.clientTop, card: card.getBoundingClientRect().toJSON(), transform: getComputedStyle(world).transform, willChange: getComputedStyle(world).willChange, zoom: Number(getComputedStyle(world).zoom) };
        });
        assert.equal(geometry.transform, 'none');
        assert.equal(geometry.willChange, 'auto');
        assert.ok(Math.abs(geometry.zoom - scale) < 1e-8);
        assert.ok(Math.abs(geometry.card.width - 354 * scale) < 0.05);
        assert.ok(Math.abs(geometry.card.x - geometry.canvas.x - Math.round(28.3 * deviceScaleFactor) / deviceScaleFactor) < 0.05);
        assert.ok(Math.abs(geometry.card.y - geometry.canvas.y - geometry.borderTop - Math.round(28.6 * deviceScaleFactor) / deviceScaleFactor - 18 * scale) < 0.05);
        if (deviceScaleFactor === 1 && zoom === 0.93) await target.locator('.calculator').first().screenshot({ path: '.qa/text-after.png' });
        const grip = target.locator('.drag-handle').first();
        const bounds = await grip.boundingBox();
        await target.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        await target.mouse.down();
        await target.mouse.move(bounds.x + bounds.width / 2 + 40 * scale, bounds.y + bounds.height / 2 + 20 * scale, { steps: 5 });
        await target.mouse.up();
        const position = await target.locator('.calculator').first().evaluate((node) => ({ x: parseFloat(node.style.left), y: parseFloat(node.style.top) }));
        assert.deepEqual(position, { x: 40, y: 38 });
        await target.locator('[data-action="view-list"]').click();
        assert.equal(await target.locator('.board-world').evaluate((node) => Number(getComputedStyle(node).zoom)), 1);
        await target.emulateMedia({ media: 'print' });
        assert.equal(await target.locator('.board-world').evaluate((node) => Number(getComputedStyle(node).zoom)), 1);
        await rendering.close();
      }
    }
  });
  assert.deepEqual(errors, []);
  console.log('All localization and text-rendering checks passed.');
} finally { await browser.close(); }
