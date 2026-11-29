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
    clear() { past.length = future.length = 0; },
    get length() { return past.length; },
    get bytes() { return [...past, ...future].reduce((sum, value) => sum + value.length * 2, 0); }
  };
}
