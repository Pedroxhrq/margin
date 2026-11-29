import { validateWorkspace } from './model.mjs';

// Exports and imports share the model's structural limits, with no smaller file cap.
export async function readBackup(file) {
  return validateWorkspace(JSON.parse(await file.text()), { freshIds: true });
}

export function downloadWorkspace(workspace, suffix = '') {
  const blob = new Blob([JSON.stringify(workspace, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const date = new Date();
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const link = document.createElement('a');
  link.href = url;
  link.download = `margin-${day}${suffix}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
