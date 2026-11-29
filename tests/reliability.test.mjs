import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../history.mjs';
import { combineWorkspaces, mergeIndependentBoards } from '../storage.mjs';
import { readBackup } from '../backups.mjs';
import { initialWorkspace, newBoard, newCard, newRow, validateWorkspace } from '../model.mjs';

test('undo/redo retains the latest edit under a bounded memory budget', () => {
  const history = createHistory({ maxBytes: 60 });
  for (let index = 0; index < 12; index++) history.push(String(index).padStart(10, 'x'));
  assert.equal(history.length, 3);
  assert.equal(history.bytes, 60);
  assert.equal(history.undo('new'), 'xxxxxxxx11');
  assert.equal(history.redo('xxxxxxxx11'), 'new');
  history.push('replacement');
  assert.equal(history.redo('replacement'), null);
  history.clear();
  assert.equal(history.undo('anything'), null);
});

test('keeping both versions preserves the remote workspace and copies only locally changed boards', () => {
  const base = initialWorkspace();
  base.boards.push(newBoard('Unchanged'));
  const local = structuredClone(base), remote = structuredClone(base);
  local.boards[0].cards[0].rows[0].annotation = 'local work';
  remote.boards[0].cards[0].rows[0].annotation = 'remote work';
  const merged = combineWorkspaces(base, local, remote);
  assert.equal(merged.boards.length, 3);
  assert.equal(merged.boards[0].cards[0].rows[0].annotation, 'remote work');
  assert.equal(merged.boards[2].cards[0].rows[0].annotation, 'local work');
  assert.notEqual(merged.boards[0].id, merged.boards[2].id);
  assert.equal(merged.activeBoardId, merged.boards[2].id);
  assert.deepEqual(validateWorkspace(merged), merged);
});

test('conflict resolution never silently drops boards when the limit is reached', () => {
  const base = initialWorkspace(), local = structuredClone(base), remote = structuredClone(base);
  local.boards[0].title = 'Local edit';
  remote.boards.push(...Array.from({ length: 49 }, () => newBoard()));
  assert.throws(() => combineWorkspaces(base, local, remote), /not enough room/);
  assert.equal(remote.boards.length, 50);
  assert.equal(local.boards[0].title, 'Local edit');
});

test('independent edits, additions and deletions merge while overlapping board edits require review', () => {
  const base = initialWorkspace();
  base.boards.push(newBoard('Second'), newBoard('Third'));
  const local = structuredClone(base), remote = structuredClone(base);
  local.activeBoardId = local.boards[1].id;
  local.boards[1].description = 'Local change';
  local.boards.pop();
  local.boards.push(newBoard('Local addition'));
  remote.boards[0].title = 'Remote change';
  remote.boards.push(newBoard('Remote addition'));
  const merged = mergeIndependentBoards(base, local, remote);
  assert.deepEqual(merged.boards.map(board => board.title), ['Remote change', 'Second', 'Remote addition', 'Local addition']);
  assert.equal(merged.boards[1].description, 'Local change');
  assert.equal(merged.activeBoardId, local.activeBoardId);
  remote.boards[2].title = 'Edited while deleted';
  assert.equal(mergeIndependentBoards(base, local, remote), null);
  remote.boards.splice(2, 1);
  remote.boards[1].description = 'Different edit';
  assert.equal(mergeIndependentBoards(base, local, remote), null);
});

test('valid exported workspaces above the former 2 MB limit remain importable', async () => {
  const source = initialWorkspace();
  source.boards[0].cards = Array.from({ length: 22 }, () => newCard({ rows: Array.from({ length: 200 }, () => newRow('+', '1', 'a'.repeat(300))) }));
  const file = new Blob([JSON.stringify(source, null, 2)]);
  assert.ok(file.size > 2 * 1024 * 1024);
  const imported = await readBackup(file);
  assert.equal(imported.boards[0].cards.length, 22);
  assert.equal(imported.boards[0].cards[21].rows[199].annotation, 'a'.repeat(300));
});

test('legacy boards keep English syntax, while explicit Brazilian boards survive backups', () => {
  const source = initialWorkspace();
  delete source.boards[0].inputLocale;
  assert.equal(validateWorkspace(source).boards[0].inputLocale, 'en-US');
  const portuguese = initialWorkspace(value => value, 'pt-BR');
  assert.equal(portuguese.boards[0].cards[0].rows[0].expression, '3.200');
  assert.deepEqual(validateWorkspace(portuguese), portuguese);
});
