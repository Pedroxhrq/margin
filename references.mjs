import { calculateRows, MathInputError } from './math.mjs';

export const mentionToken = name => `@[${name.replace(/[\\\]]/g, '\\$&')}]`;
export const mentionName = token => token.slice(2, -1).replace(/\\(.)/g, '$1');
export const mentions = source => [...source.matchAll(/@\[(?:\\.|[^\]\\])*\]/g)];
export function referenceNames(board, untitled = 'Calculator') {
  const titles = board.cards.map(card => card.title.trim() || untitled);
  const counts = new Map();
  for (const title of titles) counts.set(title, (counts.get(title) || 0) + 1);
  return new Map(board.cards.map((card, index) => {
    const title = titles[index];
    return [card.id, counts.get(title) > 1 ? `${title} · ${index + 1}` : title];
  }));
}
export const referenceName = (board, card) => referenceNames(board).get(card.id);
const ambiguous = Symbol('ambiguous title');
function indexNames(board) {
  const names = new Map();
  const labels = referenceNames(board);
  // Untitled labels can appear in pasted or imported formulas in either interface language.
  const portuguese = board.cards.some(card => !card.title.trim()) ? referenceNames(board, 'Calculadora') : labels;
  for (const card of board.cards) {
    for (const name of new Set([card.title, labels.get(card.id), portuguese.get(card.id)])) {
      names.set(name, names.has(name) ? ambiguous : card.id);
    }
  }
  return names;
}

// Legacy bindings store a single ID per label. A list distinguishes repeated
// occurrences only when their targets differ, in left-to-right order.
function rowMentions(row) {
  const counts = new Map();
  return mentions(row.expression).map(({ 0: token, index }) => {
    const occurrence = counts.get(token) || 0;
    counts.set(token, occurrence + 1);
    const binding = row.references?.[token];
    const target = Array.isArray(binding) ? binding[occurrence] : binding;
    return { token, index, target };
  });
}

/** Carry identities across the untouched text on either side of an edit. */
export function bindReferences(row, board, expression = row.expression, edit = {}) {
  const previous = row.expression;
  const surviving = new Map();
  if (previous.includes('@[') && expression.includes('@[')) {
    let oldEnd = previous.length, newEnd = expression.length, start = 0;
    while (oldEnd > (edit.end ?? 0) && newEnd > (edit.caret ?? 0) && previous[oldEnd - 1] === expression[newEnd - 1]) {
      oldEnd--; newEnd--;
    }
    const limit = Math.min(edit.start ?? Infinity, oldEnd, newEnd);
    while (start < limit && previous[start] === expression[start]) start++;
    for (const { token, index, target } of rowMentions(row)) {
      if (index + token.length <= start) surviving.set(index, target);
      else if (index >= oldEnd) surviving.set(index + newEnd - oldEnd, target);
    }
  }
  const groups = new Map();
  let names;
  for (const { 0: token, index } of mentions(expression)) {
    let target = index === edit.start && edit.target ? edit.target : surviving.get(index);
    if (!target) {
      names ??= indexNames(board);
      const match = names.get(mentionName(token));
      target = typeof match === 'string' ? match : null;
    }
    if (!groups.has(token)) groups.set(token, []);
    groups.get(token).push(target);
  }
  row.expression = expression;
  row.references = {};
  for (const [token, targets] of groups) {
    if (targets.some(Boolean)) row.references[token] = targets.every(id => id === targets[0]) ? targets[0] : targets;
  }
}

/** Keep both directions of the graph so editing a source invalidates its dependents. */
export function createBoardCalculator(board) {
  const cards = new Map(board.cards.map(card => [card.id, card]));
  const results = new Map(), visiting = new Set();
  const sources = new Map(), dependents = new Map(), rowTargets = new WeakMap();
  const unbound = new Set();
  let names = indexNames(board);
  function indexCard(card) {
    for (const source of sources.get(card.id) || []) {
      const readers = dependents.get(source);
      readers.delete(card);
      if (!readers.size) dependents.delete(source);
    }
    const links = new Set();
    unbound.delete(card);
    for (const row of card.rows) {
      if (row.excluded || !row.expression.includes('@[')) { rowTargets.delete(row); continue; }
      const targets = rowMentions(row).map(({ token, target }) => {
        if (!target) { unbound.add(card); target = names.get(mentionName(token)); }
        if (cards.has(target)) links.add(target);
        return target;
      });
      rowTargets.set(row, targets);
    }
    sources.set(card.id, links);
    for (const source of links) {
      if (!dependents.has(source)) dependents.set(source, new Set());
      dependents.get(source).add(card);
    }
  }
  function calculate(card) {
    if (visiting.has(card.id)) throw new MathInputError('Circular calculator reference.');
    if (results.has(card.id)) return results.get(card.id);
    visiting.add(card.id);
    const calculation = calculateRows(card.rows, board.inputLocale, (_token, row, index) => {
      const id = rowTargets.get(row)[index];
      if (id === ambiguous) throw new MathInputError('Choose a calculator from the @ suggestions.');
      const target = cards.get(id);
      if (!target) throw new MathInputError('Linked calculator is missing.');
      const linked = calculate(target);
      if (linked.hasError) throw new MathInputError(linked.results.some(row => row.error === 'Circular calculator reference.') ? 'Circular calculator reference.' : 'Linked calculator has an error.');
      return linked.total;
    });
    visiting.delete(card.id);
    results.set(card.id, calculation);
    return calculation;
  }
  function update(changed) {
    changed.forEach(indexCard);
    const affected = new Set(changed);
    // Set iteration also visits the transitive readers added along the way.
    for (const card of affected) {
      for (const reader of dependents.get(card.id) || []) affected.add(reader);
    }
    for (const card of affected) results.delete(card.id);
    affected.forEach(calculate);
    return affected;
  }
  update(board.cards);
  return {
    results,
    updateCard: card => update([card]),
    titlesChanged() { names = indexNames(board); return update([...unbound]); }
  };
}

export function calculateBoard(board) {
  return createBoardCalculator(board).results;
}
