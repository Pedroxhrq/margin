import { $, escape } from './dom.mjs';
import { bindReferences, mentionToken, referenceNames } from './references.mjs';
import { expressionFits, formatNumber } from './math.mjs';
import { t } from './i18n.mjs';
import { icon } from './icons.mjs';
import { menuOption, positionPopover } from './menu-options.mjs';

export function createMentionPicker({ board, calculationFor, closePopover }) {
  const popup = document.createElement('div');
  popup.id = 'mention-picker'; popup.className = 'popover mention-picker'; popup.hidden = true;
  popup.setAttribute('role', 'listbox'); popup.setAttribute('aria-label', t('Link a calculator total'));
  document.body.append(popup);
  const edits = new WeakMap(), histories = new WeakMap();
  document.addEventListener('beforeinput', ({ target }) => {
    if (target.matches('.expression-input')) edits.set(target, { start: target.selectionStart, end: target.selectionEnd });
  });
  function updateRow(input, row, inputType) {
    const edit = edits.get(input);
    edits.delete(input);
    let history = histories.get(input);
    // Native undo restores text and may group several keystrokes. Restore the
    // matching binding snapshot in the same direction as the browser's edit.
    if (history && (inputType === 'historyUndo' || inputType === 'historyRedo')) {
      const step = inputType === 'historyUndo' ? -1 : 1;
      for (let i = history.index + step; i >= 0 && i < history.entries.length; i += step) {
        if (history.entries[i].expression === input.value) {
          Object.assign(row, history.entries[i]);
          history.index = i;
          return;
        }
      }
    }
    const before = { expression: row.expression, references: row.references, needsFormatReview: row.needsFormatReview };
    bindReferences(row, board(), input.value, { ...edit, caret: input.selectionStart });
    if (before.expression !== row.expression) row.needsFormatReview = false;
    if (!history && !before.needsFormatReview && !Object.keys(before.references).length && !Object.keys(row.references).length) return;
    if (JSON.stringify(before.references) === JSON.stringify(row.references)) row.references = before.references;
    if (before.expression === row.expression && before.references === row.references) return;
    if (!history) {
      history = { entries: [before], index: 0 };
      histories.set(input, history);
    }
    history.entries.splice(history.index + 1);
    history.entries.push({ expression: row.expression, references: row.references, needsFormatReview: row.needsFormatReview });
    // The browser can undo a long run of typing as one step. Keep its binding
    // snapshots with the textarea for the lifetime of that native edit history.
    history.index = history.entries.length - 1;
  }
  let active;
  function close() {
    active?.input.setAttribute('aria-expanded', 'false');
    active?.input.removeAttribute('aria-activedescendant');
    popup.hidden = true; active = null;
  }
  function select(index) {
    if (!active) return;
    active.index = (index + active.cards.length) % active.cards.length;
    [...popup.querySelectorAll('[role="option"]')].forEach((item, i) => item.setAttribute('aria-selected', String(i === active.index)));
    active.input.setAttribute('aria-activedescendant', `mention-option-${active.index}`);
    $(`#mention-option-${active.index}`, popup)?.scrollIntoView({ block: 'nearest' });
  }
  function show(input) {
    const position = input.selectionStart;
    const match = input.value.slice(0, position).match(/@([^@\[\]\n]*)$/);
    if (!match) { close(); return; }
    closePopover();
    const self = input.closest('[data-card]').dataset.card;
    const labels = referenceNames(board(), t('Calculator'));
    const cards = board().cards.filter(card => card.id !== self && labels.get(card.id).toLocaleLowerCase().includes(match[1].toLocaleLowerCase()));
    active = { input, start: position - match[0].length, end: position, cards, labels, index: 0 };
    popup.setAttribute('aria-label', t('Link a calculator total'));
    popup.innerHTML = `<div class="menu-label">${escape(t('Link a calculator total'))}</div>` + (cards.length ? cards.map((card, index) => {
      const result = calculationFor(card);
      return menuOption({ label: labels.get(card.id),
        description: result.hasError ? t('Check a line') : formatNumber(result.total, card.currency, board().inputLocale),
        preview: icon('link', 'option-icon'), selected: index === 0, listbox: true,
        attributes: `role="option" id="mention-option-${index}" data-index="${index}" tabindex="-1"` });
    }).join('') : `<p class="menu-explanation">${escape(t('No other calculators match.'))}</p>`);
    popup.hidden = false;
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', popup.id); input.setAttribute('aria-expanded', 'true');
    positionPopover(popup, input, true);
    if (cards.length) select(0);
  }
  function insert(index) {
    if (!active?.cards[index]) return;
    const { input, start, end, cards, labels } = active;
    const target = cards[index], token = mentionToken(labels.get(target.id));
    const expression = input.value.slice(0, start) + token + input.value.slice(end);
    if (!expressionFits(expression)) return;
    edits.set(input, { start, end, target: target.id });
    close(); input.focus({ preventScroll: true });
    input.setRangeText(token, start, end, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  popup.addEventListener('pointerdown', event => event.preventDefault());
  popup.addEventListener('click', event => { const option = event.target.closest('[data-index]'); if (option) insert(Number(option.dataset.index)); });
  document.addEventListener('pointerdown', event => { if (!popup.contains(event.target) && event.target !== active?.input) close(); });
  document.addEventListener('focusin', event => { if (active && event.target !== active.input && !popup.contains(event.target)) close(); });
  window.addEventListener('resize', close);
  document.addEventListener('scroll', event => { if (!popup.contains(event.target)) close(); }, true);
  function handleKey(event) {
    if (!active) return false;
    if (event.key === 'Escape') { event.preventDefault(); close(); return true; }
    if (active.cards.length && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab'].includes(event.key)) {
      event.preventDefault();
      if (event.key === 'Enter' || event.key === 'Tab') insert(active.index);
      else select(active.index + (event.key === 'ArrowDown' ? 1 : -1));
      return true;
    }
    return false;
  }
  return { show, close, handleKey, updateRow };
}
