import test from 'node:test';
import assert from 'node:assert/strict';
import { newBoard, newCard, newRow, validateWorkspace } from '../model.mjs';
import { calculateBoard, createBoardCalculator, mentionToken, mentionName, bindReferences, referenceName, refreshReferenceLabels } from '../references.mjs';
import { convertExpression } from '../math.mjs';

function setup() {
  const board = newBoard();
  const a = newCard({ title: 'Income', rows: [newRow('=', '1234.56')] });
  const b = newCard({ title: 'Savings', rows: [newRow('=', '@[Income] × 20%')] });
  const c = newCard({ title: 'Remainder', rows: [newRow('=', '@[Income] - @[Savings]')] });
  board.cards = [a, b, c];
  board.cards.forEach(card => card.rows.forEach(row => bindReferences(row, board)));
  return { board, a, b, c };
}
test('references resolve original totals through a dependency chain without rounding', () => {
  const { board, a, b, c } = setup();
  let result = calculateBoard(board);
  assert.equal(result.get(b.id).total, 1234.56 * .2);
  assert.equal(result.get(c.id).total, 1234.56 - 1234.56 * .2);
  a.rows[0].expression = '-500';
  result = calculateBoard(board);
  assert.equal(result.get(c.id).total, -400);
});

test('excluded lines retain their data across backups and activate dependencies only when included', () => {
  const { board, a, b, c } = setup();
  a.rows[0].expression = '100';
  const cycle = newRow('+', '@[Remainder]', 'Optional scenario');
  bindReferences(cycle, board);
  a.rows.push(cycle, { ...newRow('/', '0'), excluded: true });
  cycle.excluded = true;
  const calculator = createBoardCalculator(board);
  assert.deepEqual([a, b, c].map(card => calculator.results.get(card.id).total), [100, 20, 80]);
  assert.equal(calculator.results.get(a.id).count, 1);
  cycle.excluded = false;
  calculator.updateCard(a);
  assert.ok(calculator.results.get(b.id).hasError);
  cycle.excluded = true;
  calculator.updateCard(a);
  assert.equal(calculator.results.get(c.id).total, 80);
  delete a.rows[0].excluded; // A line from an older saved workspace.
  const copy = validateWorkspace({ version: 1, activeBoardId: board.id, boards: [board] }, { freshIds: true }).boards[0];
  assert.deepEqual(copy.cards[0].rows.map(row => row.excluded), [false, true, true]);
  assert.equal(copy.cards[0].rows[1].references['@[Remainder]'], copy.cards[2].id);
  assert.equal(calculateBoard(copy).get(copy.cards[2].id).total, 80);
});
test('bound links survive renaming, detect deleted sources, and recover when restored', () => {
  const { board, a, b } = setup();
  a.title = 'Renamed';
  assert.equal(calculateBoard(board).get(b.id).total, 1234.56 * .2);
  board.cards.shift();
  board.cards.push(newCard({ title: 'Income', rows: [newRow('=', '999')] }));
  assert.match(calculateBoard(board).get(b.id).results[0].error, /missing/);
  board.cards.push(a);
  assert.equal(calculateBoard(board).get(b.id).hasError, false);
});
test('unnamed calculators resolve from pasted English and Portuguese mention labels', () => {
  const { board, a, b } = setup();
  a.title = '';
  for (const token of ['@[Calculadora]', '@[Calculator]']) {
    bindReferences(b.rows[0], board, token);
    assert.equal(b.rows[0].references[token], a.id);
    assert.equal(calculateBoard(board).get(b.id).total, 1234.56);
  }
});
test('cycles, invalid source formulas, and ambiguous names never produce a misleading total', () => {
  const { board, a, b, c } = setup();
  a.rows[0].expression = '@[Remainder]'; bindReferences(a.rows[0], board);
  for (const result of calculateBoard(board).values()) { assert.equal(result.total, null); assert.match(result.results[0].error, /Circular/); }
  a.rows[0].expression = '1 / 0';
  assert.match(calculateBoard(board).get(b.id).results[0].error, /has an error/);
  board.cards.push(newCard({ title: 'Income' })); b.rows[0].references = {};
  assert.match(calculateBoard(board).get(b.id).results[0].error, /suggestions/);
  assert.notEqual(referenceName(board, a), referenceName(board, board.cards.at(-1)));
  c.rows[0].expression = '@[Remainder]';
  assert.match(calculateBoard(board).get(c.id).results[0].error, /Circular/);
});
test('mention names preserve punctuation, escapes, unicode operations, and locale-like digits', () => {
  const { board, a, b } = setup();
  a.title = 'R$ 1.234,56 × [costs] \\ tax';
  const token = mentionToken(a.title);
  assert.equal(mentionName(token), a.title);
  b.rows[0].expression = `${token} + 1.25`;
  bindReferences(b.rows[0], board);
  assert.equal(calculateBoard(board).get(b.id).total, 1235.81);
  b.rows[0].expression = convertExpression(b.rows[0].expression, 'en-US', 'pt-BR');
  a.rows[0].expression = '1234,56'; board.inputLocale = 'pt-BR';
  assert.ok(b.rows[0].expression.startsWith(token));
  assert.equal(calculateBoard(board).get(b.id).total, 1235.81);
});
test('backup imports remap reference identifiers within each copied board and retain column widths', () => {
  const { board, a, b } = setup();
  a.columnRatio = .7;
  const workspace = { version: 1, activeBoardId: board.id, boards: [board] };
  const copy = validateWorkspace(workspace, { freshIds: true }).boards[0];
  assert.notEqual(copy.cards[0].id, a.id);
  assert.equal(copy.cards[1].rows[0].references['@[Income]'], copy.cards[0].id);
  assert.equal(calculateBoard(copy).get(copy.cards[1].id).total, 1234.56 * .2);
  assert.equal(copy.cards[0].columnRatio, .7);
  b.rows[0].expression = '25'; bindReferences(b.rows[0], board);
  assert.deepEqual(b.rows[0].references, {});
  a.columnRatio = 999;
  assert.equal(validateWorkspace(workspace).boards[0].cards[0].columnRatio, .75);
});
test('all references in a supported long expression survive validation and fresh-ID imports', () => {
  const board = newBoard();
  board.cards = Array.from({ length: 145 }, (_, index) => newCard({ title: String.fromCharCode(0x4e00 + index), rows: [newRow('=', '1')] }));
  const sum = newCard({ title: 'Sum', rows: [newRow('=', board.cards.map(card => mentionToken(card.title)).join('+'))] });
  board.cards.push(sum); bindReferences(sum.rows[0], board);
  const copy = validateWorkspace({ version: 1, activeBoardId: board.id, boards: [board] }, { freshIds: true }).boards[0];
  assert.equal(calculateBoard(copy).get(copy.cards.at(-1).id).total, 145);
  assert.equal(Object.keys(copy.cards.at(-1).rows[0].references).length, 145);
});

test('reused mention labels preserve the selected occurrence through edits and backup remapping', () => {
  const board = newBoard();
  const token = '@[Budget]';
  const old = newCard({ title: 'Budget', rows: [newRow('=', '100')] });
  const current = newCard({ title: 'Next year', rows: [newRow('=', '250')] });
  const sum = newCard({ title: 'Sum', rows: [newRow('=', token)] });
  board.cards = [old, current, sum];
  const row = sum.rows[0];
  bindReferences(row, board);
  old.title = 'Last year'; current.title = 'Budget';
  const both = token + ' - ' + token;
  // Insert the new reference before the original, then remove it again.
  bindReferences(row, board, both, { start: 0, end: 0, caret: token.length + 3, target: current.id });
  assert.equal(calculateBoard(board).get(sum.id).total, 150);
  const file = { version: 1, activeBoardId: board.id, boards: [board] };
  const copy = validateWorkspace(file, { freshIds: true }).boards[0];
  assert.equal(copy.cards[2].rows[0].expression, '@[Budget] - @[Last year]');
  assert.deepEqual(copy.cards[2].rows[0].references, { '@[Budget]': copy.cards[1].id, '@[Last year]': copy.cards[0].id });
  assert.equal(calculateBoard(copy).get(copy.cards[2].id).total, 150);
  bindReferences(row, board, token, { start: 0, end: token.length + 3, caret: 0 });
  assert.equal(calculateBoard(board).get(sum.id).total, 100);
  bindReferences(row, board, both, { start: token.length, end: token.length, caret: both.length });
  assert.deepEqual(row.references[token], [old.id, current.id]);
  bindReferences(row, board, token, { start: token.length, end: both.length, caret: token.length });
  assert.equal(row.references[token], old.id);
});

test('renamed links round-trip as text through duplicate titles, literal suffixes and escapes', () => {
  const { board, a, b } = setup();
  const other = newCard({ title: 'Budget' });
  board.cards.push(other, newCard({ title: 'Budget · 1' }));
  a.title = 'Budget';
  refreshReferenceLabels(board);
  const row = b.rows[0];
  assert.notEqual(referenceName(board, a), 'Budget · 1');
  assert.equal(row.expression, mentionToken(referenceName(board, a)) + ' × 20%');
  const pasted = newRow('=');
  bindReferences(pasted, board, row.expression);
  assert.deepEqual(pasted.references, row.references);
  a.title = 'Tax ] \\ 1.23';
  row.excluded = true;
  refreshReferenceLabels(board);
  assert.equal(row.expression, mentionToken(a.title) + ' × 20%');
  assert.equal(row.references[mentionToken(a.title)], a.id);
});

test('expanding repeated linked titles preserves the entire formula and its backup', () => {
  const { board, a, b } = setup();
  const row = b.rows[0];
  const original = Array(80).fill('@[Income]').join(' + ');
  bindReferences(row, board, original);
  a.title = ']'.repeat(100);
  refreshReferenceLabels(board);
  assert.equal(row.expression, Array(80).fill(mentionToken(a.title)).join(' + '));
  assert.ok(row.expression.length > 1000);
  const result = calculateBoard(board).get(b.id);
  assert.equal(result.hasError, false);
  const copy = validateWorkspace({ version: 1, activeBoardId: board.id, boards: [board] }, { freshIds: true }).boards[0];
  assert.equal(copy.cards[1].rows[0].expression, row.expression);
  assert.equal(calculateBoard(copy).get(copy.cards[1].id).total, result.total);
});

test('incremental edits invalidate transitive readers and recover after cycles and ambiguous titles', () => {
  const { board, a, b, c } = setup();
  const other = newCard({ title: 'Other' });
  const byName = newCard({ title: 'By name', rows: [newRow('=', '@[Future]')] });
  board.cards.push(other, byName);
  const calculator = createBoardCalculator(board);
  const unrelated = calculator.results.get(other.id);
  const compare = () => assert.deepEqual(calculator.results, calculateBoard(board));
  a.rows[0].expression = '200';
  assert.deepEqual(new Set(calculator.updateCard(a)), new Set([a, b, c]));
  assert.equal(calculator.results.get(other.id), unrelated);
  compare();
  bindReferences(a.rows[0], board, '@[Remainder]');
  calculator.updateCard(a); compare();
  assert.match(calculator.results.get(b.id).results[0].error, /Circular/);
  bindReferences(a.rows[0], board, '300');
  calculator.updateCard(a); compare();
  b.title = 'Future'; calculator.titlesChanged(); compare();
  assert.equal(calculator.results.get(byName.id).total, 60);
  other.title = 'Future'; calculator.titlesChanged(); compare();
  assert.match(calculator.results.get(byName.id).results[0].error, /suggestions/);
  other.title = ''; calculator.titlesChanged(); compare();
  bindReferences(c.rows[0], board, '12');
  calculator.updateCard(c);
  assert.ok(!calculator.updateCard(a).has(c));
  compare();
});
