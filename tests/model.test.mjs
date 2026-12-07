import test from 'node:test';
import assert from 'node:assert/strict';
import { initialWorkspace, validateWorkspace, newBoard } from '../model.mjs';

test('a workspace survives a JSON round-trip without losing calculations or layout', () => {
  const original = initialWorkspace();
  original.boards[0].cards[0].x = -451;
  original.boards[0].cards[0].width = 612;
  original.boards[0].cards[0].height = 280;
  original.boards[0].cards[0].description = 'Some context\nAnd another thought';
  original.boards.push(newBoard('Another board', 'For later'));
  original.activeBoardId = original.boards[1].id;
  assert.deepEqual(validateWorkspace(JSON.parse(JSON.stringify(original))), original);
});

test('import assigns fresh, unique IDs to prevent collisions with existing work', () => {
  const original = initialWorkspace();
  const imported = validateWorkspace(original, { freshIds: true });
  assert.notEqual(imported.boards[0].id, original.boards[0].id);
  assert.equal(imported.activeBoardId, imported.boards[0].id);
  assert.notEqual(imported.boards[0].cards[0].id, original.boards[0].cards[0].id);
  assert.notEqual(imported.boards[0].cards[0].rows[0].id, original.boards[0].cards[0].rows[0].id);
  assert.equal(imported.boards[0].cards[0].rows[0].expression, '3,200');
});

test('older backups restore automatic card sizes without losing notes or calculations', () => {
  const original = initialWorkspace();
  const legacy = structuredClone(original);
  for (const card of legacy.boards[0].cards) { delete card.width; delete card.height; }
  const restored = validateWorkspace(legacy);
  for (const card of restored.boards[0].cards) {
    assert.deepEqual(card, { ...original.boards[0].cards.find(item => item.id === card.id), width: 354, height: null });
  }
});

test('imported card dimensions are bounded and cannot inject CSS', () => {
  const source = initialWorkspace();
  Object.assign(source.boards[0].cards[0], { width: -50, height: 99999 });
  Object.assign(source.boards[0].cards[1], { width: '400px;display:none', height: Infinity });
  Object.assign(source.boards[0].cards[2], { width: 99999, height: -20 });
  const cards = validateWorkspace(source).boards[0].cards;
  assert.deepEqual(cards.slice(0, 3).map(({ width, height }) => ({ width, height })), [{ width: 300, height: 1600 }, { width: 354, height: null }, { width: 1000, height: 240 }]);
});

test('corrupt and unsupported workspaces are rejected', () => {
  for (const value of [null, {}, { version: 2, boards: [] }, { version: 1, boards: [] }, { version: 1, boards: [null] }]) assert.throws(() => validateWorkspace(value));
  const invalid = initialWorkspace();
  invalid.boards[0].cards[0].rows[0].operator = 'eval';
  assert.throws(() => validateWorkspace(invalid));
  invalid.boards[0].cards[0].rows[0].operator = '=';
  invalid.boards[0].cards[0].rows[0].expression = '9'.repeat(1001);
  assert.throws(() => validateWorkspace(invalid));
  invalid.boards[0].cards[0].rows[0].expression = '@['.repeat(50000);
  assert.throws(() => validateWorkspace(invalid));
});

test('unknown fields are dropped and unsafe style fields are normalized', () => {
  const source = initialWorkspace();
  source.unrecognized = '<script>alert(1)</script>';
  source.boards[0].cards[0].color = 'red);background:url(evil)';
  source.boards[0].cards[0].currency = 'INVALID';
  source.boards[0].cards[0].x = Infinity;
  source.boards[0].camera.zoom = -5;
  const result = validateWorkspace(source);
  assert.equal(result.unrecognized, undefined);
  assert.equal(result.boards[0].cards[0].color, 'lavender');
  assert.equal(result.boards[0].cards[0].currency, 'number');
  assert.equal(result.boards[0].cards[0].x, 0);
  assert.equal(result.boards[0].camera.zoom, 0.2);
});

test('duplicate or unsafe IDs cannot collide with DOM selectors', () => {
  const source = initialWorkspace();
  source.boards[0].cards[1].id = source.boards[0].cards[0].id;
  source.boards[0].cards[0].rows[0].id = '"><img src=x onerror=alert(1)>';
  const result = validateWorkspace(source);
  assert.notEqual(result.boards[0].cards[1].id, result.boards[0].cards[0].id);
  assert.match(result.boards[0].cards[0].rows[0].id, /^[a-zA-Z0-9-]+$/);
});
