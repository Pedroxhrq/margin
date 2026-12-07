import { convertRowFormat, expressionFits, expressionLimit, FORMAT_REVIEW_MESSAGE, formatClipboardNumber, formatInputNumber, formatNumber as formatValue, numberPasteEdit } from './math.mjs';
import { createBoardCalculator, refreshReferenceLabels } from './references.mjs';
import { createMentionPicker } from './mentions.mjs';
import { createColumnResizer } from './columns.mjs';
import { autosize, autosizeCard } from './card-layout.mjs';
import { menuOption, positionPopover, symbolPreview } from './menu-options.mjs';
import { COLORS, CURRENCIES, CARD_WIDTH, BASE_CANVAS_SCALE, uid, newRow, newCard, newBoard, initialWorkspace, validateWorkspace } from './model.mjs';
import { icon, hydrateIcons } from './icons.mjs';
import { LANGUAGES, t, getLanguage, getLocale, setLanguage, localizeStatic, helpContent } from './i18n.mjs';
import { $, $$, escape, createCardRenderer } from './dom.mjs';
import { createHistory } from './history.mjs';
import { createWorkspaceStore } from './storage.mjs';
import { downloadWorkspace, readBackup } from './backups.mjs';
import { createCanvasController } from './canvas.mjs';
import { conversionButton, conversionPanel, createCurrencyConversion } from './currency-conversion.mjs';
import { exchangeSymbols, ratePair } from './exchange-rates.mjs';

const h = (source, values) => escape(t(source, values));
const formatNumber = (value, currency = 'number') => formatValue(value, currency, board().inputLocale);
const canvas = $('#canvas');
const world = $('#board-world');
const popover = $('#popover');
const dialog = $('#dialog');
const copyToast = $('#copy-toast');
const mobile = window.matchMedia('(max-width: 760px)');
const appearanceKey = 'margin.appearance.v1';
const tabBoardKey = 'margin.activeBoard.v1';
const themes = [
  { id: 'latte', name: 'Latte', description: 'Light & airy' },
  { id: 'frappe', name: 'Frappé', description: 'Soft & muted' },
  { id: 'macchiato', name: 'Macchiato', description: 'Rich & mellow' },
  { id: 'mocha', name: 'Mocha', description: 'Deep & cozy' }
];
const appearance = {
  theme: document.documentElement.dataset.theme || 'frappe',
  sidebarCollapsed: document.documentElement.dataset.sidebarCollapsed === 'true',
  boardDetailsCollapsed: document.documentElement.dataset.boardDetailsCollapsed === 'true',
  zoomWithWheel: document.documentElement.dataset.zoomWithWheel === 'true',
  language: getLanguage()
};
let mobileSidebarOpen = false;
const history = createHistory();
let state;
let toastTimer;
let currentToast;
let editSession;
let selectedId;
let popoverAnchor;
let popoverKey;
let suppressClick = false;
let maxZ = 1;
let saveStatusMessage = 'All changes saved';
let importMode = 'add';
let pendingBackup;
let restoreAttempt;
let recoveryList = [];

const store = createWorkspaceStore({
  create: () => initialWorkspace(t, getLocale()), getState: () => state,
  copyTitle: name => t('{name} (copy)', { name: name || t('Untitled board') }),
  canReceive: () => !canvasController.active && !columns.active && !dialog.open,
  applyRemote(next, { preserveHistory = false, keepBoard = false } = {}) {
    const previous = board();
    const current = keepBoard && next.boards.find(item => item.id === previous.id);
    const incoming = { ...next, activeBoardId: current ? current.id : next.activeBoardId };
    if (preserveHistory) checkpoint();
    else if (keepBoard) {
      const before = history.rebase(state, incoming, editSession?.before);
      if (before) editSession.before = before;
      else editSession = null;
    } else { editSession = null; history.clear(); }
    state = incoming;
    if (current && JSON.stringify(previous) === JSON.stringify(current)) {
      // Keep the live model backing the calculator and any focused field.
      state.boards = next.boards.map(item => item === current ? previous : item);
      renderSidebar();
      return;
    }
    const input = document.activeElement;
    const field = current && input.matches('input[data-field],textarea[data-field]') && input.dataset.field;
    const cardId = field && input.closest('[data-card]')?.dataset.card;
    const rowId = field && input.closest('[data-row]')?.dataset.row;
    const selection = field && [input.selectionStart, input.selectionEnd, input.selectionDirection];
    selectedId = null; closePopover(); render();
    if (field) {
      const scope = rowId ? `[data-row="${rowId}"] ` : cardId ? `[data-card="${cardId}"] ` : '';
      const replacement = $(`${scope}[data-field="${field}"]`);
      replacement?.focus({ preventScroll: true });
      replacement?.setSelectionRange(...selection);
    }
  },
  status: setSaveStatus,
  notice: message => toast(message, { duration: 9000 }),
  conflictChanged: updateSyncNotice,
  recoveryChanged: items => { recoveryList = items; updateSyncNotice(); }
});
state = store.initial;
try {
  const id = sessionStorage.getItem(tabBoardKey);
  if (state.boards.some(item => item.id === id)) state.activeBoardId = id;
} catch { /* The in-memory tab selection still works. */ }

const board = () => state.boards.find((item) => item.id === state.activeBoardId);
const cardById = (id) => board().cards.find((item) => item.id === id);
const cardElement = (id) => $(`[data-card="${CSS.escape(id)}"]`, world);
let calculations;
const calculationFor = card => calculations.results.get(card.id);
const conversion = createCurrencyConversion({ board, cardElement, calculationFor });
const isStacked = () => mobile.matches || board().view === 'list';
const snapshot = () => JSON.stringify(state);

function pushHistory(value) {
  history.push(value);
}
function finishEdit() {
  if (!editSession) return;
  if (snapshot() !== editSession.before) pushHistory(editSession.before);
  editSession = null;
}
function checkpoint() { finishEdit(); pushHistory(snapshot()); }
function undo() {
  finishEdit();
  const previous = history.undo(snapshot());
  if (!previous) return toast('Nothing to undo yet.');
  state = JSON.parse(previous);
  selectedId = null;
  closePopover();
  render();
  saveSoon();
  toast('One step back.');
}
function redo() {
  finishEdit();
  const next = history.redo(snapshot());
  if (!next) return toast('Nothing to redo yet.');
  state = JSON.parse(next);
  selectedId = null;
  closePopover();
  render();
  saveSoon();
  toast('One step forward.');
}

function setSaveStatus(message, failed = false) {
  saveStatusMessage = message;
  const text = t(message);
  const status = $('#save-status');
  const phase = failed ? 'warning' : message === 'Saving…' ? 'saving' : 'saved';
  if (status.dataset.phase === phase && status.title === text) return;
  status.dataset.phase = phase;
  status.title = text;
  const label = $('#save-message');
  label.className = failed ? 'save-warning' : 'sr-only';
  if (label.textContent !== text) label.textContent = text;
}
function saveSoon() { renderCards.invalidate(selectedId); store.schedule(); }

function renderToast() {
  if (!currentToast) return;
  const { region, message, actionLabel, values } = currentToast;
  region.innerHTML = `${icon('check')}<span>${h(message, values)}</span>${actionLabel ? `<button class="toast-action" data-action="toast-action">${h(actionLabel)}</button>` : ''}`;
}
function hideToast() {
  clearTimeout(toastTimer);
  if (currentToast) currentToast.region.hidden = true;
  currentToast = null;
}
async function dismissToast(notice) {
  if (notice.region === copyToast) {
    const [motion] = copyToast.getAnimations();
    if (motion) {
      motion.reverse();
      try { await motion.finished; } catch { /* Replacing the notice or enabling reduced motion cancels the animation. */ }
    }
  }
  if (currentToast === notice) hideToast();
}
function toast(message, { actionLabel, action, duration = 4200, values, region = $('#toast') } = {}) {
  if (currentToast?.region === region) clearTimeout(toastTimer);
  else hideToast();
  currentToast = { region, message, actionLabel, action, values };
  renderToast();
  region.hidden = false;
  if (region === copyToast) {
    const [motion] = copyToast.getAnimations();
    motion?.updatePlaybackRate(1);
  }
  toastTimer = setTimeout(dismissToast, duration, currentToast);
}

function announce(message) { $('#announcer').textContent = ''; requestAnimationFrame(() => { $('#announcer').textContent = t(message); }); }

function renderSidebar() {
  $('#board-count').textContent = String(state.boards.length).padStart(2, '0');
  $('#board-list').innerHTML = state.boards.map((item) => `<button class="board-nav ${item.id === state.activeBoardId ? 'active' : ''}" data-action="switch-board" data-board-id="${item.id}" ${item.id === state.activeBoardId ? 'aria-current="page"' : ''} title="${escape(item.title || t('Untitled board'))}">${icon('boards')}<span class="board-nav-name">${escape(item.title || t('Untitled board'))}</span><span class="board-nav-count">${item.cards.length}</span></button>`).join('');
}

const operationSymbol = value => ({ '=': '=', '+': '+', '-': '−', '*': '×', '/': '÷' })[value];
function rowMarkup(row, index) {
  const excludedId = `excluded-${row.id}`;
  const stateDescription = row.excluded ? `aria-describedby="${excludedId}"` : '';
  return `<div class="calculation-row${row.excluded ? ' is-excluded' : ''}" data-row="${row.id}">
    <button class="row-operator" data-field="operator" data-action="operator-menu" data-operation="${row.operator}" aria-haspopup="dialog" aria-label="${h('Line {number} operation', { number: index + 1 })}" ${stateDescription}>${operationSymbol(row.operator)}</button>
    <div class="expression-cell"><textarea class="expression-input" data-field="expression" aria-label="${h('Line {number} expression', { number: index + 1 })}" aria-describedby="error-${row.id}${row.excluded ? ' ' + excludedId : ''}" placeholder="0" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="${expressionLimit(row.expression)}" rows="1">
${escape(row.expression)}</textarea><span class="line-result" hidden></span></div>
    <span class="row-divider" data-column-resize aria-hidden="true"></span><textarea class="annotation-input" data-field="annotation" aria-label="${h('Line {number} annotation', { number: index + 1 })}" ${stateDescription} title="${escape(row.annotation)}" placeholder="${h('A little context…')}" maxlength="300" rows="1">${escape(row.annotation)}</textarea>
    <button class="row-options" data-action="line-menu" aria-haspopup="dialog" aria-expanded="false" aria-label="${h('Options for line {number}', { number: index + 1 })}" title="${h('Line options')}" ${stateDescription}>${icon('more')}</button>
    ${row.excluded ? `<span class="sr-only" id="${excludedId}">${h('Excluded from total')}</span>` : ''}
    <div class="row-error" hidden><span id="error-${row.id}"></span>${row.needsFormatReview ? ` <button class="confirm-format" data-action="confirm-format">${h('Use as written')}</button>` : ''}</div>
  </div>`;
}

function cardMarkup(card, index) {
  const name = card.title || t('calculator');
  return `<article class="calculator" data-card="${card.id}" data-column-ratio="${card.columnRatio}" aria-label="${escape(card.title || t('Untitled calculation'))}" style="--accent:var(--${card.color});--card-width:${card.width}px;--card-height:${card.height === null ? 'auto' : `${card.height}px`};left:${card.x}px;top:${card.y}px">
    <div class="card-topline" data-drag="${card.id}">${icon('note')}<span class="card-category">${h('CALCULATOR {number}', { number: String(index + 1).padStart(2, '0') })}</span><button class="icon-button drag-handle" aria-label="${h('Move {name}; use arrow keys', { name })}" title="${h('Drag to move · arrow keys also work')}">${icon('grip')}</button><button class="icon-button card-menu-button" data-action="card-menu" aria-label="${h('Options for {name}', { name })}" aria-haspopup="dialog">${icon('more')}</button></div>
    <div class="card-content"><div class="card-heading"><input class="card-title" data-field="title" value="${escape(card.title)}" placeholder="${h('Untitled calculation')}" aria-label="${h('Calculator title')}" maxlength="100" /><textarea class="card-description" data-field="description" rows="1" maxlength="300" aria-label="${h('Calculator description')}" placeholder="${h('Add a description…')}">${escape(card.description)}</textarea></div>
    <div class="column-labels"><span aria-hidden="true">±</span><span>${h('EXPRESSION')}</span><button class="column-resizer" data-column-resize role="separator" aria-orientation="vertical" aria-label="${h('Resize expression and annotation columns')}" aria-valuemin="0" aria-valuemax="75" aria-valuenow="${Math.round(card.columnRatio * 100)}" title="${h('Drag to resize columns · double-click to reset')}" tabindex="0"></button><span>${h('ANNOTATION')}</span></div>
    <div class="calculation-rows">${card.rows.map(rowMarkup).join('')}</div>
    <div class="row-actions"><button class="add-line" data-action="add-row">${icon('plus')} ${h('Add a line')} <kbd aria-label="Enter">${icon('enter')}</kbd></button><button class="link-total" data-action="link-total" title="${h('Type @ in an expression to link a total')}">${icon('link')} ${h('Link total')}</button></div></div>
    <div class="card-total"><div class="total-meta"><span class="total-label">Total</span><div class="total-format"><button class="currency-select" data-field="currency" data-action="currency-menu" aria-label="${h('Number format')}" aria-haspopup="dialog"><span>${card.currency === 'number' ? h('NUMBER') : card.currency}</span>${icon('chevron-down')}</button>${conversionButton()}</div></div><div class="total-right"><output class="total-value" aria-label="${h('Calculator total')}"></output><button class="icon-button copy-total" data-action="copy-total" aria-label="${h('Copy total')}" title="${h('Copy total as a number')}">${icon('copy')}</button></div></div>
    ${conversionPanel()}
    <button class="resize-handle" aria-label="${h('Resize {name}; use arrow keys', { name })}" aria-keyshortcuts="Enter" title="${h('Drag to resize or double-click to fit content')}">${icon('resize')}</button>
  </article>`;
}

function revealInCard(input) {
  const content = input.closest('.card-content');
  if (isStacked() || content.scrollHeight <= content.clientHeight) return;
  const bounds = content.getBoundingClientRect();
  const field = input.getBoundingClientRect();
  const delta = field.bottom > bounds.bottom ? field.bottom - bounds.bottom : field.top < bounds.top ? field.top - bounds.top : 0;
  content.scrollTop += delta / (board().camera.zoom * BASE_CANVAS_SCALE);
}
function resetCardSize(id) {
  const card = cardById(id);
  if (card.width !== CARD_WIDTH || card.height !== null) {
    checkpoint();
    setCardSize(card, CARD_WIDTH, null);
    saveSoon();
  }
  $(isStacked() ? '.card-menu-button' : '.resize-handle', cardElement(id)).focus({ preventScroll: true });
  toast('Calculator size reset.');
}
function updateCalculation(card) {
  const element = cardElement(card.id);
  if (!element) return;
  if (!element.style.zIndex) element.style.zIndex = ++maxZ;
  const calculation = calculationFor(card);
  const rowElements = $$('.calculation-row', element);
  let relabeled = false;
  calculation.results.forEach((result, index) => {
    const row = card.rows[index];
    const rowElement = rowElements[index];
    const errorElement = $('.row-error', rowElement);
    const resultElement = $('.line-result', rowElement);
    const input = $('.expression-input', rowElement);
    if (input.value !== row.expression) {
      input.value = row.expression;
      input.maxLength = expressionLimit(row.expression);
      relabeled = true;
    }
    const error = row.needsFormatReview ? FORMAT_REVIEW_MESSAGE : result.error;
    const errorText = error ? t(error) : '';
    if (errorElement.firstElementChild.textContent !== errorText) errorElement.firstElementChild.textContent = errorText;
    errorElement.hidden = !error;
    const confirm = $('.confirm-format', errorElement);
    if (confirm) confirm.hidden = !row.needsFormatReview;
    rowElement.classList.toggle('invalid', Boolean(error));
    input.setAttribute('aria-invalid', String(Boolean(error)));
    const isExpression = /[@+*/^%()×÷]|[\d)]\s*[-−]/.test(card.rows[index].expression);
    resultElement.hidden = result.value === null || Boolean(result.error) || !isExpression;
    const lineText = resultElement.hidden ? '' : `= ${formatNumber(result.value)}`;
    if (resultElement.textContent !== lineText) resultElement.textContent = lineText;
  });
  if (relabeled) autosizeCard(element);
  const total = $('.total-value', element);
  const formatted = calculation.hasError ? t('Check a line') : formatNumber(calculation.total, card.currency);
  if (total.textContent !== formatted) total.textContent = formatted;
  total.title = calculation.hasError ? t('Fix the highlighted expression to calculate the total.') : t('Full-precision total: {total}', { total: formatInputNumber(calculation.total, board().inputLocale) });
  total.classList.toggle('total-error', calculation.hasError);
  total.classList.toggle('long-total', formatted.length > 12);
  $('.copy-total', element).disabled = calculation.hasError;
  conversion.update(card, calculation);
}

function recalculate(card) {
  calculations.updateCard(card).forEach(updateCalculation);
}
const mentions = createMentionPicker({ board, calculationFor, closePopover });
const columns = createColumnResizer({ world, cardById, snapshot, finishEdit, pushHistory, saveSoon, closePopover, afterGesture: store.resume });
function suppressNextClick() { suppressClick = true; setTimeout(() => { suppressClick = false; }, 0); }
const renderCards = createCardRenderer(world, cardMarkup);
const canvasController = createCanvasController({
  canvas, world, board, cardElement, isStacked, snapshot, finishEdit, closePopover,
  zoomWithWheel: () => appearance.zoomWithWheel,
  editingLayout: () => columns.active,
  checkpoint, pushHistory, saveSoon, renderWorld, announce, toast,
  selectCard(id, element) { selectedId = id; element.style.zIndex = ++maxZ; },
  suppressNextClick, afterGesture: store.resume
});
const { setCardSize, applyCamera, zoomTo, stepZoom, fit, tidy, setTool, endGesture } = canvasController;
function renderWorld() {
  mentions.close();
  refreshReferenceLabels(board(), t('Calculator'));
  calculations = createBoardCalculator(board());
  canvas.classList.toggle('list-view', board().view === 'list');
  renderCards(board().cards, `${getLanguage()}:${board().inputLocale}:${isStacked()}`);
  $('#empty-board').hidden = board().cards.length > 0;
  $('#calculator-count').textContent = t(board().cards.length === 1 ? '{count} calculator' : '{count} calculators', { count: board().cards.length });
  $$('[data-action="view-canvas"], [data-action="view-list"]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.action === `view-${board().view}`)));
  applyCamera();
  updateInputFormat();
  board().cards.forEach(updateCalculation);
}
function updateBoardTitle() {
  const title = board().title || t('Untitled board');
  $('#breadcrumb-title').textContent = title;
  document.title = `${title} · Margin`;
}
function render() {
  try { sessionStorage.setItem(tabBoardKey, state.activeBoardId); } catch { /* Selection lasts for this visit. */ }
  renderSidebar();
  $('#board-title').value = board().title;
  $('#board-description').value = board().description;
  updateBoardTitle();
  renderWorld();
}

function focusCard(id, field = 'title') {
  const element = cardElement(id);
  selectedId = id;
  if (element) element.style.zIndex = ++maxZ;
  if (isStacked()) element?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const input = $(`[data-field="${field}"]`, element);
  input?.focus({ preventScroll: true });
  input?.select();
}
function addCard() {
  if (board().cards.length >= 200) return toast('This board is full. Start a new board for your next ideas.');
  checkpoint();
  const camera = board().camera;
  const scale = camera.zoom * BASE_CANVAS_SCALE;
  const card = newCard({ title: t('Untitled calculation'), color: COLORS[board().cards.length % COLORS.length], x: Math.round((canvas.clientWidth / 2 - camera.x) / scale - CARD_WIDTH / 2), y: Math.round((Math.min(canvas.clientHeight / 3, 100) - camera.y) / scale) });
  board().cards.push(card);
  renderWorld();
  renderSidebar();
  focusCard(card.id);
  saveSoon();
  announce('New calculator added. Give it a title.');
}
function duplicateCard(id) {
  const source = cardById(id);
  if (!source) return;
  if (board().cards.length >= 200) return toast('This board is full. Start a new board.');
  checkpoint();
  const copy = { ...structuredClone(source), id: uid(), title: t('{name} (copy)', { name: source.title || t('Untitled') }).slice(0, 100), x: source.x + 28, y: source.y + 28, rows: source.rows.map((row) => ({ ...row, id: uid() })) };
  board().cards.push(copy);
  renderWorld();
  renderSidebar();
  focusCard(copy.id);
  saveSoon();
  toast('A fresh take on the same idea.');
}
function deleteCard(id) {
  const index = board().cards.findIndex((item) => item.id === id);
  if (index < 0) return;
  checkpoint();
  const originalBoard = { ...structuredClone(board()), cards: [] };
  const removed = board().cards.splice(index, 1)[0];
  selectedId = null;
  renderWorld();
  renderSidebar();
  saveSoon();
  toast('Calculator removed.', { actionLabel: 'Undo', duration: 8000, action() {
    let target = state.boards.find((item) => item.id === originalBoard.id);
    if ((!target && state.boards.length >= 50) || (target && target.cards.length >= 200)) return toast('Make room on the board before restoring this calculator.');
    checkpoint();
    if (!target) { target = originalBoard; state.boards.push(target); }
    if (!target.cards.some((item) => item.id === removed.id)) target.cards.splice(index, 0, removed);
    state.activeBoardId = target.id;
    render();
    saveSoon();
    toast('Calculator restored.');
  } });
}
function addRow(cardId, afterId) {
  const card = cardById(cardId);
  if (!card) return;
  if (card.rows.length >= 200) return toast('Time for another calculator—this one has 200 lines.');
  checkpoint();
  const index = afterId ? card.rows.findIndex((row) => row.id === afterId) + 1 : card.rows.length;
  const row = newRow(card.rows.length ? '+' : '=');
  card.rows.splice(index, 0, row);
  renderCardRows(card);
  const input = $(`[data-row="${row.id}"] [data-field="expression"]`, cardElement(cardId));
  input.focus({ preventScroll: !isStacked() });
  revealInCard(input);
  saveSoon();
}
function linkTotal(cardId) {
  const input = $$('.expression-input', cardElement(cardId)).at(-1);
  const value = input.value + (input.value.trim() ? ' + @' : '@');
  if (!expressionFits(value)) return toast('This expression is too long.');
  input.focus(); input.value = value;
  input.setSelectionRange(value.length, value.length);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
function renderCardRows(card) {
  const element = cardElement(card.id);
  $('.calculation-rows', element).innerHTML = card.rows.map(rowMarkup).join('');
  autosizeCard(element);
  recalculate(card);
}
function deleteRow(cardId, rowId) {
  const card = cardById(cardId);
  if (!card) return;
  const index = card.rows.findIndex((row) => row.id === rowId);
  if (index < 0) return;
  checkpoint();
  card.rows.splice(index, 1);
  if (!card.rows.length) card.rows.push(newRow('='));
  renderCardRows(card);
  const next = card.rows[Math.min(index, card.rows.length - 1)];
  $(`[data-row="${next.id}"] .expression-input`, cardElement(cardId)).focus({ preventScroll: true });
  saveSoon();
}

function moveLine(cardId, rowId, destination) {
  const card = cardById(cardId);
  if (!card) return;
  const from = card.rows.findIndex(row => row.id === rowId);
  const to = Math.max(0, Math.min(card.rows.length - 1, destination));
  if (from < 0 || from === to) return;
  checkpoint();
  const [row] = card.rows.splice(from, 1);
  card.rows.splice(to, 0, row);
  const element = cardElement(cardId);
  renderCardRows(card);
  const handle = $(`[data-row="${rowId}"] .row-options`, element);
  handle.focus({ preventScroll: !isStacked() });
  revealInCard(handle);
  saveSoon();
  announce(t('Line moved to position {number} of {count}.', { number: to + 1, count: card.rows.length }));
}
function lineMenu(anchor, cardId, rowId) {
  const rows = cardById(cardId).rows;
  const index = rows.findIndex(row => row.id === rowId);
  const last = rows.length - 1;
  const attrs = `data-card-id="${cardId}" data-row-id="${rowId}"`;
  const moveOption = (label, description, symbol, destination) => {
    const name = h(description);
    return menuItem('move-line', label, symbol, `${attrs} data-destination="${destination}" aria-label="${name}" title="${name}" ${destination === index ? 'disabled' : ''}`);
  };
  const moves = [
    moveOption('Top', 'Move line to top', 'chevrons-up', 0),
    moveOption('Up', 'Move line up', 'chevron-up', Math.max(0, index - 1)),
    moveOption('Down', 'Move line down', 'chevron-down', Math.min(last, index + 1)),
    moveOption('Bottom', 'Move line to bottom', 'chevrons-down', last)
  ];
  openPopover(anchor, `line-${rowId}`, [
    `<div class="menu-label">${h('Options for line {number}', { number: index + 1 })}</div>`,
    menuItem('toggle-line', rows[index].excluded ? 'Include in total' : 'Exclude from total', rows[index].excluded ? 'check-circle' : 'pause', attrs),
    menuItem('delete-row', 'Delete line', 'trash', attrs),
    '<div class="menu-rule" role="separator"></div>',
    `<div class="line-moves" role="group" aria-label="${h('Reorder line')}">${moves.join('')}</div>`
  ].join(''), 'Line options');
}

function toggleLine(cardId, rowId) {
  const card = cardById(cardId);
  const row = card.rows.find(item => item.id === rowId);
  checkpoint();
  row.excluded = !row.excluded;
  renderCardRows(card);
  $(`[data-row="${rowId}"] .row-options`, cardElement(cardId)).focus({ preventScroll: true });
  saveSoon();
  announce(row.excluded ? 'Line excluded from the total.' : 'Line included in the total.');
}

function closePopover(restoreFocus = false) {
  if (popover.hidden) return;
  popover.hidden = true;
  popoverAnchor?.setAttribute('aria-expanded', 'false');
  if (restoreFocus && popoverAnchor?.isConnected) popoverAnchor.focus({ preventScroll: true });
  popoverKey = null;
}
function openPopover(anchor, key, html, label = 'Options') {
  mentions.close();
  if (!popover.hidden && popoverKey === key) { closePopover(true); return; }
  closePopover();
  popoverAnchor = anchor;
  popoverKey = key;
  popover.innerHTML = html;
  popover.setAttribute('aria-label', t(label));
  popover.hidden = false;
  anchor.setAttribute('aria-expanded', 'true');
  positionPopover(popover, anchor, /^(currency|operator)-/.test(key));
  ($('[aria-pressed="true"]', popover) || $('button:not(:disabled)', popover))?.focus({ preventScroll: true });
}
function menuItem(action, label, symbol, extra = '') {
  return menuOption({ label: t(label), preview: icon(symbol, 'option-icon'),
    className: action.startsWith('delete') ? 'danger' : '', attributes: `data-action="${action}" ${extra}` });
}
function wheelHint() {
  return t(appearance.zoomWithWheel ? 'Hold Ctrl or ⌘ to scroll vertically in Freeform.' : 'Hold Ctrl or ⌘ to zoom in Freeform.');
}
function boardMenu(anchor) {
  const divider = '<div class="menu-rule"></div>';
  const wheelOption = `<label class="menu-option wheel-preference">
    <span class="option-label"><span id="wheel-zoom-label">${h('Zoom with the scroll wheel')}</span><small id="wheel-zoom-hint">${escape(wheelHint())}</small></span>
    <input type="checkbox" id="wheel-zoom" aria-labelledby="wheel-zoom-label" aria-describedby="wheel-zoom-hint" ${appearance.zoomWithWheel ? 'checked' : ''} />
  </label>`;
  openPopover(anchor, 'board', [
    menuItem('rename-board', 'Rename board', 'edit'), menuItem('duplicate-board', 'Duplicate board', 'copy'), divider,
    menuItem('undo', 'Undo last change', 'undo'), menuItem('redo', 'Redo last change', 'arrow'), divider,
    mobile.matches ? '' : wheelOption + divider,
    menuItem('delete-board', 'Delete board', 'trash')
  ].join(''), 'Board options');
}
function persistAppearance(key) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(appearanceKey)); } catch { /* Replace unreadable preferences with the current settings. */ }
  const preferences = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : { ...appearance };
  preferences[key] = appearance[key];
  try { localStorage.setItem(appearanceKey, JSON.stringify(preferences)); }
  catch { toast('Preference changed for this visit. This browser could not save it.'); }
}
function applyLanguage() {
  setLanguage(appearance.language);
  localizeStatic();
  const language = LANGUAGES.find((item) => item.id === getLanguage());
  $('#language-name').textContent = language.short;
  const button = $('[data-action="language-menu"]');
  button.setAttribute('aria-label', t('Language: {name}', { name: language.name }));
  button.title = t('Change language');
  setSaveStatus(saveStatusMessage, store.unavailable);
  renderToast();
  updateSyncNotice();
  applyTheme();
  applySidebar();
  applyBoardDetails();
}
function languageMenu(anchor) {
  const options = LANGUAGES.map(item => menuOption({ label: item.name, preview: symbolPreview(item.short),
    selected: getLanguage() === item.id, attributes: `data-action="set-language" data-language="${item.id}" lang="${item.id}"` }));
  openPopover(anchor, 'language', `<div class="menu-label">${h('Interface language')}</div>${options.join('')}`, 'Language');
}
function changeLanguage(value) {
  if (!LANGUAGES.some((item) => item.id === value)) return;
  finishEdit();
  appearance.language = value;
  applyLanguage();
  render();
  persistAppearance('language');
  $('[data-action="language-menu"]').focus({ preventScroll: true });
}
function applyTheme() {
  const theme = themes.find((item) => item.id === appearance.theme) || themes[1];
  appearance.theme = theme.id;
  document.documentElement.dataset.theme = theme.id;
  $('link[rel="icon"]').setAttribute('href', `./assets/favicon${theme.id === 'frappe' ? '' : `-${theme.id}`}.svg`);
  $('#theme-name').textContent = theme.name;
  $('#theme-caption').textContent = `Catppuccin ${theme.name}`;
  const button = $('[data-action="theme-menu"]');
  button.setAttribute('aria-label', t('Change theme: Catppuccin {name}', { name: theme.name }));
  button.title = t('Change theme · Catppuccin {name}', { name: theme.name });
  const toolbarColor = $('meta[name="theme-color"]');
  toolbarColor.content = getComputedStyle(document.documentElement).getPropertyValue('--base').trim();
  toolbarColor.removeAttribute('media');
}
function themeMenu(anchor) {
  const options = themes.map(theme => menuOption({ label: theme.name, description: t(theme.description),
    preview: `<span class="theme-preview" data-theme="${theme.id}" aria-hidden="true"><i></i><i></i><i></i></span>`,
    selected: appearance.theme === theme.id, className: 'theme-option',
    attributes: `data-action="set-theme" data-theme-id="${theme.id}" aria-label="Catppuccin ${theme.name}"` }));
  openPopover(anchor, 'theme', `<div class="menu-label">${h('Catppuccin · your flavor')}</div>${options.join('')}`, 'Color theme');
}
function setTheme(id) {
  if (!themes.some((theme) => theme.id === id)) return;
  appearance.theme = id;
  applyTheme();
  persistAppearance('theme');
  $('[data-action="theme-menu"]').focus({ preventScroll: true });
  announce(t('Theme changed to Catppuccin {name}.', { name: $('#theme-name').textContent }));
}
function cardMenu(anchor, cardId) {
  const card = cardById(cardId);
  const attrs = `data-card-id="${cardId}"`;
  const colors = COLORS.map(color => menuOption({ label: t(color[0].toUpperCase() + color.slice(1)),
    preview: `<i class="color-dot" style="--swatch:var(--${color})" aria-hidden="true"></i>`,
    selected: color === card.color, attributes: `data-action="color" ${attrs} data-color="${color}"` }));
  openPopover(anchor, cardId, [
    `<div class="menu-label">${h('A color for this thought')}</div><div class="color-options">${colors.join('')}</div><div class="menu-rule"></div>`,
    menuItem('rename-card', 'Rename calculator', 'edit', attrs),
    isStacked() ? '' : menuItem('fit-card', 'Fit to content', 'fit', attrs),
    menuItem('reset-card-size', 'Reset size', 'resize', attrs),
    menuItem('duplicate-card', 'Duplicate calculator', 'copy', attrs),
    menuItem('copy-total', 'Copy total', 'copy', attrs),
    menuItem('conversion-menu', 'Convert currency', 'exchange', attrs),
    '<div class="menu-rule"></div>', menuItem('delete-card', 'Delete calculator', 'trash', attrs)
  ].join(''), 'Calculator options');
}

const currencyNames = { number: 'Plain number', USD: 'US dollar', BRL: 'Brazilian real', CNY: 'Chinese yuan', EUR: 'Euro', GBP: 'Pound sterling', JPY: 'Japanese yen' };
function conversionMenu(cardId, trigger) {
  const card = cardById(cardId);
  const anchor = trigger.closest('[data-card]') ? trigger : $('.conversion-button', cardElement(cardId));
  const currencies = Object.keys(exchangeSymbols);
  const options = currencies.flatMap(from => currencies.filter(to => ratePair(from, to)).map(to =>
    choice('set-conversion', `${exchangeSymbols[from]} → ${exchangeSymbols[to]}`, `${t(currencyNames[from])} → ${t(currencyNames[to])}`,
      card.conversion && card.currency === from && card.conversionTarget === to, `data-card-id="${cardId}" data-currency="${from}" data-to="${to}"`)));
  openPopover(anchor, `conversion-${cardId}`, `<div class="menu-label">${h('Currency conversion')}</div><p class="menu-explanation">${h('Choose a direction, then click Convert below the total.')}</p>${options.join('')}<p class="menu-explanation">${h('Uses the latest available market midpoint. Fees and taxes are not included.')}</p>${card.conversion ? menuItem('remove-conversion', 'Remove conversion', 'close', `data-card-id="${cardId}"`) : ''}`, 'Currency conversion');
}

function setConversion(id, from, to) {
  const card = cardById(id);
  if (!card || (from && !ratePair(from, to))) return;
  checkpoint();
  selectedId = id;
  conversion.clear(id);
  card.conversion = Boolean(from);
  card.conversionTarget = to ?? null;
  if (from) card.currency = from;
  setCardSize(card, card.width, card.height);
  $('.currency-select span', cardElement(id)).textContent = card.currency === 'number' ? t('NUMBER') : card.currency;
  updateCalculation(card);
  saveSoon();
  const trigger = from && popoverAnchor?.matches('.conversion-direction') ? popoverAnchor : $('.conversion-button', cardElement(id));
  trigger.focus({ preventScroll: true });
}

function choice(action, label, description, selected, attributes, preview = icon('exchange', 'option-icon')) {
  return menuOption({ label: t(label), description: t(description), preview, className: 'choice-option', selected,
    attributes: `data-action="${action}" ${attributes}` });
}
function currencyMenu(anchor, id) {
  const symbols = { ...exchangeSymbols, number: '#', USD: '$', EUR: '€', GBP: '£', JPY: '¥' };
  openPopover(anchor, `currency-${id}`, `<div class="menu-label">${h('Number format')}</div>${CURRENCIES.map(value => choice('set-currency', value === 'number' ? 'NUMBER' : value, currencyNames[value], cardById(id).currency === value, `data-card-id="${id}" data-currency="${value}"`, symbolPreview(symbols[value]))).join('')}`, 'Number format');
}
function setCurrency(id, value) {
  if (!CURRENCIES.includes(value)) return;
  const card = cardById(id);
  if (card.currency !== value) {
    checkpoint();
    const target = value === card.conversionTarget ? card.currency : card.conversionTarget;
    card.conversion = card.conversion && Boolean(ratePair(value, target));
    card.conversionTarget = card.conversion ? target : null;
    card.currency = value; conversion.clear(id);
    $('.currency-select span', cardElement(id)).textContent = value === 'number' ? t('NUMBER') : value;
    updateCalculation(card); saveSoon();
  }
  $('.currency-select', cardElement(id)).focus({ preventScroll: true });
}
function operatorMenu(anchor, id, rowId) {
  const row = cardById(id).rows.find(row => row.id === rowId);
  openPopover(anchor, `operator-${rowId}`, `<div class="menu-label">${h('Line operation')}</div>${[['=', 'Set'], ['+', 'Add'], ['-', 'Subtract'], ['*', 'Multiply'], ['/', 'Divide']].map(([value, label]) => choice('set-operator', label, '', row.operator === value, `data-card-id="${id}" data-row-id="${rowId}" data-operator="${value}"`, symbolPreview(operationSymbol(value)))).join('')}`, 'Line operation');
}
function setOperator(id, rowId, value) {
  if (!['=', '+', '-', '*', '/'].includes(value)) return;
  const row = cardById(id).rows.find(row => row.id === rowId);
  const button = $(`[data-row="${rowId}"] .row-operator`, cardElement(id));
  if (row.operator !== value) {
    checkpoint(); row.operator = value;
    button.dataset.operation = value; button.textContent = operationSymbol(value);
    recalculate(cardById(id)); saveSoon();
  }
  button.focus({ preventScroll: true });
}

function updateInputFormat() {
  const brazilian = board().inputLocale === 'pt-BR';
  const button = $('[data-action="input-format"]');
  button.textContent = t('Numbers: {example}', { example: brazilian ? '1.234,56' : '1,234.56' });
  button.title = t(brazilian ? 'Input: comma decimals, period thousands' : 'Input: period decimals, comma thousands');
  button.setAttribute('aria-label', `${t('Number input format')}: ${brazilian ? '1.234,56' : '1,234.56'}`);
  $$('.expression-input', world).forEach(input => { input.title = button.title; });
}
function inputFormatMenu(anchor) {
  const options = [['en-US', '1,234.56', 'Period decimals'], ['pt-BR', '1.234,56', 'Comma decimals']].map(([locale, example, label]) =>
    choice('set-input-format', label, example, board().inputLocale === locale, `data-locale="${locale}"`, symbolPreview(locale === 'pt-BR' ? '1,2' : '1.2')));
  openPopover(anchor, 'input-format', `<div class="menu-label">${h('Number input format')}</div>${options.join('')}<p class="menu-explanation">${h('Existing expressions are converted without changing their values.')}</p>`, 'Number input format');
}
function setInputFormat(locale) {
  if (!['en-US', 'pt-BR'].includes(locale) || locale === board().inputLocale) return;
  checkpoint();
  const results = new Set();
  for (const card of board().cards) for (const row of card.rows) results.add(convertRowFormat(row, board().inputLocale, locale));
  board().inputLocale = locale;
  renderWorld(); saveSoon();
  if (results.has('review')) toast('Number format changed. Unrecognized numbers were kept as typed; review the highlighted lines.', { duration: 8000 });
  else if (results.has('retained')) toast('Number format changed. Numbers already in the new format were kept as typed.');
  else toast('Number format changed. Your calculation values are unchanged.');
}

function confirmFormat(cardId, rowId) {
  const card = cardById(cardId);
  const row = card?.rows.find(item => item.id === rowId);
  if (!row?.needsFormatReview) return;
  checkpoint();
  row.needsFormatReview = false;
  renderCardRows(card);
  $(`[data-row="${rowId}"] .expression-input`, cardElement(cardId)).focus({ preventScroll: true });
  saveSoon();
}

function updateSyncNotice() {
  const element = $('#sync-notice');
  const conflict = store.conflicted;
  element.hidden = !conflict && !recoveryList.length;
  $('span', element).textContent = t(conflict ? 'Another tab saved changes. Your edits are safe here; review both versions.' : 'A recovery copy of unsaved work is available.');
  $('button', element).textContent = t('Review');
}
function showStorageReview() {
  if (!store.conflicted) {
    const recovery = recoveryList[0];
    if (recovery) showRestorePreview(recovery.workspace, recovery.key);
    return;
  }
  dialog.innerHTML = `${dialogHeader('Changes in another tab')}<p>${h('Your edits have not replaced the version saved in another tab. Keep both as separate boards, or load the saved version and discard these local edits.')}</p>
    <div class="dialog-options">${menuItem('export', 'Download this version', 'download')}
      ${menuItem('load-saved', 'Load saved version', 'undo')}${menuItem('keep-both', 'Keep both versions', 'copy')}</div>`;
  dialog.showModal();
}
async function resolveConflict(keepBoth) {
  try {
    finishEdit();
    await (keepBoth ? store.keepBoth() : store.loadSaved());
    dialog.close(); updateSyncNotice();
    toast(keepBoth ? 'Both versions are saved as separate boards.' : 'Loaded the saved workspace.');
  } catch (error) { toast(error.message, { duration: 8000 }); }
}
function showRestorePreview(workspace, recoveryKey) {
  pendingBackup = { workspace, recoveryKey };
  const count = workspace.boards.length;
  const calculators = workspace.boards.reduce((sum, item) => sum + item.cards.length, 0);
  const contents = {
    boards: t(count === 1 ? '{count} board' : '{count} boards', { count }),
    calculators: t(calculators === 1 ? '{count} calculator' : '{count} calculators', { count: calculators })
  };
  dialog.innerHTML = `${dialogHeader(recoveryKey ? 'Recover unsaved work' : 'Restore a workspace')}<p>${h('This backup contains {boards} and {calculators}.', contents)}</p><p>${h('Restoring replaces your current workspace. You can download the current version first, or undo the restore afterward.')}</p>
    <div class="dialog-options">${menuItem('export', 'Download current workspace', 'download')}
      ${menuItem('close-dialog', 'Cancel', 'close')}${menuItem('confirm-restore', 'Restore workspace', 'undo')}</div>`;
  dialog.showModal();
}
async function confirmRestore() {
  if (!pendingBackup || restoreAttempt) return;
  const backup = pendingBackup;
  const attempt = new AbortController();
  restoreAttempt = attempt;
  const button = $('[data-action="confirm-restore"]', dialog);
  button.disabled = true;
  try {
    await store.restore(backup.workspace, attempt.signal);
    if (backup.recoveryKey) store.discardRecovery(backup.recoveryKey);
    pendingBackup = null;
    dialog.close();
    toast('Workspace restored.');
  } catch (error) {
    if (!attempt.signal.aborted) {
      if (store.conflicted) dialog.close();
      toast(error.message, { duration: 8000 });
    }
  } finally {
    restoreAttempt = null;
    button.disabled = false;
  }
}

function dialogHeader(title) { return `<div class="dialog-top"><h2 id="dialog-title">${h(title)}</h2><button class="icon-button" data-action="close-dialog" aria-label="${h('Close dialog')}">${icon('close')}</button></div>`; }
function showNewBoard() {
  if (state.boards.length >= 50) return toast('You have 50 boards. Export a backup and make room for a new one.');
  closePopover();
  dialog.innerHTML = `${dialogHeader('A fresh space.')}<p>${h('Give your next set of what-ifs a home.')}</p><form data-form="new-board"><label class="field-label">${h('Board name')}<input class="text-field" name="title" maxlength="100" required placeholder="${h('The next big thing')}" autocomplete="off" /></label><label class="field-label">${h('A little context')} <span class="muted">${h('(optional)')}</span><textarea class="text-field" name="description" maxlength="300" placeholder="${h('What are you working out?')}"></textarea></label><div class="dialog-actions"><button type="button" class="button" data-action="close-dialog">${h('Maybe later')}</button><button type="submit" class="button button-primary">${h('Create board')} ${icon('arrow')}</button></div></form>`;
  dialog.showModal();
  $('input', dialog).focus();
}
function showHelp() {
  closePopover();
  dialog.innerHTML = dialogHeader('Help') + helpContent(!mobile.matches, appearance.zoomWithWheel);
  dialog.showModal();
}
function switchBoard(id) {
  if (!state.boards.some((item) => item.id === id)) return;
  finishEdit();
  state.activeBoardId = id;
  selectedId = null;
  closePopover();
  if (mobile.matches) setSidebar(false);
  canvas.scrollTop = 0;
  render();
}
function duplicateBoard() {
  if (state.boards.length >= 50) return toast('You have reached 50 boards.');
  checkpoint();
  const copy = validateWorkspace({ version: 1, activeBoardId: board().id, boards: [board()] }, { freshIds: true }).boards[0];
  copy.title = t('{name} (copy)', { name: copy.title || t('Untitled') }).slice(0, 100);
  state.boards.push(copy);
  state.activeBoardId = copy.id;
  render();
  saveSoon();
  toast('Board duplicated. Explore another possibility.');
}
function deleteBoard() {
  checkpoint();
  const index = state.boards.findIndex((item) => item.id === state.activeBoardId);
  const removed = state.boards.splice(index, 1)[0];
  let fallbackId;
  const fallbackTitle = t('My scratchpad');
  if (!state.boards.length) { const fallback = newBoard(fallbackTitle, '', getLocale()); fallbackId = fallback.id; state.boards.push(fallback); }
  state.activeBoardId = state.boards[Math.min(index, state.boards.length - 1)].id;
  render();
  saveSoon();
  toast('Board removed.', { actionLabel: 'Undo', duration: 8000, action() {
    if (state.boards.length >= 50) return toast('Make room before restoring this board.');
    checkpoint();
    state.boards = state.boards.filter((item) => item.id !== fallbackId || item.cards.length || item.title !== fallbackTitle || item.description);
    if (!state.boards.some((item) => item.id === removed.id)) state.boards.splice(index, 0, removed);
    state.activeBoardId = removed.id;
    render();
    saveSoon();
    toast('Board restored.');
  } });
}

function exportWorkspace() {
  finishEdit();
  downloadWorkspace(state);
  toast('A little backup for peace of mind.');
}
async function importWorkspace(file) {
  if (!file) return;
  try {
    const imported = await readBackup(file);
    if (importMode === 'restore') { showRestorePreview(imported); return; }
    if (state.boards.length + imported.boards.length > 50) {
      pendingBackup = { workspace: imported };
      toast('Adding this backup would exceed 50 boards. You can restore it instead.', { actionLabel: 'Restore', action: () => showRestorePreview(imported), duration: 10000 });
      return;
    }
    checkpoint();
    state.boards.push(...imported.boards);
    state.activeBoardId = imported.activeBoardId;
    render();
    saveSoon();
    const count = imported.boards.length;
    toast(count === 1 ? '{count} board imported. Welcome back.' : '{count} boards imported. Welcome back.', { values: { count } });
  } catch (error) { toast(error instanceof SyntaxError ? 'That file is not valid JSON. Choose a Margin backup.' : error.message, { duration: 6500 }); }
  finally { $('#import-file').value = ''; }
}
async function copyTotal(id) {
  const card = cardById(id);
  if (!card) return;
  const { total, hasError } = calculationFor(card);
  if (hasError) return toast('Fix the highlighted line before copying the total.');
  await copyNumber(total, card.currency);
}
async function copyConverted(id) {
  const card = cardById(id);
  const converted = card && conversion.result(card);
  if (converted) await copyNumber(converted.value, converted.currency);
}
async function copyNumber(total, currency) {
  const value = formatClipboardNumber(total, board().inputLocale);
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
    else {
      const field = document.createElement('textarea');
      field.value = value;
      field.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.append(field);
      field.select();
      const copied = document.execCommand('copy');
      field.remove();
      if (!copied) throw new Error('Clipboard unavailable');
    }
    toast('{total} copied.', { region: copyToast, values: { total: formatNumber(total, currency) } });
  } catch {
    dialog.innerHTML = `${dialogHeader('Your total, ready to copy.')}<p>${h('Select this number and copy it with Ctrl+C or ⌘C.')}</p><input class="text-field" readonly aria-label="${h('Total to copy')}" value="${value}" />`;
    dialog.showModal();
    $('input', dialog).select();
  }
}

function applySidebar() {
  const open = mobile.matches ? mobileSidebarOpen : !appearance.sidebarCollapsed;
  const button = $('[data-action="toggle-sidebar"]');
  const label = t(mobile.matches ? (open ? 'Close navigation' : 'Open navigation') : (open ? 'Collapse sidebar' : 'Expand sidebar'));
  document.documentElement.dataset.sidebarCollapsed = String(appearance.sidebarCollapsed);
  $('#app').classList.toggle('sidebar-open', mobile.matches && mobileSidebarOpen);
  $('#sidebar').inert = !open;
  $('#main').inert = mobile.matches && open;
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-label', label);
  button.title = label;
  button.innerHTML = icon(mobile.matches ? 'menu' : open ? 'sidebar-close' : 'sidebar-open');
}
function setSidebar(open) {
  closePopover();
  const returnFocus = !open && $('#sidebar').contains(document.activeElement);
  if (mobile.matches) mobileSidebarOpen = open;
  else appearance.sidebarCollapsed = !open;
  applySidebar();
  if (returnFocus) $('[data-action="toggle-sidebar"]').focus({ preventScroll: true });
  if (mobile.matches && open) $('.board-nav', $('#sidebar'))?.focus();
  if (!mobile.matches) persistAppearance('sidebarCollapsed');
}
function applyBoardDetails() {
  const collapsed = appearance.boardDetailsCollapsed;
  const button = $('[data-action="toggle-board-details"]');
  document.documentElement.dataset.boardDetailsCollapsed = String(collapsed);
  button.setAttribute('aria-expanded', String(!collapsed));
  button.title = t(collapsed ? 'Expand board details' : 'Collapse board details');
  $('#board-details-action').textContent = button.title;
}
function setBoardDetailsCollapsed(collapsed) {
  appearance.boardDetailsCollapsed = collapsed;
  applyBoardDetails();
  persistAppearance('boardDetailsCollapsed');
}
document.addEventListener('click', (event) => {
  if (suppressClick) { event.preventDefault(); return; }
  const target = event.target.closest('[data-action]');
  if (!target || target.disabled) return;
  const action = target.dataset.action;
  const cardId = target.dataset.cardId || target.closest('[data-card]')?.dataset.card;
  const rowId = target.dataset.rowId || target.closest('[data-row]')?.dataset.row;
  if (popover.contains(target)) closePopover(true);
  switch (action) {
    case 'add-card': addCard(); break;
    case 'new-board': showNewBoard(); break;
    case 'switch-board': switchBoard(target.dataset.boardId); break;
    case 'add-row': addRow(cardId); break;
    case 'line-menu': lineMenu(target, cardId, rowId); break;
    case 'toggle-line': toggleLine(cardId, rowId); break;
    case 'move-line': moveLine(cardId, rowId, Number(target.dataset.destination)); break;
    case 'delete-row': deleteRow(cardId, rowId); break;
    case 'confirm-format': confirmFormat(cardId, rowId); break;
    case 'card-menu': cardMenu(target, cardId); break;
    case 'theme-menu': themeMenu(target); break;
    case 'set-theme': setTheme(target.dataset.themeId); break;
    case 'language-menu': languageMenu(target); break;
    case 'set-language': changeLanguage(target.dataset.language); break;
    case 'rename-card': focusCard(cardId); break;
    case 'reset-card-size': resetCardSize(cardId); break;
    case 'fit-card': canvasController.fitCardToContent(cardById(cardId)); $('.resize-handle', cardElement(cardId)).focus({ preventScroll: true }); break;
    case 'duplicate-card': duplicateCard(cardId); break;
    case 'delete-card': deleteCard(cardId); break;
    case 'copy-total': copyTotal(cardId); break;
    case 'conversion-menu': conversionMenu(cardId, target); break;
    case 'set-conversion': setConversion(cardId, target.dataset.currency, target.dataset.to); break;
    case 'remove-conversion': setConversion(cardId); break;
    case 'convert-currency': conversion.convert(cardById(cardId)); break;
    case 'currency-menu': currencyMenu(target, cardId); break;
    case 'operator-menu': operatorMenu(target, cardId, rowId); break;
    case 'set-currency': setCurrency(cardId, target.dataset.currency); break;
    case 'set-operator': setOperator(cardId, target.dataset.rowId, target.dataset.operator); break;
    case 'link-total': linkTotal(cardId); break;
    case 'copy-converted': copyConverted(cardId); break;
    case 'input-format': inputFormatMenu(target); break;
    case 'set-input-format': setInputFormat(target.dataset.locale); break;
    case 'review-storage': showStorageReview(); break;
    case 'keep-both': resolveConflict(true); break;
    case 'load-saved': resolveConflict(false); break;
    case 'confirm-restore': confirmRestore(); break;
    case 'color': {
      if (!COLORS.includes(target.dataset.color)) break;
      checkpoint();
      const card = cardById(cardId);
      card.color = target.dataset.color;
      cardElement(cardId).style.setProperty('--accent', `var(--${card.color})`);
      saveSoon();
      break;
    }
    case 'tidy': tidy(); break;
    case 'fit': fit(); break;
    case 'zoom-in': stepZoom(1); break;
    case 'zoom-out': stepZoom(-1); break;
    case 'zoom-level': case 'zoom-reset': zoomTo(1); break;
    case 'tool-select': setTool('select'); break;
    case 'tool-hand': setTool('hand'); break;
    case 'view-canvas': case 'view-list': {
      finishEdit(); board().view = action === 'view-list' ? 'list' : 'canvas'; closePopover(); renderWorld(); saveSoon(); break;
    }
    case 'board-menu': boardMenu(target); break;
    case 'toggle-board-details': setBoardDetailsCollapsed(!appearance.boardDetailsCollapsed); break;
    case 'rename-board':
      if (appearance.boardDetailsCollapsed) setBoardDetailsCollapsed(false);
      $('#board-title').focus(); $('#board-title').select(); break;
    case 'duplicate-board': duplicateBoard(); break;
    case 'delete-board': deleteBoard(); break;
    case 'export-menu': openPopover(target, 'export', `${menuItem('export', 'Export workspace', 'download')}${menuItem('import', 'Import a workspace', 'upload')}${menuItem('restore-backup', 'Restore a backup', 'undo')}<div class="menu-rule"></div>${menuItem('print', 'Print this board', 'print')}`, 'Export and import'); break;
    case 'export': exportWorkspace(); break;
    case 'import': importMode = 'add'; $('#import-file').click(); break;
    case 'restore-backup': importMode = 'restore'; $('#import-file').click(); break;
    case 'print': window.print(); break;
    case 'help': showHelp(); break;
    case 'close-dialog': restoreAttempt?.abort(); dialog.close(); break;
    case 'undo': undo(); break;
    case 'redo': redo(); break;
    case 'toggle-sidebar': setSidebar($('#sidebar').inert); break;
    case 'close-sidebar': setSidebar(false); break;
    case 'toast-action': { const callback = currentToast?.action; hideToast(); callback?.(); break; }
  }
});

let pressedTouchControl = null;
function releaseTouchControl() {
  pressedTouchControl?.removeAttribute('data-touch-pressed');
  pressedTouchControl = null;
}
document.addEventListener('pointerdown', event => {
  if (!event.isPrimary) return;
  const root = document.documentElement;
  const touch = event.pointerType === 'touch';
  root.dataset.inputMode = 'pointer';
  root.toggleAttribute('data-touch-input', touch);
  releaseTouchControl();
  if (touch) {
    pressedTouchControl = event.target.closest('button:enabled, summary');
    pressedTouchControl?.setAttribute('data-touch-pressed', '');
  }
}, true);
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, event => {
    if (event.pointerType === 'touch' && event.isPrimary) releaseTouchControl();
  }, true);
}
window.addEventListener('blur', releaseTouchControl);
document.addEventListener('pointermove', event => {
  if (event.pointerType !== 'touch') document.documentElement.removeAttribute('data-touch-input');
}, { capture: true, passive: true });
document.addEventListener('pointerdown', (event) => {
  if (!popover.hidden && !popover.contains(event.target) && !popoverAnchor?.contains(event.target)) closePopover();
  const element = event.target.closest('[data-card]');
  if (element && selectedId !== element.dataset.card) { selectedId = element.dataset.card; element.style.zIndex = ++maxZ; }
});
document.addEventListener('focusin', (event) => {
  const element = event.target.closest('[data-card]');
  if (element) { selectedId = element.dataset.card; element.style.zIndex = ++maxZ; }
});
document.addEventListener('focusout', (event) => { if (editSession?.element === event.target) finishEdit(); });

world.addEventListener('paste', event => {
  const input = event.target;
  if (!input.matches('.expression-input') || !event.clipboardData) return;
  const text = event.clipboardData.getData('text/plain');
  const start = input.selectionStart, end = input.selectionEnd;
  if (text.includes('@[') || input.value.includes('@[')) {
    const pasted = input.value.slice(0, start) + text + input.value.slice(end);
    const limit = expressionLimit(pasted);
    if (pasted.length > limit) { event.preventDefault(); toast('This expression is too long.'); return; }
    input.maxLength = limit;
  }
  const space = input.maxLength - (input.value.length - (end - start));
  if (text.length > space) {
    if (/^\s*[+\-−]?[\d.,]+(?:[eE][+-]?\d+)?\s*$/.test(text)) {
      event.preventDefault();
      toast('This expression is too long.');
    }
    return;
  }
  const edit = numberPasteEdit(input.value, start, end, text, board().inputLocale);
  if (!edit) return;
  event.preventDefault();
  if (input.value.length - (edit.end - edit.start) + edit.insert.length > input.maxLength) {
    toast('This expression is too long.');
    return;
  }
  input.setSelectionRange(edit.start, edit.end);
  // insertText makes the formatted paste one native undo step in a textarea.
  if (!document.execCommand('insertText', false, edit.insert)) {
    input.setRangeText(edit.insert, edit.start, edit.end, 'end');
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: edit.insert }));
  }
  input.setSelectionRange(edit.caret, edit.caret);
});

document.addEventListener('input', (event) => {
  const input = event.target;
  const field = input.dataset.field;
  if (!field || input.tagName === 'SELECT') return;
  if (editSession?.element !== input) { finishEdit(); editSession = { element: input, before: snapshot() }; }
  if (field === 'board-title' || field === 'board-description') {
    board()[field === 'board-title' ? 'title' : 'description'] = input.value;
    if (field === 'board-title') {
      updateBoardTitle();
      renderSidebar();
    }
  } else {
    const element = input.closest('[data-card]');
    const card = cardById(element?.dataset.card);
    if (!card) return;
    const rowId = input.closest('[data-row]')?.dataset.row;
    if (rowId) {
      const row = card.rows.find((item) => item.id === rowId);
      if (field === 'annotation') { row.annotation = input.value; input.title = input.value; autosize(input); }
      if (field === 'expression') {
        const limit = expressionLimit(input.value);
        // Removing a link delimiter also removes its label allowance. Keep the last
        // storable expression if a native edit would exceed the remaining budget.
        if (input.value.length > limit) {
          const caret = input.selectionStart;
          input.value = row.expression;
          input.setSelectionRange(caret, caret);
          return toast('This expression is too long.');
        }
        mentions.updateRow(input, row, event.inputType);
        input.maxLength = limit;
        recalculate(card); autosizeCard(element); mentions.show(input);
      }
    } else if (field === 'title' || field === 'description') {
      card[field] = input.value;
      if (field === 'description') autosize(input);
      if (field === 'title') {
        const relabeled = refreshReferenceLabels(board(), t('Calculator'));
        calculations.titlesChanged(relabeled).forEach(updateCalculation);
        element.setAttribute('aria-label', input.value || t('Untitled calculation'));
        $('.drag-handle', element).setAttribute('aria-label', t('Move {name}; use arrow keys', { name: input.value || t('calculator') }));
        $('.resize-handle', element).setAttribute('aria-label', t('Resize {name}; use arrow keys', { name: input.value || t('calculator') }));
        $('.card-menu-button', element).setAttribute('aria-label', t('Options for {name}', { name: input.value || t('calculator') }));
      }
    }
  }
  saveSoon();
});
document.addEventListener('change', (event) => {
  if (event.target === $('#import-file')) { importWorkspace(event.target.files[0]); return; }
  if (event.target.id === 'wheel-zoom') {
    appearance.zoomWithWheel = event.target.checked;
    document.documentElement.dataset.zoomWithWheel = String(appearance.zoomWithWheel);
    $('#wheel-zoom-hint').textContent = wheelHint();
    persistAppearance('zoomWithWheel');
  }
});
document.addEventListener('submit', (event) => {
  if (event.target.dataset.form !== 'new-board') return;
  event.preventDefault();
  const form = event.target;
  const title = form.elements.title.value.trim();
  if (!title) { form.elements.title.setCustomValidity(t('Give your board a name.')); form.elements.title.reportValidity(); return; }
  checkpoint();
  const created = newBoard(title, form.elements.description.value.trim(), getLocale());
  state.boards.push(created);
  state.activeBoardId = created.id;
  dialog.close();
  if (mobile.matches) setSidebar(false);
  render();
  saveSoon();
  $('#empty-board button').focus();
});
dialog.addEventListener('input', (event) => { if (event.target.name === 'title') event.target.setCustomValidity(''); });
dialog.addEventListener('cancel', () => restoreAttempt?.abort());
dialog.addEventListener('close', () => { restoreAttempt?.abort(); pendingBackup = null; store.resume(); });
dialog.addEventListener('invalid', (event) => { if (event.target.name === 'title' && event.target.validity.valueMissing) event.target.setCustomValidity(t('Give your board a name.')); }, true);
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});

document.addEventListener('keydown', (event) => {
  document.documentElement.dataset.inputMode = 'keyboard';
  if (event.key === 'Tab' && mobileSidebarOpen && !dialog.open) {
    const controls = $$('a,button:not(:disabled)', $('#sidebar')).filter(element => element.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && (document.activeElement === first || !$('#sidebar').contains(document.activeElement))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    return;
  }
  const target = event.target;
  if (mentions.handleKey(event) || columns.handleKey(event)) return;
  const editing = target.matches('input,textarea,select,[contenteditable="true"]');
  const key = event.key.toLowerCase();
  const mod = event.ctrlKey || event.metaKey;
  if (event.key === 'Escape') {
    if (canvasController.active) { event.preventDefault(); endGesture(true); }
    else if (!popover.hidden) { event.preventDefault(); closePopover(true); }
    else if ($('#app').classList.contains('sidebar-open')) { setSidebar(false); $('[data-action="toggle-sidebar"]').focus(); }
    else if (!dialog.open && editing) target.blur();
    return;
  }
  if (dialog.open) return;
  if (canvasController.active || columns.active) { event.preventDefault(); return; }
  if (!popover.hidden && popover.contains(target)) {
    const moveGroup = ['ArrowLeft', 'ArrowRight'].includes(event.key) && target.closest('.line-moves');
    if (moveGroup || ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const buttons = $$('button:not(:disabled), input[type="checkbox"]', moveGroup || popover);
      const index = buttons.indexOf(document.activeElement);
      const step = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1;
      buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + step + buttons.length) % buttons.length]?.focus();
    }
    return;
  }
  if (target.matches('.expression-input,.annotation-input') && event.key === 'Enter' && !event.isComposing) {
    event.preventDefault();
    const card = cardById(target.closest('[data-card]').dataset.card);
    const rowId = target.closest('[data-row]').dataset.row;
    const index = card.rows.findIndex((row) => row.id === rowId);
    if (event.shiftKey || index === card.rows.length - 1) addRow(card.id, rowId);
    else {
      const input = $(`[data-row="${card.rows[index + 1].id}"] .expression-input`, cardElement(card.id));
      input.focus({ preventScroll: !isStacked() });
      revealInCard(input);
    }
    return;
  }
  if (editing) return;
  if (canvasController.handleKey(event)) return;
  if (mod && key === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); }
  else if (mod && key === 'y') { event.preventDefault(); redo(); }
  else if (mod && key === 'd' && selectedId) { event.preventDefault(); duplicateCard(selectedId); }
  else if (mod || event.altKey) return;
  else if (key === 'n') { event.preventDefault(); addCard(); }
  else if (key === 'f') { event.preventDefault(); fit(); }
  else if (key === 'h') setTool('hand');
  else if (key === 'v') setTool('select');
  else if (key === '?') { event.preventDefault(); showHelp(); }
  else if (key === 'delete' && selectedId) { event.preventDefault(); deleteCard(selectedId); }
  else if (event.code === 'Space' && !isStacked() && !target.matches('button,a')) { event.preventDefault(); canvasController.setSpace(true); }
});
document.addEventListener('keyup', (event) => { if (event.code === 'Space') { canvasController.setSpace(false); } });
window.addEventListener('blur', () => { canvasController.setSpace(false); endGesture(true); });
window.addEventListener('resize', () => { endGesture(true); closePopover(); $$('.calculator', world).forEach(autosizeCard); });
window.matchMedia('print').addEventListener('change', () => { $$('.calculator', world).forEach(autosizeCard); });
mobile.addEventListener('change', () => { mobileSidebarOpen = false; applySidebar(); });

hydrateIcons();
applyLanguage();
render();
document.fonts.ready.then(() => { $$('.calculator', world).forEach(autosizeCard); });
if (store.fresh) await store.persist();
recoveryList = store.recoveries();
updateSyncNotice();
if (store.blocked) {
  setSaveStatus('Not saved · export a backup', true);
  toast('Your saved workspace could not be opened. It has been left untouched; export this session to keep new work.', { duration: 12000 });
}
