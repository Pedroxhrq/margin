import { STORAGE_KEY, uid, validateWorkspace } from './model.mjs';

const RECOVERY_PREFIX = `${STORAGE_KEY}.recovery.`;
const boardSnapshot = workspace => JSON.stringify(workspace.boards);
const preferredBoard = (workspace, id) => workspace.boards.some(board => board.id === id) ? id : workspace.activeBoardId;

const byId = workspace => new Map(workspace.boards.map(board => [board.id, board]));
export function changedBoardIds(before, after) {
  const previous = byId(before), current = byId(after);
  const changed = new Set();
  for (const id of new Set([...previous.keys(), ...current.keys()])) {
    if (JSON.stringify(previous.get(id)) !== JSON.stringify(current.get(id))) changed.add(id);
  }
  return changed;
}

export function applyBoardChanges(workspace, source, changed) {
  const edits = byId(source);
  const boards = workspace.boards.filter(board => !changed.has(board.id) || edits.has(board.id))
    .map(board => changed.has(board.id) ? edits.get(board.id) : board);
  // Restore an added/deleted board beside its original neighbors, even across an undo.
  let position = boards.length;
  for (let index = source.boards.length - 1; index >= 0; index--) {
    const board = source.boards[index];
    const existing = boards.findIndex(item => item.id === board.id);
    if (existing >= 0) position = existing;
    else if (changed.has(board.id)) boards.splice(position, 0, board);
  }
  if (!boards.length || boards.length > 50) return null;
  const activeBoardId = [source.activeBoardId, workspace.activeBoardId].find(id => boards.some(board => board.id === id)) || boards[0].id;
  return { ...workspace, boards, activeBoardId };
}

// A shared change is safe only when both tabs arrived at the same version of that board.
export function mergeIndependentBoards(base, local, remote) {
  const changed = changedBoardIds(base, local);
  const incoming = changedBoardIds(base, remote);
  const mine = byId(local), saved = byId(remote);
  for (const id of changed) {
    if (incoming.has(id) && JSON.stringify(mine.get(id)) !== JSON.stringify(saved.get(id))) return null;
  }
  return applyBoardChanges(remote, local, changed);
}

export function combineWorkspaces(base, local, remote, copyTitle = title => `${title} (copy)`) {
  const changed = local.boards.filter(board => JSON.stringify(board) !== JSON.stringify(base?.boards.find(item => item.id === board.id)));
  if (!changed.length) return remote;
  if (remote.boards.length + changed.length > 50) throw new Error('There is not enough room to keep both versions. Export this version before loading the saved workspace.');
  const copies = validateWorkspace({ version: 1, activeBoardId: local.activeBoardId, boards: changed }, { freshIds: true });
  copies.boards.forEach(board => { board.title = copyTitle(board.title).slice(0, 100); });
  return { ...remote, activeBoardId: copies.activeBoardId, boards: [...remote.boards, ...copies.boards] };
}

/** Only the lock holder writes the shared workspace, after checking its base revision. */
export function createWorkspaceStore({ create, getState, canReceive, applyRemote, status, notice, conflictChanged, recoveryChanged, copyTitle }) {
  let baseRaw, initial, blocked = false, fresh = false, failed = false, conflict = false, timer, recoveredKey, deferred = false;
  const draftKey = `${RECOVERY_PREFIX}${uid()}`;
  try {
    baseRaw = localStorage.getItem(STORAGE_KEY);
    initial = baseRaw ? validateWorkspace(JSON.parse(baseRaw)) : create();
    fresh = !baseRaw;
  } catch { initial = create(); blocked = true; }
  let baseSnapshot = boardSnapshot(initial);
  let baseState = structuredClone(initial);
  const dirty = () => fresh || boardSnapshot(getState()) !== baseSnapshot;
  const savedStatus = () => status(blocked || failed ? 'Not saved · export a backup' : conflict ? 'Changes in another tab · review' : 'All changes saved', blocked || failed || conflict);
  const recoveries = () => {
    const items = [];
    try {
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (!key?.startsWith(RECOVERY_PREFIX) || key === draftKey) continue;
        try {
          const record = JSON.parse(localStorage.getItem(key));
          const workspace = validateWorkspace(record.workspace);
          if (boardSnapshot(workspace) === baseSnapshot) { localStorage.removeItem(key); index--; }
          else items.push({ key, workspace, savedAt: record.savedAt, baseRaw: record.baseRaw });
        } catch { /* Leave unreadable recovery records untouched. */ }
      }
    } catch { /* Storage access may be disabled. */ }
    return items.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  };
  const removeDraft = () => { try { localStorage.removeItem(draftKey); if (recoveredKey) { localStorage.removeItem(recoveredKey); recoveredKey = null; } } catch { /* The main save still succeeded. */ } };
  const preserveDraft = () => {
    if (!dirty() && !conflict) return;
    try { localStorage.setItem(draftKey, JSON.stringify({ savedAt: Date.now(), baseRaw, workspace: getState() })); }
    catch { failed = true; savedStatus(); }
  };
  const setBase = (raw, next) => {
    baseRaw = raw;
    baseSnapshot = boardSnapshot(next);
    baseState = structuredClone(next);
    fresh = deferred = false;
    conflict = false;
    blocked = false;
    failed = false;
  };
  const adopt = (raw, remote, next = remote) => {
    const pending = next !== remote && boardSnapshot(next) !== boardSnapshot(remote);
    setBase(raw, remote);
    applyRemote(next, { keepBoard: true });
    conflictChanged(false);
    if (pending) { preserveDraft(); schedule(); return; }
    removeDraft();
    savedStatus();
  };
  const markConflict = () => {
    conflict = true;
    preserveDraft();
    conflictChanged(true);
    savedStatus();
  };
  const receive = (raw) => {
    if (raw === baseRaw) return;
    if (!canReceive()) { deferred = true; return; }
    deferred = false;
    if (!blocked && !conflict && raw) {
      let remote;
      try { remote = validateWorkspace(JSON.parse(raw)); } catch { /* Preserve both versions for review. */ }
      if (remote) {
        const local = getState();
        const next = boardSnapshot(local) === baseSnapshot ? remote : mergeIndependentBoards(baseState, local, remote);
        if (next) { adopt(raw, remote, next); return; }
      }
    }
    markConflict();
  };
  const locked = async (action, signal) => {
    if (!navigator.locks?.request) throw new Error('This browser cannot safely save shared workspaces. Export a backup to keep your work.');
    return navigator.locks.request(`${STORAGE_KEY}.write`, signal ? { signal } : {}, action);
  };
  const write = workspace => {
    const raw = JSON.stringify(workspace);
    try { localStorage.setItem(STORAGE_KEY, raw); }
    catch { failed = true; savedStatus(); throw new Error('Browser storage is unavailable. Export a backup to keep your work.'); }
    setBase(raw, workspace);
    removeDraft();
    conflictChanged(false);
    savedStatus();
  };
  function resume() {
    if (!deferred || !canReceive()) return;
    deferred = false;
    try { receive(localStorage.getItem(STORAGE_KEY)); } catch { failed = true; savedStatus(); }
  }
  function schedule() {
    clearTimeout(timer);
    if (blocked || conflict) { savedStatus(); return; }
    if (!failed) status('Saving…');
    timer = setTimeout(persist, 350);
  }
  const persist = async () => {
    clearTimeout(timer);
    if (blocked || conflict) { savedStatus(); return; }
    if (!dirty()) { savedStatus(); return; }
    const alreadyFailed = failed;
    try {
      await locked(() => {
        if (blocked || conflict) return;
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw !== baseRaw) {
          receive(raw);
          if (baseRaw !== raw || !dirty()) return;
        }
        const local = getState();
        write({ ...local, activeBoardId: preferredBoard(local, baseState.activeBoardId) });
      });
    } catch (error) {
      if (!alreadyFailed) notice(error.message.startsWith('This browser') ? error.message : 'Browser storage is unavailable. Export a backup to keep your work.');
      failed = true;
      savedStatus();
    }
  };
  // A single draft based on this exact revision is safe to resume automatically.
  const resumable = blocked ? [] : recoveries().filter(record => record.baseRaw === baseRaw);
  if (resumable.length === 1) {
    initial = resumable[0].workspace;
    recoveredKey = resumable[0].key;
    fresh = true;
  }
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) {
      try { receive(localStorage.getItem(STORAGE_KEY)); } catch { failed = true; savedStatus(); }
    }
  });
  // A closing document cannot wait for an async lock. Preserve only its private draft.
  window.addEventListener('pagehide', preserveDraft);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { preserveDraft(); void persist(); } });
  return {
    initial, fresh, blocked,
    get conflicted() { return conflict; },
    get unavailable() { return blocked || failed || conflict; },
    recoveries,
    refreshStatus: savedStatus,
    preserveDraft,
    persist, schedule, resume,
    async loadSaved() {
      await locked(() => {
        const raw = localStorage.getItem(STORAGE_KEY);
        adopt(raw, raw ? validateWorkspace(JSON.parse(raw)) : create());
      });
    },
    async keepBoth() {
      await locked(() => {
        const raw = localStorage.getItem(STORAGE_KEY);
        const remote = raw ? validateWorkspace(JSON.parse(raw)) : create();
        const combined = combineWorkspaces(baseState, getState(), remote, copyTitle);
        write(combined);
        applyRemote(combined);
      });
    },
    async restore(next, signal) {
      await locked(() => {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw !== baseRaw) { markConflict(); throw new Error('Another tab saved changes. Review them before restoring your backup.'); }
        if (blocked && raw) {
          try { localStorage.setItem(`${STORAGE_KEY}.unreadable.${Date.now()}`, raw); }
          catch { failed = true; savedStatus(); throw new Error('Browser storage is unavailable. Export a backup to keep your work.'); }
        }
        write(next);
        applyRemote(next, { preserveHistory: true });
      }, signal);
    },
    discardRecovery(key) {
      if (!key.startsWith(RECOVERY_PREFIX)) return;
      try { localStorage.removeItem(key); } catch { /* The restored workspace is already saved. */ }
      recoveryChanged(recoveries());
    }
  };
}
