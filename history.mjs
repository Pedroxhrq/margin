import { applyBoardChanges, changedBoardIds } from './storage.mjs';

/** Bounded snapshots keep undo predictable without retaining sixty huge workspaces. */
export function createHistory({ limit = 60, maxBytes = 8 * 1024 * 1024 } = {}) {
  const past = [], future = [];
  const trim = () => {
    let bytes = [...past, ...future].reduce((sum, value) => sum + value.length * 2, 0);
    while (past.length > limit || (bytes > maxBytes && past.length > 1)) bytes -= past.shift().length * 2;
    while (bytes > maxBytes && future.length > 1) bytes -= future.shift().length * 2;
  };
  return {
    push(value) { if (past.at(-1) !== value) past.push(value); future.length = 0; trim(); },
    undo(current) { if (!past.length) return null; future.push(current); const value = past.pop(); trim(); return value; },
    redo(current) { if (!future.length) return null; past.push(current); const value = future.pop(); trim(); return value; },
    rebase(current, incoming, pendingEdit) {
      const remoteChanges = changedBoardIds(current, incoming);
      if (!remoteChanges.size && current.boards.every((board, index) => board.id === incoming.boards[index].id)) return pendingEdit;
      function replay(before, after, onto, protectedBoards) {
        const changes = changedBoardIds(before, after);
        if (!changes.size) return null;
        const next = [...changes].some(id => protectedBoards.has(id)) ? null : applyBoardChanges(onto, after, changes);
        // A multi-board action (such as a restore) is atomic. Earlier snapshots
        // of its other boards must not replay part of a step we had to skip.
        if (!next) for (const id of changes) protectedBoards.add(id);
        return next;
      }
      function rebuild(stack, original, rebased, protectedBoards) {
        const kept = [];
        for (let index = stack.length - 1; index >= 0; index--) {
          const step = JSON.parse(stack[index]);
          const next = replay(original, step, rebased, protectedBoards);
          original = step;
          if (next) { kept.push(JSON.stringify(next)); rebased = next; }
        }
        stack.splice(0, stack.length, ...kept.reverse());
      }
      // The open text edit belongs to the same undo step until the field loses focus.
      const beforeEdit = pendingEdit && JSON.parse(pendingEdit);
      const pastProtected = new Set(remoteChanges);
      const rebasedEdit = beforeEdit && replay(current, beforeEdit, incoming, pastProtected);
      rebuild(past, beforeEdit || current, rebasedEdit || incoming, pastProtected);
      rebuild(future, current, incoming, remoteChanges);
      trim();
      return rebasedEdit && JSON.stringify(rebasedEdit);
    },
    clear() { past.length = future.length = 0; },
    get length() { return past.length; },
    get bytes() { return [...past, ...future].reduce((sum, value) => sum + value.length * 2, 0); }
  };
}
