import { calculateRows, MathInputError, mentions } from './math.mjs';

export { mentions };
export const mentionToken = name => `@[${name.replace(/[\\\]]/g, '\\$&')}]`;
export const mentionName = token => token.slice(2, -1).replace(/\\(.)/g, '$1');
export function referenceNames(board, untitled = 'Calculator') {
  const counts = new Map();
  for (const card of board.cards) {
    const title = card.title.trim();
    for (const label of title ? [title] : new Set(['Calculator', 'Calculadora', untitled])) counts.set(label, (counts.get(label) || 0) + 1);
  }
  return new Map(board.cards.map((card, index) => {
    const title = card.title.trim() || untitled;
    if (counts.get(title) === 1) return [card.id, title];
    let ordinal = index + 1;
    while (counts.has(`${title} · ${ordinal}`)) ordinal += board.cards.length;
    return [card.id, `${title} · ${ordinal}`];
  }));
}
export const referenceName = (board, card) => referenceNames(board).get(card.id);
const ambiguous = Symbol('ambiguous title');
function indexNames(board, labels = referenceNames(board), portuguese = board.cards.some(card => !card.title.trim()) ? referenceNames(board, 'Calculadora') : labels) {
  const names = new Map();
  for (const card of board.cards) {
    const title = card.title.trim();
    const aliases = title ? [card.title, title] : ['Calculator', 'Calculadora'];
    for (const name of new Set([...aliases, labels.get(card.id), portuguese.get(card.id)])) {
      names.set(name, names.has(name) ? ambiguous : card.id);
    }
  }
  return names;
}

function bindingsFor(links) {
  const groups = new Map();
  for (const { token, target } of links) {
    if (!groups.has(token)) groups.set(token, []);
    groups.get(token).push(target);
  }
  const bindings = {};
  for (const [token, targets] of groups) {
    if (targets.some(Boolean)) bindings[token] = targets.every(id => id === targets[0]) ? targets[0] : targets;
  }
  return bindings;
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
  let names;
  const links = mentions(expression).map(({ 0: token, index }) => {
    let target = index === edit.start && edit.target ? edit.target : surviving.get(index);
    if (!target) {
      names ??= indexNames(board);
      const match = names.get(mentionName(token));
      target = typeof match === 'string' ? match : null;
    }
    return { token, target };
  });
  row.expression = expression;
  row.references = bindingsFor(links);
}

/** Rewrite each bound occurrence by ID, including old backups and excluded lines. */
export function refreshReferenceLabels(board, untitled = 'Calculator') {
  const labels = referenceNames(board);
  const localLabels = board.cards.some(card => !card.title.trim()) ? referenceNames(board, 'Calculadora') : labels;
  const names = indexNames(board, labels, localLabels);
  const changed = new Set();
  for (const card of board.cards) for (const row of card.rows) {
    if (!row.expression.includes('@[')) continue;
    let offset = 0, expression = '', dirty = false;
    const links = rowMentions(row).map(link => {
      const name = mentionName(link.token);
      const id = link.target || names.get(name);
      const target = typeof id === 'string' ? id : null;
      let token = link.token;
      if (labels.has(target)) {
        const english = labels.get(target), portuguese = localLabels.get(target);
        // Keep the language of an existing untitled label when switching the UI language.
        const label = name === portuguese || (name !== english && untitled === 'Calculadora') ? portuguese : english;
        token = mentionToken(label);
      }
      expression += row.expression.slice(offset, link.index) + token;
      offset = link.index + link.token.length;
      if (token !== link.token || target !== (link.target ?? null)) dirty = true;
      return { token, target };
    });
    if (dirty) {
      row.expression = expression + row.expression.slice(offset);
      row.references = bindingsFor(links);
      changed.add(card);
    }
  }
  return changed;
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
    titlesChanged(relabeled = []) { names = indexNames(board); return update(new Set([...unbound, ...relabeled])); }
  };
}

export function calculateBoard(board) {
  return createBoardCalculator(board).results;
}
